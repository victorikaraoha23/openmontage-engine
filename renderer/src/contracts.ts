export type RenderProfile = "portrait" | "landscape" | "square";
export type GaitKind = "walk" | "shuffle" | "run";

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

export type SceneSpec = TitleSceneSpec | TextSceneSpec | LineArtSceneSpec;

export type VideoProps = {
  scenes: SceneSpec[];
  profile: RenderProfile;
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
