export type RenderProfile = "portrait" | "landscape" | "square";
export type GaitKind = "walk" | "shuffle" | "run";
export type AudioKind = "narration" | "music" | "sfx";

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
};

export type LineArtSceneSpec = {
  id: string;
  type: "line-art";
  durationInFrames: number;
  title?: string;
  gait?: GaitKind;
  accent?: string;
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

export type SceneSpec = TitleSceneSpec | TextSceneSpec | LineArtSceneSpec;

export type VideoProps = {
  scenes: SceneSpec[];
  profile: RenderProfile;
  audioTracks?: AudioTrackSpec[];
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
    ids.add(scene.id);
    total += scene.durationInFrames;
  }
  return total;
};

export const validateAudioTracks = (
  tracks: AudioTrackSpec[],
  videoDurationInFrames: number,
): void => {
  for (const track of tracks) {
    if (!["narration", "music", "sfx"].includes(track.kind)) {\n      throw new Error("Audio track kind is unsupported.");\n    }\n    if (!track.src.trim()) throw new Error("Audio track source must not be blank.");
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
