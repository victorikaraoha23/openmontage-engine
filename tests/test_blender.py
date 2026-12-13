from pathlib import Path
from unittest.mock import patch

import pytest

from openmontage.blender import BlenderRenderer, BlenderRenderError


def test_rejects_missing_blend_file(tmp_path: Path) -> None:
    renderer = BlenderRenderer()
    with pytest.raises(BlenderRenderError, match="existing .blend"):
        renderer.render_sequence(
            tmp_path / "missing.blend", tmp_path / "out", 1, 10
        )


def test_rejects_invalid_frame_range(tmp_path: Path) -> None:
    blend = tmp_path / "scene.blend"
    blend.write_bytes(b"blend")
    renderer = BlenderRenderer()
    with pytest.raises(ValueError, match="Frame range"):
        renderer.render_sequence(blend, tmp_path / "out", 10, 1)


def test_reports_missing_blender_executable(tmp_path: Path) -> None:
    blend = tmp_path / "scene.blend"
    blend.write_bytes(b"blend")
    with patch("openmontage.blender.shutil.which", return_value=None):
        with pytest.raises(BlenderRenderError, match="Blender executable not found"):
            BlenderRenderer().render_sequence(blend, tmp_path / "out", 1, 2)
