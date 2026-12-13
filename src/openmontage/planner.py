"""Validated production planning contracts and a deterministic baseline provider."""

import re
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field, model_validator

from openmontage.contracts import RenderProfile

AnimationSystem = Literal["text", "line-art", "character", "blender-sequence"]
CharacterAction = Literal["idle", "walk", "run", "wave", "point", "think"]
CharacterExpression = Literal["neutral", "happy", "surprised"]

MAX_SCENES = 12
FPS = 30
MAX_DURATION_FRAMES = 108_000


class ScenePlan(BaseModel):
    """One bounded, renderer-aware storyboard scene."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]*$")
    narration: str = Field(min_length=1, max_length=5_000)
    duration_in_frames: int = Field(ge=30, le=MAX_DURATION_FRAMES)
    visual_system: AnimationSystem
    visual_description: str = Field(min_length=1, max_length=1_000)
    character_action: CharacterAction | None = None
    character_expression: CharacterExpression | None = None
    blender_asset_pattern: str | None = Field(default=None, max_length=240)

    @model_validator(mode="after")
    def validate_system_fields(self) -> "ScenePlan":
        if self.visual_system == "character":
            if self.character_action is None:
                raise ValueError("Character scenes require character_action.")
        elif self.character_action is not None or self.character_expression is not None:
            raise ValueError("Character action and expression are only valid for character scenes.")

        if self.visual_system == "blender-sequence":
            pattern = self.blender_asset_pattern or ""
            if (
                pattern.count("{frame}") != 1
                or pattern.startswith("/")
                or "\\" in pattern
                or ".." in pattern.split("/")
            ):
                raise ValueError(
                    "Blender scenes require a safe relative asset pattern with one {frame} token."
                )
        elif self.blender_asset_pattern is not None:
            raise ValueError("blender_asset_pattern is only valid for blender-sequence scenes.")
        return self


class ProductionPlan(BaseModel):
    """Complete storyboard returned by a planning provider."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=160)
    profile: RenderProfile
    target_duration_frames: int = Field(ge=30, le=MAX_DURATION_FRAMES)
    scenes: list[ScenePlan] = Field(min_length=1, max_length=MAX_SCENES)

    @model_validator(mode="after")
    def validate_scene_timeline(self) -> "ProductionPlan":
        scene_ids = [scene.id for scene in self.scenes]
        if len(scene_ids) != len(set(scene_ids)):
            raise ValueError("Scene IDs must be unique.")
        actual_frames = sum(scene.duration_in_frames for scene in self.scenes)
        if actual_frames != self.target_duration_frames:
            raise ValueError(
                "Scene durations must sum exactly to target_duration_frames "
                f"({actual_frames} != {self.target_duration_frames})."
            )
        return self


class PlanningProvider(Protocol):
    """Provider contract; implementations return untrusted structured data."""

    def create_plan(
        self,
        *,
        title: str,
        script: str,
        profile: RenderProfile,
        target_duration_seconds: int,
    ) -> dict[str, object]:
        """Return a candidate storyboard dictionary."""


def _split_script(script: str) -> list[str]:
    parts = [part.strip() for part in re.split(r"(?<=[.!?])\s+", script.strip()) if part.strip()]
    return parts or [script.strip()]


def _normalize_script(script: str) -> str:
    return " ".join(script.split())


_MOTION_WORDS = frozenset({
    "walk", "walking", "walked", "run", "running", "ran", "journey", "move",
    "moving", "moved", "path", "step", "steps", "leave", "leaving", "go",
    "going", "went", "follow", "following",
})
_RUN_WORDS = frozenset({
    "run", "running", "ran", "chase", "chasing", "escape", "flee", "rush",
    "hurried", "hurry",
})
_WAVE_WORDS = frozenset({
    "hello", "welcome", "greet", "greeting", "wave", "goodbye", "together",
    "friend", "friends", "share", "sharing", "celebrate", "joy", "happy",
})
_POINT_WORDS = frozenset({
    "look", "looking", "see", "seeing", "notice", "watch", "observe", "here",
    "focus", "attention", "this", "these", "that",
})
_THINK_WORDS = frozenset({
    "think", "thinking", "thought", "thoughts", "mind", "wonder", "wondering",
    "remember", "remembering", "memory", "memories", "feel", "feeling",
    "feelings", "why", "how", "overthink", "overthinking", "worry",
    "worrying", "afraid", "fear", "dream", "dreams", "imagine",
})
_SURPRISE_WORDS = frozenset({
    "suddenly", "shock", "shocked", "realize", "realized", "realizing",
    "discover", "discovered", "unexpected", "surprise", "surprised", "reveal",
})


