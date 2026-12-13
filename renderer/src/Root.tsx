import React from "react";
import { Composition } from "remotion";
import { getTotalDurationInFrames } from "./contracts";
import { OpenMontageComposition, type VideoProps } from "./composition";
import { getProfile } from "./profiles";

const defaultProps: VideoProps = {
  profile: "portrait",
  audio: { src: "music/openmontage-default-loop.mp3", volume: 0.4 },
  scenes: [
    {
      id: "opening",
      type: "title",
      durationInFrames: 90,
      title: "OpenMontage",
      subtitle: "A deterministic video production engine.",
    },
    {
      id: "first-point",
      type: "text",
      durationInFrames: 150,
      text: "Build videos from structured, reusable scenes.",
    },
    {
      id: "second-point",
      type: "text",
      durationInFrames: 150,
      text: "Remotion controls every frame of the final composition.",
    },
  ],
};

export const RemotionRoot: React.FC = () => (
  <>
    {(["portrait", "landscape", "square"] as const).map((profile) => {
      const dimensions = getProfile(profile);
      return (
        <Composition
          key={profile}
          id={`OpenMontage-${profile}`}
          component={OpenMontageComposition}
          durationInFrames={390}
          fps={30}
          width={dimensions.width}
          height={dimensions.height}
          defaultProps={{ ...defaultProps, profile }}
          calculateMetadata={({ props }) => ({
            durationInFrames: getTotalDurationInFrames(props.scenes),
          })}
        />
      );
    })}
  </>
);
