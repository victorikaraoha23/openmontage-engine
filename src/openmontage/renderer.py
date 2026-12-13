"""Subprocess adapter for the deterministic Remotion renderer."""

import json
import logging
import shutil
import subprocess
import tempfile
import time
from collections.abc import Callable
from pathlib import Path, PurePosixPath
from typing import Any

logger = logging.getLogger(__name__)


class RenderError(RuntimeError):
    """Raised when a Remotion render cannot be completed."""


class RenderCancelled(RenderError):
    """Raised when a running render is cancelled by the caller."""


def build_video_props(
    title: str,
    script: str,
    profile: str,
    audio_tracks: list[dict[str, Any]] | None = None,
    narration_duration_frames: int | None = None,
) -> dict[str, Any]:
    """Convert the stable API request into the renderer's typed scene contract."""
    import re

    sentences = [
        part.strip()
        for part in re.split(r"(?<=[.!?])\s+", script.strip())
        if part.strip()
    ]
    if not sentences:
        sentences = [script.strip()]

    max_text_scenes = 12
    if len(sentences) > max_text_scenes:
        sentences = sentences[: max_text_scenes - 1] + [
            " ".join(sentences[max_text_scenes - 1 :])
        ]

    scenes: list[dict[str, Any]] = [
        {
            "id": "opening",
            "type": "title",
            "durationInFrames": 90,
            "title": title,
        }
    ]
    scenes.extend(
        {
            "id": f"scene-{index:02d}",
            "type": "text",
            "durationInFrames": 150,
            "text": sentence,
        }
        for index, sentence in enumerate(sentences, start=1)
    )
    total_duration = sum(scene["durationInFrames"] for scene in scenes)
    if narration_duration_frames is not None and narration_duration_frames > total_duration:
        extension = narration_duration_frames - total_duration
        scenes[-1]["durationInFrames"] += extension
        total_duration = narration_duration_frames

    normalized_tracks: list[dict[str, Any]] = []
    for track in audio_tracks or []:
        start = int(track.get("start_frame", 0))
        duration = int(track["duration_in_frames"])
        if start + duration > total_duration:
            raise ValueError(
                f"Audio track '{track['asset']}' ends after the video timeline "
                f"({start + duration} > {total_duration} frames)."
            )
        normalized_tracks.append(
            {
                "kind": track["kind"],
                "asset": track["asset"],
                "startFrame": start,
                "durationInFrames": duration,
                "volume": float(track.get("volume", 1.0)),
                "loop": bool(track.get("loop", False)),
                "fadeInFrames": int(track.get("fade_in_frames", 0)),
                "fadeOutFrames": int(track.get("fade_out_frames", 0)),
            }
        )

    return {
        "profile": profile,
        "scenes": scenes,
        "audioTracks": normalized_tracks,
    }


def stage_audio_assets(
    tracks: list[dict[str, Any]],
    assets_dir: Path,
    renderer_public_dir: Path,
    job_id: str,
) -> tuple[list[dict[str, Any]], Path | None]:
    """Copy validated job audio into Remotion's public directory for this render."""
    if not tracks:
        return [], None

    source_root = assets_dir.resolve()
    stage_dir = renderer_public_dir / "openmontage-audio" / job_id
    staged: list[dict[str, Any]] = []

    try:
        for index, track in enumerate(tracks):
            relative_asset = PurePosixPath(track["asset"])
            source = (source_root / Path(*relative_asset.parts)).resolve()
            if not source.is_relative_to(source_root):
                raise RenderError("Audio asset path escapes the configured audio assets directory.")
            if not source.is_file():
                raise RenderError(f"Audio asset does not exist: {track['asset']}")

            destination_name = f"track-{index:02d}{source.suffix.lower()}"
            destination = stage_dir / destination_name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)
            staged.append(
                {
                    **track,
                    "src": f"openmontage-audio/{job_id}/{destination_name}",
                }
            )
        return staged, stage_dir
    except Exception:
        shutil.rmtree(stage_dir, ignore_errors=True)
        raise


