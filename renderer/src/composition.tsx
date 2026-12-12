import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { getTotalDurationInFrames, type SceneSpec, type VideoProps } from "./contracts";
import { getProfile } from "./profiles";
import { SceneRenderer } from "./scenes";

export type { VideoProps } from "./contracts";

const SceneSequence: React.FC<{ scenes: SceneSpec[]; portrait: boolean }> = ({
  scenes,
  portrait,
}) => {
  let from = 0;

  return (
    <>
      {scenes.map((scene) => {
        const startFrame = from;
        from += scene.durationInFrames;

        return (
          <Sequence
            key={scene.id}
            name={scene.id}
            from={startFrame}
            durationInFrames={scene.durationInFrames}
          >
            <SceneRenderer scene={scene} portrait={portrait} />
          </Sequence>
        );
      })}
    </>
  );
};

export const OpenMontageComposition: React.FC<VideoProps> = ({ scenes, profile }) => {
  const frame = useCurrentFrame();
  const { width } = getProfile(profile);
  const portrait = profile === "portrait";
  const totalDuration = getTotalDurationInFrames(scenes);
  const progress =
    (frame / Math.max(1, totalDuration - 1)) * 100;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(145deg, #101018 0%, #17172a 55%, #09090f 100%)",
        color: "#ffffff",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 75% 25%, rgba(95, 65, 190, 0.25), transparent 38%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: portrait ? 90 : 70,
          left: portrait ? 96 : 110,
          fontSize: Math.round(width * 0.018),
          letterSpacing: 5,
          color: "#b8a7ff",
          fontWeight: 700,
        }}
      >
        OPENMONTAGE
      </div>

      <SceneSequence scenes={scenes} portrait={portrait} />

      <div
        style={{
          position: "absolute",
          bottom: portrait ? 100 : 70,
          left: portrait ? 96 : 110,
          right: portrait ? 96 : 110,
          height: 6,
          background: "rgba(255,255,255,0.18)",
          borderRadius: 99,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: "100%",
            background: "#a58bff",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
