import React, { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { InkSceneSpec, SceneSpec } from "./contracts";

type SceneProps = {
  scene: SceneSpec;
  portrait: boolean;
};

type MotionSceneFrameProps = {
  durationInFrames: number;
  headline: string;
  body?: string;
  portrait: boolean;
  headlineFontSize: number;
};

const MotionSceneFrame: React.FC<MotionSceneFrameProps> = ({
  durationInFrames,
  headline,
  body,
  portrait,
  headlineFontSize,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const headlineRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const motifRef = useRef<SVGGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const nodesRef = useRef<SVGGElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  useLayoutEffect(() => {
    const timeline = gsap.timeline({ paused: true });

    if (headlineRef.current) {
      timeline.fromTo(
        headlineRef.current,
        { y: 64, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.68, ease: "power3.out" },
        0,
      );
    }

    if (bodyRef.current) {
      timeline.fromTo(
        bodyRef.current,
        { y: 28, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.58, ease: "power2.out" },
        0.2,
      );
    }

    if (motifRef.current) {
      timeline.fromTo(
        motifRef.current,
        { opacity: 0, scale: 0.82, rotation: -12, transformOrigin: "50% 50%" },
        {
          opacity: 0.9,
          scale: 1,
          rotation: 0,
          duration: 0.9,
          ease: "power2.out",
        },
        0,
      );
    }

    if (pathRef.current) {
      timeline.fromTo(
        pathRef.current,
        { strokeDashoffset: 700 },
        { strokeDashoffset: 0, duration: 1.05, ease: "power2.out" },
        0.12,
      );
    }

    if (nodesRef.current) {
      timeline.fromTo(
        Array.from(nodesRef.current.children),
        { scale: 0, opacity: 0, transformOrigin: "50% 50%" },
        {
          scale: 1,
          opacity: 1,
          duration: 0.36,
          stagger: 0.12,
          ease: "back.out(1.7)",
        },
        0.52,
      );
    }

    timelineRef.current = timeline;
    return () => {
      timeline.kill();
      timelineRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const timeline = timelineRef.current;
    if (!timeline) return;
    // GSAP is always sought from Remotion's frame clock; no wall-clock playback.
    timeline.time(Math.min(frame / fps, timeline.duration()), false);
  }, [frame, fps]);

  const fadeFrames = Math.min(12, Math.floor(durationInFrames / 2));
  const opacity =
    fadeFrames === 0
      ? 1
      : interpolate(
          frame,
          [0, fadeFrames, durationInFrames - fadeFrames, durationInFrames],
          [0, 1, 1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        padding: portrait ? 96 : 110,
        opacity,
        overflow: "hidden",
      }}
    >
      <svg
        viewBox="0 0 800 500"
        aria-hidden="true"
        style={{
          position: "absolute",
          width: portrait ? "82%" : "68%",
          height: portrait ? "48%" : "70%",
          right: portrait ? "-8%" : "-4%",
          bottom: portrait ? "12%" : "4%",
          overflow: "visible",
          pointerEvents: "none",
        }}
      >
        <g ref={motifRef}>
          <path
            ref={pathRef}
            d="M 60 360 C 190 80, 390 440, 520 170 S 700 120, 760 40"
            fill="none"
            stroke="#9b83ff"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="700"
            strokeDashoffset="700"
            opacity="0.8"
          />
          <circle cx="520" cy="170" r="108" fill="none" stroke="#9b83ff" strokeWidth="2" opacity="0.25" />
          <circle cx="520" cy="170" r="72" fill="none" stroke="#9b83ff" strokeWidth="2" opacity="0.35" />
          <g ref={nodesRef}>
            <circle cx="60" cy="360" r="13" fill="#c4b5fd" />
            <circle cx="520" cy="170" r="16" fill="#c4b5fd" />
            <circle cx="760" cy="40" r="11" fill="#c4b5fd" />
          </g>
        </g>
      </svg>

      <div
        ref={headlineRef}
        style={{
          position: "relative",
          zIndex: 1,
          fontSize: headlineFontSize,
          lineHeight: 1.08,
          fontWeight: 800,
          maxWidth: "92%",
          opacity: 0,
          willChange: "transform, opacity",
        }}
      >
        {headline}
      </div>
      {body ? (
        <div
          ref={bodyRef}
          style={{
            position: "relative",
            zIndex: 1,
            marginTop: 28,
            color: "#c8c2dc",
            fontSize: portrait ? 42 : 44,
            lineHeight: 1.25,
            maxWidth: "88%",
            opacity: 0,
            willChange: "transform, opacity",
          }}
        >
          {body}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const InkMotionScene: React.FC<{ scene: InkSceneSpec; portrait: boolean }> = ({
  scene,
  portrait,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  useLayoutEffect(() => {
    const timeline = gsap.timeline({ paused: true });
    const revealDuration = Math.max(0.2, Math.min(1.25, (scene.durationInFrames / fps) * 0.45));

    scene.strokes.forEach((stroke, index) => {
      const path = pathRefs.current[index];
      if (!path) return;

      const length = path.getTotalLength();
      const startSeconds = (stroke.startFrame ?? index * 8) / fps;
      timeline.fromTo(
        path,
        { strokeDasharray: length, strokeDashoffset: length },
        {
          strokeDasharray: length,
          strokeDashoffset: 0,
          duration: revealDuration,
          ease: "power2.inOut",
        },
        startSeconds,
      );
    });

    timelineRef.current = timeline;
    return () => {
      timeline.kill();
      timelineRef.current = null;
    };
  }, [scene, fps]);

  useLayoutEffect(() => {
    const timeline = timelineRef.current;
    if (!timeline) return;
    // Seeking by frame keeps path reveals deterministic during parallel rendering.
    timeline.time(Math.min(frame / fps, timeline.duration()), false);
  }, [frame, fps]);

  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: portrait ? 96 : 110 }}>
      {scene.title ? (
        <div
          style={{
            position: "absolute",
            top: portrait ? "18%" : "14%",
            left: portrait ? 96 : 110,
            right: portrait ? 96 : 110,
            fontSize: portrait ? 66 : 72,
            lineHeight: 1.1,
            fontWeight: 800,
            color: "#ffffff",
          }}
        >
          {scene.title}
        </div>
      ) : null}
      <svg
        viewBox="0 0 1000 700"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        style={{
          width: "100%",
          height: portrait ? "58%" : "72%",
          overflow: "visible",
        }}
      >
        {scene.strokes.map((stroke, index) => (
          <path
            key={stroke.id}
            ref={(element) => {
              pathRefs.current[index] = element;
            }}
            d={stroke.path}
            fill="none"
            stroke={stroke.stroke}
            strokeWidth={stroke.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const SceneRenderer: React.FC<SceneProps> = ({ scene, portrait }) => {
  if (scene.type === "title") {
    return (
      <MotionSceneFrame
        durationInFrames={scene.durationInFrames}
        headline={scene.title}
        body={scene.subtitle}
        portrait={portrait}
        headlineFontSize={portrait ? 92 : 104}
      />
    );
  }

  if (scene.type === "ink") {
    return <InkMotionScene scene={scene} portrait={portrait} />;
  }

  return (
    <MotionSceneFrame
      durationInFrames={scene.durationInFrames}
      headline={scene.text}
      portrait={portrait}
      headlineFontSize={portrait ? 62 : 68}
    />
  );
};
