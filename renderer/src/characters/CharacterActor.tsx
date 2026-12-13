import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { gait } from "../line-art/gait";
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

const CHAR_INK = "#25231f";
const CHAR_FACE = "#fffdf8";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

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
  const energy = Math.sin(progress * Math.PI);
  const emphasis = cue.text.replace(/[^a-z]/gi, "").length >= 6;
  return { viseme: visemeForWord(cue.text), energy, emphasis };
};

const MouthShape: React.FC<{ viseme: Viseme; energy: number }> = ({ viseme, energy }) => {
  const open = 0.35 + energy * 0.65;
  if (viseme === "aa") {
    return <ellipse cx="100" cy="116" rx={4 + 3 * open} ry={1.6 + 4.6 * open} fill={CHAR_INK} opacity={0.9} />;
  }
  if (viseme === "oo") {
    return <circle cx="100" cy="116" r={1.6 + 2.6 * open} fill={CHAR_INK} opacity={0.9} />;
  }
  if (viseme === "ee") {
    return <path d={`M ${93 - 2 * open} 116 Q 100 ${113.4 + 1.2 * open} ${107 + 2 * open} 116`} fill="none" stroke={CHAR_INK} strokeWidth={2.6} strokeLinecap="round" />;
  }
  return <path d="M 93.5 116 Q 100 117.4 106.5 116" fill="none" stroke={CHAR_INK} strokeWidth={2.6} strokeLinecap="round" />;
};

