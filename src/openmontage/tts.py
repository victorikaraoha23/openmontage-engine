"""Narration providers: Kokoro (local) and Edge TTS (cloud, word-timed)."""

# ruff: noqa: I001

import asyncio
import dataclasses
import shutil
import tempfile
import typing
from pathlib import Path


SAMPLE_RATE = 24_000


@dataclasses.dataclass(frozen=True, slots=True)
class SynthesisResult:
    """Metadata for a generated narration file."""

    path: Path
    duration_seconds: float
    sample_rate: int
    word_timings: tuple[dict[str, float | str], ...] = ()


class TTSProvider(typing.Protocol):
    def synthesize(
        self,
        text: str,
        output_path: Path,
        *,
        lang_code: str,
        voice: str,
        speed: float,
    ) -> SynthesisResult: ...


class EdgeTTSProvider:
    """Edge TTS adapter that captures word-level timing metadata.

    Narration is synthesized as MP3, converted to a 24 kHz PCM16 WAV with
    ffmpeg, and returned together with word boundary timestamps so captions
    and scene timing can be derived from the real audio.
    """

    def __init__(self) -> None:
        self._ffmpeg = shutil.which("ffmpeg")

    def synthesize(
        self,
        text: str,
        output_path: Path,
        *,
        lang_code: str = "en-US",
        voice: str = "en-US-AndrewMultilingualNeural",
        speed: float = 1.0,
    ) -> SynthesisResult:
        if not text.strip():
            raise ValueError("Narration text must not be blank.")
        if self._ffmpeg is None:
            raise RuntimeError("ffmpeg is required for Edge TTS narration.")

        try:
            import edge_tts
        except ImportError as exc:
            raise RuntimeError(
                "Edge narration dependencies are missing. Install with "
                "`pip install edge-tts`."
            ) from exc

        rate = f"{int(round((speed - 1.0) * 100)):+d}%"
        audio: bytearray = bytearray()
        words: list[dict[str, float | str]] = []

        async def _stream() -> None:
            communicate = edge_tts.Communicate(
                text,
                voice,
                rate=rate,
                boundary="WordBoundary",
            )
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    audio.extend(chunk["data"])
                elif chunk["type"] == "WordBoundary":
                    words.append({
                        "text": str(chunk["text"]),
                        "start": chunk["offset"] / 1e7,
                        "duration": chunk["duration"] / 1e7,
                    })

        try:
            asyncio.run(_stream())
        except Exception as exc:
            raise RuntimeError(f"Edge TTS synthesis failed: {exc}") from exc

        if not audio:
            raise RuntimeError("Edge TTS returned no audio for the supplied narration.")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="openmontage-edge-") as tmp:
            mp3_path = Path(tmp) / "narration.mp3"
            mp3_path.write_bytes(bytes(audio))
            import subprocess

            convert = subprocess.run(
                [
                    self._ffmpeg,
                    "-y",
                    "-v",
                    "error",
                    "-i",
                    str(mp3_path),
                    "-ar",
                    str(SAMPLE_RATE),
                    "-ac",
                    "1",
                    "-sample_fmt",
                    "s16",
                    str(output_path),
                ],
                capture_output=True,
                check=False,
            )
            if convert.returncode != 0:
                raise RuntimeError("ffmpeg could not convert the narration to WAV.")

        import soundfile as sf

        info = sf.info(output_path)
        if info.frames <= 0 or info.samplerate != SAMPLE_RATE:
            output_path.unlink(missing_ok=True)
            raise RuntimeError("Edge TTS produced an invalid WAV file.")

        return SynthesisResult(
            path=output_path,
            duration_seconds=info.duration,
            sample_rate=info.samplerate,
            word_timings=tuple(words),
        )


class KokoroTTSProvider:
    """Lazy-loaded, process-reused Kokoro model adapter."""

    def __init__(self) -> None:
        self._pipelines: dict[str, object] = {}

    def synthesize(
        self,
        text: str,
        output_path: Path,
        *,
        lang_code: str = "a",
        voice: str = "af_heart",
        speed: float = 1.0,
    ) -> SynthesisResult:
        if not text.strip():
            raise ValueError("Narration text must not be blank.")

        try:
            import numpy as np
            import soundfile as sf
            from kokoro import KPipeline
        except ImportError as exc:
            raise RuntimeError(
                "Kokoro narration dependencies are missing. Install with "
                "`pip install -e '.[tts]'` and install the espeak-ng system package."
            ) from exc

        pipeline = self._pipelines.get(lang_code)
        if pipeline is None:
            pipeline = KPipeline(lang_code=lang_code, repo_id="hexgrad/Kokoro-82M")
            self._pipelines[lang_code] = pipeline

        chunks = []
        for _, _, audio in pipeline(text, voice=voice, speed=speed):
            if audio is None:
                continue
            if hasattr(audio, "detach"):
                audio = audio.detach().cpu().numpy()
            chunks.append(np.asarray(audio, dtype=np.float32).reshape(-1))

        if not chunks:
            raise RuntimeError("Kokoro returned no audio for the supplied narration.")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        sf.write(output_path, np.concatenate(chunks), SAMPLE_RATE, subtype="PCM_16")
        info = sf.info(output_path)
        if info.frames <= 0 or info.samplerate != SAMPLE_RATE:
            output_path.unlink(missing_ok=True)
            raise RuntimeError("Kokoro produced an invalid WAV file.")

        return SynthesisResult(
            path=output_path,
            duration_seconds=info.duration,
            sample_rate=info.samplerate,
        )
