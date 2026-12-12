"""Validated API contracts. These models are the external job boundary."""

from typing import Literal
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


RenderProfile = Literal["portrait", "landscape", "square"]
JobStatus = Literal["queued", "running", "succeeded", "failed", "cancelled"]


class JobCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=160)
    script: str = Field(min_length=1, max_length=30_000)
    profile: RenderProfile = "portrait"


class JobResponse(BaseModel):
    id: str
    status: JobStatus
    created_at: datetime
    updated_at: datetime
    attempts: int
    artifact_path: str | None = None
    error: str | None = None