export const CharacterActor: React.FC<CharacterActorProps> = ({
  durationInFrames,
  action,
  expression,
  accent,
  environment,
  speech,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;

  const { viseme, energy, emphasis } = activeViseme(frame, speech);
  const talking = energy > 0;

  const wave = Math.sin(seconds * Math.PI * 3);
  const idleBob = Math.sin(seconds * Math.PI * 2) * 2;
  const isMoving = action === "walk" || action === "run";
  const gaitModel = isMoving ? gait({ kind: action === "run" ? "run" : "walk" }) : null;
  const motion = gaitModel ? gaitModel.pose(seconds / gaitModel.period) : null;
  const bob = motion ? motion.bob * 1.4 : idleBob + (talking ? Math.sin(seconds * Math.PI * 5.2) * 1.4 : 0);
  const stride = motion ? (motion.feet[0].ankle[0] - motion.feet[1].ankle[0]) / 16 : wave;
  const leftLeg = isMoving ? clamp(stride * 18, -24, 24) : 0;
  const rightLeg = -leftLeg;
  const leftArm = action === "wave" ? -108 + wave * 13
    : action === "point" ? -74
      : action === "think" ? -120
        : action === "talk" ? -28 + Math.sin(seconds * Math.PI * 2.4) * 14
          : isMoving ? clamp(-stride * 22, -28, 28) : wave * 4;
  const rightArm = action === "wave" ? 20
    : action === "point" ? 80
      : action === "think" ? 14
        : action === "talk" ? 30 + Math.sin(seconds * Math.PI * 2.4 + 1.1) * 16
          : isMoving ? clamp(stride * 22, -28, 28) : -wave * 4;

  const talkPop = talking ? spring({ frame: frame % 8, fps, config: { damping: 12, stiffness: 120 } }) : 0;
  const headTilt = talking ? Math.sin(seconds * Math.PI * 1.6) * 2.2 : Math.sin(seconds * Math.PI * 0.7) * 1.2;
  const headNod = emphasis ? Math.sin((frame % 12) / 12 * Math.PI) * 2.4 : 0;

  const blinkCycle = (seconds + (Math.abs(Math.sin(frame * 12.9898)) * 2.2)) % 2.7;
  const blinking = blinkCycle > 2.58 ? 1 : 0;
  const eyeOpen = 1 - blinking;

  const opacity = interpolate(
    frame,
    [0, Math.min(10, durationInFrames / 2), Math.max(0, durationInFrames - 10), durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const surprised = expression === "surprised";
  const happy = expression === "happy";
  const browLift = surprised ? -4.5 : happy ? -1.8 : 0;
  const browExtra = talking ? -energy * 1.2 : 0;
  const eyeR = surprised ? 4.2 : 3.1;

  const bodyTransform = `translate(0 ${bob})`;
  const headTransform = `rotate(${headTilt + headNod} 100 128)`;
  const halo = 8;

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", backgroundColor: "transparent", opacity, overflow: "hidden" }}>
      <svg viewBox="0 0 200 310" role="img" aria-label={`Ink character: ${action}, ${expression}`} style={{ width: "60%", height: "64%", overflow: "visible" }}>
        <ellipse cx="100" cy="282" rx="52" ry="7.5" fill={CHAR_INK} opacity="0.14" />
        <g transform={bodyTransform}>
          <g stroke={CHAR_FACE} strokeWidth={halo} strokeLinecap="round" strokeLinejoin="round" fill={CHAR_FACE}>
            <path d="M 100 138 Q 88 141 84 152 L 116 152 Q 112 141 100 138 Z" />
            <path d="M 86 152 L 79 208 Q 100 214 121 208 L 114 152 Z" />
            <path d="M 90 156 L 68 188 L 62 212" fill="none" strokeWidth={8.4 + halo} />
            <path d="M 110 156 L 132 188 L 138 212" fill="none" strokeWidth={8.4 + halo} />
            <circle cx="60" cy="216" r={6.2 + halo / 2} />
            <circle cx="140" cy="216" r={6.2 + halo / 2} />
            <path d="M 93 212 L 85 246 L 80 272" fill="none" strokeWidth={10 + halo} />
            <path d="M 107 212 L 115 246 L 120 272" fill="none" strokeWidth={10 + halo} />
            <path d="M 80 272 Q 72 274 66 276" fill="none" strokeWidth={8 + halo} />
            <path d="M 120 272 Q 128 274 134 276" fill="none" strokeWidth={8 + halo} />
            <g transform={headTransform}>
              <circle cx="100" cy="92" r={34 + halo / 2} />
            </g>
          </g>
          <path d="M 100 138 Q 88 141 84 152 L 116 152 Q 112 141 100 138 Z" fill={CHAR_INK} opacity="0.85" />
          <path d="M 86 152 L 79 208 Q 100 214 121 208 L 114 152 Z" fill={accent} stroke={CHAR_INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M 79 208 Q 100 213 121 208 L 121 214 Q 100 219 79 214 Z" fill={CHAR_INK} opacity="0.25" />
          <g transform={`rotate(${leftArm} 90 156)`}>
            <path d="M 90 156 L 68 188 L 62 212" fill="none" stroke={CHAR_INK} strokeWidth="8.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="60" cy="216" r="6.2" fill={CHAR_INK} />
          </g>
          <g transform={`rotate(${rightArm} 110 156)`}>
            <path d="M 110 156 L 132 188 L 138 212" fill="none" stroke={CHAR_INK} strokeWidth="8.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="140" cy="216" r="6.2" fill={CHAR_INK} />
          </g>
          <g transform={`rotate(${leftLeg} 93 212)`}>
            <path d="M 93 212 L 85 246 L 80 272" fill="none" stroke={CHAR_INK} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 80 272 Q 72 274 66 276" stroke={CHAR_INK} strokeWidth="8" strokeLinecap="round" />
          </g>
          <g transform={`rotate(${rightLeg} 107 212)`}>
            <path d="M 107 212 L 115 246 L 120 272" fill="none" stroke={CHAR_INK} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 120 272 Q 128 274 134 276" stroke={CHAR_INK} strokeWidth="8" strokeLinecap="round" />
          </g>
          <g transform={headTransform}>
            <circle cx="100" cy="92" r="34" fill={CHAR_FACE} stroke={CHAR_INK} strokeWidth="4.6" />
            <path d="M 74 78 Q 100 66 126 78" fill="none" stroke={CHAR_INK} strokeWidth="5" strokeLinecap="round" />
            <g transform={`translate(0 ${browLift + browExtra})`}>
              <path d="M 84 82 Q 89 79 94 81.5" fill="none" stroke={CHAR_INK} strokeWidth="2.6" strokeLinecap="round" />
              <path d="M 106 81.5 Q 111 79 116 82" fill="none" stroke={CHAR_INK} strokeWidth="2.6" strokeLinecap="round" />
            </g>
            {happy && !blinking ? (
              <g>
                <path d="M 85 94 Q 89 90 93 94" fill="none" stroke={CHAR_INK} strokeWidth="2.6" strokeLinecap="round" />
                <path d="M 107 94 Q 111 90 115 94" fill="none" stroke={CHAR_INK} strokeWidth="2.6" strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <ellipse cx="89" cy="95" rx={eyeR} ry={eyeR * (surprised ? 1.15 : eyeOpen)} fill={CHAR_INK} />
                <ellipse cx="111" cy="95" rx={eyeR} ry={eyeR * (surprised ? 1.15 : eyeOpen)} fill={CHAR_INK} />
              </g>
            )}
            {surprised ? (
              <ellipse cx="100" cy="114" rx={4.4 * (0.7 + talkPop * 0.3)} ry={5.4} fill={CHAR_INK} opacity={0.9} />
            ) : (
              <MouthShape viseme={viseme} energy={energy} />
            )}
            {happy ? <path d="M 82 104 Q 86 107 84 110" fill="none" stroke={CHAR_INK} strokeWidth="1.8" strokeLinecap="round" opacity="0.5" /> : null}
          </g>
          {action === "think" ? (
            <g>
              <circle cx="132" cy="52" r="7" fill={accent} />
              <circle cx="142" cy="41" r="5" fill="none" stroke={accent} strokeWidth="2" />
              <circle cx="149" cy="33" r="3.4" fill={accent} opacity="0.8" />
            </g>
          ) : null}
          {action === "point" ? <path d="M 140 216 L 166 196" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" /> : null}
        </g>
      </svg>
    </AbsoluteFill>
  );
};
