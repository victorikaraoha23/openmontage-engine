export type EnvironmentSetting = "room" | "city" | "nature" | "sky" | "space";
export type EnvironmentTime = "day" | "dusk" | "night";

export type EnvironmentSpec = {
  setting: EnvironmentSetting;
  time: EnvironmentTime;
};

export type EnvironmentPalette = {
  paper: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  accent: string;
};

const PALETTES: Record<EnvironmentTime, EnvironmentPalette> = {
  day: {
    paper: "#fdfcf8",
    ink: "#25231f",
    inkSoft: "#57524a",
    inkFaint: "#a39c8f",
    accent: "#b34d3c",
  },
  dusk: {
    paper: "#f6eedd",
    ink: "#332a38",
    inkSoft: "#5c5060",
    inkFaint: "#a89aac",
    accent: "#c26a35",
  },
  night: {
    paper: "#1d2030",
    ink: "#e9e4d6",
    inkSoft: "#b3adc0",
    inkFaint: "#6f6a80",
    accent: "#e0b34d",
  },
};

export const environmentPalette = (time: EnvironmentTime): EnvironmentPalette =>
  PALETTES[time];

export const SETTING_LABEL: Record<EnvironmentSetting, string> = {
  room: "ROOM",
  city: "CITY",
  nature: "NATURE",
  sky: "SKY",
  space: "SPACE",
};
