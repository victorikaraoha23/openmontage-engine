from pathlib import Path

import pytest

from openmontage.planner import ProductionPlan
from openmontage.renderer import (
    RemotionRenderer,
    RenderError,
    build_video_props,
    build_video_props_from_plan,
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


def test_renderer_invokes_cli_and_keeps_only_mp4_artifact(tmp_path, monkeypatch):
    cli = tmp_path / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    cli.parent.mkdir(parents=True)
    cli.write_text("// mocked CLI", encoding="utf-8")
    output = tmp_path / "artifacts" / "video.mp4"
    captured = {}

    class CompletedProcess:
        returncode = 0

        def poll(self):
            return 0

    def fake_popen(command, cwd, stdout, stderr):
        captured["command"] = command
        captured["cwd"] = cwd
        props_arg = next(arg for arg in command if arg.startswith("--props="))
        captured["props"] = Path(props_arg.split("=", 1)[1]).read_text(encoding="utf-8")
        output.write_bytes(b"mp4")
        return CompletedProcess()

    monkeypatch.setattr("openmontage.renderer.subprocess.Popen", fake_popen)
    renderer = RemotionRenderer(tmp_path)
    props = build_video_props("A title", "A sentence.", "portrait")

    renderer.render(props, output, lambda: False)

    assert output.read_bytes() == b"mp4"
    assert captured["cwd"] == tmp_path.resolve()
    assert captured["command"][2:5] == [
        "render",
        "src/index.ts",
        "OpenMontage-portrait",
    ]
    assert '"title":"A title"' in captured["props"]
    assert not output.with_suffix(".props.json").exists()



def test_build_video_props_from_plan_maps_supported_scene_systems():
    plan = ProductionPlan.model_validate({
        "title": "Planned video",
        "profile": "portrait",
        "target_duration_frames": 180,
        "scenes": [
            {
                "id": "text-1",
                "narration": "A clear opening.",
                "duration_in_frames": 60,
                "visual_system": "text",
                "visual_description": "Show the opening idea.",
            },
            {
                "id": "line-1",
                "narration": "The character moves.",
                "duration_in_frames": 60,
                "visual_system": "line-art",
                "visual_description": "A hand-drawn figure walking.",
            },
            {
                "id": "character-1",
                "narration": "The character explains.",
                "duration_in_frames": 60,
                "visual_system": "character",
                "visual_description": "A character points to the key idea.",
                "character_action": "point",
                "character_expression": "happy",
            },
        ],
    })

    props = build_video_props_from_plan(plan)

    assert props["title"] == "Planned video"
    assert [scene["type"] for scene in props["scenes"]] == [
        "text",
        "line-art",
        "character",
    ]
    assert props["scenes"][0]["text"] == "A clear opening."
    assert props["scenes"][1]["title"] == "The character moves."
    assert props["scenes"][2]["title"] == "The character explains."
    assert props["scenes"][2]["action"] == "point"
    assert props["scenes"][2]["expression"] == "happy"
    assert sum(scene["durationInFrames"] for scene in props["scenes"]) == 180


def test_build_video_props_from_plan_rejects_unstaged_blender_assets():
    plan = ProductionPlan.model_validate({
        "title": "Blender video",
        "profile": "portrait",
        "target_duration_frames": 60,
        "scenes": [{
            "id": "blender-1",
            "narration": "A 3D sequence.",
            "duration_in_frames": 60,
            "visual_system": "blender-sequence",
            "visual_description": "A 3D scene.",
            "blender_asset_pattern": "blender/scene/{frame}.png",
        }],
    })

    with pytest.raises(RenderError, match="not yet executable"):
        build_video_props_from_plan(plan)
