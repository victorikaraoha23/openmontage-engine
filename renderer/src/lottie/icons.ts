export const LOTTIE_ICON_IDS = [
  "activity",
  "alertTriangle",
  "arrowRight",
  "bookOpen",
  "bookmark",
  "camera",
  "clock",
  "cloud",
  "dollarSign",
  "download2",
  "globe",
  "heart2",
  "infinity",
  "loading",
  "lock",
  "mapPin",
  "messageCircle",
  "microphone2",
  "moon",
  "music",
  "notification",
  "playPause",
  "searchToX",
  "settings2",
  "star",
  "sun",
  "target",
  "trendingDown",
  "trendingUp",
  "trash2",
  "umbrella",
  "user",
  "visibility",
  "volume",
  "wind",
  "zap",
] as const;

export type LottieIconId = (typeof LOTTIE_ICON_IDS)[number];

export const isLottieIconId = (value: string): value is LottieIconId =>
  (LOTTIE_ICON_IDS as readonly string[]).includes(value);

export const lottieIconSrc = (icon: LottieIconId): string => `lottie/${icon}.json`;
