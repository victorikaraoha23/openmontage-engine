import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { getProfile, type RenderProfile } from "./profiles";

export type VideoProps = {
  title: string;
  script: string;
  profile: RenderProfile;
};

export const OpenMontageComposition: React.FC<VideoProps> = ({
  title,
  script,
  profile,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = getProfile(profile);
  const isPortrait = profile === "portrait";
  const titleOpacity = interpolate(frame, [0, 18, 100, 120], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const bodyOpacity = interpolate(frame, [90, 120], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const bodyLines = script.trim().split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 12);
  const activeLine = Math.min(
    bodyLines.length - 1,
    Math.max(0, Math.floor(Math.max(0, frame - 120) / 35)),
  );

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(145deg, #101018 0%, #17172a 55%, #09090f 100%)",
        color: "#ffffff",
        fontFamily: "Arial, sans-serif",
        padding: isPortrait ? 96 : 110,
        justifyContent: "center",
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
          top: isPortrait ? 90 : 70,
          left: isPortrait ? 96 : 110,
          fontSize: Math.round(width * 0.018),
          letterSpacing: 5,
          color: "#b8a7ff",
          fontWeight: 700,
        }}
      >
        OPENMONTAGE
      </div>
      <div
        style={{
          opacity: titleOpacity,
          transform: `translateY(${interpolate(frame, [0, 24], [28, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })}px)`,
          fontSize: isPortrait ? 92 : 104,
          lineHeight: 1.08,
          fontWeight: 800,
          maxWidth: "90%",
          zIndex: 1,
        }}
      >
        {title}
      </div>
      <div
        style={{
          opacity: bodyOpacity,
          position: "absolute",
          left: isPortrait ? 96 : 110,
          right: isPortrait ? 96 : 110,
          top: "42%",
          fontSize: isPortrait ? 58 : 62,
          lineHeight: 1.25,
          fontWeight: 650,
          zIndex: 1,
        }}
      >
        {bodyLines[activeLine] ?? script}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: isPortrait ? 100 : 70,
          left: isPortrait ? 96 : 110,
          right: isPortrait ? 96 : 110,
          height: 6,
          background: "rgba(255,255,255,0.18)",
          borderRadius: 99,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${(frame / 539) * 100}%`,
            height: "100%",
            background: "#a58bff",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
