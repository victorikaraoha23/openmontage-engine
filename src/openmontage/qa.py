"""Deterministic technical validation for rendered video artifacts."""

import json
import shutil
import subprocess
from fractions import Fraction
from pathlib import Path
from typing import Any


class RenderQAError(RuntimeError):
    """Raised when a rendered artifact fails a technical quality gate."""


PROFILE_DIMENSIONS = {
    "portrait": (1080, 1920),
    "landscape": (1920, 1080),
    "square": (1080, 1080),
}
EXPECTED_FPS = 30


def probe_media(
    video_path: Path,
    ffprobe_executable: str = "ffprobe",
) -> dict[str, Any]:
    """Read media stream metadata using FFprobe without decoding the full file."""
    executable = shutil.which(ffprobe_executable)
    if executable is None:
        raise RenderQAError(
            "FFprobe is required for render QA. Install FFmpeg and ensure ffprobe is on PATH."
        )

    command = [
        executable,
        "-v",
        "error",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        str(video_path.resolve()),
    ]
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RenderQAError(f"Unable to inspect rendered media: {exc}") from exc

    if result.returncode != 0:
        detail = result.stderr[-2000:]
        raise RenderQAError(
            f"FFprobe could not inspect the rendered video: {detail}"
        )
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise RenderQAError("FFprobe returned invalid metadata.") from exc


def decode_integrity_errors(
    video_path: Path,
    ffmpeg_executable: str = "ffmpeg",
) -> list[str]:
    """Decode the full file and report stream corruption that metadata probing misses."""
    executable = shutil.which(ffmpeg_executable)
    if executable is None:
        raise RenderQAError(
            "FFmpeg is required for render QA. Install FFmpeg and ensure ffmpeg is on PATH."
        )

    command = [
        executable,
        "-v",
        "error",
        "-xerror",
        "-i",
        str(video_path.resolve()),
        "-map",
        "0",
        "-f",
        "null",
        "-",
    ]
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False,
            timeout=300,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RenderQAError(f"Unable to decode-check rendered media: {exc}") from exc

    detail = result.stderr.strip()
    if result.returncode == 0 and not detail:
        return []
    lines = [line for line in detail.splitlines() if line.strip()][:5]
    reason = "; ".join(lines) if lines else f"ffmpeg exited with code {result.returncode}"
    return [f"Decode check failed: {reason}"]


def validate_render(
    video_path: Path,
    profile: str,
    expected_duration_frames: int,
    audio_expected: bool,
    ffprobe_executable: str = "ffprobe",
) -> dict[str, Any]:
    """Validate container, video stream, dimensions, frame rate, duration and audio."""
    if not video_path.is_file() or video_path.stat().st_size == 0:
        raise RenderQAError("Rendered video is missing or empty.")

    metadata = probe_media(video_path, ffprobe_executable)
    errors: list[str] = []
    errors.extend(decode_integrity_errors(video_path))
    streams = metadata.get("streams", [])
    format_info = metadata.get("format", {})
    video_streams = [stream for stream in streams if stream.get("codec_type") == "video"]
    audio_streams = [stream for stream in streams if stream.get("codec_type") == "audio"]

    if not video_streams:
        errors.append("No video stream was found.")
        video = {}
    else:
        video = video_streams[0]
        if video.get("codec_name") != "h264":
            errors.append(f"Expected H.264 video, found {video.get('codec_name', 'unknown')}.")
        expected_dimensions = PROFILE_DIMENSIONS.get(profile)
        actual_dimensions = (video.get("width"), video.get("height"))
        if expected_dimensions and actual_dimensions != expected_dimensions:
            errors.append(
                f"Expected {profile} dimensions {expected_dimensions[0]}x{expected_dimensions[1]}, "
                f"found {actual_dimensions[0]}x{actual_dimensions[1]}."
            )
        try:
            fps = float(Fraction(video.get("avg_frame_rate", "0/1")))
        except (ValueError, ZeroDivisionError):
            fps = 0.0
        if abs(fps - EXPECTED_FPS) > 0.01:
            errors.append(f"Expected {EXPECTED_FPS} fps, found {fps:g} fps.")

    format_name = format_info.get("format_name", "")
    if "mp4" not in format_name and "mov" not in format_name:
        errors.append(f"Expected an MP4-compatible container, found {format_name or 'unknown'}.")

    try:
        actual_duration = float(format_info.get("duration", video.get("duration", 0)))
    except (TypeError, ValueError):
        actual_duration = 0.0
    expected_duration = expected_duration_frames / EXPECTED_FPS
    tolerance = (1 / EXPECTED_FPS) + 0.05
    if actual_duration <= 0:
        errors.append("Media duration is missing or invalid.")
    elif abs(actual_duration - expected_duration) > tolerance:
        errors.append(
            f"Expected duration near {expected_duration:.3f}s, found {actual_duration:.3f}s."
        )

    if audio_expected and not audio_streams:
        errors.append("Audio was requested but the rendered video has no audio stream.")
    if not audio_expected and audio_streams:
        errors.append("No audio was requested but the rendered video has an audio stream.")

    report = {
        "passed": not errors,
        "video": {
            "codec": video.get("codec_name"),
            "width": video.get("width"),
            "height": video.get("height"),
            "fps": round(fps, 3) if video_streams else None,
            "duration_seconds": round(actual_duration, 3),
            "audio_streams": len(audio_streams),
            "container": format_name,
        },
        "expected": {
            "profile": profile,
            "duration_frames": expected_duration_frames,
            "duration_seconds": round(expected_duration, 3),
            "audio": audio_expected,
        },
        "errors": errors,
        "warnings": [],
    }
    if errors:
        raise RenderQAError("; ".join(errors))
    return report
