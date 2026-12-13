"""Local Kokoro text-to-speech adapter."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol


SAMPLE_RATE = 24_000


@dataclass(frozen=True, slots=True)
class SynthesisResult:
    """Metadata for a generated narration file."""

    path: Path
    duration_seconds: float
    sample_rate: int


class TTSProvider(Protocol):
    def synthesize(
        self,
        text: str,
        output_path: Path,
        *,
        lang_code: str,
        voice: str,
        speed: float,
    ) -> SynthesisResult: ...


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
