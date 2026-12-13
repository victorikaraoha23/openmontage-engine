export type RenderProfile = "portrait" | "landscape" | "square";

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

export type SceneSpec = TitleSceneSpec | TextSceneSpec;

export type AudioTrackSpec = {
  src: string;
  volume?: number;
};

export type VideoProps = {
  scenes: SceneSpec[];
  profile: RenderProfile;
  audio?: AudioTrackSpec | null;
};

export const getTotalDurationInFrames = (scenes: SceneSpec[]): number => {
  if (scenes.length === 0) {
    throw new Error("A video must contain at least one scene.");
  }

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

    ids.add(scene.id);
    total += scene.durationInFrames;
  }

  return total;
};
