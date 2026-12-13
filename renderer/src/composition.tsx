import React from "react";
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Loop,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { getTotalDurationInFrames, type SceneSpec, type VideoProps } from "./contracts";
import { getProfile } from "./profiles";
import { SceneRenderer } from "./scenes";

export type { VideoProps } from "./contracts";

const BackgroundAudio: React.FC<{
  src: string;
  volume: number;
  totalDurationInFrames: number;
}> = ({ src, volume, totalDurationInFrames }) => {
  const frame = useCurrentFrame();
  const fadeOut = interpolate(
    frame,
    [Math.max(0, totalDurationInFrames - 45), Math.max(1, totalDurationInFrames - 1)],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <Loop durationInFrames={totalDurationInFrames}>
      <Audio src={staticFile(src)} volume={volume * fadeOut} />
    </Loop>
  );
};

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

export const OpenMontageComposition: React.FC<VideoProps> = ({ scenes, profile, audio }) => {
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

      {audio ? (
        <BackgroundAudio
          src={audio.src}
          volume={audio.volume ?? 0.4}
          totalDurationInFrames={totalDuration}
        />
      ) : null}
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
