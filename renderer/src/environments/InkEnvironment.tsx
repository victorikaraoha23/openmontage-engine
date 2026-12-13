import React from "react";
import { environmentPalette, SETTING_LABEL } from "./palettes";
import type { EnvironmentSpec, EnvironmentSetting, EnvironmentTime } from "./palettes";

export type { EnvironmentSpec };

export const isEnvironmentSpec = (value: unknown): value is EnvironmentSpec => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.setting === "string" &&
    ["room", "city", "nature", "sky", "space"].includes(candidate.setting) &&
    typeof candidate.time === "string" &&
    ["day", "dusk", "night"].includes(candidate.time)
  );
};

const USER_WIDTH = 1600;
const USER_HEIGHT = 900;

const hash = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

type PainterContext = {
  frame: number;
  fps: number;
  palette: ReturnType<typeof environmentPalette>;
  groundY: number;
};

const hatchGround = (ctx: PainterContext): React.ReactNode => {
  const marks = Array.from({ length: 40 }, (_, i) => {
    const x = i * 40 + 10 + hash(i + 7) * 12;
    const depth = 6 + hash(i + 91) * 6;
    return `M${x.toFixed(1)} ${ctx.groundY} v${depth.toFixed(1)}`;
  }).join(" ");
  return (
    <g>
      <path d={`M0 ${ctx.groundY} H${USER_WIDTH}`} stroke={ctx.palette.ink} strokeWidth={2} fill="none" />
      <path d={marks} stroke={ctx.palette.inkFaint} strokeWidth={1.2} fill="none" />
    </g>
  );
};

const celestial = (ctx: PainterContext): React.ReactNode => {
  const night = ctx.palette.paper === environmentPalette("night").paper;
  const cx = 1240 + hash(3) * 160;
  const cy = 120 + hash(11) * 90;
  if (night) {
    const stars = Array.from({ length: 46 }, (_, i) => {
      const x = hash(i * 3 + 1) * USER_WIDTH;
      const y = hash(i * 3 + 2) * (ctx.groundY - 220);
      const twinkle = 0.55 + 0.45 * Math.sin(ctx.frame / ctx.fps * (1 + hash(i) * 2) + i);
      return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(0.9 + hash(i * 5) * 1.6).toFixed(2)} fill={ctx.palette.ink} opacity={(0.35 + twinkle * 0.5).toFixed(2)} />;
    });
    return (
      <g>
        <path d={`M${cx} ${cy} a46 46 0 1 0 0.1 0 Z M${cx + 14} ${cy - 26} a34 34 0 1 1 -0.1 0 Z`} fill={ctx.palette.ink} fillRule="evenodd" />
        {stars}
      </g>
    );
  }
  return (
    <g>
      <circle cx={cx} cy={cy} r={44} fill="none" stroke={ctx.palette.ink} strokeWidth={2.4} />
      {Array.from({ length: 8 }, (_, i) => {
        const angle = (i / 8) * Math.PI * 2;
        const inner = 52;
        const outer = 62 + hash(i + 17) * 10;
        return (
          <path
            key={i}
            d={`M${(cx + Math.cos(angle) * inner).toFixed(1)} ${(cy + Math.sin(angle) * inner).toFixed(1)} L${(cx + Math.cos(angle) * outer).toFixed(1)} ${(cy + Math.sin(angle) * outer).toFixed(1)}`}
            stroke={ctx.palette.ink}
            strokeWidth={2}
          />
        );
      })}
    </g>
  );
};