def _select_visual(
    sentence: str,
    index: int,
) -> tuple[AnimationSystem, CharacterAction | None, CharacterExpression | None, str]:
    """Deterministically choose a visual system for one sentence.

    The opening scene always uses the ink line-art walker as the channel
    signature. Later scenes are chosen by keyword families; the mapping is a
    pure function of the sentence text so the same script always produces the
    same storyboard.
    """
    words = set(re.findall(r"[a-z']+", sentence.lower()))

    if index == 0:
        description = "Ink figure walks in to open the story."
        return "line-art", None, None, description

    if words & _SURPRISE_WORDS:
        description = "Ink figure reacts with surprise."
        return "character", "idle", "surprised", description
    if words & _RUN_WORDS:
        description = "Ink figure runs to show urgency."
        return "character", "run", "neutral", description
    if words & _MOTION_WORDS:
        description = "Ink figure walks to show motion."
        return "character", "walk", "neutral", description
    if words & _WAVE_WORDS:
        description = "Ink figure waves in greeting."
        return "character", "wave", "happy", description
    if words & _POINT_WORDS:
        description = "Ink figure points out the key detail."
        return "character", "point", "neutral", description
    if words & _THINK_WORDS:
        description = "Ink figure pauses in thought."
        return "character", "think", "neutral", description

    description = "Kinetic typography presents the key idea."
    return "text", None, None, description


class RuleBasedPlanningProvider:
    """Deterministic provider that selects ink animation or kinetic typography per sentence."""

    def create_plan(
        self,
        *,
        title: str,
        script: str,
        profile: RenderProfile,
        target_duration_seconds: int,
    ) -> dict[str, object]:
        sentences = _split_script(script)
        if len(sentences) > MAX_SCENES:
            sentences = sentences[: MAX_SCENES - 1] + [
                " ".join(sentences[MAX_SCENES - 1 :])
            ]

        target_frames = target_duration_seconds * FPS
        minimum_frames = len(sentences) * 30
        if target_frames < minimum_frames:
            raise ValueError(
                f"Target duration is too short for {len(sentences)} scenes; "
                f"minimum is {minimum_frames // FPS} seconds."
            )
        if target_frames > MAX_DURATION_FRAMES:
            raise ValueError("Target duration exceeds the 60-minute planning limit.")

        weights = [max(1, len(sentence.split())) for sentence in sentences]
        total_weight = sum(weights)
        remaining = target_frames - minimum_frames
        durations = [30 + (remaining * weight // total_weight) for weight in weights]
        durations[-1] += target_frames - sum(durations)

        return {
            "title": title,
            "profile": profile,
            "target_duration_frames": target_frames,
            "scenes": [
                {
                    **(
                        {"character_action": action, "character_expression": expression}
                        if system == "character"
                        else {}
                    ),
                    "id": f"scene-{index:02d}",
                    "narration": sentence,
                    "duration_in_frames": durations[index - 1],
                    "visual_system": system,
                    "visual_description": description,
                }
                for index, sentence in enumerate(sentences, start=1)
                for system, action, expression, description in [_select_visual(sentence, index - 1)]
            ],
        }


class ProductionPlanner:
    """Validates provider output and verifies complete, ordered script coverage."""

    def __init__(self, provider: PlanningProvider | None = None) -> None:
        self.provider = provider or RuleBasedPlanningProvider()

    def create_plan(
        self,
        *,
        title: str,
        script: str,
        profile: RenderProfile = "portrait",
        target_duration_seconds: int = 18,
    ) -> ProductionPlan:
        if not script.strip():
            raise ValueError("Script must not be blank.")
        if not 1 <= target_duration_seconds <= MAX_DURATION_FRAMES // FPS:
            raise ValueError("Target duration must be between 1 and 3600 seconds.")

        candidate = self.provider.create_plan(
            title=title,
            script=script,
            profile=profile,
            target_duration_seconds=target_duration_seconds,
        )
        plan = ProductionPlan.model_validate(candidate)
        planned_script = _normalize_script(" ".join(scene.narration for scene in plan.scenes))
        source_script = _normalize_script(script)
        if planned_script != source_script:
            raise ValueError("Storyboard narration must preserve the full script in order.")
        if plan.title != title or plan.profile != profile:
            raise ValueError("Provider output must preserve the requested title and profile.")
        expected_frames = target_duration_seconds * FPS
        if plan.target_duration_frames != expected_frames:
            raise ValueError("Provider output must preserve the requested target duration.")
        return plan
