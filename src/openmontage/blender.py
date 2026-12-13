"""Optional headless Blender adapter for deterministic image-sequence assets.

Blender is an external executable. This module does not add Blender to the
engine's Python dependencies or replace Remotion as the final compositor.
"""
from __future__ import annotations

import shutil
import subprocess
import tempfile
import time
from collections.abc import Callable
from pathlib import Path


class BlenderRenderError(RuntimeError):
    """Raised when a Blender image-sequence render fails."""


class BlenderRenderCancelled(BlenderRenderError):
    """Raised when a Blender render is cancelled."""


class BlenderRenderer:
    def __init__(
        self,
        executable: str = "blender",
        timeout_seconds: int = 1800,
        poll_interval: float = 0.25,
        terminate_grace_seconds: float = 5,
    ) -> None:
        self.executable = executable
        self.timeout_seconds = timeout_seconds
        self.poll_interval = poll_interval
        self.terminate_grace_seconds = terminate_grace_seconds

    def render_sequence(
        self,
        blend_file: Path,
        output_dir: Path,
        frame_start: int,
        frame_end: int,
        fps: int = 30,
        width: int = 1080,
        height: int = 1920,
        transparent: bool = True,
        is_cancelled: Callable[[], bool] = lambda: False,
    ) -> list[Path]:
        blend_file = blend_file.resolve()
        if not blend_file.is_file() or blend_file.suffix.lower() != ".blend":
            raise BlenderRenderError("blend_file must reference an existing .blend file.")
        if frame_start < 1 or frame_end < frame_start:
            raise ValueError("Frame range must start at 1 or later and end at/after start.")
        if not 1 <= fps <= 120:
            raise ValueError("fps must be between 1 and 120.")
        if not 16 <= width <= 7680 or not 16 <= height <= 7680:
            raise ValueError("Render dimensions must be between 16 and 7680 pixels.")
        blender = shutil.which(self.executable)
        if blender is None:
            raise BlenderRenderError(
                "Blender executable not found. Install Blender or configure its executable path."
            )

        output_dir = output_dir.resolve()
        output_dir.mkdir(parents=True, exist_ok=True)
        prefix = output_dir / "frame_"
        script = Path(__file__).resolve().parent / "blender_scripts" / "render_sequence.py"
        if not script.is_file():
            raise BlenderRenderError(f"Bundled Blender script is missing: {script}")

        command = [
            blender,
            "--background",
            str(blend_file),
            "--python",
            str(script),
            "--",
            "--output-prefix",
            str(prefix),
            "--frame-start",
            str(frame_start),
            "--frame-end",
            str(frame_end),
            "--fps",
            str(fps),
            "--width",
            str(width),
            "--height",
            str(height),
            "--transparent",
            "true" if transparent else "false",
        ]
        deadline = time.monotonic() + self.timeout_seconds
        with tempfile.TemporaryFile() as log_file:
            process = subprocess.Popen(command, stdout=log_file, stderr=subprocess.STDOUT)
            while process.poll() is None:
                if is_cancelled():
                    self._stop(process)
                    raise BlenderRenderCancelled("Blender render was cancelled.")
                if time.monotonic() >= deadline:
                    self._stop(process)
                    raise BlenderRenderError(
                        f"Blender render exceeded {self.timeout_seconds} seconds."
                    )
                time.sleep(self.poll_interval)
            if process.returncode != 0:
                log_file.seek(0)
                output = log_file.read().decode("utf-8", errors="replace")
                raise BlenderRenderError(
                    f"Blender exited with code {process.returncode}.\\n{output[-4000:]}"
                )

        frames = [
            output_dir / f"frame_{frame:04d}.png"
            for frame in range(frame_start, frame_end + 1)
        ]
        missing = [
            path.name
            for path in frames
            if not path.is_file() or path.stat().st_size == 0
        ]
        if missing:
            names = ", ".join(missing[:8])
            raise BlenderRenderError(
                f"Blender did not produce expected frames: {names}"
            )
        return frames

    def _stop(self, process: subprocess.Popen[bytes]) -> None:
        if process.poll() is not None:
            return
        process.terminate()
        try:
            process.wait(timeout=self.terminate_grace_seconds)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
