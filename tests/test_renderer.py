from pathlib import Path

import pytest

from openmontage.renderer import RemotionRenderer, RenderError, build_video_props


def test_build_video_props_splits_script_into_typed_scenes():
    props = build_video_props(
        "A title",
        "First sentence. Second sentence!",
        "portrait",
    )

    assert props["profile"] == "portrait"
    assert props["audio"] == {"src": "music/openmontage-default-loop.mp3", "volume": 0.4}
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
