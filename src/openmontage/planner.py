"""Validated production planning contracts and a deterministic baseline provider."""

import re
import zlib
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field, model_validator

from openmontage.contracts import RenderProfile

AnimationSystem = Literal["text", "line-art", "character", "lottie", "peep", "blender-sequence"]
CharacterAction = Literal["idle", "walk", "run", "wave", "point", "think", "talk"]
CharacterExpression = Literal["neutral", "happy", "surprised"]
EnvironmentSetting = Literal["room", "city", "nature", "sky", "space"]
EnvironmentTime = Literal["day", "dusk", "night"]
PeepPose = Literal["bust", "standing"]

MAX_SCENES = 12
FPS = 30
MAX_DURATION_FRAMES = 108_000

PEEP_CHARACTERS = frozenset({
    "peep-3", "peep-23", "peep-41", "peep-58", "peep-70",
    "peep-standing-1", "peep-standing-8", "peep-standing-15", "peep-standing-22",
})
_PEEP_BUSTS = ("peep-3", "peep-23", "peep-41", "peep-58", "peep-70")
_PEEP_STANDING = ("peep-standing-1", "peep-standing-8", "peep-standing-15", "peep-standing-22")

LOTTIE_ICONS = frozenset({
    "activity", "alertTriangle", "arrowRight", "bookOpen", "bookmark", "camera",
    "clock", "cloud", "dollarSign", "download2", "globe", "heart2", "infinity",
    "loading", "lock", "mapPin", "messageCircle", "microphone2", "moon", "music",
    "notification", "playPause", "searchToX", "settings2", "star", "sun", "target",
    "trendingDown", "trendingUp", "trash2", "umbrella", "user", "visibility",
    "volume", "wind", "zap",
})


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
    lottie_icon: str | None = Field(default=None, max_length=40)
    peep_character: str | None = Field(default=None, max_length=40)
    peep_pose: PeepPose | None = None
    environment_setting: EnvironmentSetting | None = None
    environment_time: EnvironmentTime | None = None
    blender_asset_pattern: str | None = Field(default=None, max_length=240)

    @model_validator(mode="after")
    def validate_system_fields(self) -> "ScenePlan":
        if self.visual_system == "character":
            if self.character_action is None:
                raise ValueError("Character scenes require character_action.")
        elif self.character_action is not None or self.character_expression is not None:
            raise ValueError("Character action and expression are only valid for character scenes.")

        if self.visual_system == "lottie":
            if self.lottie_icon is None:
                raise ValueError("Lottie scenes require lottie_icon.")
            if self.lottie_icon not in LOTTIE_ICONS:
                raise ValueError(f"Unknown lottie icon: {self.lottie_icon!r}.")
        elif self.lottie_icon is not None:
            raise ValueError("lottie_icon is only valid for lottie scenes.")

        if self.visual_system == "peep":
            if self.peep_character is None or self.peep_pose is None:
                raise ValueError("Peep scenes require peep_character and peep_pose.")
            if self.peep_character not in PEEP_CHARACTERS:
                raise ValueError(f"Unknown peep character: {self.peep_character!r}.")
        elif self.peep_character is not None or self.peep_pose is not None:
            raise ValueError("peep_character and peep_pose are only valid for peep scenes.")

        if (self.environment_setting is None) != (self.environment_time is None):
            raise ValueError("Environment setting and time must be provided together.")

        if self.visual_system == "blender-sequence":
            if self.environment_setting is not None:
                raise ValueError("Environment selection is not valid for blender-sequence scenes.")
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
_TALK_WORDS = frozenset({
    "talk", "talks", "talking", "told", "tell", "telling", "says", "saying",
    "spoke", "speaks", "speaking", "explains", "explaining", "explained",
    "introduce", "introduces", "announces", "admits", "whispered",
})
_SURPRISE_WORDS = frozenset({
    "suddenly", "shock", "shocked", "realize", "realized", "realizing",
    "discover", "discovered", "unexpected", "surprise", "surprised", "reveal",
})
_SPACE_WORDS = frozenset({
    "space", "planet", "planets", "star", "stars", "galaxy", "moon", "cosmos",
    "universe", "rocket", "orbit", "asteroid", "comet",
})
_SKY_WORDS = frozenset({
    "sky", "cloud", "clouds", "bird", "birds", "fly", "flying", "flew",
    "wind", "horizon", "above", "float", "floating",
})
_CITY_WORDS = frozenset({
    "city", "street", "streets", "traffic", "building", "buildings",
    "sidewalk", "crowd", "urban", "apartment", "neon", "taxi", "road",
    "downtown", "skyline",
})
_NATURE_WORDS = frozenset({
    "forest", "jungle", "tree", "trees", "field", "river", "mountain",
    "mountains", "garden", "park", "leaf", "leaves", "grass", "rain",
    "storm", "ocean", "sea",
})
_ROOM_WORDS = frozenset({
    "room", "home", "house", "indoors", "kitchen", "bedroom", "desk",
    "window", "door", "table", "lamp", "quiet",
})
_NIGHT_WORDS = frozenset({
    "night", "midnight", "dark", "darkness", "evening", "shadow",
    "shadows", "silent", "silence", "still", "alone",
})
_DAY_WORDS = frozenset({
    "morning", "dawn", "sunrise", "day", "noon", "bright", "sunlight",
    "sunshine",
})

