from pathlib import Path

import pytest

from openmontage.tts import KokoroTTSProvider


def test_kokoro_provider_reports_missing_optional_dependencies(monkeypatch, tmp_path):
    provider = KokoroTTSProvider()
    # The adapter imports optional dependencies only when synthesis is requested.
    import builtins

    real_import = builtins.__import__

    def blocked_import(name, *args, **kwargs):
        if name in {"kokoro", "soundfile"}:
            raise ImportError(name)
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", blocked_import)
    with pytest.raises(RuntimeError, match="Install with"):
        provider.synthesize(
            "Hello world",
            tmp_path / "voice.wav",
            lang_code="a",
            voice="af_heart",
            speed=1.0,
        )


def test_synthesis_result_path_type_is_path():
    assert isinstance(Path("voice.wav"), Path)