class RemotionRenderer:
    def __init__(
        self,
        renderer_dir: Path,
        node_executable: str = "node",
        timeout_seconds: int = 1800,
        poll_interval: float = 0.25,
        terminate_grace_seconds: float = 5,
    ) -> None:
        self.renderer_dir = renderer_dir.resolve()
        self.node_executable = node_executable
        self.timeout_seconds = timeout_seconds
        self.poll_interval = poll_interval
        self.terminate_grace_seconds = terminate_grace_seconds

    def render(
        self,
        props: dict[str, Any],
        output_path: Path,
        is_cancelled: Callable[[], bool],
    ) -> None:
        cli_path = (
            self.renderer_dir
            / "node_modules"
            / "@remotion"
            / "cli"
            / "remotion-cli.js"
        )
        if not cli_path.is_file():
            raise RenderError(
                "Remotion CLI is missing. Run 'npm ci' in the renderer directory first."
            )

        output_path.parent.mkdir(parents=True, exist_ok=True)
        props_path = output_path.with_suffix(".props.json")
        log_path: Path | None = None
        process: subprocess.Popen[bytes] | None = None

        try:
            props_path.write_text(
                json.dumps(props, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
            with tempfile.NamedTemporaryFile(
                prefix="openmontage-render-",
                suffix=".log",
                dir=output_path.parent,
                delete=False,
            ) as log_file:
                log_path = Path(log_file.name)
                command = [
                    self.node_executable,
                    str(cli_path),
                    "render",
                    "src/index.ts",
                    f"OpenMontage-{props['profile']}",
                    str(output_path.resolve()),
                    f"--props={props_path.resolve()}",
                    "--codec=h264",
                ]
                logger.info("Starting Remotion render for %s", output_path.name)
                process = subprocess.Popen(
                    command,
                    cwd=self.renderer_dir,
                    stdout=log_file,
                    stderr=subprocess.STDOUT,
                )
                deadline = time.monotonic() + self.timeout_seconds
                while process.poll() is None:
                    if is_cancelled():
                        self._stop_process(process)
                        raise RenderCancelled("Render cancelled.")
                    if time.monotonic() >= deadline:
                        self._stop_process(process)
                        raise RenderError(
                            f"Render exceeded the {self.timeout_seconds}-second timeout."
                        )
                    time.sleep(self.poll_interval)

            if process.returncode != 0:
                raise RenderError(
                    f"Remotion exited with code {process.returncode}.\n"
                    f"{self._read_log(log_path)}"
                )
            if not output_path.is_file() or output_path.stat().st_size == 0:
                raise RenderError("Remotion completed without producing a non-empty MP4.")
        except RenderError:
            output_path.unlink(missing_ok=True)
            raise
        except OSError as exc:
            output_path.unlink(missing_ok=True)
            raise RenderError(
                f"Unable to start or access the Remotion renderer: {exc}"
            ) from exc
        finally:
            props_path.unlink(missing_ok=True)
            if log_path is not None:
                log_path.unlink(missing_ok=True)

    def validate(self, props: dict[str, Any], output_path: Path) -> dict[str, Any]:
        """Run deterministic media checks after a successful Remotion render."""
        from openmontage.qa import validate_render

        expected_frames = sum(
            scene["durationInFrames"] for scene in props["scenes"]
        )
        return validate_render(
            video_path=output_path,
            profile=props["profile"],
            expected_duration_frames=expected_frames,
            audio_expected=bool(props.get("audioTracks")),
        )

    def _stop_process(self, process: subprocess.Popen[bytes]) -> None:
        if process.poll() is not None:
            return
        process.terminate()
        try:
            process.wait(timeout=self.terminate_grace_seconds)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()

    @staticmethod
    def _read_log(log_path: Path) -> str:
        try:
            return log_path.read_text(encoding="utf-8", errors="replace")[-4000:]
        except OSError:
            return "No renderer log was available."

def build_video_props_from_plan(
    plan: Any,
    audio_tracks: list[dict[str, Any]] | None = None,
    captions: list[dict[str, Any]] | None = None,
    chrome: bool = True,
    speech_by_scene: dict[str, list[dict[str, Any]]] | None = None,
) -> dict[str, Any]:
    """Translate a validated production plan into the Remotion scene contract.

    Blender sequences are deliberately rejected until the worker has a validated
    asset-staging contract for their frame sequences.
    """
    scenes: list[dict[str, Any]] = []
    for scene in plan.scenes:
        common: dict[str, Any] = {
            "id": scene.id,
            "durationInFrames": scene.duration_in_frames,
        }
        if scene.environment_setting is not None and scene.environment_time is not None:
            common["environment"] = {
                "setting": scene.environment_setting,
                "time": scene.environment_time,
            }
        if scene.visual_system == "text":
            scenes.append({**common, "type": "text", "text": scene.narration})
        elif scene.visual_system == "line-art":
            scenes.append({
                **common,
                "type": "line-art",
                "title": scene.narration,
                "gait": "walk",
            })
        elif scene.visual_system == "lottie":
            scenes.append({
                **common,
                "type": "lottie",
                "icon": scene.lottie_icon,
                "title": scene.narration,
            })
        elif scene.visual_system == "peep":
            scenes.append({
                **common,
                "type": "peep",
                "character": scene.peep_character,
                "pose": scene.peep_pose,
                "title": scene.narration,
            })
        elif scene.visual_system == "character":
            scene_props = {
                **common,
                "type": "character",
                "character": "line-figure",
                "action": scene.character_action,
                "expression": scene.character_expression or "neutral",
                "title": scene.narration,
            }
            scene_speech = (speech_by_scene or {}).get(scene.id)
            if scene_speech:
                scene_props["speech"] = scene_speech
            scenes.append(scene_props)
        else:
            raise RenderError(
                "Blender sequence scenes are not yet executable: frame assets "
                "must be staged and validated before this animation system is enabled."
            )

    total_duration = sum(scene["durationInFrames"] for scene in scenes)
    normalized_tracks: list[dict[str, Any]] = []
    for track in audio_tracks or []:
        start = int(track.get("start_frame", 0))
        duration = int(track["duration_in_frames"])
        if start + duration > total_duration:
            raise ValueError(
                f"Audio track '{track['asset']}' ends after the video timeline "
                f"({start + duration} > {total_duration} frames)."
            )
        normalized_tracks.append({
            "kind": track["kind"],
            "asset": track["asset"],
            "startFrame": start,
            "durationInFrames": duration,
            "volume": float(track.get("volume", 1.0)),
            "loop": bool(track.get("loop", False)),
            "fadeInFrames": int(track.get("fade_in_frames", 0)),
            "fadeOutFrames": int(track.get("fade_out_frames", 0)),
        })

    normalized_captions: list[dict[str, Any]] = []
    for cue in captions or []:
        text = str(cue.get("text", "")).strip()
        start = int(cue.get("start_frame", -1))
        duration = int(cue.get("duration_in_frames", 0))
        if not text or len(text) > 200:
            raise ValueError("Caption cues require readable text of at most 200 characters.")
        if start < 0 or duration < 1 or start + duration > total_duration:
            raise ValueError(f"Caption cue '{text}' falls outside the video timeline.")
        normalized_captions.append({
            "text": text,
            "startFrame": start,
            "durationInFrames": duration,
        })

    return {
        "title": plan.title,
        "profile": plan.profile,
        "scenes": scenes,
        "audioTracks": normalized_tracks,
        "captions": normalized_captions,
        "chrome": chrome,
    }