const streetLamp = (ctx: PainterContext, x: number, scale: number): React.ReactNode => (
  <g key={`lamp-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
    <path d="M0 0 v-120" stroke={ctx.palette.ink} strokeWidth={3} fill="none" />
    <path d="M0 -120 q0 -16 16 -16 h6" stroke={ctx.palette.ink} strokeWidth={3} fill="none" />
    <path d="M22 -136 l14 18 h-28 Z" fill={ctx.palette.accent} stroke={ctx.palette.ink} strokeWidth={1.6} />
    <path d="M0 0 h-10 M0 0 h10" stroke={ctx.palette.ink} strokeWidth={4} />
  </g>
);

const roundTree = (ctx: PainterContext, x: number, scale: number, seed: number): React.ReactNode => (
  <g key={`tree-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
    <path d={`M0 0 v-${52 + hash(seed) * 20}`} stroke={ctx.palette.ink} strokeWidth={4} fill="none" />
    <circle cx={0} cy={-(78 + hash(seed) * 16)} r={26 + hash(seed + 3) * 10} fill="none" stroke={ctx.palette.ink} strokeWidth={2.2} />
    <circle cx={-14} cy={-(70 + hash(seed + 5) * 10)} r={16} fill="none" stroke={ctx.palette.inkFaint} strokeWidth={1.6} />
    <circle cx={15} cy={-(72 + hash(seed + 9) * 10)} r={14} fill="none" stroke={ctx.palette.inkFaint} strokeWidth={1.6} />
  </g>
);

const pine = (ctx: PainterContext, x: number, scale: number, seed: number): React.ReactNode => {
  const height = 84 + hash(seed) * 40;
  return (
    <g key={`pine-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
      <path d={`M0 0 v-${height * 0.35}`} stroke={ctx.palette.ink} strokeWidth={3.4} fill="none" />
      <path d={`M-26 ${-height * 0.3} L0 ${-height} L26 ${-height * 0.3} M-20 ${-height * 0.55} L0 ${-height * 1.12} L20 ${-height * 0.55}`} stroke={ctx.palette.ink} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
    </g>
  );
};

const bush = (ctx: PainterContext, x: number, scale: number, seed: number): React.ReactNode => (
  <g key={`bush-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
    <path
      d={`M-22 0 q4 -16 14 -14 q4 -12 14 -6 q12 -4 12 10 q8 4 2 10 Z`}
      fill="none"
      stroke={ctx.palette.inkSoft}
      strokeWidth={2}
      transform={`translate(${(hash(seed) - 0.5) * 6} 0)`}
    />
  </g>
);

const birdFlock = (ctx: PainterContext, baseY: number): React.ReactNode => {
  const flap = Math.sin(ctx.frame / ctx.fps * 6);
  return (
    <g>
      {Array.from({ length: 5 }, (_, i) => {
        const drift = ((ctx.frame / ctx.fps) * (14 + i * 4) + hash(i + 31) * USER_WIDTH) % (USER_WIDTH + 200) - 100;
        const y = baseY + hash(i + 37) * 90;
        const span = 11 + hash(i + 41) * 7;
        return (
          <path
            key={i}
            d={`M${drift - span} ${y + flap * 3} Q${drift - span / 2} ${y - 5 - flap * 3} ${drift} ${y} Q${drift + span / 2} ${y - 5 - flap * 3} ${drift + span} ${y + flap * 3}`}
            stroke={ctx.palette.ink}
            strokeWidth={2}
            fill="none"
          />
        );
      })}
    </g>
  );
};

const cloudBand = (ctx: PainterContext, y: number, seed: number, driftSpeed: number): React.ReactNode => {
  const drift = ((ctx.frame / ctx.fps) * driftSpeed) % (USER_WIDTH + 400);
  return (
    <g opacity={0.75}>
      {Array.from({ length: 4 }, (_, i) => {
        const x = ((hash(seed + i) * (USER_WIDTH + 400)) + drift) % (USER_WIDTH + 400) - 200;
        const w = 90 + hash(seed + i + 13) * 120;
        const cy = y + hash(seed + i + 29) * 40;
        return (
          <path
            key={i}
            d={`M${x} ${cy} q${w * 0.18} ${-34} ${w * 0.42} ${-22} q${w * 0.2} ${-26} ${w * 0.5} ${-8} q${w * 0.26} ${2} ${w * 0.08} ${30} Z`}
            fill="none"
            stroke={ctx.palette.inkFaint}
            strokeWidth={2}
          />
        );
      })}
    </g>
  );
};

const rain = (ctx: PainterContext): React.ReactNode => (
  <g opacity={0.6}>
    {Array.from({ length: 42 }, (_, i) => {
      const speed = 620 + hash(i + 61) * 240;
      const x = hash(i + 67) * USER_WIDTH;
      const y = ((hash(i + 71) * USER_HEIGHT + (ctx.frame / ctx.fps) * speed) % (USER_HEIGHT + 60)) - 30;
      return <path key={i} d={`M${x} ${y} l${-7} 22`} stroke={ctx.palette.inkSoft} strokeWidth={1.5} />;
    })}
  </g>
);

const cityRecipe = (ctx: PainterContext): React.ReactNode => {
  const farRow = Array.from({ length: 14 }, (_, i) => {
    const w = 60 + hash(i * 7 + 2) * 80;
    const h = 180 + hash(i * 7 + 5) * 240;
    const x = i * 118 - 20;
    return { x, w, h };
  });
  const nearRow = Array.from({ length: 9 }, (_, i) => {
    const w = 90 + hash(i * 13 + 3) * 110;
    const h = 260 + hash(i * 13 + 9) * 300;
    const x = i * 186 - 30;
    return { x, w, h };
  });
  return (
    <g>
      <g opacity={0.45}>
        {farRow.map((b, i) => (
          <g key={i}>
            <rect x={b.x} y={ctx.groundY - b.h} width={b.w} height={b.h} fill="none" stroke={ctx.palette.inkFaint} strokeWidth={1.6} />
            <rect x={b.x + b.w - 22} y={ctx.groundY - b.h + 14} width={12} height={b.h - 28} fill="none" stroke={ctx.palette.inkFaint} strokeWidth={1} />
          </g>
        ))}
      </g>
      {nearRow.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={ctx.groundY - b.h} width={b.w} height={b.h} fill={ctx.palette.paper} stroke={ctx.palette.ink} strokeWidth={2} />
          {Array.from({ length: Math.floor(b.h / 56) }, (_, row) =>
            Array.from({ length: Math.floor(b.w / 46) }, (_, col) => {
              const lit = hash(i * 97 + row * 13 + col * 7) > 0.45;
              const wx = b.x + 14 + col * 46;
              const wy = ctx.groundY - b.h + 20 + row * 56;
              if (wy > ctx.groundY - 40) return null;
              return (
                <rect
                  key={`${row}-${col}`}
                  x={wx}
                  y={wy}
                  width={18}
                  height={26}
                  fill={lit && ctx.palette.paper !== environmentPalette("day").paper ? ctx.palette.accent : "none"}
                  stroke={ctx.palette.ink}
                  strokeWidth={1.2}
                  opacity={lit ? 0.85 : 0.7}
                />
              );
            }),
          )}
        <path d={`M${b.x} ${ctx.groundY - b.h} h${b.w}`} stroke={ctx.palette.ink} strokeWidth={3} />
      </g>
      ))}
      {Array.from({ length: 4 }, (_, i) => streetLamp(ctx, 180 + i * 420, 0.9))}
      {hatchGround(ctx)}
    </g>
  );
};

const natureRecipe = (ctx: PainterContext): React.ReactNode => (
  <g>
    {celestial(ctx)}
    <g opacity={0.5}>
      {Array.from({ length: 7 }, (_, i) => pine(ctx, 90 + i * 240 + hash(i + 3) * 60, 1.25, i * 17 + 1))}
    </g>
    <g opacity={0.8}>
      {Array.from({ length: 6 }, (_, i) => roundTree(ctx, 140 + i * 270 + hash(i + 23) * 80, 1.1, i * 29 + 5))}
    </g>
    {Array.from({ length: 8 }, (_, i) => bush(ctx, 60 + i * 210 + hash(i + 43) * 70, 1, i * 31 + 7))}
    {birdFlock(ctx, 150)}
    {hatchGround(ctx)}
  </g>
);

const skyRecipe = (ctx: PainterContext): React.ReactNode => (
  <g>
    {celestial(ctx)}
    {cloudBand(ctx, 160, 5, 10)}
    {cloudBand(ctx, 320, 41, 18)}
    {birdFlock(ctx, 260)}
    <path d={`M0 ${ctx.groundY} H${USER_WIDTH}`} stroke={ctx.palette.inkFaint} strokeWidth={1.6} opacity={0.5} />
    {Array.from({ length: 10 }, (_, i) => {
      const x = 80 + i * 160 + hash(i + 53) * 60;
      return <path key={i} d={`M${x} ${ctx.groundY - 6} q10 -8 20 0`} stroke={ctx.palette.inkFaint} strokeWidth={1.4} fill="none" />;
    })}
  </g>
);

const spaceRecipe = (ctx: PainterContext): React.ReactNode => {
  const stars = Array.from({ length: 90 }, (_, i) => {
    const x = hash(i * 3 + 101) * USER_WIDTH;
    const y = hash(i * 3 + 107) * (USER_HEIGHT - 140);
    const twinkle = 0.5 + 0.5 * Math.sin(ctx.frame / ctx.fps * (1 + hash(i) * 2.4) + i * 1.3);
    return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(0.8 + hash(i * 7) * 1.7).toFixed(2)} fill={ctx.palette.ink} opacity={(0.3 + twinkle * 0.6).toFixed(2)} />;
  });
  const planetY = USER_HEIGHT + 320;
  return (
    <g>
      {stars}
      <path
        d={`M${USER_WIDTH * 0.16} ${planetY} A560 560 0 0 1 ${USER_WIDTH * 0.84 + 220} ${planetY}`}
        stroke={ctx.palette.ink}
        strokeWidth={2.6}
        fill="none"
      />
      <path
        d={`M${USER_WIDTH * 0.3} ${planetY - 96} A640 640 0 0 1 ${USER_WIDTH * 0.78} ${planetY - 60}`}
        stroke={ctx.palette.accent}
        strokeWidth={2}
        fill="none"
        opacity={0.7}
      />
      {Array.from({ length: 3 }, (_, i) => {
        const x = 200 + i * 520 + hash(i + 131) * 160;
        const y = 160 + hash(i + 137) * 220;
        const drift = (ctx.frame / ctx.fps) * (6 + i * 3);
        return <circle key={i} cx={((x + drift) % USER_WIDTH).toFixed(1)} cy={y} r={4 + hash(i + 141) * 4} fill="none" stroke={ctx.palette.inkFaint} strokeWidth={1.4} />;
      })}
      <path d={`M0 ${USER_HEIGHT - 90} H${USER_WIDTH}`} stroke={ctx.palette.inkFaint} strokeWidth={1.2} opacity={0.35} />
    </g>
  );
};

