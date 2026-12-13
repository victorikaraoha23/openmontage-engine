"""Tests for validated AI production planning and storyboard generation."""

import pytest
from pydantic import ValidationError

from openmontage.planner import (
    ProductionPlan,
    ProductionPlanner,
    RuleBasedPlanningProvider,
    ScenePlan,
)


def test_rule_based_planner_creates_complete_timed_storyboard() -> None:
    script = "First idea. Second idea has more words."
    plan = ProductionPlanner().create_plan(
        title="Test video",
        script=script,
        target_duration_seconds=10,
    )

    assert plan.title == "Test video"
    assert plan.profile == "portrait"
    assert len(plan.scenes) == 2
    assert sum(scene.duration_in_frames for scene in plan.scenes) == 300
    assert " ".join(scene.narration for scene in plan.scenes) == script
    assert plan.scenes[0].visual_system == "character"
    assert plan.scenes[0].character_action == "walk"
    assert plan.scenes[1].visual_system == "lottie"
    assert plan.scenes[1].lottie_icon == "zap"


def test_rule_based_planner_selects_visual_systems_deterministically() -> None:
    script = (
        "A quiet mind at rest. "
        "Why does the memory keep replaying? "
        "Suddenly everything changes. "
        "You have to run from the noise. "
        "Welcome, friends, to a new way of thinking."
    )
    planner = ProductionPlanner()
    plan = planner.create_plan(
        title="Visual selection",
        script=script,
        target_duration_seconds=25,
    )
    again = planner.create_plan(
        title="Visual selection",
        script=script,
        target_duration_seconds=25,
    )

    assert [scene.visual_system for scene in plan.scenes] == [
        "character",
        "character",
        "character",
        "character",
        "character",
    ]
    assert [scene.character_action for scene in plan.scenes[1:]] == [
        "think",
        "idle",
        "run",
        "wave",
    ]
    assert [scene.character_expression for scene in plan.scenes[1:]] == [
        "neutral",
        "surprised",
        "neutral",
        "happy",
    ]
    assert plan == again


def test_planner_caps_scene_count_without_losing_script() -> None:
    script = " ".join(f"Sentence {index}." for index in range(15))
    plan = ProductionPlanner().create_plan(
        title="Many scenes",
        script=script,
        target_duration_seconds=30,
    )

    assert len(plan.scenes) == 12
    assert " ".join(scene.narration for scene in plan.scenes) == script


def test_duplicate_scene_ids_are_rejected() -> None:
    scene = {
        "id": "same",
        "narration": "A sentence.",
        "duration_in_frames": 150,
        "visual_system": "text",
        "visual_description": "Show the sentence.",
    }
    with pytest.raises(ValidationError, match="unique"):
        ProductionPlan(
            title="Duplicate",
            profile="portrait",
            target_duration_frames=300,
            scenes=[scene, scene],
        )


def test_unsupported_animation_system_is_rejected() -> None:
    with pytest.raises(ValidationError):
        ScenePlan(
            id="scene-1",
            narration="A sentence.",
            duration_in_frames=90,
            visual_system="arbitrary-code",  # type: ignore[arg-type]
            visual_description="Do something.",
        )


def test_character_scene_requires_supported_action() -> None:
    with pytest.raises(ValidationError, match="character_action"):
        ScenePlan(
            id="scene-1",
            narration="A sentence.",
            duration_in_frames=90,
            visual_system="character",
            visual_description="A character gestures.",
        )


def test_blender_asset_pattern_must_be_safe() -> None:
    with pytest.raises(ValidationError, match="safe relative"):
        ScenePlan(
            id="scene-1",
            narration="A sentence.",
            duration_in_frames=90,
            visual_system="blender-sequence",
            visual_description="A 3D sequence.",
            blender_asset_pattern="../frames/{frame}.png",
        )


def test_provider_cannot_omit_or_reorder_script_content() -> None:
    class InvalidProvider:
        def create_plan(self, **kwargs: object) -> dict[str, object]:
            return {
                "title": kwargs["title"],
                "profile": kwargs["profile"],
                "target_duration_frames": 300,
                "scenes": [
                    {
                        "id": "scene-1",
                        "narration": "Only the second sentence.",
                        "duration_in_frames": 300,
                        "visual_system": "text",
                        "visual_description": "Show the second sentence.",
                    }
                ],
            }

    with pytest.raises(ValueError, match="full script"):
        ProductionPlanner(InvalidProvider()).create_plan(
            title="Coverage",
            script="First sentence. Only the second sentence.",
            target_duration_seconds=10,
        )