_PEEP_BODY_WORDS = frozenset({
    "stands", "standing", "stood", "outside", "street", "streets", "sidewalk",
    "walks", "walking", "door", "doors", "window", "windows", "reaches",
    "opens", "open", "closes", "closed", "city", "crowd", "people", "someone",
    "somebody",
})
_PEEP_FACE_WORDS = frozenset({
    "she", "her", "hers", "he", "him", "his", "man", "woman", "girl", "boy",
    "person", "maya", "sits", "sit", "sitting", "sat", "desk", "notebook",
    "grandmother", "narrator", "writer", "thinks", "replays", "whispers",
    "smiles", "smiled", "sighs", "sighed",
})


def _select_peep(sentence: str) -> tuple[str, PeepPose]:
    """Deterministically pick a hand-drawn character and pose for a sentence."""
    words = set(re.findall(r"[a-z']+", sentence.lower()))
    pose: PeepPose = "standing" if words & _PEEP_BODY_WORDS else "bust"
    catalog = _PEEP_STANDING if pose == "standing" else _PEEP_BUSTS
    character = catalog[zlib.crc32(sentence.encode("utf-8")) % len(catalog)]
    return character, pose


_LOTTIE_KEYWORDS: list[tuple[frozenset[str], str]] = [
    (frozenset({
        "time", "clock", "hour", "hours", "minute", "minutes", "wait",
        "waiting", "patience", "deadline", "schedule", "late",
    }), "clock"),
    (frozenset({
        "grow", "grows", "growing", "growth", "increase", "increases",
        "rise", "rises", "rising", "improve", "improves", "improving",
        "better", "success", "succeed", "win", "wins", "progress",
    }), "trendingUp"),
    (frozenset({
        "fall", "falls", "falling", "decline", "declines", "decrease",
        "worse", "worsens", "down", "lose", "loses", "losing", "drop",
        "drops", "fail", "fails", "failure",
    }), "trendingDown"),
    (frozenset({
        "money", "cost", "costs", "price", "prices", "pay", "paying",
        "buy", "buying", "dollar", "dollars", "cash", "spend", "spending",
    }), "dollarSign"),
    (frozenset({
        "love", "loved", "loving", "heart", "hearts", "care", "caring",
        "kind", "kindness", "compassion",
    }), "heart2"),
    (frozenset({
        "idea", "ideas", "spark", "sparks", "energy", "power", "lightning",
        "electric", "insight", "inspiration", "eureka",
    }), "zap"),
    (frozenset({
        "warning", "warn", "risk", "risks", "risky", "danger", "dangerous",
        "careful", "mistake", "mistakes", "wrong", "problem", "problems",
        "trouble", "crisis",
    }), "alertTriangle"),
    (frozenset({
        "secret", "secrets", "hidden", "lock", "locked", "private",
        "password", "protect", "protected", "safety", "safe", "secure",
    }), "lock"),
    (frozenset({
        "message", "messages", "talk", "talking", "speak", "speaks",
        "speaking", "say", "says", "said", "words", "tell", "telling",
        "conversation", "voice",
    }), "messageCircle"),
    (frozenset({
        "music", "song", "songs", "melody", "rhythm", "sound", "sounds",
        "harmony", "tune",
    }), "music"),
    (frozenset({
        "goal", "goals", "target", "targets", "aim", "aims", "achieve",
        "achievement", "achieving", "ambition", "ambitious", "purpose",
        "mission",
    }), "target"),
    (frozenset({
        "map", "direction", "directions", "navigate", "location", "place",
        "places", "destination", "journey's", "arrive", "arrives",
    }), "mapPin"),
    (frozenset({
        "world", "global", "earth", "everyone", "people", "society",
        "culture", "humanity", "population",
    }), "globe"),
    (frozenset({
        "book", "books", "learn", "learning", "learned", "read", "reading",
        "knowledge", "study", "studying", "wisdom", "lesson", "lessons",
    }), "bookOpen"),
    (frozenset({
        "loop", "loops", "endless", "infinite", "forever", "cycle",
        "cycles", "repeat", "repeating", "constant", "relentless",
    }), "infinity"),
    (frozenset({
        "delete", "deleting", "trash", "discard", "remove", "removing",
        "clutter", "letting", "declutter",
    }), "trash2"),
    (frozenset({
        "search", "searching", "searched", "find", "finding", "seek",
        "seeking", "explore", "exploring", "discover", "discovering",
        "answer", "answers", "question", "questions", "curious", "curiosity",
    }), "searchToX"),
    (frozenset({
        "rain", "rains", "raining", "rainy", "storm", "storms", "stormy",
        "downpour", "drizzle",
    }), "umbrella"),
    (frozenset({
        "cloud", "clouds", "cloudy", "weather", "overcast",
    }), "cloud"),
    (frozenset({
        "wind", "winds", "breeze", "breezy", "gust", "gusty", "air",
    }), "wind"),
    (frozenset({
        "sun", "sunny", "sunlight", "sunshine", "shine", "shining",
        "bright", "glow", "glowing", "warmth",
    }), "sun"),
    (frozenset({
        "moon", "moonlight", "lunar", "tide", "tides",
    }), "moon"),
    (frozenset({
        "star", "stars", "galaxy", "constellation",
    }), "star"),
    (frozenset({
        "camera", "film", "filming", "record", "recording", "video",
        "videos", "watching", "screen", "screens", "scroll", "scrolling",
    }), "camera"),
    (frozenset({
        "alert", "alerts", "notify", "notification", "notifications",
        "reminder", "reminders", "buzz", "ping", "distracted",
        "distraction", "distractions", "interruption", "interruptions",
    }), "notification"),
    (frozenset({
        "habit", "habits", "routine", "routines", "daily", "pattern",
        "patterns", "system", "systems", "process", "processes",
    }), "activity"),
    (frozenset({
        "calm", "peace", "peaceful", "quiet", "silence", "still", "breathe",
        "breathing", "relax", "rest", "pause", "slow", "slowing",
    }), "wind"),
]

