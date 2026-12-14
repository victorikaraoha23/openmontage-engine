import type {LottieIconId} from "./lottie/icons";
import {isLottieIconId} from "./lottie/icons";
import type {PeepCharacterId} from "./peeps/PeepScene";
import {isPeepCharacter, isPeepPose} from "./peeps/PeepScene";

export type RenderProfile = "portrait" | "landscape" | "square";
export type GaitKind = "walk" | "shuffle" | "run";
export type AudioKind = "narration" | "music" | "sfx";
export type CharacterAction = "idle" | "walk" | "run" | "wave" | "point" | "think" | "talk";
export type CharacterExpression = "neutral" | "happy" | "surprised";
export type CharacterId = "line-figure";
export type EnvironmentSetting = "room" | "city" | "nature" | "sky" | "space";
export type EnvironmentTime = "day" | "dusk" | "night";

export type EnvironmentSpec = {
  setting: EnvironmentSetting;
  time: EnvironmentTime;
};

export type TitleSceneSpec = {
  id: string;
  type: "title";
  durationInFrames: number;
  title: string;
  subtitle?: string;
};

export type TextSceneSpec = {
  id: string;
  type: "text";
  durationInFrames: number;
  text: string;
  environment?: EnvironmentSpec;
};

export type LineArtSceneSpec = {
  id: string;
  type: "line-art";
  durationInFrames: number;
  title?: string;
  gait?: GaitKind;
  accent?: string;
  environment?: EnvironmentSpec;
};

export type CharacterSceneSpec = {
  id: string;
  type: "character";
  durationInFrames: number;
  character: CharacterId;
  action: CharacterAction;
  expression?: CharacterExpression;
  title?: string;
  accent?: string;
  environment?: EnvironmentSpec;
  speech?: SpeechCue[];
};

export type SpeechCue = {
  text: string;
  startFrame: number;
  durationInFrames: number;
};

export type LottieSceneSpec = {
  id: string;
  type: "lottie";
  durationInFrames: number;
  icon: LottieIconId;
  title?: string;
  environment?: EnvironmentSpec;
};

export type PeepSceneSpec = {
  id: string;
  type: "peep";
  durationInFrames: number;
  character: PeepCharacterId;
  pose: "bust" | "standing";
  title?: string;
  environment?: EnvironmentSpec;
};

export type CaptionCue = {
  text: string;
  startFrame: number;
  durationInFrames: number;
};

export type AudioTrackSpec = {
  kind: AudioKind;
  src: string;
  startFrame: number;
  durationInFrames: number;
  volume: number;
  loop: boolean;
  fadeInFrames: number;
  fadeOutFrames: number;
};

export type BlenderSequenceSceneSpec = {
  id: string;
  type: "blender-sequence";
  durationInFrames: number;
  /** Remotion public asset pattern containing the literal token {frame}. */
  srcPattern: string;
  frameStart: number;
  frameCount: number;
  sourceFps: number;
};

export type SceneSpec =
  | TitleSceneSpec
  | TextSceneSpec
  | LineArtSceneSpec
  | CharacterSceneSpec
  | LottieSceneSpec
  | PeepSceneSpec
  | BlenderSequenceSceneSpec;

export type VideoProps = {
  title?: string;
  scenes: SceneSpec[];
  profile: RenderProfile;
  audioTracks?: AudioTrackSpec[];
  captions?: CaptionCue[];
  chrome?: boolean;
};