def test_target_duration_too_short_is_rejected() -> None:
    with pytest.raises(ValueError, match="too short"):
        ProductionPlanner(RuleBasedPlanningProvider()).create_plan(
            title="Short",
            script="One. Two. Three.",
            target_duration_seconds=2,
        )


def test_provider_must_preserve_requested_duration() -> None:
    class WrongDurationProvider:
        def create_plan(self, **kwargs: object) -> dict[str, object]:
            return {
                "title": kwargs["title"],
                "profile": kwargs["profile"],
                "target_duration_frames": 90,
                "scenes": [
                    {
                        "id": "scene-1",
                        "narration": kwargs["script"],
                        "duration_in_frames": 90,
                        "visual_system": "text",
                        "visual_description": "Show the script.",
                    }
                ],
            }

    with pytest.raises(ValueError, match="target duration"):
        ProductionPlanner(WrongDurationProvider()).create_plan(
            title="Duration",
            script="One sentence.",
            target_duration_seconds=10,
        )


def test_rule_based_planner_selects_environments_from_script() -> None:
    script = (
        "The city sleeps under neon light. "
        "Deep in the forest the rain falls soft. "
        "Her mind flies above the clouds. "
        "Past the stars, the silence of space. "
        "Home is a quiet room again."
    )
    plan = ProductionPlanner().create_plan(
        title="City Nights",
        script=script,
        target_duration_seconds=25,
    )

    settings = [scene.environment_setting for scene in plan.scenes]
    times = [scene.environment_time for scene in plan.scenes]
    assert settings == ["city", "nature", "sky", "space", "room"]
    assert times[0] == "night"
    assert times[3] == "night"
    assert all(scene.environment_time is not None for scene in plan.scenes)


def test_scene_plan_rejects_partial_environment() -> None:
    with pytest.raises(ValidationError, match="together"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="text",
            visual_description="Show it.",
            environment_setting="city",
        )


def test_rule_based_planner_selects_lottie_icons_from_keywords() -> None:
    script = (
        "The story begins tonight. "
        "Every idea starts with a spark of energy. "
        "Money drives every spending decision. "
        "One warning can save you from danger. "
        "The secret stays hidden behind a lock. "
        "Growth comes when you keep learning."
    )
    plan = ProductionPlanner().create_plan(
        title="Icon test",
        script=script,
        target_duration_seconds=30,
    )

    icons = [scene.lottie_icon for scene in plan.scenes]
    assert icons[0] is None
    assert icons[1] == "zap"
    assert icons[2] == "dollarSign"
    assert icons[3] == "alertTriangle"
    assert icons[4] == "lock"
    assert [scene.visual_system for scene in plan.scenes[1:]] == [
        "lottie", "lottie", "lottie", "lottie", "lottie",
    ]
    assert plan.scenes[1].visual_description.startswith("Motion-graphic icon")


def test_lottie_scene_requires_known_icon() -> None:
    with pytest.raises(ValidationError, match="require lottie_icon"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="lottie",
            visual_description="Show an icon.",
        )
    with pytest.raises(ValidationError, match="Unknown lottie icon"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="lottie",
            visual_description="Show an icon.",
            lottie_icon="not-an-icon",
        )
    with pytest.raises(ValidationError, match="only valid for lottie"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="text",
            visual_description="Show it.",
            lottie_icon="clock",
        )


def test_rule_based_planner_keeps_one_character_style() -> None:
    script = (
        "She replays the whole day in her head. "
        "Every morning he walks the same road. "
        "He waves at someone across the street. "
        "Then he runs the rest of the way home."
    )
    plan = ProductionPlanner().create_plan(
        title="One style",
        script=script,
        target_duration_seconds=25,
    )

    character_scenes = [s for s in plan.scenes if s.visual_system == "character"]
    assert len(character_scenes) >= 3
    assert all(s.character_action is not None for s in character_scenes)
    assert all(s.peep_character is None for s in plan.scenes)


def test_peep_scene_requires_registered_character_and_pose() -> None:
    with pytest.raises(ValidationError, match="require peep_character"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="peep",
            visual_description="Show a character.",
        )
    with pytest.raises(ValidationError, match="Unknown peep character"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="peep",
            visual_description="Show a character.",
            peep_character="peep-999",
            peep_pose="bust",
        )
    with pytest.raises(ValidationError, match="only valid for peep"):
        ScenePlan(
            id="scene-01",
            narration="A sentence.",
            duration_in_frames=60,
            visual_system="text",
            visual_description="Show it.",
            peep_character="peep-3",
            peep_pose="bust",
        )
