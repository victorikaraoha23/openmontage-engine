export type CharacterId = "line-figure";
export type CharacterAction = "idle" | "walk" | "run" | "wave" | "point" | "think";
export type CharacterExpression = "neutral" | "happy" | "surprised";

export type CharacterDefinition = {
  id: CharacterId;
  displayName: string;
  defaultAccent: string;
};

export const CHARACTER_LIBRARY: Record<CharacterId, CharacterDefinition> = {
  "line-figure": {
    id: "line-figure",
    displayName: "Line Figure",
    defaultAccent: "#9b83ff",
  },
};
