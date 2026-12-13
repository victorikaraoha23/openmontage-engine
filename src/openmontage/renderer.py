"""Subprocess adapter for the deterministic Remotion renderer."""

import json
import logging
import subprocess
import tempfile
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


class RenderError(RuntimeError):
    """Raised when a Remotion render cannot be completed."""


class RenderCancelled(RenderError):
    """Raised when a running render is cancelled by the caller."""


DEFAULT_AUDIO_TRACK = {"src": "music/openmontage-default-loop.mp3", "volume": 0.4}


def build_video_props(title: str, script: str, profile: str) -> dict[str, Any]:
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
    return {
        "profile": profile,
        "audio": dict(DEFAULT_AUDIO_TRACK),
        "scenes": scenes,
    }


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
