import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { SceneSpec } from "./contracts";

type SceneProps = {
  scene: SceneSpec;
  portrait: boolean;
};

const SceneFrame: React.FC<React.PropsWithChildren<{ durationInFrames: number }>> = ({
  durationInFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const fadeFrames = Math.min(12, Math.floor(durationInFrames / 2));
  const opacity =
    fadeFrames === 0
      ? 1
      : interpolate(
          frame,
          [0, fadeFrames, durationInFrames - fadeFrames, durationInFrames],
          [0, 1, 1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        padding: 24,
        opacity,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const SceneRenderer: React.FC<SceneProps> = ({ scene, portrait }) => {
  if (scene.type === "title") {
    return (
      <SceneFrame durationInFrames={scene.durationInFrames}>
        <div
          style={{
            fontSize: portrait ? 92 : 104,
            lineHeight: 1.08,
            fontWeight: 800,
            maxWidth: "92%",
          }}
        >
          {scene.title}
        </div>
        {scene.subtitle ? (
          <div
            style={{
              marginTop: 28,
              color: "#c8c2dc",
              fontSize: portrait ? 42 : 44,
              lineHeight: 1.25,
              maxWidth: "88%",
            }}
          >
            {scene.subtitle}
          </div>
        ) : null}
      </SceneFrame>
    );
  }

  return (
    <SceneFrame durationInFrames={scene.durationInFrames}>
      <div
        style={{
          fontSize: portrait ? 62 : 68,
          lineHeight: 1.25,
          fontWeight: 650,
          maxWidth: "92%",
        }}
      >
        {scene.text}
      </div>
    </SceneFrame>
  );
};
