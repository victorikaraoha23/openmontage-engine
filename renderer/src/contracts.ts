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

export type InkStrokeSpec = {
  id: string;
  path: string;
  stroke: string;
  strokeWidth: number;
  startFrame?: number;
};

export type InkSceneSpec = {
  id: string;
  type: "ink";
  durationInFrames: number;
  title?: string;
  strokes: InkStrokeSpec[];
};

export type SceneSpec = TitleSceneSpec | TextSceneSpec | InkSceneSpec;

export type VideoProps = {
  scenes: SceneSpec[];
  profile: RenderProfile;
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

    if (scene.type === "ink") {
      if (scene.title !== undefined && !scene.title.trim()) {
        throw new Error(`Ink scene "${scene.id}" title must not be blank.`);
      }
      if (scene.strokes.length === 0) {
        throw new Error(`Ink scene "${scene.id}" must contain at least one stroke.`);
      }

      const strokeIds = new Set<string>();
      for (const stroke of scene.strokes) {
        if (!stroke.id.trim() || strokeIds.has(stroke.id)) {
          throw new Error(`Ink scene "${scene.id}" stroke IDs must be non-empty and unique.`);
        }
        if (!stroke.path.trim() || !stroke.stroke.trim()) {
          throw new Error(`Ink stroke "${stroke.id}" requires a path and stroke color.`);
        }
        if (!Number.isFinite(stroke.strokeWidth) || stroke.strokeWidth <= 0) {
          throw new Error(`Ink stroke "${stroke.id}" must have a positive strokeWidth.`);
        }
        if (
          stroke.startFrame !== undefined &&
          (!Number.isInteger(stroke.startFrame) ||
            stroke.startFrame < 0 ||
            stroke.startFrame >= scene.durationInFrames)
        ) {
          throw new Error(`Ink stroke "${stroke.id}" startFrame must be within its scene.`);
        }
        strokeIds.add(stroke.id);
      }
    }

    ids.add(scene.id);
    total += scene.durationInFrames;
  }

  return total;
};
