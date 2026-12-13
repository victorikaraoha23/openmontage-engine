import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { EnvironmentSpec } from "../environments/palettes";
import type { CharacterAction, CharacterExpression, SpeechCue } from "./types";

export type CharacterActorProps = {
  durationInFrames: number;
  action: CharacterAction;
  expression: CharacterExpression;
  accent: string;
  title?: string;
  environment?: EnvironmentSpec;
  speech?: SpeechCue[];
};

const SKIN = "#efb88c";
const SKIN_SHADE = "#dda473";
const HAIR = "#33261d";
const HAIR_SHADE = "#241a12";
const PANTS = "#3d4453";
const PANTS_SHADE = "#2f3541";
const SHOE = "#2a2622";
const SHOE_SOLE = "#cfc8bd";

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

type Viseme = "closed" | "aa" | "ee" | "oo";

const visemeForWord = (word: string): Viseme => {
  const lower = word.toLowerCase();
  if (/[ou]/.test(lower)) return "oo";
  if (/[ei]/.test(lower)) return "ee";
  if (/a/.test(lower)) return "aa";
  return "closed";
};

const activeViseme = (
  frame: number,
  speech: SpeechCue[] | undefined,
): { viseme: Viseme; energy: number; emphasis: boolean } => {
  if (!speech || speech.length === 0) return { viseme: "closed", energy: 0, emphasis: false };
  const cue = speech.find((c) => frame >= c.startFrame && frame < c.startFrame + c.durationInFrames);
  if (!cue) return { viseme: "closed", energy: 0, emphasis: false };
  const progress = (frame - cue.startFrame) / Math.max(1, cue.durationInFrames);
  return {
    viseme: visemeForWord(cue.text),
    energy: Math.sin(progress * Math.PI),
    emphasis: cue.text.replace(/[^a-z]/gi, "").length >= 6,
  };
};