export const getTotalDurationInFrames = (scenes: SceneSpec[]): number => {
  if (scenes.length === 0) throw new Error("A video must contain at least one scene.");

  const ids = new Set<string>();
  let total = 0;

  for (const scene of scenes) {
    if (!scene.id.trim() || ids.has(scene.id)) {
      throw new Error(`Scene IDs must be non-empty and unique: "${scene.id}".`);
    }
    if (!Number.isInteger(scene.durationInFrames) || scene.durationInFrames < 1) {
      throw new Error(`Scene "${scene.id}" must have a positive integer durationInFrames.`);
    }
    if (scene.type === "title" && !scene.title.trim()) {
      throw new Error(`Title scene "${scene.id}" must have a title.`);
    }
    if (scene.type === "text" && !scene.text.trim()) {
      throw new Error(`Text scene "${scene.id}" must have text.`);
    }
    if (scene.type === "line-art") {
      if (scene.title !== undefined && !scene.title.trim()) {
        throw new Error(`Line-art scene "${scene.id}" title must not be blank.`);
      }
      if (scene.gait !== undefined && !["walk", "shuffle", "run"].includes(scene.gait)) {
        throw new Error(`Line-art scene "${scene.id}" has an unsupported gait.`);
      }
      if (scene.accent !== undefined && !scene.accent.trim()) {
        throw new Error(`Line-art scene "${scene.id}" accent must not be blank.`);
      }
    }
    if (scene.type === "blender-sequence") {
      if (
        !scene.srcPattern.includes("{frame}") ||
        scene.srcPattern.split("{frame}").length !== 2
      ) {
        throw new Error("Blender sequence srcPattern must contain exactly one {frame} token.");
      }
      if (
        scene.srcPattern.startsWith("/") ||
        scene.srcPattern.includes("\\") ||
        scene.srcPattern.split("/").includes("..")
      ) {
        throw new Error("Blender sequence srcPattern must stay inside the Remotion public directory.");
      }
      if (!Number.isInteger(scene.frameStart) || scene.frameStart < 1) {
        throw new Error("Blender sequence frameStart must be positive.");
      }
      if (!Number.isInteger(scene.frameCount) || scene.frameCount < 1) {
        throw new Error("Blender sequence frameCount must be positive.");
      }
      if (!Number.isInteger(scene.sourceFps) || scene.sourceFps < 1 || scene.sourceFps > 120) {
        throw new Error("Blender sequence sourceFps must be between 1 and 120.");
      }
    }
    if (scene.type === "lottie") {
      if (!isLottieIconId(scene.icon)) {
        throw new Error(`Lottie scene "${scene.id}" uses an unsupported icon "${scene.icon}".`);
      }
      if (scene.title !== undefined && !scene.title.trim()) {
        throw new Error(`Lottie scene "${scene.id}" title must not be blank.`);
      }
    }
    if (scene.type === "peep") {
      if (!isPeepCharacter(scene.character)) {
        throw new Error(`Peep scene "${scene.id}" uses an unsupported character "${scene.character}".`);
      }
      if (!isPeepPose(scene.pose)) {
        throw new Error(`Peep scene "${scene.id}" has an unsupported pose "${scene.pose}".`);
      }
      if (scene.title !== undefined && !scene.title.trim()) {
        throw new Error(`Peep scene "${scene.id}" title must not be blank.`);
      }
    }
    if (scene.type === "character") {
      if ((scene.character as string) !== "line-figure") {
        throw new Error(`Character scene "${scene.id}" uses an unsupported character.`);
      }
      if (!["idle", "walk", "run", "wave", "point", "think", "talk"].includes(scene.action)) {
        throw new Error(`Character scene "${scene.id}" uses an unsupported action.`);
      }
      if (scene.expression !== undefined && !["neutral", "happy", "surprised"].includes(scene.expression)) {
        throw new Error(`Character scene "${scene.id}" uses an unsupported expression.`);
      }
      if (scene.title !== undefined && !scene.title.trim()) {
        throw new Error(`Character scene "${scene.id}" title must not be blank.`);
      }
      if (scene.accent !== undefined && !scene.accent.trim()) {
        throw new Error(`Character scene "${scene.id}" accent must not be blank.`);
      }
    }
    ids.add(scene.id);
    total += scene.durationInFrames;
  }
  return total;
};

export const validateCaptionCues = (
  cues: CaptionCue[],
  videoDurationInFrames: number,
): void => {
  let previousEnd = -1;
  for (const cue of cues) {
    if (!cue.text.trim() || cue.text.length > 200) {
      throw new Error("Caption cues require readable text of at most 200 characters.");
    }
    if (!Number.isInteger(cue.startFrame) || cue.startFrame < 0) {
      throw new Error("Caption cue startFrame must be a non-negative integer.");
    }
    if (!Number.isInteger(cue.durationInFrames) || cue.durationInFrames < 1) {
      throw new Error("Caption cue durationInFrames must be a positive integer.");
    }
    if (cue.startFrame + cue.durationInFrames > videoDurationInFrames) {
      throw new Error(`Caption cue "${cue.text}" extends beyond the video timeline.`);
    }
    if (cue.startFrame < previousEnd) {
      throw new Error("Caption cues must be ordered and must not overlap.");
    }
    previousEnd = cue.startFrame + cue.durationInFrames;
  }
};

export const validateAudioTracks = (
  tracks: AudioTrackSpec[],
  videoDurationInFrames: number,
): void => {
  for (const track of tracks) {
    if (!["narration", "music", "sfx"].includes(track.kind)) {
      throw new Error("Audio track kind is unsupported.");
    }
    if (!track.src.trim()) throw new Error("Audio track source must not be blank.");
    if (!Number.isInteger(track.startFrame) || track.startFrame < 0) {
      throw new Error("Audio track startFrame must be a non-negative integer.");
    }
    if (!Number.isInteger(track.durationInFrames) || track.durationInFrames < 1) {
      throw new Error("Audio track durationInFrames must be a positive integer.");
    }
    if (track.startFrame + track.durationInFrames > videoDurationInFrames) {
      throw new Error(`Audio track "${track.src}" extends beyond the video timeline.`);
    }
    if (!Number.isFinite(track.volume) || track.volume < 0 || track.volume > 1) {
      throw new Error("Audio track volume must be between 0 and 1.");
    }
    if (
      track.fadeInFrames < 0 ||
      track.fadeOutFrames < 0 ||
      track.fadeInFrames + track.fadeOutFrames > track.durationInFrames
    ) {
      throw new Error("Audio fade durations cannot exceed the track duration.");
    }
  }
};
