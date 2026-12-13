import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import type {CaptionCue} from "../contracts";

const CaptionLayer: React.FC<{cues: CaptionCue[]}> = ({cues}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const active = cues.find(
    (cue) => frame >= cue.startFrame && frame < cue.startFrame + cue.durationInFrames,
  );
  if (!active) return null;

  const localFrame = frame - active.startFrame;
  const pop = spring({frame: localFrame, fps, config: {damping: 14, stiffness: 130}});
  const scale = interpolate(pop, [0, 1], [0.94, 1]);
  const opacity = interpolate(localFrame, [0, 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      <div
        style={{
          position: "absolute",
          bottom: height * 0.115,
          left: "8%",
          right: "8%",
          textAlign: "center",
          transform: `scale(${scale})`,
          transformOrigin: "50% 100%",
        }}
      >
        <span
          style={{
            display: "inline",
            color: "#ffffff",
            fontSize: Math.round(width * 0.048),
            lineHeight: 1.28,
            fontWeight: 700,
            opacity,
            WebkitTextStrokeWidth: Math.max(2, width * 0.0022),
            WebkitTextStrokeColor: "rgba(10,10,14,0.85)",
            paintOrder: "stroke fill",
            textShadow: "0 3px 14px rgba(0,0,0,0.45)",
          }}
        >
          {active.text}
        </span>
      </div>
    </AbsoluteFill>
  );
};

export default CaptionLayer;
