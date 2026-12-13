"""Single-process local worker that turns jobs into rendered MP4 artifacts."""

import json
import logging
import shutil
import time
from pathlib import Path

from openmontage.planner import ProductionPlanner
from openmontage.renderer import (
    RemotionRenderer,
    RenderCancelled,
    build_video_props_from_plan,
    stage_audio_assets,
)
from openmontage.store import JobStore
from openmontage.tts import TTSProvider

logger = logging.getLogger(__name__)


class LocalWorker:
    def __init__(
        self,
        store: JobStore,
        artifacts_dir: Path,
        renderer: RemotionRenderer,
        tts_provider: TTSProvider | None = None,
    ) -> None:
        self.store = store
        self.artifacts_dir = artifacts_dir
        self.renderer = renderer
        self.tts_provider = tts_provider

    def process_once(self) -> bool:
        job = self.store.claim_next()
        if job is None:
            return False

        job_id = job["id"]
        output_path = self.artifacts_dir / job_id / "video.mp4"
        qa_path = output_path.parent / "qa-report.json"
        staged_audio_dir: Path | None = None
        generated_narration_path: Path | None = None
        completed = False

        def raise_if_cancelled() -> None:
            if self.store.is_cancel_requested(job_id):
                raise RenderCancelled("Job cancelled.")

        try:
            raise_if_cancelled()
            output_path.parent.mkdir(parents=True, exist_ok=True)
            request = job["request"]
            audio_tracks = list(request.get("audio_tracks", []))
            narration = request.get("narration")
            narration_frames: int | None = None

            if narration is not None:
                if self.tts_provider is None:
                    raise RuntimeError(
                        "Narration was requested but no TTS provider is configured."
                    )

                from math import ceil

                audio_root = self.artifacts_dir.parent / "audio"
                narration_asset = f"generated/{job_id}.wav"
                generated_narration_path = audio_root / narration_asset
                raise_if_cancelled()
                result = self.tts_provider.synthesize(
                    request["script"],
                    generated_narration_path,
                    lang_code=narration["lang_code"],
                    voice=narration["voice"],
                    speed=narration["speed"],
                )
                # TTS is synchronous and cannot be interrupted safely; observe
                # cancellation immediately after it returns before planning/staging.
                raise_if_cancelled()
                narration_frames = ceil(result.duration_seconds * 30)
                if narration_frames <= 0 or narration_frames > 108_000:
                    raise ValueError(
                        "Generated narration duration must be between 1 frame "
                        "and the 60-minute job limit."
                    )
                fade_in_frames = min(narration["fade_in_frames"], narration_frames)
                fade_out_frames = min(
                    narration["fade_out_frames"],
                    narration_frames - fade_in_frames,
                )
                audio_tracks.append(
                    {
                        "kind": "narration",
                        "asset": narration_asset,
                        "start_frame": 0,
                        "duration_in_frames": narration_frames,
                        "volume": narration["volume"],
                        "loop": False,
                        "fade_in_frames": fade_in_frames,
                        "fade_out_frames": fade_out_frames,
                    }
                )

            from math import ceil

            requested_timeline_frames = max(
                18 * 30,
                narration_frames or 0,
                max(
                    (
                        int(track.get("start_frame", 0))
                        + int(track["duration_in_frames"])
                        for track in audio_tracks
                    ),
                    default=0,
                ),
            )
            target_duration_seconds = ceil(requested_timeline_frames / 30)
            plan = ProductionPlanner().create_plan(
                title=request["title"],
                script=request["script"],
                profile=request["profile"],
                target_duration_seconds=target_duration_seconds,
            )
            video_duration_frames = sum(
                scene.duration_in_frames for scene in plan.scenes
            )
            if not any(track.get("kind") == "music" for track in audio_tracks):
                bundled_music = (
                    Path(__file__).resolve().parents[2]
                    / "assets"
                    / "audio"
                    / "openmontage-default-loop.mp3"
                )
                if not bundled_music.is_file():
                    raise FileNotFoundError(
                        "Bundled default music asset is missing from the installation."
                    )
                default_music_asset = "defaults/openmontage-default-loop.mp3"
                default_music_path = (
                    self.artifacts_dir.parent / "audio" / default_music_asset
                )
                default_music_path.parent.mkdir(parents=True, exist_ok=True)
                if not default_music_path.exists():
                    shutil.copy2(bundled_music, default_music_path)
                audio_tracks.append(
                    {
                        "kind": "music",
                        "asset": default_music_asset,
                        "start_frame": 0,
                        "duration_in_frames": video_duration_frames,
                        "volume": 0.16,
                        "loop": True,
                        "fade_in_frames": 30,
                        "fade_out_frames": 60,
                    }
                )
            props = build_video_props_from_plan(plan, audio_tracks)
            raise_if_cancelled()

            renderer_dir = getattr(self.renderer, "renderer_dir", None)
            if props["audioTracks"] and renderer_dir is not None:
                audio_tracks, staged_audio_dir = stage_audio_assets(
                    props["audioTracks"],
                    self.artifacts_dir.parent / "audio",
                    renderer_dir / "public",
                    job_id,
                )
            elif not props["audioTracks"]:
                audio_tracks = []
            props["audioTracks"] = audio_tracks

            raise_if_cancelled()
            self.renderer.render(
                props=props,
                output_path=output_path,
                is_cancelled=lambda: self.store.is_cancel_requested(job_id),
            )

            raise_if_cancelled()
            validate = getattr(self.renderer, "validate", None)
            if callable(validate):
                qa_report = validate(props, output_path)
                qa_path.write_text(
                    json.dumps(qa_report, indent=2),
                    encoding="utf-8",
                )

            raise_if_cancelled()
            relative_path = output_path.relative_to(self.artifacts_dir.parent)
            if self.store.mark_succeeded(job_id, relative_path.as_posix()):
                completed = True
            else:
                self.store.mark_cancelled(job_id)
            return True
        except RenderCancelled:
            self.store.mark_cancelled(job_id)
            return True
        except Exception as exc:
            logger.exception("Job %s failed during production", job_id)
            # mark_failed is atomic and gives a concurrent cancellation request
            # precedence over a failure from TTS, planning, QA, or rendering.
            self.store.mark_failed(job_id, f"{type(exc).__name__}: {exc}")
            return True
        finally:
            if staged_audio_dir is not None:
                shutil.rmtree(staged_audio_dir, ignore_errors=True)
            if generated_narration_path is not None:
                generated_narration_path.unlink(missing_ok=True)
            if not completed:
                output_path.unlink(missing_ok=True)
                qa_path.unlink(missing_ok=True)


def run_worker(worker: LocalWorker, poll_interval: float = 1.0) -> None:
    logger.info("OpenMontage local worker started")
    while True:
        worked = worker.process_once()
        if not worked:
            time.sleep(poll_interval)
