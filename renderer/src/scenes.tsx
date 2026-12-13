import React, { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { BlenderSequenceSceneSpec, SceneSpec } from "./contracts";
import { CharacterActor } from "./characters";
import { LineArtWalker } from "./line-art/LineArtWalker";
import { ENVIRONMENT_GROUND_FRACTIONS, EnvironmentLayer } from "./environments/InkEnvironment";
import { environmentPalette } from "./environments/palettes";
import { LottieIconScene } from "./lottie/LottieIconScene";
import { PeepScene } from "./peeps/PeepScene";

type SceneProps = { scene: SceneSpec; portrait: boolean };

const GROUND_BY_TYPE: Record<string, number> = {
  "line-art": ENVIRONMENT_GROUND_FRACTIONS.lineArt,
  character: ENVIRONMENT_GROUND_FRACTIONS.character,
  lottie: ENVIRONMENT_GROUND_FRACTIONS.lineArt,
  peep: ENVIRONMENT_GROUND_FRACTIONS.lineArt,
  text: ENVIRONMENT_GROUND_FRACTIONS.text,
};

const CinematicOverlay: React.FC<{ children: React.ReactNode; durationInFrames: number }> = ({
  children,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, durationInFrames], [1.0, 1.045], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${drift})`, transformOrigin: "50% 55%" }}>{children}</AbsoluteFill>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,0,0,0.16) 100%)",
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")",
          backgroundRepeat: "repeat",
          opacity: 0.05,
          mixBlendMode: "multiply",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};

type MotionSceneFrameProps = {
  durationInFrames: number;
  headline: string;
  body?: string;
  portrait: boolean;
  headlineFontSize: number;
  environment?: import("./environments/palettes").EnvironmentSpec;
};

const MotionSceneFrame: React.FC<MotionSceneFrameProps> = ({
  durationInFrames, headline, body, portrait, headlineFontSize, environment,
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
    if (headlineRef.current) timeline.fromTo(headlineRef.current, { y: 64, opacity: 0 }, { y: 0, opacity: 1, duration: 0.68, ease: "power3.out" }, 0);
    if (bodyRef.current) timeline.fromTo(bodyRef.current, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.58, ease: "power2.out" }, 0.2);
    if (motifRef.current) timeline.fromTo(motifRef.current, { opacity: 0, scale: 0.82, rotation: -12, transformOrigin: "50% 50%" }, { opacity: 0.9, scale: 1, rotation: 0, duration: 0.9, ease: "power2.out" }, 0);
    if (pathRef.current) timeline.fromTo(pathRef.current, { strokeDashoffset: 700 }, { strokeDashoffset: 0, duration: 1.05, ease: "power2.out" }, 0.12);
    if (nodesRef.current) timeline.fromTo(Array.from(nodesRef.current.children), { scale: 0, opacity: 0, transformOrigin: "50% 50%" }, { scale: 1, opacity: 1, duration: 0.36, stagger: 0.12, ease: "back.out(1.7)" }, 0.52);
    timelineRef.current = timeline;
    return () => { timeline.kill(); timelineRef.current = null; };
  }, []);

  useLayoutEffect(() => {
    const timeline = timelineRef.current;
    if (timeline) timeline.time(Math.min(frame / fps, timeline.duration()), false);
  }, [frame, fps]);

  const inkPalette = environment ? environmentPalette(environment.time) : null;
  const fadeFrames = Math.min(12, Math.floor(durationInFrames / 2));
  const opacity = fadeFrames === 0 ? 1 : interpolate(
    frame,
    [0, fadeFrames, durationInFrames - fadeFrames, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const ink = inkPalette ? inkPalette.ink : "#ffffff";
  const bodyColor = inkPalette ? inkPalette.inkSoft : "#c8c2dc";
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: portrait ? 96 : 110, opacity, overflow: "hidden", backgroundColor: "transparent" }}>
      {inkPalette ? null : (
        <svg viewBox="0 0 800 500" aria-hidden="true" style={{ position: "absolute", width: portrait ? "82%" : "68%", height: portrait ? "48%" : "70%", right: portrait ? "-8%" : "-4%", bottom: portrait ? "12%" : "4%", overflow: "visible", pointerEvents: "none" }}>
          <g ref={motifRef}>
            <path ref={pathRef} d="M 60 360 C 190 80, 390 440, 520 170 S 700 120, 760 40" fill="none" stroke="#9b83ff" strokeWidth="5" strokeLinecap="round" strokeDasharray="700" strokeDashoffset="700" opacity="0.8" />
            <circle cx="520" cy="170" r="108" fill="none" stroke="#9b83ff" strokeWidth="2" opacity="0.25" />
            <circle cx="520" cy="170" r="72" fill="none" stroke="#9b83ff" strokeWidth="2" opacity="0.35" />
            <g ref={nodesRef}><circle cx="60" cy="360" r="13" fill="#c4b5fd" /><circle cx="520" cy="170" r="16" fill="#c4b5fd" /><circle cx="760" cy="40" r="11" fill="#c4b5fd" /></g>
          </g>
        </svg>
      )}
      <div ref={headlineRef} style={{ position: "relative", zIndex: 1, fontSize: headlineFontSize, lineHeight: 1.08, fontWeight: 800, maxWidth: "92%", opacity: 0, willChange: "transform, opacity", color: ink, textShadow: inkPalette ? "none" : undefined }}>{headline}</div>
      {body ? <div ref={bodyRef} style={{ position: "relative", zIndex: 1, marginTop: 28, color: bodyColor, fontSize: portrait ? 42 : 44, lineHeight: 1.25, maxWidth: "88%", opacity: 0, willChange: "transform, opacity" }}>{body}</div> : null}
    </AbsoluteFill>
  );
};

type BlenderSequenceProps = { scene: BlenderSequenceSceneSpec };

const BlenderSequenceScene: React.FC<BlenderSequenceProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const offset = Math.min(
    scene.frameCount - 1,
    Math.floor((frame * scene.sourceFps) / fps),
  );
  const sourceFrame = scene.frameStart + offset;
  const assetPath = scene.srcPattern.replace(
    "{frame}",
    String(sourceFrame).padStart(4, "0"),
  );
  return (
    <AbsoluteFill>
      <Img src={staticFile(assetPath)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
    </AbsoluteFill>
  );
};

export const SceneRenderer: React.FC<SceneProps> = ({ scene, portrait }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (scene.type === "blender-sequence") return <BlenderSequenceScene scene={scene} />;

  const environment = "environment" in scene ? scene.environment : undefined;
  const groundFraction = environment ? GROUND_BY_TYPE[scene.type] : undefined;
  const sceneNode = (() => {
    if (scene.type === "title") return <MotionSceneFrame durationInFrames={scene.durationInFrames} headline={scene.title} body={scene.subtitle} portrait={portrait} headlineFontSize={portrait ? 92 : 104} />;
    if (scene.type === "line-art") return <LineArtWalker durationInFrames={scene.durationInFrames} title={scene.title} gaitKind={scene.gait} accent={scene.accent} environment={environment} />;
    if (scene.type === "lottie") return <LottieIconScene durationInFrames={scene.durationInFrames} icon={scene.icon} title={scene.title} environment={environment} />;
    if (scene.type === "peep") return <PeepScene durationInFrames={scene.durationInFrames} character={scene.character} pose={scene.pose} title={scene.title} environment={environment} />;
    if (scene.type === "character") {
      return (
        <CharacterActor
          durationInFrames={scene.durationInFrames}
          action={scene.action}
          expression={scene.expression ?? "neutral"}
          accent={scene.accent ?? "#b34d3c"}
          title={scene.title}
          environment={environment}
          speech={scene.speech}
        />
      );
    }
    return <MotionSceneFrame durationInFrames={scene.durationInFrames} headline={scene.text} portrait={portrait} headlineFontSize={portrait ? 62 : 68} environment={environment} />;
  })();

  if (!environment || groundFraction === undefined) {
    return (
      <CinematicOverlay durationInFrames={scene.durationInFrames}>{sceneNode}</CinematicOverlay>
    );
  }
  return (
    <CinematicOverlay durationInFrames={scene.durationInFrames}>
      <EnvironmentLayer spec={environment} groundYFraction={groundFraction} frame={frame} fps={fps} />
      {sceneNode}
    </CinematicOverlay>
  );
};