const shade = (color: string, amount: number): string => {
  const hex = color.replace("#", "");
  const num = parseInt(hex, 16);
  const r = clamp(Math.round(((num >> 16) & 255) * (1 + amount)), 0, 255);
  const g = clamp(Math.round(((num >> 8) & 255) * (1 + amount)), 0, 255);
  const b = clamp(Math.round((num & 255) * (1 + amount)), 0, 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
};

type Pose = {
  bob: number;
  lean: number;
  headTilt: number;
  headNod: number;
  lShoulder: number;
  lElbow: number;
  rShoulder: number;
  rElbow: number;
  lHip: number;
  lKnee: number;
  rHip: number;
  rKnee: number;
};

const walkPose = (t: number, amp: number, armAmp: number, lean: number): Pose => {
  const phase = t * Math.PI * 2;
  const lHip = amp * Math.sin(phase);
  const rHip = amp * Math.sin(phase + Math.PI);
  const lKnee = amp * 1.15 * Math.max(0, Math.sin(phase + Math.PI * 0.55));
  const rKnee = amp * 1.15 * Math.max(0, Math.sin(phase + Math.PI * 1.55));
  return {
    bob: -2.2 * amp * 0.09 * Math.abs(Math.cos(phase)),
    lean,
    headTilt: 1.4 * Math.sin(phase + 0.6),
    headNod: 0,
    lShoulder: armAmp * Math.sin(phase + Math.PI),
    lElbow: 14 + 8 * Math.sin(phase + Math.PI),
    rShoulder: armAmp * Math.sin(phase),
    rElbow: 14 + 8 * Math.sin(phase),
    lHip,
    lKnee,
    rHip,
    rKnee,
  };
};

const poseFor = (action: CharacterAction, seconds: number, talking: boolean, emphasisNod: number): Pose => {
  const idleSway = Math.sin(seconds * Math.PI * 0.9);
  const breathe = Math.sin(seconds * Math.PI * 1.7);
  switch (action) {
    case "walk":
      return walkPose(seconds * 1.35, 24, 20, 3);
    case "run":
      return walkPose(seconds * 2.6, 40, 34, 9);
    case "wave": {
      const w = Math.sin(seconds * Math.PI * 3.1);
      return {
        bob: breathe * 0.8,
        lean: 0,
        headTilt: 1.6,
        headNod: 0,
        lShoulder: 8 + idleSway * 3,
        lElbow: 12,
        rShoulder: -148 + w * 11,
        rElbow: -26 + w * 14,
        lHip: 0,
        lKnee: 0,
        rHip: 4,
        rKnee: 6,
      };
    }
    case "point": {
      const w = Math.sin(seconds * Math.PI * 1.2);
      return {
        bob: breathe * 0.7,
        lean: 2,
        headTilt: -1.2,
        headNod: 0,
        lShoulder: 10 + idleSway * 3,
        lElbow: 16,
        rShoulder: -76 + w * 2.5,
        rElbow: -8 + w * 3,
        lHip: 0,
        lKnee: 0,
        rHip: 3,
        rKnee: 4,
      };
    }
    case "think": {
      const tap = Math.max(0, Math.sin(seconds * Math.PI * 2.2)) * 3;
      return {
        bob: breathe * 0.9,
        lean: -1,
        headTilt: 4.2,
        headNod: 0,
        lShoulder: 6 + idleSway * 2,
        lElbow: 10,
        rShoulder: -128 + tap * 0.6,
        rElbow: -96 - tap,
        lHip: 2,
        lKnee: 3,
        rHip: -3,
        rKnee: 5,
      };
    }
    case "talk": {
      const g = Math.sin(seconds * Math.PI * 1.9);
      return {
        bob: breathe * 0.8 + (talking ? Math.sin(seconds * Math.PI * 4.6) * 1.1 : 0),
        lean: 0,
        headTilt: 1.1 * Math.sin(seconds * Math.PI * 0.8),
        headNod: emphasisNod,
        lShoulder: -34 + g * 16,
        lElbow: -34 + g * 12,
        rShoulder: 30 - g * 14,
        rElbow: 26 - g * 10,
        lHip: 0,
        lKnee: 0,
        rHip: 0,
        rKnee: 0,
      };
    }
    default:
      return {
        bob: breathe * 1.1,
        lean: idleSway * 0.8,
        headTilt: idleSway * 1.3,
        headNod: 0,
        lShoulder: 6 + idleSway * 3,
        lElbow: 10 + idleSway * 3,
        rShoulder: -6 + idleSway * 3,
        rElbow: -10 + idleSway * 3,
        lHip: 1,
        lKnee: 2,
        rHip: -1,
        rKnee: 2,
      };
  }
};

const Arm: React.FC<{
  sx: number; sy: number; shoulder: number; elbow: number;
  sleeveColor: string; sleeveShade: string;
}> = ({ sx, sy, shoulder, elbow, sleeveColor, sleeveShade }) => {
  const ex = sx;
  const ey = sy + 40;
  const wx = ex + 4;
  const wy = ey + 36;
  return (
    <g transform={`rotate(${shoulder} ${sx} ${sy})`}>
      <path d={`M ${sx} ${sy} L ${ex} ${ey}`} stroke={sleeveColor} strokeWidth={17} strokeLinecap="round" />
      <path d={`M ${sx - 1} ${sy + 16} L ${ex - 1} ${ey - 4}`} stroke={sleeveShade} strokeWidth={17} strokeLinecap="round" opacity={0.35} />
      <g transform={`rotate(${elbow} ${ex} ${ey})`}>
        <path d={`M ${ex} ${ey} L ${wx} ${wy}`} stroke={SKIN} strokeWidth={12.5} strokeLinecap="round" />
        <path d={`M ${ex + 1} ${ey + 6} L ${wx + 1} ${wy - 6}`} stroke={SKIN_SHADE} strokeWidth={12.5} strokeLinecap="round" opacity={0.5} />
        <circle cx={wx} cy={wy + 5} r={8.4} fill={SKIN} />
      </g>
    </g>
  );
};

export const CharacterActor: React.FC<CharacterActorProps> = ({
  durationInFrames,
  action,
  expression,
  accent,
  speech,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;

  const { viseme, energy, emphasis } = activeViseme(frame, speech);
  const talking = energy > 0;

  const pose = poseFor(action, seconds, talking, emphasis ? Math.sin((frame % 14) / 14 * Math.PI) * 2.6 : 0);

  const shirt = accent;
  const shirtShade = shade(accent, -0.22);

  const blinkSeed = (seconds * 0.37) % 1;
  const blinking = blinkSeed > 0.965 ? 1 : 0;
  const eyeOpen = 1 - blinking;
  const surprised = expression === "surprised";
  const happy = expression === "happy";

  const browLift = surprised ? -3.4 : happy ? -1.4 : 0;
  const browTalk = talking ? -energy * 1.0 : 0;
  const mouthOpen = 0.3 + energy * 0.7;

  const opacity = interpolate(
    frame,
    [0, Math.min(10, durationInFrames / 2), Math.max(0, durationInFrames - 10), durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", backgroundColor: "transparent", opacity, overflow: "hidden" }}>
      <svg viewBox="0 0 260 360" role="img" aria-label={`Character: ${action}, ${expression}`} style={{ width: "58%", height: "76%", marginBottom: "13%", overflow: "visible" }}>
        <ellipse cx="130" cy="334" rx="58" ry="8" fill="#000000" opacity="0.16" />
        <g transform={`translate(0 ${pose.bob})`}>
          <g transform={`rotate(${pose.lean} 130 220)`}>
                  <g transform={`rotate(${pose.lHip} 114 214)`} opacity={0.985}>
                    <g transform={`rotate(${pose.lKnee} 114 260)`}>
                      <path d="M 114 214 L 114 260" stroke={PANTS_SHADE} strokeWidth={20} strokeLinecap="round" />
                      <path d="M 114 260 L 116 302" stroke={PANTS_SHADE} strokeWidth={17} strokeLinecap="round" />
                      <g transform="translate(112 304)">
                        <path d="M 0 0 Q -2 12 6 13 L 24 13 Q 28 12 26 6 L 24 0 Z" fill={shade(SHOE, -0.12)} />
                        <path d="M -1 12 L 28 12 L 28 15 Q 14 17 -1 15 Z" fill={shade(SHOE_SOLE, -0.12)} />
                      </g>
                    </g>
                  </g>
                  <Arm sx={96} sy={140} shoulder={pose.lShoulder} elbow={pose.lElbow} sleeveColor={shirtShade} sleeveShade={shade(shirtShade, -0.1)} />
                  <g>
                    <path d="M 106 196 L 100 214 L 92 219 L 168 219 L 158 213 L 152 196 Z" fill={PANTS} />
                    <path d="M 92 219 L 168 219 L 168 226 L 92 226 Z" fill={shade(PANTS, -0.15)} />
                    <path d="M 88 130 Q 130 120 172 130 L 176 168 Q 178 190 168 202 L 152 197 Q 130 201 108 197 L 92 202 Q 82 190 84 168 Z" fill={shirt} />
                    <path d="M 84 168 Q 130 176 176 168 L 176 176 Q 130 184 84 176 Z" fill={shirtShade} opacity={0.55} />
                    <path d="M 118 128 L 130 142 L 142 128 Q 136 125 130 125 Q 124 125 118 128 Z" fill={shirtShade} opacity={0.85} />
                    <path d="M 130 142 L 130 152" stroke={shirtShade} strokeWidth={2.4} strokeLinecap="round" opacity={0.8} />
                    <path d="M 96 140 L 96 196" stroke={shirtShade} strokeWidth={0} />
                  </g>
                  <g transform={`rotate(${pose.rHip} 146 214)`}>
                    <g transform={`rotate(${pose.rKnee} 146 260)`}>
                      <path d="M 146 214 L 146 260" stroke={PANTS} strokeWidth={20} strokeLinecap="round" />
                      <path d="M 146 260 L 148 302" stroke={PANTS} strokeWidth={17} strokeLinecap="round" />
                      <g transform="translate(144 304)">
                        <path d="M 0 0 Q -2 12 6 13 L 24 13 Q 28 12 26 6 L 24 0 Z" fill={SHOE} />
                        <path d="M -1 12 L 28 12 L 28 15 Q 14 17 -1 15 Z" fill={SHOE_SOLE} />
                      </g>
                    </g>
                  </g>
                  <path d="M 118 108 L 118 128 Q 130 134 142 128 L 142 108 Z" fill={SKIN_SHADE} />
                  <g transform={`rotate(${pose.headTilt + pose.headNod} 130 118)`}>
                    <path d="M 96 62 Q 96 26 130 24 Q 164 26 164 62 Q 166 84 158 98 Q 148 112 130 112 Q 112 112 102 98 Q 94 84 96 62 Z" fill={SKIN} />
                    <path d="M 96 62 Q 94 40 110 30 Q 100 52 104 72 Q 98 70 96 62 Z" fill={SKIN_SHADE} opacity={0.6} />
                    <path d="M 164 62 Q 166 40 150 30 Q 160 52 156 72 Q 162 70 164 62 Z" fill={SKIN_SHADE} opacity={0.35} />
                    <path d="M 96 58 Q 92 60 92 68 Q 92 76 98 76 Q 96 68 96 58 Z" fill={SKIN} stroke={SKIN_SHADE} strokeWidth={1.6} />
                    <path d="M 164 58 Q 168 60 168 68 Q 168 76 162 76 Q 164 68 164 58 Z" fill={SKIN} stroke={SKIN_SHADE} strokeWidth={1.6} />
                    <path d="M 94 58 Q 92 24 130 20 Q 168 24 166 58 Q 164 34 138 30 Q 112 27 100 40 Q 95 46 94 58 Z" fill={HAIR} />
                    <path d="M 94 58 Q 92 26 128 21 Q 106 30 102 52 Q 98 56 94 58 Z" fill={HAIR_SHADE} opacity={0.7} />
                    <path d="M 166 58 Q 168 26 132 21 Q 154 30 158 52 Q 162 56 166 58 Z" fill={HAIR_SHADE} opacity={0.4} />
                    <path d="M 104 46 Q 118 38 132 44 Q 146 38 156 46" fill="none" stroke={HAIR_SHADE} strokeWidth={0} />
                    <g transform={`translate(0 ${browLift + browTalk})`}>
                      <path d="M 106 66 Q 113 62 120 65" fill="none" stroke={HAIR} strokeWidth={3.2} strokeLinecap="round" />
                      <path d="M 140 65 Q 147 62 154 66" fill="none" stroke={HAIR} strokeWidth={3.2} strokeLinecap="round" />
                    </g>
                    {happy && !blinking ? (
                      <g>
                        <path d="M 107 76 Q 113 71 119 76" fill="none" stroke="#2b2119" strokeWidth={3} strokeLinecap="round" />
                        <path d="M 141 76 Q 147 71 153 76" fill="none" stroke="#2b2119" strokeWidth={3} strokeLinecap="round" />
                      </g>
                    ) : (
                      <g>
                        <ellipse cx="113" cy="77" rx={surprised ? 4.6 : 3.4} ry={(surprised ? 5.4 : 3.8) * (surprised ? 1.1 : eyeOpen)} fill="#2b2119" />
                        <ellipse cx="147" cy="77" rx={surprised ? 4.6 : 3.4} ry={(surprised ? 5.4 : 3.8) * (surprised ? 1.1 : eyeOpen)} fill="#2b2119" />
                        <circle cx="114.4" cy="75.4" r="1.1" fill="#ffffff" opacity={eyeOpen} />
                        <circle cx="148.4" cy="75.4" r="1.1" fill="#ffffff" opacity={eyeOpen} />
                      </g>
                    )}
                    <path d="M 129 82 Q 132 86 129 89 Q 127 87 129 82 Z" fill={SKIN_SHADE} />
                    {happy ? (
                      <g>
                        <ellipse cx="105" cy="90" rx="5" ry="3" fill="#e2836b" opacity="0.35" />
                        <ellipse cx="155" cy="90" rx="5" ry="3" fill="#e2836b" opacity="0.35" />
                      </g>
                    ) : null}
                    {surprised ? (
                      <ellipse cx="130" cy="98" rx={5.4} ry={7.4 * (0.75 + energy * 0.25)} fill="#8c4a3c" />
                    ) : viseme === "aa" ? (
                      <g>
                        <ellipse cx="130" cy="98" rx={5.4 + 3.4 * mouthOpen} ry={2.6 + 5.6 * mouthOpen} fill="#8c4a3c" />
                        <ellipse cx="130" cy={99 + 2.4 * mouthOpen} rx={3.4 * mouthOpen} ry={1.6 * mouthOpen} fill="#d97b6a" />
                      </g>
                    ) : viseme === "oo" ? (
                      <ellipse cx="130" cy="98" rx={2.4 + 2.8 * mouthOpen} ry={3 + 3.4 * mouthOpen} fill="#8c4a3c" />
                    ) : viseme === "ee" ? (
                      <path d={`M ${121 - 2 * mouthOpen} 97 Q 130 ${94 - 1.4 * mouthOpen} ${139 + 2 * mouthOpen} 97`} fill="none" stroke="#8c4a3c" strokeWidth={3} strokeLinecap="round" />
                    ) : (
                      <path d="M 122 97 Q 130 100 138 97" fill="none" stroke="#8c4a3c" strokeWidth={3} strokeLinecap="round" />
                    )}
                  </g>
                  <Arm sx={164} sy={140} shoulder={pose.rShoulder} elbow={pose.rElbow} sleeveColor={shirt} sleeveShade={shirtShade} />
                </g>
              </g>
          {action === "think" ? (
            <g opacity={0.92}>
              <circle cx="196" cy="42" r="13" fill="#fffdf8" opacity="0.28" />
              <circle cx="214" cy="26" r="9" fill="#fffdf8" opacity="0.24" />
              <circle cx="226" cy="13" r="5.6" fill="#fffdf8" opacity="0.2" />
            </g>
          ) : null}
      </svg>
    </AbsoluteFill>
  );
};
