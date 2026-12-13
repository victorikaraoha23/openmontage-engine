import json
import subprocess

import pytest

from openmontage.qa import RenderQAError, probe_media, validate_render


def valid_metadata(**overrides):
    video = {
        "codec_type": "video",
        "codec_name": "h264",
        "width": 1080,
        "height": 1920,
        "avg_frame_rate": "30/1",
        "duration": "13.0",
    }
    format_info = {"format_name": "mov,mp4,m4a,3gp,3g2,mj2", "duration": "13.0"}
    streams = [video]
    if overrides.get("audio", True):
        streams.append({"codec_type": "audio", "codec_name": "aac"})
    return {"streams": streams, "format": format_info}


def mock_probe(monkeypatch, metadata):
    monkeypatch.setattr("openmontage.qa.probe_media", lambda *_args, **_kwargs: metadata)
    monkeypatch.setattr(
        "openmontage.qa.decode_integrity_errors", lambda *_args, **_kwargs: []
    )


def test_validate_render_accepts_expected_mp4(tmp_path, monkeypatch):
    output = tmp_path / "video.mp4"
    output.write_bytes(b"mp4")
    mock_probe(monkeypatch, valid_metadata())

    report = validate_render(output, "portrait", 390, audio_expected=True)

    assert report["passed"] is True
    assert report["video"]["codec"] == "h264"
    assert report["video"]["audio_streams"] == 1
    assert report["errors"] == []


@pytest.mark.parametrize(
    ("metadata", "expected_error"),
    [
        ({"streams": [], "format": {"format_name": "mp4", "duration": "13"}}, "No video stream"),
        (
            {
                "streams": [{
                    "codec_type": "video", "codec_name": "vp9", "width": 1080,
                    "height": 1920, "avg_frame_rate": "30/1", "duration": "13",
                }],
                "format": {"format_name": "mp4", "duration": "13"},
            },
            "H.264",
        ),
        (
            {
                "streams": [{
                    "codec_type": "video", "codec_name": "h264", "width": 720,
                    "height": 1280, "avg_frame_rate": "30/1", "duration": "13",
                }],
                "format": {"format_name": "mp4", "duration": "13"},
            },
            "dimensions",
        ),
    ],
)
def test_validate_render_rejects_invalid_video_metadata(
    tmp_path, monkeypatch, metadata, expected_error
):
    output = tmp_path / "video.mp4"
    output.write_bytes(b"mp4")
    mock_probe(monkeypatch, metadata)

    with pytest.raises(RenderQAError, match=expected_error):
        validate_render(output, "portrait", 390, audio_expected=False)


def test_validate_render_requires_audio_when_narration_was_requested(tmp_path, monkeypatch):
    output = tmp_path / "video.mp4"
    output.write_bytes(b"mp4")
    mock_probe(monkeypatch, valid_metadata(audio=False))

    with pytest.raises(RenderQAError, match="no audio stream"):
        validate_render(output, "portrait", 390, audio_expected=True)


def test_validate_render_rejects_audio_when_none_was_requested(tmp_path, monkeypatch):
    output = tmp_path / "video.mp4"
    output.write_bytes(b"mp4")
    mock_probe(monkeypatch, valid_metadata(audio=True))

    with pytest.raises(RenderQAError, match="has an audio stream"):
        validate_render(output, "portrait", 390, audio_expected=False)


def test_validate_render_rejects_decode_corruption(tmp_path, monkeypatch):
    output = tmp_path / "video.mp4"
    output.write_bytes(b"mp4")
    mock_probe(monkeypatch, valid_metadata(audio=False))
    monkeypatch.setattr(
        "openmontage.qa.decode_integrity_errors",
        lambda *_args, **_kwargs: ["Decode check failed: Invalid data found."],
    )

    with pytest.raises(RenderQAError, match="Decode check failed"):
        validate_render(output, "portrait", 390, audio_expected=False)


def test_probe_media_reports_missing_ffprobe(monkeypatch, tmp_path):
    monkeypatch.setattr("openmontage.qa.shutil.which", lambda _name: None)

    with pytest.raises(RenderQAError, match="FFprobe is required"):
        probe_media(tmp_path / "video.mp4")


def test_probe_media_parses_ffprobe_output(monkeypatch, tmp_path):
    monkeypatch.setattr("openmontage.qa.shutil.which", lambda _name: "ffprobe")
    monkeypatch.setattr(
        "openmontage.qa.subprocess.run",
        lambda *_args, **_kwargs: subprocess.CompletedProcess(
            args=["ffprobe"], returncode=0, stdout=json.dumps(valid_metadata()), stderr=""
        ),
    )

    assert probe_media(tmp_path / "video.mp4")["streams"][0]["codec_name"] == "h264"