const roomRecipe = (ctx: PainterContext): React.ReactNode => {
  const night = ctx.palette.paper === environmentPalette("night").paper;
  return (
    <g>
      <path d={`M120 ${ctx.groundY - 320} h300 v240 h-300 Z`} fill="none" stroke={ctx.palette.ink} strokeWidth={2.6} />
      <path d={`M270 ${ctx.groundY - 320} v240 M120 ${ctx.groundY - 200} h300`} stroke={ctx.palette.ink} strokeWidth={1.6} />
      {night
        ? Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx={140 + hash(i + 151) * 260} cy={ctx.groundY - 310 + hash(i + 157) * 100} r={1.6} fill={ctx.palette.ink} opacity={0.8} />
          ))
        : null}
      <path d={`M120 ${ctx.groundY - 320} v240 M420 ${ctx.groundY - 320} v240`} stroke={ctx.palette.ink} strokeWidth={3.4} />
      <g transform={`translate(1010 0)`}>
        <path d={`M0 ${ctx.groundY - 360} v300 M0 ${ctx.groundY - 360} q40 -12 44 22`} stroke={ctx.palette.ink} strokeWidth={3} fill="none" />
        <path d={`M-26 ${ctx.groundY - 330} l52 30 l-52 30 Z`} fill={ctx.palette.accent} stroke={ctx.palette.ink} strokeWidth={1.6} />
        <path d={`M-70 ${ctx.groundY - 60} h140`} stroke={ctx.palette.ink} strokeWidth={2} opacity={0.6} />
      </g>
      <path d={`M520 ${ctx.groundY - 150} q26 -50 80 -34 l90 10 q22 4 20 26 l-4 148`} fill="none" stroke={ctx.palette.inkSoft} strokeWidth={2.2} />
      <path d={`M540 ${ctx.groundY - 96} h150`} stroke={ctx.palette.inkSoft} strokeWidth={2} />
      {hatchGround(ctx)}
    </g>
  );
};

