import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import Peep from "react-peeps";
import type { StandingPoseType, FaceType } from "react-peeps";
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

const INK = "#241f18";

const BODY_BY_ACTION: Record<CharacterAction, StandingPoseType> = {
  idle: "ShirtPantsBW",
  talk: "ShirtPantsBW",
  walk: "WalkingBW",
  run: "WalkingBW",
  wave: "RoboDanceBW",
  point: "PointingFingerBW",
  think: "CrossedArmsBW",
};

const FACE_BY_EXPRESSION: Record<CharacterExpression, FaceType> = {
  neutral: "Calm",
  happy: "Smile",
  surprised: "Awe",
};

const activeCue = (frame: number, speech: SpeechCue[] | undefined): SpeechCue | null => {
  if (!speech || speech.length === 0) return null;
  return speech.find((c) => frame >= c.startFrame && frame < c.startFrame + c.durationInFrames) ?? null;
};

const ThoughtBubbles: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const appear = interpolate(frame, [6, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const float = Math.sin((frame / fps) * 1.4) * 4;
  if (appear <= 0) return null;
  return (
    <g opacity={appear} transform={`translate(0 ${float})`}>
      <circle cx="205" cy="150" r="7" fill="#fffdf6" stroke={INK} strokeWidth="2" />
      <circle cx="228" cy="122" r="10" fill="#fffdf6" stroke={INK} strokeWidth="2" />
      <ellipse cx="266" cy="82" rx="34" ry="25" fill="#fffdf6" stroke={INK} strokeWidth="2.4" />
      <path d="M 252 80 q 6 -7 12 0 M 270 80 q 6 -7 12 0" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M 258 90 q 8 6 16 0" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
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
  const { fps, width, height } = useVideoConfig();
  const seconds = frame / fps;

  const cue = activeCue(frame, speech);
  const talking = cue !== null;
  const cueEnergy = cue
    ? Math.sin(((frame - cue.startFrame) / Math.max(1, cue.durationInFrames)) * Math.PI)
    : 0;

  const entrance = interpolate(frame, [0, Math.min(12, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const exit = interpolate(
    frame,
    [Math.max(0, durationInFrames - 8), durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const isMoving = action === "walk" || action === "run";
  const traverseSpeed = action === "run" ? 0.32 : 0.2;
  const progress = durationInFrames > 1 ? frame / (durationInFrames - 1) : 0;
  const traverseX = isMoving
    ? interpolate(progress, [0, 1], [-width * traverseSpeed, width * traverseSpeed])
    : 0;

  const strideRate = action === "run" ? 2.6 : 1.7;
  const strideBob = isMoving ? Math.abs(Math.sin(seconds * Math.PI * strideRate)) * (action === "run" ? 9 : 6) : 0;
  const breathe = Math.sin(seconds * Math.PI * 1.1) * 2.4;
  const talkBob = talking ? Math.sin(seconds * Math.PI * 4.2) * 2.0 : 0;
  const talkLean = talking ? Math.sin(seconds * Math.PI * 0.9) * 1.2 + cueEnergy * 1.6 : 0;

  const bob = breathe + strideBob + talkBob;
  const lean = isMoving ? Math.sin(seconds * Math.PI * strideRate) * 1.4 : talkLean + Math.sin(seconds * Math.PI * 0.5) * 0.8;

  const figureHeight = height * (isMoving ? 0.56 : 0.6);
  const figureWidth = figureHeight * (1400 / 3050);
  const groundBottom = height * (1 - 0.745);

  const shadowSquash = 1 - (bob / figureHeight) * 1.6;

  const body = BODY_BY_ACTION[action];
  const face = FACE_BY_EXPRESSION[expression];

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          bottom: groundBottom,
          left: "50%",
          width: height * 0.52,
          height: height * 0.52,
          transform: `translate(-50%, 0)`,
          background: "radial-gradient(circle, rgba(255,253,246,0.30) 0%, rgba(255,253,246,0.0) 68%)",
          borderRadius: "50%",
          opacity: entrance * exit,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: groundBottom - 10,
          left: `calc(50% + ${traverseX * 0.4}px)`,
          width: figureWidth * 0.62,
          height: 26,
          borderRadius: "50%",
          background: "radial-gradient(ellipse, rgba(20,16,10,0.30), rgba(20,16,10,0) 70%)",
          transform: `translateX(-50%) scaleX(${shadowSquash})`,
          opacity: entrance * exit * 0.9,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: groundBottom - 4,
          left: "50%",
          transform: `translate(calc(-50% + ${traverseX}px), ${-bob * entrance}px) rotate(${lean * 0.35}deg) scale(${0.97 + entrance * 0.03})`,
          transformOrigin: "50% 100%",
          opacity: entrance * exit,
        }}
      >
        <svg
          viewBox="0 0 340 180"
          style={{ width: figureWidth * 0.9, height: figureWidth * 0.9 * (180 / 340), overflow: "visible", position: "absolute", left: "62%", top: 0, transform: "translateX(-50%)" }}
        >
          {action === "think" ? <ThoughtBubbles frame={frame} fps={fps} /> : null}
        </svg>
        <Peep
          style={{ width: figureWidth, height: figureHeight, display: "block" }}
          viewBox={{ x: "-300", y: "0", width: "1400", height: "3050" }}
          body={body}
          face={face}
          hair="ShortVolumed"
          facialHair="Chin"
          accessory="GlassRoundThick"
          strokeColor={INK}
          backgroundColor={accent}
        />
      </div>
    </AbsoluteFill>
  );
};
