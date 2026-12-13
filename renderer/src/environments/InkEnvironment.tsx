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

type Ctx = {
  frame: number;
  fps: number;
  time: EnvironmentTime;
  groundY: number;
  drift: number;
};

const SKY_STOPS: Record<EnvironmentTime, [string, string, string]> = {
  day: ["#cfe3ea", "#e9eef0", "#f9f4e7"],
  dusk: ["#d99a6c", "#e3b28a", "#f0d9bd"],
  night: ["#161d38", "#232c52", "#39406b"],
};

const GROUND_FILL: Record<EnvironmentTime, { near: string; far: string }> = {
  day: { near: "#b9c294", far: "#a3b481" },
  dusk: { near: "#8f7f66", far: "#7d725e" },
  night: { near: "#2b3350", far: "#232a45" },
};

const CITY_FILLS: Record<EnvironmentTime, { far: string; near: string[]; windowLit: string; windowDark: string }> = {
  day: { far: "#c4cdb9", near: ["#cbb9a0", "#b7a68e", "#a99b85", "#c0ad97"], windowLit: "#8f8676", windowDark: "#6e675a" },
  dusk: { far: "#a98d84", near: ["#a08274", "#8d7268", "#7c655e", "#94786c"], windowLit: "#f2c04c", windowDark: "#5c4d49" },
  night: { far: "#2c3357", near: ["#343c63", "#2d3557", "#272e4c", "#303a5e"], windowLit: "#f2c94c", windowDark: "#4a5178" },
};

const NATURE_FILLS: Record<EnvironmentTime, { hillFar: string; hillMid: string; canopy: string[]; trunk: string }> = {
  day: { hillFar: "#b9cd9a", hillMid: "#94ad6f", canopy: ["#6f9157", "#5d7f4a", "#7d9c60"], trunk: "#6b5138" },
  dusk: { hillFar: "#9c8a6b", hillMid: "#7e7254", canopy: ["#5e6e42", "#4f6038", "#6b7a4c"], trunk: "#55412e" },
  night: { hillFar: "#2c3452", hillMid: "#252c46", canopy: ["#1f2740", "#1a2136", "#242c47"], trunk: "#181d2e" },
};

const Cloud: React.FC<{ x: number; y: number; scale: number; fill: string; opacity?: number }> = ({ x, y, scale, fill, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
    <ellipse cx="0" cy="0" rx="62" ry="26" fill={fill} />
    <ellipse cx="-34" cy="6" rx="34" ry="18" fill={fill} />
    <ellipse cx="38" cy="4" rx="40" ry="20" fill={fill} />
    <ellipse cx="6" cy="-14" rx="36" ry="22" fill={fill} />
  </g>
);

const SunMoon: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const night = ctx.time === "night";
  const cx = 1250;
  const cy = 150;
  if (night) {
    return (
      <g>
        <circle cx={cx} cy={cy} r="120" fill="url(#moonGlow)" />
        <circle cx={cx} cy={cy} r="46" fill="#f4ecd4" />
        <circle cx={cx - 14} cy={cy - 10} r="9" fill="#d9cfae" opacity="0.7" />
        <circle cx={cx + 12} cy={cy + 14} r="6" fill="#d9cfae" opacity="0.7" />
        <circle cx={cx + 20} cy={cy - 18} r="5" fill="#d9cfae" opacity="0.6" />
      </g>
    );
  }
  const warm = ctx.time === "dusk";
  return (
    <g>
      <circle cx={cx} cy={cy} r="150" fill="url(#sunGlow)" />
      <circle cx={cx} cy={cy} r={warm ? 58 : 48} fill={warm ? "#f2b04c" : "#f7d879"} />
    </g>
  );
};

