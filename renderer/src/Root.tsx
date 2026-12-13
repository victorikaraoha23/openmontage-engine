import React from "react";
import { Composition } from "remotion";
import { getTotalDurationInFrames } from "./contracts";
import { OpenMontageComposition, type VideoProps } from "./composition";
import { getProfile } from "./profiles";

const defaultProps: VideoProps = {
  profile: "portrait",
  scenes: [
    { id: "opening", type: "title", durationInFrames: 90, title: "OpenMontage", subtitle: "A deterministic video production engine." },
    { id: "first-point", type: "text", durationInFrames: 150, text: "Build videos from structured, reusable scenes." },
    { id: "line-art-demo", type: "line-art", durationInFrames: 300, title: "A character in motion", gait: "walk", accent: "#b34d3c" },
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
          durationInFrames={540}
          fps={30}
          width={dimensions.width}
          height={dimensions.height}
          defaultProps={{ ...defaultProps, profile }}
          calculateMetadata={({ props }) => ({ durationInFrames: getTotalDurationInFrames(props.scenes) })}
        />
      );
    })}
  </>
);