_DEFAULT_TIME_BY_SETTING: dict[str, EnvironmentTime] = {
    "city": "night",
    "nature": "day",
    "sky": "day",
    "space": "night",
    "room": "day",
}


def _select_environment(
    sentence: str,
    setting_hint: str | None = None,
) -> tuple[EnvironmentSetting, EnvironmentTime]:
    """Deterministically choose an environment setting and time of day.

    Sentence keywords take precedence; the production title is only a hint
    for sentences that name no environment of their own.
    """
    words = set(re.findall(r"[a-z']+", sentence.lower()))
    hint_words = set(re.findall(r"[a-z']+", setting_hint.lower())) if setting_hint else set()

    def pick_setting(source: set[str]) -> EnvironmentSetting | None:
        if source & _SPACE_WORDS:
            return "space"
        if source & _CITY_WORDS:
            return "city"
        if source & _NATURE_WORDS:
            return "nature"
        if source & _SKY_WORDS:
            return "sky"
        if source & _ROOM_WORDS:
            return "room"
        return None

    setting: EnvironmentSetting | None = pick_setting(words)
    if setting is None:
        setting = pick_setting(hint_words)
    if setting is None:
        setting = "room"

    searchable = words | hint_words
    if searchable & _NIGHT_WORDS:
        time: EnvironmentTime = "night"
    elif searchable & _DAY_WORDS:
        time = "day"
    else:
        time = _DEFAULT_TIME_BY_SETTING[setting]
    return setting, time


