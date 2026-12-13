import React from "react";
import { Composition } from "remotion";
import { getTotalDurationInFrames } from "./contracts";
import { OpenMontageComposition, type VideoProps } from "./composition";
import { getProfile } from "./profiles";

const defaultProps: VideoProps = {
  profile: "portrait",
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
      id: "ink-demo",
      type: "ink",
      durationInFrames: 150,
      title: "Ideas take shape",
      strokes: [
        {
          id: "outer-loop",
          path: "M 180 360 C 220 130 510 80 720 220 C 900 340 780 560 530 570 C 300 580 120 500 180 360",
          stroke: "#a58bff",
          strokeWidth: 12,
          startFrame: 0,
        },
        {
          id: "inner-sweep",
          path: "M 280 390 C 370 250 520 250 650 390",
          stroke: "#c4b5fd",
          strokeWidth: 9,
          startFrame: 18,
        },
        {
          id: "accent",
          path: "M 460 430 L 520 485 L 640 340",
          stroke: "#ffffff",
          strokeWidth: 10,
          startFrame: 36,
        },
      ],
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
