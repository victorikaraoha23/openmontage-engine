"""Validated API contracts. These models are the external job boundary."""

from datetime import datetime
from pathlib import PurePosixPath
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

RenderProfile = Literal["portrait", "landscape", "square"]
JobStatus = Literal["queued", "running", "succeeded", "failed", "cancelled"]
AudioKind = Literal["narration", "music", "sfx"]
AUDIO_EXTENSIONS = {".aac", ".flac", ".m4a", ".mp3", ".ogg", ".wav"}
KOKORO_LANGUAGES = {"a", "b", "e", "f", "h", "i", "p", "j", "z"}


class AudioTrackRequest(BaseModel):
    """A reference to a local audio asset and its placement on the video timeline."""

    model_config = ConfigDict(extra="forbid")

    kind: AudioKind
    asset: str = Field(min_length=1, max_length=240)
    start_frame: int = Field(default=0, ge=0)
    duration_in_frames: int = Field(gt=0, le=108_000)
    volume: float = Field(default=1.0, ge=0.0, le=1.0)
    loop: bool = False
    fade_in_frames: int = Field(default=0, ge=0)
    fade_out_frames: int = Field(default=0, ge=0)

    @field_validator("asset")
    @classmethod
    def validate_asset_path(cls, value: str) -> str:
        if "\\" in value:
            raise ValueError("Audio asset paths must use forward slashes.")
        path = PurePosixPath(value)
        if path.is_absolute() or any(part in {"", ".", ".."} for part in path.parts):
            raise ValueError(
                "Audio asset must be a safe relative path under the audio assets directory."
            )
        if path.suffix.lower() not in AUDIO_EXTENSIONS:
            raise ValueError(f"Unsupported audio extension: {path.suffix or '(none)'}.")
        return path.as_posix()

    @model_validator(mode="after")
    def validate_fades(self) -> "AudioTrackRequest":
        if self.fade_in_frames + self.fade_out_frames > self.duration_in_frames:
            raise ValueError("Audio fade durations cannot exceed the track duration.")
        return self


class NarrationRequest(BaseModel):
    """Request local Kokoro narration from the job script."""

    model_config = ConfigDict(extra="forbid")

    provider: Literal["kokoro", "edge"] = "edge"
    lang_code: str = "en-US"
    voice: str = Field(default="", min_length=0, max_length=80)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    volume: float = Field(default=1.0, ge=0.0, le=1.0)
    captions: bool = True
    fade_in_frames: int = Field(default=3, ge=0, le=300)
    fade_out_frames: int = Field(default=6, ge=0, le=300)

    @field_validator("lang_code")
    @classmethod
    def validate_language(cls, value: str) -> str:
        if value in KOKORO_LANGUAGES:
            return value
        locale_parts = value.split("-")
        if len(locale_parts) != 2 or len(locale_parts[0]) != 2:
            raise ValueError(f"Unsupported narration language: {value}.")
        if not all(part.isalnum() for part in locale_parts):
            raise ValueError(f"Unsupported narration language: {value}.")
        return value

    @model_validator(mode="after")
    def resolve_provider_defaults(self) -> "NarrationRequest":
        if self.provider == "kokoro":
            if self.voice == "":
                self.voice = "af_heart"
            if self.lang_code == "en-US":
                self.lang_code = "a"
        elif self.provider == "edge":
            if self.voice == "":
                self.voice = "en-US-AndrewMultilingualNeural"
        return self


class JobCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=160)
    script: str = Field(min_length=1, max_length=30_000)
    profile: RenderProfile = "portrait"
    audio_tracks: list[AudioTrackRequest] = Field(default_factory=list, max_length=64)
    narration: NarrationRequest | None = None


class JobResponse(BaseModel):
    id: str
    status: JobStatus
    created_at: datetime
    updated_at: datetime
    attempts: int
    artifact_path: str | None = None
    error: str | None = None