const WEATHER_BY_SETTING: Record<EnvironmentSetting, "none" | "rain" | "stars"> = {
  room: "none",
  city: "rain",
  nature: "none",
  sky: "none",
  space: "none",
};

export const InkEnvironment: React.FC<{
  spec: EnvironmentSpec;
  groundYFraction: number;
  frame: number;
  fps: number;
  withWeather?: boolean;
}> = ({ spec, groundYFraction, frame, fps, withWeather = true }) => {
  const palette = environmentPalette(spec.time);
  const ctx: PainterContext = {
    frame,
    fps,
    palette,
    groundY: groundYFraction * USER_HEIGHT,
  };
  const recipe =
    spec.setting === "city" ? cityRecipe(ctx)
    : spec.setting === "nature" ? natureRecipe(ctx)
    : spec.setting === "sky" ? skyRecipe(ctx)
    : spec.setting === "space" ? spaceRecipe(ctx)
    : roomRecipe(ctx);
  const weather = withWeather && WEATHER_BY_SETTING[spec.setting] === "rain" ? rain(ctx) : null;
  return (
    <svg
      viewBox={`0 0 ${USER_WIDTH} ${USER_HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      style={{ position: "absolute", width: "100%", height: "100%" }}
      role="img"
      aria-label={`${SETTING_LABEL[spec.setting]} environment, ${spec.time}`}
    >
      <rect x={0} y={0} width={USER_WIDTH} height={USER_HEIGHT} fill={palette.paper} />
      {recipe}
      {weather}
    </svg>
  );
};

export const EnvironmentLayer: React.FC<{
  spec: EnvironmentSpec;
  groundYFraction: number;
  frame: number;
  fps: number;
}> = ({ spec, groundYFraction, frame, fps }) => (
  <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
    <InkEnvironment spec={spec} groundYFraction={groundYFraction} frame={frame} fps={fps} />
  </div>
);

export const ENVIRONMENT_GROUND_FRACTIONS = {
  character: 0.745,
  lineArt: 0.664,
  text: 0.86,
} as const;
