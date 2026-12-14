import React, {useEffect, useMemo, useState} from "react";
import {AbsoluteFill, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Lottie} from "@remotion/lottie";
import type {LottieAnimationData} from "@remotion/lottie";
import type {EnvironmentSpec} from "../environments/palettes";
import {environmentPalette} from "../environments/palettes";

type Json = unknown;

const cache = new Map<string, Promise<Json>>();

const recolor = (value: Json, rgb: [number, number, number]): Json => {
  if (Array.isArray(value)) {
    if (
      value.length === 4 &&
      value.every((component) => typeof component === "number" && component >= 0 && component <= 1)
    ) {
      return [rgb[0], rgb[1], rgb[2], 1];
    }
    return value.map((item) => recolor(item, rgb));
  }
  if (value && typeof value === "object") {
    const next: Record<string, Json> = {};
    for (const [key, item] of Object.entries(value as Record<string, Json>)) {
      next[key] = recolor(item, rgb);
    }
    return next;
  }
  return value;
};

const hexToRgb = (hex: string): [number, number, number] => {
  const normalized = hex.replace("#", "");
  return [
    parseInt(normalized.slice(0, 2), 16) / 255,
    parseInt(normalized.slice(2, 4), 16) / 255,
    parseInt(normalized.slice(4, 6), 16) / 255,
  ];
};

const loadAnimationData = (src: string): Promise<Json> => {
  const existing = cache.get(src);
  if (existing) return existing;
  const promise = fetch(staticFile(src)).then((response) => {
    if (!response.ok) throw new Error(`Failed to load Lottie asset "${src}".`);
    return response.json() as Promise<Json>;
  });
  cache.set(src, promise);
  return promise;
};

type LottieIconSceneProps = {
  durationInFrames: number;
  icon: string;
  title?: string;
  environment?: EnvironmentSpec;
};

export const LottieIconScene: React.FC<LottieIconSceneProps> = ({
  durationInFrames,
  icon,
  title,
  environment,
}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const [handle] = useState(() => delayRender(`lottie-${icon}`));
  const [rawData, setRawData] = useState<LottieAnimationData | null>(null);

  useEffect(() => {
    let active = true;
    loadAnimationData(`lottie/${icon}.json`)
      .then((data) => {
        if (!active) return;
        setRawData(data as LottieAnimationData);
        continueRender(handle);
      })
      .catch(() => {
        if (!active) return;
        setRawData(null);
        continueRender(handle);
      });
    return () => {
      active = false;
    };
  }, [icon, handle]);

  const palette = environment ? environmentPalette(environment.time) : null;
  const ink = palette ? palette.ink : "#16130f";
  const animationData = useMemo(
    () => (rawData ? (recolor(rawData, hexToRgb(ink)) as LottieAnimationData) : null),
    [rawData, ink],
  );

  const fadeFrames = Math.min(12, Math.floor(durationInFrames / 2));
  const opacity = fadeFrames === 0 ? 1 : interpolate(
    frame,
    [0, fadeFrames, durationInFrames - fadeFrames, durationInFrames],
    [0, 1, 1, 0],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"},
  );

  const entrance = interpolate(frame, [0, Math.min(15, durationInFrames - 1)], [0.72, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const iconSize = Math.round(width * 0.34);

  return (
    <AbsoluteFill style={{opacity, overflow: "hidden"}}>
      <div
        style={{
          position: "absolute",
          top: "30%",
          left: "50%",
          transform: `translate(-50%, -50%) scale(${entrance})`,
          width: iconSize,
          height: iconSize,
        }}
      >
        {animationData ? <Lottie animationData={animationData} loop style={{width: "100%", height: "100%"}} /> : null}
      </div>
      {title ? (
        <div
          style={{
            position: "absolute",
            top: "52%",
            left: "50%",
            transform: "translate(-50%, 0)",
            width: "78%",
            textAlign: "center",
            color: ink,
            fontSize: Math.round(width * 0.052),
            lineHeight: 1.22,
            fontWeight: 700,
          }}
        >
          {title}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
