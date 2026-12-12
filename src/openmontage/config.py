"""Environment-backed configuration for local engine services."""

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True, slots=True)
class Settings:
    data_dir: Path
    renderer_dir: Path
    node_executable: str = "node"
    render_timeout_seconds: int = 1800

    @property
    def database_path(self) -> Path:
        return self.data_dir / "openmontage.sqlite3"

    @property
    def artifacts_dir(self) -> Path:
        return self.data_dir / "artifacts"

    @classmethod
    def from_env(cls) -> "Settings":
        repository_root = Path(__file__).resolve().parents[2]
        data_dir = Path(os.getenv("OPENMONTAGE_DATA_DIR", ".openmontage")).expanduser()
        renderer_dir = Path(
            os.getenv("OPENMONTAGE_RENDERER_DIR", repository_root / "renderer")
        ).expanduser()
        timeout = int(os.getenv("OPENMONTAGE_RENDER_TIMEOUT_SECONDS", "1800"))
        if timeout < 1:
            raise ValueError("OPENMONTAGE_RENDER_TIMEOUT_SECONDS must be positive.")
        return cls(
            data_dir=data_dir.resolve(),
            renderer_dir=renderer_dir.resolve(),
            node_executable=os.getenv("OPENMONTAGE_NODE_EXECUTABLE", "node"),
            render_timeout_seconds=timeout,
        )
