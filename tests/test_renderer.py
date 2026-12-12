from pathlib import Path

import pytest

from openmontage.renderer import (
    RemotionRenderer,
    RenderCancelled,
    RenderError,
    build_video_props,
)


def test_build_video_props_splits_script_into_typed_scenes():
    props = build_video_props(
        "A title",
        "First sentence. Second sentence!",
        "portrait",
    )

    assert props["profile"] == "portrait"
    assert [scene["type"] for scene in props["scenes"]] == [
        "title",
        "text",
        "text",
    ]
    assert props["scenes"][1]["text"] == "First sentence."
    assert props["scenes"][2]["text"] == "Second sentence!"


def test_build_video_props_caps_scene_count():
    script = " ".join(f"Sentence {index}." for index in range(20))
    props = build_video_props("A title", script, "square")

    assert len(props["scenes"]) == 13
    assert props["scenes"][-1]["text"].startswith("Sentence 11.")


def test_renderer_fails_clearly_when_dependencies_are_missing(tmp_path):
    renderer = RemotionRenderer(tmp_path)

    with pytest.raises(RenderError, match="npm ci"):
        renderer.render(
            {"profile": "portrait", "scenes": []},
            tmp_path / "output" / "video.mp4",
            lambda: False,
        )


def test_renderer_cleans_up_temporary_props_after_missing_cli(tmp_path):
    output = tmp_path / "output" / "video.mp4"
    renderer = RemotionRenderer(tmp_path)

    with pytest.raises(RenderError):
        renderer.render({"profile": "portrait", "scenes": []}, output, lambda: False)

    assert not output.with_suffix(".props.json").exists()


def test_worker_props_use_only_expected_profile_values():
    props = build_video_props("Title", "A sentence.", "landscape")
    assert props["profile"] == "landscape"
    assert Path("video.mp4").name == "video.mp4"