def _select_visual(
    sentence: str,
    index: int,
    setting_hint: str | None = None,
) -> tuple[
    AnimationSystem,
    CharacterAction | None,
    CharacterExpression | None,
    str,
    EnvironmentSetting,
    EnvironmentTime,
    str | None,
    str | None,
    PeepPose | None,
]:
    """Deterministically choose a visual system and environment for one sentence.

    The opening scene always uses the ink line-art walker as the channel
    signature. Later scenes are chosen by keyword families; the mapping is a
    pure function of the sentence text so the same script always produces the
    same storyboard. Character actions take precedence, then Lottie
    motion-graphic icons, then kinetic typography.
    """
    words = set(re.findall(r"[a-z']+", sentence.lower()))
    setting, time_of_day = _select_environment(sentence, setting_hint)

    if index == 0:
        description = "Ink figure walks in to open the story."
        return "line-art", None, None, description, setting, time_of_day, None, None, None

    if words & _TALK_WORDS:
        description = "Ink character talks to the audience."
        return "character", "talk", "neutral", description, setting, time_of_day, None, None, None
    if words & _SURPRISE_WORDS:
        description = "Ink figure reacts with surprise."
        return "character", "idle", "surprised", description, setting, time_of_day, None, None, None
    if words & _RUN_WORDS:
        description = "Ink figure runs to show urgency."
        return "character", "run", "neutral", description, setting, time_of_day, None, None, None
    if words & _MOTION_WORDS:
        description = "Ink figure walks to show motion."
        return "character", "walk", "neutral", description, setting, time_of_day, None, None, None
    if words & _WAVE_WORDS:
        description = "Ink figure waves in greeting."
        return "character", "wave", "happy", description, setting, time_of_day, None, None, None
    if words & _POINT_WORDS:
        description = "Ink figure points out the key detail."
        return "character", "point", "neutral", description, setting, time_of_day, None, None, None
    if words & _THINK_WORDS:
        description = "Ink figure pauses in thought."
        return "character", "think", "neutral", description, setting, time_of_day, None, None, None

    if words & _PEEP_BODY_WORDS or words & _PEEP_FACE_WORDS:
        peep_character, peep_pose = _select_peep(sentence)
        description = f"Hand-drawn character ({peep_character}) acts out the moment."
        return (
            "peep", None, None, description, setting, time_of_day,
            None, peep_character, peep_pose,
        )

    for icon_words, icon in _LOTTIE_KEYWORDS:
        if words & icon_words:
            description = f"Motion-graphic icon ({icon}) punctuates the idea."
            return "lottie", None, None, description, setting, time_of_day, icon, None, None

    description = "Kinetic typography presents the key idea."
    return "text", None, None, description, setting, time_of_day, None, None, None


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
                    **({"lottie_icon": icon} if system == "lottie" else {}),
                    **(
                        {"peep_character": peep_character, "peep_pose": peep_pose}
                        if system == "peep"
                        else {}
                    ),
                    "environment_setting": environment_setting,
                    "environment_time": environment_time,
                    "id": f"scene-{index:02d}",
                    "narration": sentence,
                    "duration_in_frames": durations[index - 1],
                    "visual_system": system,
                    "visual_description": description,
                }
                for index, sentence in enumerate(sentences, start=1)
                for system, action, expression, description,
                environment_setting, environment_time, icon, peep_character, peep_pose
                in [_select_visual(sentence, index - 1, title)]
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
