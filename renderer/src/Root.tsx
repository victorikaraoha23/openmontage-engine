import React from "react";
import { Composition } from "remotion";
import { getTotalDurationInFrames } from "./contracts";
import { OpenMontageComposition, type VideoProps } from "./composition";
import { getProfile } from "./profiles";
import { WalkTest } from "./characters/WalkCycle";

const defaultProps: VideoProps = {
  profile: "portrait",
  scenes: [
    { id: "opening", type: "title", durationInFrames: 90, title: "OpenMontage", subtitle: "A deterministic video production engine." },
    { id: "first-point", type: "text", durationInFrames: 150, text: "Build videos from structured, reusable scenes." },
    { id: "character-demo", type: "character", durationInFrames: 300, character: "line-figure", action: "wave", expression: "happy", title: "Meet the character system" },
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
    <Composition
      id="WalkTest"
      component={WalkTest}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{}}
    />
  </>
);
