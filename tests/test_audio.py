import pytest
from pydantic import ValidationError

from openmontage.contracts import AudioTrackRequest, JobCreateRequest
from openmontage.renderer import RenderError, build_video_props, stage_audio_assets


def make_track(**overrides):
    values = {
        "kind": "narration",
        "asset": "voice/narration.wav",
        "start_frame": 0,
        "duration_in_frames": 240,
        "volume": 1.0,
        "loop": False,
        "fade_in_frames": 3,
        "fade_out_frames": 6,
    }
    return {**values, **overrides}


def test_audio_track_contract_accepts_supported_relative_asset():
    track = AudioTrackRequest(**make_track())

    assert track.asset == "voice/narration.wav"
    assert track.kind == "narration"
    assert track.volume == 1.0


@pytest.mark.parametrize(
    "asset",
    ["../outside.wav", "/outside.wav", "voice\\\\outside.wav", "voice/track.txt"],
)
def test_audio_track_contract_rejects_unsafe_or_unsupported_asset_paths(asset):
    with pytest.raises(ValidationError):
        AudioTrackRequest(**make_track(asset=asset))


def test_audio_track_contract_rejects_fades_longer_than_track():
    with pytest.raises(ValidationError, match="fade durations"):
        AudioTrackRequest(**make_track(fade_in_frames=200, fade_out_frames=100))


def test_job_contract_accepts_audio_tracks():
    request = JobCreateRequest(
        title="Audio test",
        script="One sentence.",
        audio_tracks=[make_track()],
    )

    assert request.audio_tracks[0].asset == "voice/narration.wav"


def test_build_video_props_maps_audio_tracks_to_renderer_contract():
    props = build_video_props(
        "Audio test",
        "One sentence.",
        "portrait",
        [make_track()],
    )

    assert props["audioTracks"] == [
        {
            "kind": "narration",
            "asset": "voice/narration.wav",
            "startFrame": 0,
            "durationInFrames": 240,
            "volume": 1.0,
            "loop": False,
            "fadeInFrames": 3,
            "fadeOutFrames": 6,
        }
    ]


def test_build_video_props_rejects_audio_beyond_video_duration():
    with pytest.raises(ValueError, match="ends after the video timeline"):
        build_video_props(
            "Audio test",
            "One sentence.",
            "portrait",
            [make_track(duration_in_frames=241)],
        )


def test_stage_audio_assets_copies_to_job_scoped_public_directory(tmp_path):
    assets_dir = tmp_path / "audio"
    source = assets_dir / "voice" / "narration.wav"
    source.parent.mkdir(parents=True)
    source.write_bytes(b"test-audio")
    public_dir = tmp_path / "renderer" / "public"

    staged, stage_dir = stage_audio_assets(
        [{"asset": "voice/narration.wav", "kind": "narration"}],
        assets_dir,
        public_dir,
        "job-123",
    )

    assert stage_dir == public_dir / "openmontage-audio" / "job-123"
    assert staged[0]["src"] == "openmontage-audio/job-123/track-00.wav"
    assert (stage_dir / "track-00.wav").read_bytes() == b"test-audio"


def test_stage_audio_assets_rejects_missing_files(tmp_path):
    with pytest.raises(RenderError, match="does not exist"):
        stage_audio_assets(
            [{"asset": "missing.wav", "kind": "narration"}],
            tmp_path / "audio",
            tmp_path / "public",
            "job-123",
        )


def test_stage_audio_assets_rejects_symlinks_outside_asset_root(tmp_path):
    assets_dir = tmp_path / "audio"
    assets_dir.mkdir()
    outside = tmp_path / "outside.wav"
    outside.write_bytes(b"outside")
    link = assets_dir / "linked.wav"
    link.symlink_to(outside)

    with pytest.raises(RenderError, match="escapes"):
        stage_audio_assets(
            [{"asset": "linked.wav", "kind": "narration"}],
            assets_dir,
            tmp_path / "public",
            "job-123",
        )



def test_build_video_props_extends_final_scene_to_fit_narration():
    props = build_video_props(
        "Narrated test",
        "One sentence.",
        "portrait",
        narration_duration_frames=420,
    )

    assert sum(scene["durationInFrames"] for scene in props["scenes"]) == 420
    assert props["scenes"][-1]["durationInFrames"] == 330
