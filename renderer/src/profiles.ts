export type RenderProfile = "portrait" | "landscape" | "square";

export type ProfileDimensions = {
  width: number;
  height: number;
};

const PROFILES: Record<RenderProfile, ProfileDimensions> = {
  portrait: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
  square: { width: 1080, height: 1080 },
};

export const getProfile = (profile: RenderProfile): ProfileDimensions =>
  PROFILES[profile];
