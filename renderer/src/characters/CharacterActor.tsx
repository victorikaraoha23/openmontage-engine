import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { gait } from "../line-art/gait";
import { environmentPalette, SETTING_LABEL } from "../environments/palettes";
import type { EnvironmentSpec } from "../environments/palettes";
import type { CharacterAction, CharacterExpression } from "./types";

export type CharacterActorProps = {
  durationInFrames: number;
  action: CharacterAction;
  expression: CharacterExpression;
  accent: string;
  title?: string;
  environment?: EnvironmentSpec;
};

const DEFAULT_INK = "#25231f";
const DEFAULT_PAPER = "#f7f5ef";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const CharacterActor: React.FC<CharacterActorProps> = ({
  durationInFrames,
  action,
  expression,
  accent,
  title,
  environment,
}) => {
  const palette = environment ? environmentPalette(environment.time) : null;
  const ink = palette ? palette.ink : DEFAULT_INK;
  const faceFill = palette ? palette.paper : "#fffdf8";
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;
  const wave = Math.sin(seconds * Math.PI * 3);
  const idleBob = Math.sin(seconds * Math.PI * 2) * 2;
  const isMoving = action === "walk" || action === "run";
  const gaitModel = isMoving ? gait({ kind: action === "run" ? "run" : "walk" }) : null;
  const motion = gaitModel ? gaitModel.pose(seconds / gaitModel.period) : null;
  const bob = motion ? motion.bob * 1.4 : idleBob;
  const stride = motion ? (motion.feet[0].ankle[0] - motion.feet[1].ankle[0]) / 16 : wave;
  const leftLeg = isMoving ? clamp(stride * 18, -24, 24) : action === "idle" ? 0 : wave * 3;
  const rightLeg = -leftLeg;
  const leftArm = action === "wave" ? -105 + wave * 13
    : action === "point" ? -72
      : action === "think" ? -118
        : isMoving ? clamp(-stride * 22, -28, 28) : wave * 4;
  const rightArm = action === "wave" ? 18
    : action === "point" ? 78
      : action === "think" ? 12
        : isMoving ? clamp(stride * 22, -28, 28) : -wave * 4;
  const opacity = interpolate(
    frame,
    [0, Math.min(10, durationInFrames / 2), Math.max(0, durationInFrames - 10), durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const mouth = expression === "happy" ? "M 91 112 Q 100 122 109 112"
    : expression === "surprised" ? "M 100 111 m -4 0 a 4 5 0 1 0 8 0 a 4 5 0 1 0 -8 0"
      : "M 93 115 Q 100 117 107 115";
  const eyeY = expression === "surprised" ? 91 : 93;

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", backgroundColor: palette ? "transparent" : DEFAULT_PAPER, opacity, overflow: "hidden" }}>
      {title ? <div style={{ position: "absolute", top: "12%", left: "9%", right: "9%", color: ink, fontSize: 58, fontWeight: 750, lineHeight: 1.08 }}>{title}</div> : null}
      <svg viewBox="0 0 200 300" role="img" aria-label={`Line Figure character: ${action}, ${expression}`} style={{ width: "58%", height: "62%", overflow: "visible" }}>
        <ellipse cx="100" cy="270" rx="48" ry="7" fill={ink} opacity="0.12" />
        <g transform={`translate(0 ${bob})`}>
          <path d="M 100 132 L 100 210" stroke={ink} strokeWidth="12" strokeLinecap="round" />
          <path d="M 100 150 Q 78 156 72 187 L 128 187 Q 122 156 100 150 Z" fill={accent} opacity="0.95" />
          <g transform={`rotate(${leftArm} 91 151)`}>
            <path d="M 91 151 L 65 190 L 57 216" fill="none" stroke={ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="57" cy="216" r="5" fill={ink} />
          </g>
          <g transform={`rotate(${rightArm} 109 151)`}>
            <path d="M 109 151 L 135 190 L 143 216" fill="none" stroke={ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="143" cy="216" r="5" fill={ink} />
          </g>
          <g transform={`rotate(${leftLeg} 94 208)`}>
            <path d="M 94 208 L 82 244 L 76 264" fill="none" stroke={ink} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 76 264 L 57 266" stroke={ink} strokeWidth="9" strokeLinecap="round" />
          </g>
          <g transform={`rotate(${rightLeg} 106 208)`}>
            <path d="M 106 208 L 118 244 L 124 264" fill="none" stroke={ink} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 124 264 L 143 266" stroke={ink} strokeWidth="9" strokeLinecap="round" />
          </g>
          <circle cx="100" cy="91" r="31" fill="#fffdf8" stroke={ink} strokeWidth="5" />
          <circle cx="89" cy={eyeY} r={expression === "surprised" ? 3.8 : 2.8} fill={ink} />
          <circle cx="111" cy={eyeY} r={expression === "surprised" ? 3.8 : 2.8} fill={ink} />
          <path d={mouth} fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          {action === "think" ? <circle cx="128" cy="55" r="8" fill={accent} /> : null}
          {action === "point" ? <path d="M 143 216 L 165 198" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" /> : null}
        </g>
      </svg>
      <div style={{ position: "absolute", bottom: "12%", color: palette ? palette.inkFaint : "#716b62", fontSize: 18, letterSpacing: 3, fontWeight: 700 }}>
        {palette ? `${SETTING_LABEL[environment!.setting]} / ` : ""}{action.toUpperCase()} / {expression.toUpperCase()}
      </div>
    </AbsoluteFill>
  );
};
