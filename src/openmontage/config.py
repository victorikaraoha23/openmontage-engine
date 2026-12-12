"""Environment-backed configuration for local engine services."""

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True, slots=True)
class Settings:
    data_dir: Path

    @property
    def database_path(self) -> Path:
        return self.data_dir / "openmontage.sqlite3"

    @property
    def artifacts_dir(self) -> Path:
        return self.data_dir / "artifacts"

    @classmethod
    def from_env(cls) -> "Settings":
        data_dir = Path(os.getenv("OPENMONTAGE_DATA_DIR", ".openmontage")).expanduser()
        return cls(data_dir=data_dir.resolve())
