import React from "react";
import { Composition } from "remotion";
import { OpenMontageComposition, type VideoProps } from "./composition";
import { getProfile } from "./profiles";

const defaultProps: VideoProps = {
  title: "OpenMontage",
  script: "A deterministic video production engine.",
  profile: "portrait",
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
        />
      );
    })}
  </>
);