const Stars: React.FC<{ ctx: Ctx; count: number; maxY: number; seed: number }> = ({ ctx, count, maxY, seed }) => (
  <g>
    {Array.from({ length: count }, (_, i) => {
      const x = hash(i * 3 + seed) * USER_WIDTH;
      const y = hash(i * 3 + seed + 1) * maxY;
      const twinkle = 0.55 + 0.45 * Math.sin((ctx.frame / ctx.fps) * (1 + hash(i + seed) * 2) + i);
      const big = hash(i * 7 + seed + 3) > 0.92;
      if (big) {
        return (
          <path
            key={i}
            d={`M${x} ${y - 4.4} L${x + 1.2} ${y - 1.2} L${x + 4.4} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 4.4} L${x - 1.2} ${y + 1.2} L${x - 4.4} ${y} L${x - 1.2} ${y - 1.2} Z`}
            fill="#f4ecd4"
            opacity={(0.55 + twinkle * 0.45).toFixed(2)}
          />
        );
      }
      return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(0.9 + hash(i * 5 + seed) * 1.5).toFixed(2)} fill="#eef1f8" opacity={(0.35 + twinkle * 0.55).toFixed(2)} />;
    })}
  </g>
);

const streetLamp = (ctx: Ctx, x: number, scale: number): React.ReactNode => {
  const night = ctx.time !== "day";
  return (
    <g key={`lamp-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
      {night ? <path d="M-34 -118 L34 -118 L58 0 L-58 0 Z" fill="url(#lampGlow)" opacity="0.5" /> : null}
      <path d="M0 0 v-118" stroke="#3a3630" strokeWidth="5" fill="none" />
      <path d="M0 -118 q0 -16 18 -16 h4" stroke="#3a3630" strokeWidth="5" fill="none" />
      <path d="M22 -134 l13 16 h-26 Z" fill={night ? "#f2c94c" : "#c9c2b2"} stroke="#3a3630" strokeWidth="1.6" />
      <path d="M-12 0 h24" stroke="#3a3630" strokeWidth="5" />
    </g>
  );
};

const windowGrid = (ctx: Ctx, x: number, y: number, w: number, h: number, litColor: string, darkColor: string, seed: number): React.ReactNode => {
  const cols = Math.max(1, Math.floor((w - 16) / 34));
  const rows = Math.max(1, Math.floor((h - 24) / 44));
  const cells: React.ReactNode[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const lit = hash(seed + row * 13 + col * 7) > 0.5;
      cells.push(
        <rect
          key={`${row}-${col}`}
          x={x + 10 + col * ((w - 20) / cols)}
          y={y + 14 + row * ((h - 28) / rows)}
          width={(w - 20) / cols - 8}
          height={(h - 28) / rows - 12}
          fill={lit ? litColor : darkColor}
          opacity={lit ? 0.92 : 0.55}
          rx="1.5"
        />,
      );
    }
  }
  return <g>{cells}</g>;
};

const cityRecipe = (ctx: Ctx): React.ReactNode => {
  const fills = CITY_FILLS[ctx.time];
  const night = ctx.time !== "day";
  const farRow = Array.from({ length: 13 }, (_, i) => ({
    x: i * 126 - 20,
    w: 64 + hash(i * 7 + 2) * 74,
    h: 170 + hash(i * 7 + 5) * 220,
    c: fills.far,
  }));
  const nearRow = Array.from({ length: 8 }, (_, i) => ({
    x: i * 208 - 40 + hash(i * 3) * 24,
    w: 96 + hash(i * 13 + 3) * 96,
    h: 250 + hash(i * 13 + 9) * 290,
    c: fills.near[i % fills.near.length],
    seed: i * 97 + 5,
  }));
  return (
    <g>
      <g transform={`translate(${ctx.drift * 0.35} 0)`}>
        {farRow.map((b, i) => (
          <rect key={i} x={b.x} y={ctx.groundY - b.h} width={b.w} height={b.h} fill={b.c} opacity="0.85" />
        ))}
      </g>
      <g transform={`translate(${ctx.drift * 0.7} 0)`}>
        {nearRow.map((b, i) => (
          <g key={i}>
            <rect x={b.x} y={ctx.groundY - b.h} width={b.w} height={b.h} fill={b.c} />
            <rect x={b.x} y={ctx.groundY - b.h} width={b.w} height={10} fill="#000" opacity="0.14" />
            {windowGrid(ctx, b.x, ctx.groundY - b.h, b.w, b.h - 30, fills.windowLit, fills.windowDark, b.seed)}
            {hash(i + 41) > 0.55 ? (
              <g transform={`translate(${b.x + b.w * 0.3} ${ctx.groundY - b.h})`}>
                <path d="M0 0 v-26 M-7 -26 h14" stroke="#3a3630" strokeWidth="3" />
                <circle cx="0" cy="-30" r="2.6" fill={night ? "#e8654f" : "#8f8676"}>
                  <animate attributeName="opacity" values="1;0.35;1" dur="1.6s" repeatCount="indefinite" />
                </circle>
              </g>
            ) : null}
          </g>
        ))}
      </g>
      <g transform={`translate(${ctx.drift} 0)`}>
        {Array.from({ length: 4 }, (_, i) => streetLamp(ctx, 170 + i * 430, 1))}
      </g>
      <rect x="0" y={ctx.groundY} width={USER_WIDTH} height={USER_HEIGHT - ctx.groundY} fill={ctx.time === "night" ? "#232842" : ctx.time === "dusk" ? "#8a7a68" : "#a9a89c"} />
      <path d={`M0 ${ctx.groundY} H${USER_WIDTH}`} stroke="#3a3630" strokeWidth="3" opacity="0.75" />
      <g opacity="0.55">
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={i * 170 + 40} y={ctx.groundY + 42} width="52" height="6" rx="3" fill={ctx.time === "night" ? "#4a5178" : "#7c7668"} />
        ))}
      </g>
    </g>
  );
};

const tree = (ctx: Ctx, x: number, scale: number, seed: number): React.ReactNode => {
  const canopy = NATURE_FILLS[ctx.time].canopy;
  const c1 = canopy[Math.floor(hash(seed) * canopy.length)];
  const c2 = canopy[Math.floor(hash(seed + 2) * canopy.length)];
  const r = 34 + hash(seed + 3) * 16;
  const cy = -(78 + hash(seed) * 18);
  return (
    <g key={`tree-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
      <path d={`M-4 0 L-3 -66 L3 -66 L4 0 Z`} fill={NATURE_FILLS[ctx.time].trunk} />
      <circle cx="0" cy={cy} r={r} fill={c1} />
      <circle cx={-r * 0.55} cy={cy + r * 0.3} r={r * 0.62} fill={c2} />
      <circle cx={r * 0.58} cy={cy + r * 0.24} r={r * 0.58} fill={c2} />
      <circle cx={r * 0.18} cy={cy - r * 0.5} r={r * 0.5} fill={c1} />
    </g>
  );
};

const pine = (ctx: Ctx, x: number, scale: number, seed: number): React.ReactNode => {
  const height = 110 + hash(seed) * 50;
  const col = NATURE_FILLS[ctx.time].canopy[1];
  return (
    <g key={`pine-${x}`} transform={`translate(${x} ${ctx.groundY}) scale(${scale})`}>
      <path d="M-3 0 L-2 -30 L2 -30 L3 0 Z" fill={NATURE_FILLS[ctx.time].trunk} />
      <path d={`M-30 -22 L0 ${-height * 0.55} L30 -22 Z`} fill={col} />
      <path d={`M-24 -52 L0 ${-height * 0.8} L24 -52 Z`} fill={col} />
      <path d={`M-18 -82 L0 ${-height} L18 -82 Z`} fill={col} />
    </g>
  );
};

const natureRecipe = (ctx: Ctx): React.ReactNode => {
  const fills = NATURE_FILLS[ctx.time];
  return (
    <g>
      {ctx.time === "night" ? <Stars ctx={ctx} count={40} maxY={ctx.groundY - 260} seed={17} /> : null}
      <SunMoon ctx={ctx} />
      <g transform={`translate(${ctx.drift * 0.3} 0)`} opacity="0.9">
        <Cloud x={260} y={170} scale={1.1} fill={ctx.time === "night" ? "#2c3557" : "#ffffff"} opacity={ctx.time === "night" ? 0.8 : 0.9} />
        <Cloud x={980} y={120} scale={0.85} fill={ctx.time === "night" ? "#2c3557" : "#ffffff"} opacity={ctx.time === "night" ? 0.8 : 0.9} />
      </g>
      <path d={`M0 ${ctx.groundY} Q ${USER_WIDTH * 0.25} ${ctx.groundY - 90} ${USER_WIDTH * 0.5} ${ctx.groundY - 30} T ${USER_WIDTH} ${ctx.groundY - 60} V ${ctx.groundY} Z`} fill={fills.hillFar} opacity="0.9" />
      <g transform={`translate(${ctx.drift * 0.55} 0)`} opacity="0.85">
        {Array.from({ length: 6 }, (_, i) => pine(ctx, 120 + i * 290 + hash(i + 3) * 70, 0.85, i * 17 + 1))}
      </g>
      <path d={`M0 ${ctx.groundY + 20} Q ${USER_WIDTH * 0.3} ${ctx.groundY - 40} ${USER_WIDTH * 0.62} ${ctx.groundY + 8} T ${USER_WIDTH} ${ctx.groundY - 10} L ${USER_WIDTH} ${USER_HEIGHT} L 0 ${USER_HEIGHT} Z`} fill={fills.hillMid} />
      <g transform={`translate(${ctx.drift * 0.85} 0)`}>
        {Array.from({ length: 5 }, (_, i) => tree(ctx, 170 + i * 340 + hash(i + 23) * 90, 1.15, i * 29 + 5))}
        {Array.from({ length: 9 }, (_, i) => {
          const x = 70 + i * 190 + hash(i + 43) * 60;
          return (
            <g key={`b${i}`} transform={`translate(${x} ${ctx.groundY + 34})`}>
              <ellipse cx="0" cy="0" rx="26" ry="12" fill={fills.canopy[0]} opacity="0.9" />
              {hash(i + 61) > 0.6 ? <circle cx="10" cy="-8" r="3.4" fill="#e2b04c" /> : null}
            </g>
          );
        })}
      </g>
      {(() => {
        const flap = Math.sin((ctx.frame / ctx.fps) * 6);
        return (
          <g opacity="0.8">
            {Array.from({ length: 4 }, (_, i) => {
              const drift = ((ctx.frame / ctx.fps) * (14 + i * 4) + hash(i + 31) * USER_WIDTH) % (USER_WIDTH + 200) - 100;
              const y = 150 + hash(i + 37) * 80;
              const span = 12 + hash(i + 41) * 6;
              return (
                <path
                  key={i}
                  d={`M${drift - span} ${y + flap * 3} Q${drift - span / 2} ${y - 6 - flap * 3} ${drift} ${y} Q${drift + span / 2} ${y - 6 - flap * 3} ${drift + span} ${y + flap * 3}`}
                  stroke={ctx.time === "night" ? "#9aa3c7" : "#3a3630"}
                  strokeWidth="2.4"
                  fill="none"
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        );
      })()}
      <path d={`M0 ${ctx.groundY} H${USER_WIDTH}`} stroke="#3a3630" strokeWidth="2.4" opacity="0.5" />
    </g>
  );
};

const skyRecipe = (ctx: Ctx): React.ReactNode => (
  <g>
    {ctx.time === "night" ? <Stars ctx={ctx} count={50} maxY={ctx.groundY - 200} seed={23} /> : null}
    <SunMoon ctx={ctx} />
    <g transform={`translate(${ctx.drift * 0.4} 0)`}>
      <Cloud x={220 + 40} y={200} scale={1.5} fill={ctx.time === "night" ? "#2c3557" : "#ffffff"} opacity={ctx.time === "night" ? 0.85 : 1} />
      <Cloud x={940} y={330} scale={1.9} fill={ctx.time === "night" ? "#252d4e" : "#fdfaf2"} opacity={ctx.time === "night" ? 0.9 : 1} />
    </g>
    <g transform={`translate(${ctx.drift * 0.8} 0)`}>
      <Cloud x={620} y={150} scale={1.1} fill={ctx.time === "night" ? "#333c64" : "#ffffff"} opacity={0.95} />
      <Cloud x={1360} y={260} scale={1.3} fill={ctx.time === "night" ? "#2c3557" : "#fbf7ec"} opacity={0.95} />
      <Cloud x={-60} y={420} scale={2.2} fill={ctx.time === "night" ? "#252d4e" : "#fdfaf2"} opacity={1} />
    </g>
    {(() => {
      const flap = Math.sin((ctx.frame / ctx.fps) * 6);
      return (
        <g opacity="0.85">
          {Array.from({ length: 5 }, (_, i) => {
            const drift = ((ctx.frame / ctx.fps) * (16 + i * 5) + hash(i + 31) * USER_WIDTH) % (USER_WIDTH + 200) - 100;
            const y = 240 + hash(i + 37) * 140;
            const span = 13 + hash(i + 41) * 7;
            return (
              <path
                key={i}
                d={`M${drift - span} ${y + flap * 3.4} Q${drift - span / 2} ${y - 7 - flap * 3.4} ${drift} ${y} Q${drift + span / 2} ${y - 7 - flap * 3.4} ${drift + span} ${y + flap * 3.4}`}
                stroke={ctx.time === "night" ? "#9aa3c7" : "#3a3630"}
                strokeWidth="2.6"
                fill="none"
                strokeLinecap="round"
              />
            );
          })}
        </g>
      );
    })()}
    <path d={`M0 ${ctx.groundY + 60} Q ${USER_WIDTH * 0.5} ${ctx.groundY - 30} ${USER_WIDTH} ${ctx.groundY + 60} L ${USER_WIDTH} ${USER_HEIGHT} L 0 ${USER_HEIGHT} Z`} fill={ctx.time === "night" ? "#252d4e" : ctx.time === "dusk" ? "#c99a80" : "#d8d2bd"} opacity="0.95" />
  </g>
);

const spaceRecipe = (ctx: Ctx): React.ReactNode => (
  <g>
    <ellipse cx={USER_WIDTH * 0.3} cy={260} rx="420" ry="220" fill="url(#nebula1)" opacity="0.65" />
    <ellipse cx={USER_WIDTH * 0.75} cy={520} rx="480" ry="260" fill="url(#nebula2)" opacity="0.55" />
    <Stars ctx={ctx} count={110} maxY={USER_HEIGHT - 60} seed={101} />
    <g transform={`translate(${ctx.drift * 0.3} 0)`}>
      {Array.from({ length: 4 }, (_, i) => {
        const x = 220 + i * 380 + hash(i + 131) * 130;
        const y = 150 + hash(i + 137) * 260;
        const r = 10 + hash(i + 141) * 18;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill="#4a5178" />
            <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.7} fill="#5a6288" />
          </g>
        );
      })}
    </g>
    <g transform={`translate(${USER_WIDTH * 0.5} ${USER_HEIGHT * 0.86})`}>
      <circle cx="0" cy="0" r="330" fill="url(#planetFill)" />
      <ellipse cx="-90" cy="-120" rx="150" ry="60" fill="#8a6f9e" opacity="0.5" />
      <ellipse cx="120" cy="60" rx="120" ry="46" fill="#6d5a85" opacity="0.6" />
      <circle cx="-40" cy="40" r="34" fill="#57476e" opacity="0.8" />
      <circle cx="150" cy="-60" r="22" fill="#57476e" opacity="0.7" />
      <circle cx="60" cy="130" r="16" fill="#57476e" opacity="0.7" />
      <ellipse cx="0" cy="-10" rx="470" ry="70" fill="none" stroke="#c9a86a" strokeWidth="12" opacity="0.75" transform="rotate(-14)" />
      <ellipse cx="0" cy="-10" rx="500" ry="80" fill="none" stroke="#a3854f" strokeWidth="5" opacity="0.55" transform="rotate(-14)" />
    </g>
    {(() => {
      const t = (ctx.frame / ctx.fps) * 0.35;
      const cx = ((t * 220) % (USER_WIDTH + 300)) - 150;
      const cy = 120 + Math.sin(t) * 60;
      return (
        <g>
          <path d={`M${cx} ${cy} l-46 12`} stroke="#f4ecd4" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          <circle cx={cx} cy={cy} r="6" fill="#f4ecd4" />
        </g>
      );
    })()}
  </g>
);

const roomRecipe = (ctx: Ctx): React.ReactNode => {
  const night = ctx.time === "night";
  const wall = night ? "#2e3150" : ctx.time === "dusk" ? "#d9b98f" : "#efe3cc";
  const wallShade = night ? "#272a46" : "#e2d4b8";
  return (
    <g>
      <rect x="0" y="0" width={USER_WIDTH} height={ctx.groundY} fill={wall} />
      <rect x={USER_WIDTH * 0.62} y="0" width={USER_WIDTH * 0.38} height={ctx.groundY} fill={wallShade} />
      <g transform={`translate(${170 + ctx.drift * 0.4} ${ctx.groundY - 400})`}>
        <rect x="0" y="0" width="320" height="260" rx="8" fill={night ? "#1c2340" : "#cfe3ea"} stroke="#5a5346" strokeWidth="8" />
        {night ? (
          <Stars ctx={ctx} count={12} maxY={240} seed={151} />
        ) : (
          <g>
            <circle cx="240" cy="60" r="26" fill="#f7d879" />
            <Cloud x={110} y={80} scale={0.7} fill="#ffffff" opacity={0.9} />
            <Cloud x={210} y={150} scale={0.55} fill="#ffffff" opacity={0.8} />
          </g>
        )}
        <path d="M160 0 V260 M0 130 H320" stroke="#5a5346" strokeWidth="5" />
        <rect x="-14" y="260" width="348" height="14" rx="4" fill="#8a7a62" />
      </g>
      <g transform={`translate(${640 + ctx.drift * 0.55} ${ctx.groundY - 420})`}>
        <rect x="0" y="0" width="190" height="150" rx="6" fill={night ? "#3a3f5c" : "#f7efe0"} stroke="#5a5346" strokeWidth="6" />
        <path d="M30 110 L80 40 L120 88 L150 56 L168 110 Z" fill={night ? "#4a5178" : "#94ad6f"} />
        <circle cx="140" cy="34" r="14" fill={night ? "#f2c94c" : "#f7d879"} />
      </g>
      <g transform={`translate(${1120 + ctx.drift * 0.8} ${ctx.groundY})`}>
        {night ? <ellipse cx="0" cy="-210" rx="150" ry="210" fill="url(#lampGlow)" opacity="0.4" /> : null}
        <path d="M-8 0 L-4 -260 L4 -260 L8 0 Z" fill="#5a5346" />
        <path d="M-46 -300 A46 46 0 0 1 46 -300 L36 -252 L-36 -252 Z" fill={night ? "#f2c94c" : "#e8dcc2"} stroke="#5a5346" strokeWidth="4" />
        <path d="M-40 0 h80" stroke="#5a5346" strokeWidth="8" strokeLinecap="round" />
      </g>
      <g transform={`translate(${1330 + ctx.drift * 0.8} ${ctx.groundY})`}>
        <path d="M-52 0 L-38 -84 L38 -84 L52 0 Z" fill="#b3654a" />
        <rect x="-42" y="-118" width="84" height="38" rx="4" fill="#8a4a36" />
        <g fill="#5d7f4a">
          <ellipse cx="-24" cy="-150" rx="16" ry="34" transform="rotate(-24 -24 -150)" />
          <ellipse cx="24" cy="-150" rx="16" ry="34" transform="rotate(24 24 -150)" />
          <ellipse cx="0" cy="-164" rx="14" ry="40" />
        </g>
      </g>
      <rect x="0" y={ctx.groundY} width={USER_WIDTH} height={USER_HEIGHT - ctx.groundY} fill={night ? "#39304a" : "#c8b592"} />
      <ellipse cx={USER_WIDTH * 0.42} cy={ctx.groundY + 110} rx="360" ry="52" fill={night ? "#3a4166" : "#d8c9a8"} opacity="0.9" />
      <ellipse cx={USER_WIDTH * 0.42} cy={ctx.groundY + 110} rx="250" ry="34" fill={night ? "#4a5178" : "#c9b58c"} />
    </g>
  );
};

const WEATHER_BY_SETTING: Record<EnvironmentSetting, "none" | "rain"> = {
  room: "none",
  city: "rain",
  nature: "none",
  sky: "none",
  space: "none",
};

const rain = (ctx: Ctx): React.ReactNode => (
  <g opacity="0.4">
    {Array.from({ length: 42 }, (_, i) => {
      const speed = 620 + hash(i + 61) * 240;
      const x = hash(i + 67) * USER_WIDTH;
      const y = ((hash(i + 71) * USER_HEIGHT + (ctx.frame / ctx.fps) * speed) % (USER_HEIGHT + 60)) - 30;
      return <path key={i} d={`M${x} ${y} l-7 22`} stroke={ctx.time === "night" ? "#8f97bd" : "#7d786c"} strokeWidth="1.6" />;
    })}
  </g>
);

export const InkEnvironment: React.FC<{
  spec: EnvironmentSpec;
  groundYFraction: number;
  frame: number;
  fps: number;
  withWeather?: boolean;
}> = ({ spec, groundYFraction, frame, fps, withWeather = true }) => {
  const time = spec.time;
  const stops = SKY_STOPS[time];
  const ctx: Ctx = {
    frame,
    fps,
    time,
    groundY: groundYFraction * USER_HEIGHT,
    drift: Math.sin((frame / fps) * 0.22) * 26,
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
      aria-label={`${SETTING_LABEL[spec.setting]} environment, ${time}`}
    >
      <defs>
        <linearGradient id="skyGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stops[0]} />
          <stop offset="55%" stopColor={stops[1]} />
          <stop offset="100%" stopColor={stops[2]} />
        </linearGradient>
        <radialGradient id="sunGlow">
          <stop offset="0%" stopColor="#f7d879" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#f7d879" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="moonGlow">
          <stop offset="0%" stopColor="#f4ecd4" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f4ecd4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lampGlow">
          <stop offset="0%" stopColor="#f2c94c" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#f2c94c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nebula1">
          <stop offset="0%" stopColor="#5d4a8e" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#5d4a8e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nebula2">
          <stop offset="0%" stopColor="#3d5a7e" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#3d5a7e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="planetFill" cx="0.35" cy="0.3" r="1">
          <stop offset="0%" stopColor="#9a7fb0" />
          <stop offset="100%" stopColor="#4a3d63" />
        </radialGradient>
        <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.75">
          <stop offset="62%" stopColor="#141008" stopOpacity="0" />
          <stop offset="100%" stopColor="#141008" stopOpacity="0.22" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width={USER_WIDTH} height={USER_HEIGHT} fill="url(#skyGradient)" />
      {recipe}
      {weather}
      <rect x="0" y="0" width={USER_WIDTH} height={USER_HEIGHT} fill="url(#vignette)" />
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
