import React from "react";
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import {
  getTotalDurationInFrames,
  type AudioTrackSpec,
  type CaptionCue,
  type SceneSpec,
  type VideoProps,
  validateAudioTracks,
  validateCaptionCues,
} from "./contracts";
import { getProfile } from "./profiles";
import { SceneRenderer } from "./scenes";
import CaptionLayer from "./captions/CaptionLayer";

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

const FadedAudioTrack: React.FC<{ track: AudioTrackSpec }> = ({ track }) => {
  const frame = useCurrentFrame();
  let level = track.volume;
  if (track.fadeInFrames > 0) {
    level *= interpolate(
      frame,
      [0, track.fadeInFrames],
      [0, 1],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    );
  }
  if (track.fadeOutFrames > 0) {
    level *= interpolate(
      frame,
      [track.durationInFrames - track.fadeOutFrames, track.durationInFrames],
      [1, 0],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    );
  }
  return (
    <Audio
      src={staticFile(track.src)}
      loop={track.loop}
      volume={level}
    />
  );
};

const AudioTrackLayer: React.FC<{ track: AudioTrackSpec }> = ({ track }) => (
  <Sequence
    name={`audio-${track.kind}-${track.src}`}
    from={track.startFrame}
    durationInFrames={track.durationInFrames}
  >
    <FadedAudioTrack track={track} />
  </Sequence>
);

export const OpenMontageComposition: React.FC<VideoProps> = ({
  title,
  scenes,
  profile,
  audioTracks = [],
  captions = [],
  chrome = true,
}) => {
  const frame = useCurrentFrame();
  const { width } = getProfile(profile);
  const portrait = profile === "portrait";
  const totalDuration = getTotalDurationInFrames(scenes);
  validateAudioTracks(audioTracks, totalDuration);
  validateCaptionCues(captions, totalDuration);
  const progress = (frame / Math.max(1, totalDuration - 1)) * 100;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(145deg, #101018 0%, #17172a 55%, #09090f 100%)",
        color: "#ffffff",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {chrome ? (
        <>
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

          {title ? (
            <div
              style={{
                position: "absolute",
                top: portrait ? 142 : 112,
                left: portrait ? 96 : 110,
                right: portrait ? 96 : 110,
                zIndex: 5,
                fontSize: portrait ? 34 : 30,
                lineHeight: 1.15,
                fontWeight: 700,
                color: "#ffffff",
              }}
            >
              {title}
            </div>
          ) : null}
        </>
      ) : null}
      <SceneSequence scenes={scenes} portrait={portrait} />
      {audioTracks.map((track, index) => (
        <AudioTrackLayer key={`${track.kind}-${index}`} track={track} />
      ))}
      <CaptionLayer cues={captions} />

      {chrome ? (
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
      ) : null}
    </AbsoluteFill>
  );
};
