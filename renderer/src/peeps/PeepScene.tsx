import React, {useMemo} from "react";
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import type {EnvironmentSpec} from "../environments/palettes";

export const PEEP_CHARACTERS = [
  "peep-3",
  "peep-23",
  "peep-41",
  "peep-58",
  "peep-70",
  "peep-standing-1",
  "peep-standing-8",
  "peep-standing-15",
  "peep-standing-22",
] as const;

export type PeepCharacterId = (typeof PEEP_CHARACTERS)[number];

export const isPeepCharacter = (value: string): value is PeepCharacterId =>
  (PEEP_CHARACTERS as readonly string[]).includes(value);

export const isPeepPose = (value: string): value is "bust" | "standing" =>
  value === "bust" || value === "standing";

type PeepSceneProps = {
  durationInFrames: number;
  character: string;
  pose: "bust" | "standing";
  title?: string;
  environment?: EnvironmentSpec;
};

const deterministicSeed = (value: string): number => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash % 997;
};

export const PeepScene: React.FC<PeepSceneProps> = ({
  durationInFrames,
  character,
  pose,
  title,
  environment,
}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const seed = useMemo(() => deterministicSeed(character), [character]);

  const entrance = interpolate(frame, [0, Math.min(16, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rise = interpolate(entrance, [0, 1], [40, 0]);

  const bob = Math.sin((frame / fps) * 1.35 + seed) * (pose === "standing" ? 5 : 3.5);
  const sway = Math.sin((frame / fps) * 0.8 + seed * 1.7) * 1.6;

  const night = environment?.time === "night";
  const fadeFrames = Math.min(12, Math.floor(durationInFrames / 2));
  const opacity = fadeFrames === 0 ? 1 : interpolate(
    frame,
    [0, fadeFrames, durationInFrames - fadeFrames, durationInFrames],
    [0, 1, 1, 0],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"},
  );

  const standing = pose === "standing";
  const figureWidth = standing ? width * 0.62 : width * 0.5;
  const figureHeight = standing
    ? figureWidth * (715 / 213)
    : figureWidth * (324 / 240);
  const maxFigureHeight = standing ? height * 0.58 : height * 0.52;
  const scale = Math.min(1, maxFigureHeight / figureHeight);
  const bottomOffset = standing ? height * 0.24 : height * 0.3;

  const ink = environment ? undefined : "#16130f";

  return (
    <AbsoluteFill style={{opacity, overflow: "hidden"}}>
      <div
        style={{
          position: "absolute",
          bottom: bottomOffset,
          left: "50%",
          transform: `translate(-50%, ${rise + bob}px) rotate(${sway * 0.25}deg) scale(${scale})`,
          transformOrigin: "50% 100%",
          filter: night ? "invert(1)" : undefined,
        }}
      >
        <Img
          src={staticFile(`peeps/${character}.svg`)}
          style={{
            width: figureWidth,
            height: figureHeight,
            objectFit: "contain",
            objectPosition: "bottom",
          }}
        />
      </div>
      <div
        style={{
          position: "absolute",
          bottom: bottomOffset - 14,
          left: "50%",
          transform: `translateX(-50%) scaleX(${1.1 + sway / 60})`,
          width: figureWidth * 0.7 * scale,
          height: 26,
          borderRadius: "50%",
          background: night
            ? "radial-gradient(ellipse, rgba(255,255,255,0.28), transparent 70%)"
            : "radial-gradient(ellipse, rgba(0,0,0,0.24), transparent 70%)",
        }}
      />
      {title ? (
        <div
          style={{
            position: "absolute",
            top: height * 0.085,
            left: "10%",
            width: "80%",
            textAlign: "center",
            color: ink ?? (night ? "#f2efe6" : "#16130f"),
            fontSize: Math.round(width * 0.042),
            lineHeight: 1.25,
            fontWeight: 600,
            opacity: 0.92,
          }}
        >
          {title}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
