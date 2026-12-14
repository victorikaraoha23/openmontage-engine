import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

const INK = "#241f18";
const SKIN = "#efb88c";
const SKIN_DARK = "#dda473";
const HAIR = "#33261d";
const SHIRT = "#b34d3c";
const SHIRT_DARK = "#93392c";
const PANTS = "#3d4453";
const PANTS_DARK = "#2f3541";
const SHOE = "#2a2622";
const SHOE_SOLE = "#cfc8bd";

const VIEW_W = 440;
const VIEW_H = 520;
const GROUND_Y = 470;
const HIP = { x: 220, y: 296 };
const SHOULDER = { x: 222, y: 196 };
const NECK = { x: 224, y: 176 };
const HEAD = { x: 230, y: 126 };
const HEAD_R = 40;

const THIGH = 88;
const SHIN = 82;
const UPPER_ARM = 60;
const FOREARM = 56;
const ANKLE_CLEAR = 10;
const STRIDE = 112;
const SWING_LIFT = 26;
const CADENCE = 1.0;

const fract = (v: number) => v - Math.floor(v);
const smooth = (t: number) => t * t * (3 - 2 * t);

const rot = (vx: number, vy: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [vx * Math.cos(a) - vy * Math.sin(a), vx * Math.sin(a) + vy * Math.cos(a)];
};

type Pt = { x: number; y: number };

const ik = (root: Pt, target: Pt, l1: number, l2: number, bendSign: 1 | -1): { joint: Pt; dist: number } => {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const raw = Math.hypot(dx, dy);
  const dist = Math.min(raw, l1 + l2 - 0.5);
  const nx = dx / raw;
  const ny = dy / raw;
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
  const [jx, jy] = rot(nx, ny, bendSign * -a);
  return { joint: { x: root.x + jx * l1, y: root.y + jy * l1 }, dist };
};

const anklePath = (phase: number): Pt => {
  const u = fract(phase / (Math.PI * 2));
  if (u < 0.5) {
    const su = u / 0.5;
    return { x: HIP.x + STRIDE / 2 - STRIDE * su, y: GROUND_Y - ANKLE_CLEAR };
  }
  const su = (u - 0.5) / 0.5;
  return {
    x: HIP.x - STRIDE / 2 + STRIDE * smooth(su),
    y: GROUND_Y - ANKLE_CLEAR - SWING_LIFT * Math.sin(Math.PI * su),
  };
};

const footAngle = (phase: number): number => {
  const u = fract(phase / (Math.PI * 2));
  if (u < 0.4) return 0;
  if (u < 0.5) return ((u - 0.4) / 0.1) * 24;
  const su = (u - 0.5) / 0.5;
  if (su < 0.72) return 24 - (su / 0.72) * 30;
  return -6 * Math.sin(((su - 0.72) / 0.28) * Math.PI * 0.5);
};

const capsule = (a: Pt, b: Pt, w: number, fill: string, stroke = true): React.ReactNode => (
  <path
    d={`M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`}
    stroke={fill}
    strokeWidth={w}
    strokeLinecap="round"
    fill="none"
  />
);

const Shoe: React.FC<{ ankle: Pt; angle: number; fill: string }> = ({ ankle, angle, fill }) => (
  <g transform={`translate(${ankle.x.toFixed(2)} ${ankle.y.toFixed(2)}) rotate(${angle.toFixed(2)} 30 9)`}>
    <path
      d="M -9 2 Q -11 10 -2 11 L 30 11 Q 38 10 36 3 Q 34 -3 26 -3 L 6 -3 Q -2 -4 -9 2 Z"
      fill={fill}
      stroke={INK}
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path d="M -10 8 L 36 8" stroke={SHOE_SOLE} strokeWidth="3" strokeLinecap="round" />
  </g>
);

const Arm: React.FC<{ phase: number; dark: boolean }> = ({ phase, dark }) => {
  const swing = 27 * Math.sin(phase + Math.PI);
  const bend = 14 + 12 * Math.max(0, Math.sin(phase + Math.PI + 0.9));
  const dir = rot(0, 1, swing);
  const elbow = { x: SHOULDER.x + dir[0] * UPPER_ARM, y: SHOULDER.y + dir[1] * UPPER_ARM };
  const fdir = rot(dir[0], dir[1], -bend);
  const wrist = { x: elbow.x + fdir[0] * FOREARM, y: elbow.y + fdir[1] * FOREARM };
  const skin = dark ? SKIN_DARK : SKIN;
  const sleeve = dark ? SHIRT_DARK : SHIRT;
  return (
    <g>
      {capsule(SHOULDER, elbow, 17, sleeve)}
      {capsule(elbow, { x: wrist.x, y: wrist.y - 6 }, 13, skin)}
      <circle cx={wrist.x.toFixed(2)} cy={(wrist.y + 3).toFixed(2)} r="8.6" fill={skin} stroke={INK} strokeWidth="2" />
    </g>
  );
};

const Leg: React.FC<{ phase: number; hip: Pt; dark: boolean }> = ({ phase, hip, dark }) => {
  const base = anklePath(phase);
  const ankle = { x: base.x + (hip.x - HIP.x), y: base.y + (hip.y - HIP.y) };
  const { joint: knee } = ik(hip, ankle, THIGH, SHIN, 1);
  const pants = dark ? PANTS_DARK : PANTS;
  return (
    <g>
      {capsule(hip, knee, 23, pants)}
      {capsule(knee, { x: ankle.x, y: ankle.y - 4 }, 19, pants)}
      <Shoe ankle={ankle} angle={footAngle(phase)} fill={dark ? "#201d19" : SHOE} />
    </g>
  );
};

const Head: React.FC<{ bob: number; tilt: number }> = ({ bob, tilt }) => (
  <g transform={`translate(0 ${bob.toFixed(2)}) rotate(${tilt.toFixed(2)} ${NECK.x} ${NECK.y})`}>
    <path d={`M ${NECK.x - 9} ${NECK.y - 6} L ${NECK.x - 9} ${HEAD.y + 22} L ${NECK.x + 9} ${HEAD.y + 22} L ${NECK.x + 9} ${NECK.y - 6} Z`} fill={SKIN_DARK} />
    <circle cx={HEAD.x} cy={HEAD.y} r={HEAD_R} fill={SKIN} stroke={INK} strokeWidth="2.6" />
    <path
      d={`M ${HEAD.x - HEAD_R - 2} ${HEAD.y + 2} Q ${HEAD.x - HEAD_R - 6} ${HEAD.y - HEAD_R - 8} ${HEAD.x + 10} ${HEAD.y - HEAD_R - 4} Q ${HEAD.x + HEAD_R + 6} ${HEAD.y - HEAD_R + 6} ${HEAD.x + HEAD_R - 4} ${HEAD.y - 6} Q ${HEAD.x + 8} ${HEAD.y - 22} ${HEAD.x - 14} ${HEAD.y - 10} Q ${HEAD.x - HEAD_R + 6} ${HEAD.y - 4} ${HEAD.x - HEAD_R - 2} ${HEAD.y + 2} Z`}
      fill={HAIR}
    />
    <path d={`M ${HEAD.x + HEAD_R - 4} ${HEAD.y + 2} q 9 2 6 9 q -2 5 -8 3`} fill={SKIN} stroke={INK} strokeWidth="2.2" />
    <circle cx={HEAD.x + 15} cy={HEAD.y - 4} r="3.4" fill={INK} />
    <path d={`M ${HEAD.x + 8} ${HEAD.y - 13} q 7 -3 12 0`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d={`M ${HEAD.x + 18} ${HEAD.y + 12} q 5 2 9 -1`} stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </g>
);

const hash = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export const WalkTest: React.FC<{ durationInFrames?: number }> = ({ durationInFrames: propDuration }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames: compDuration } = useVideoConfig();
  const durationInFrames = propDuration ?? compDuration;
  const t = frame / fps;
  const theta = t * CADENCE * Math.PI * 2;

  const bob = 4.5 * Math.cos(2 * theta + 0.45);
  const sway = 3 * Math.sin(theta);
  const lean = 5;
  const hip: Pt = { x: HIP.x + sway, y: HIP.y + bob };

  const shadowSplit = Math.abs(Math.cos(theta));
  const fade = interpolate(frame, [0, 10, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const speed = STRIDE * CADENCE * 2;
  const dist = t * speed;

  const groundMarks = Array.from({ length: 18 }, (_, i) => {
    const spacing = 130;
    const x = i * spacing - (dist % spacing);
    return <path key={i} d={`M ${x.toFixed(1)} ${GROUND_Y + 26} h 3.4 v 9`} stroke="#6e675a" strokeWidth="2.4" opacity="0.55" />;
  });

  const pebbleMarks = Array.from({ length: 30 }, (_, i) => {
    const spacing = 96;
    const x = i * spacing + hash(i + 3) * 60 - (dist % (30 * spacing)) + 30 * spacing * Math.floor(dist / (30 * spacing)) * 0;
    const xx = ((i * spacing + hash(i + 3) * 60 - dist) % (30 * spacing) + 30 * spacing) % (30 * spacing) - 200;
    return <circle key={i} cx={xx.toFixed(1)} cy={GROUND_Y + 46 + hash(i + 11) * 40} r={2 + hash(i + 17) * 2.6} fill="#8a8272" opacity="0.6" />;
  });

  const hillScroll = (dist * 0.16) % 800;
  const midScroll = (dist * 0.45) % 700;

  return (
    <AbsoluteFill style={{ backgroundColor: "#f9f4e7" }}>
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMax slice" style={{ position: "absolute", width: "100%", height: "100%" }}>
        <defs>
          <linearGradient id="walkSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cfe3ea" />
            <stop offset="55%" stopColor="#e9eef0" />
            <stop offset="100%" stopColor="#f9f4e7" />
          </linearGradient>
          <radialGradient id="walkSun">
            <stop offset="0%" stopColor="#f7d879" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#f7d879" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="walkVignette" cx="0.5" cy="0.45" r="0.75">
            <stop offset="64%" stopColor="#141008" stopOpacity="0" />
            <stop offset="100%" stopColor="#141008" stopOpacity="0.2" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#walkSky)" />
        <circle cx="360" cy="86" r="70" fill="url(#walkSun)" />
        <circle cx="360" cy="86" r="24" fill="#f7d879" />
        <g opacity="0.92">
          {[[90, 96, 1], [300, 60, 0.7]].map(([cx, cy, s], i) => {
            const cxn = ((cx - dist * 0.05) % (VIEW_W + 260) + VIEW_W + 260) % (VIEW_W + 260) - 130;
            return (
              <g key={i} transform={`translate(${cxn.toFixed(1)} ${cy}) scale(${s})`}>
                <ellipse cx="0" cy="0" rx="52" ry="20" fill="#ffffff" />
                <ellipse cx="-28" cy="5" rx="30" ry="14" fill="#ffffff" />
                <ellipse cx="30" cy="3" rx="34" ry="16" fill="#ffffff" />
                <ellipse cx="5" cy="-12" rx="30" ry="17" fill="#ffffff" />
              </g>
            );
          })}
        </g>
        <g opacity="0.85">
          {[0, 1, 2, 3].map((i) => {
            const bx = i * 800 - hillScroll;
            return (
              <path key={i} d={`M ${bx - 260} ${GROUND_Y} Q ${bx} ${GROUND_Y - 105} ${bx + 260} ${GROUND_Y} Z`} fill="#b9cd9a" />
            );
          })}
        </g>
        <g opacity="0.9">
          {[0, 1, 2, 3, 4].map((i) => {
            const tx = i * 700 - midScroll;
            return (
              <g key={i} transform={`translate(${tx.toFixed(1)} ${GROUND_Y - 6})`}>
                <path d="M -4 0 L -2 -46 L 2 -46 L 4 0 Z" fill="#6b5138" />
                <circle cx="0" cy="-58" r="30" fill="#7d9c60" />
                <circle cx="-16" cy="-50" r="18" fill="#6f9157" />
                <circle cx="15" cy="-52" r="17" fill="#94ad6f" />
              </g>
            );
          })}
        </g>
        <rect x="0" y={GROUND_Y - 8} width={VIEW_W} height="14" fill="#94ad6f" />
        <rect x="0" y={GROUND_Y + 4} width={VIEW_W} height={VIEW_H - GROUND_Y - 4} fill="#c8b592" />
        <rect x="0" y={GROUND_Y + 4} width={VIEW_W} height="4" fill="#b3a184" />
        {groundMarks}
        {pebbleMarks}
        <g opacity={fade}>
          <ellipse cx={hip.x.toFixed(1)} cy={(GROUND_Y + 16).toFixed(1)} rx={(54 + 16 * shadowSplit).toFixed(1)} ry="9" fill="#141008" opacity="0.22" />
          <g transform={`rotate(${(lean * 0.4).toFixed(2)} ${hip.x.toFixed(2)} ${hip.y.toFixed(2)})`}>
            <Leg phase={theta} hip={hip} dark />
            <g transform={`rotate(${(-2.5 * Math.sin(theta)).toFixed(2)} ${SHOULDER.x} ${SHOULDER.y + 30})`}>
              <Arm phase={theta + Math.PI} dark />
              <g transform={`rotate(${lean.toFixed(2)} ${hip.x.toFixed(2)} ${hip.y.toFixed(2)})`}>
                <path
                  d={`M ${(hip.x - 30).toFixed(2)} ${(hip.y + 12).toFixed(2)} Q ${(hip.x - 33).toFixed(2)} ${(hip.y - 66).toFixed(2)} ${(SHOULDER.x - 27).toFixed(2)} ${(SHOULDER.y - 2).toFixed(2)} Q ${SHOULDER.x.toFixed(2)} ${(SHOULDER.y - 12).toFixed(2)} ${(SHOULDER.x + 27).toFixed(2)} ${(SHOULDER.y - 2).toFixed(2)} L ${(hip.x + 33).toFixed(2)} ${(hip.y + 12).toFixed(2)} Q ${hip.x.toFixed(2)} ${(hip.y + 22).toFixed(2)} ${(hip.x - 30).toFixed(2)} ${(hip.y + 12).toFixed(2)} Z`}
                  fill={SHIRT}
                  stroke={INK}
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
                <path d={`M ${(hip.x - 31).toFixed(2)} ${(hip.y + 8).toFixed(2)} Q ${hip.x.toFixed(2)} ${(hip.y + 20).toFixed(2)} ${(hip.x + 32).toFixed(2)} ${(hip.y + 8).toFixed(2)}`} stroke={SHIRT_DARK} strokeWidth="5" fill="none" strokeLinecap="round" />
                <path d={`M ${SHOULDER.x + 22} ${SHOULDER.y - 1} q 6 8 4 20`} stroke={SHIRT_DARK} strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
                <Head bob={1.4 * Math.sin(2 * theta - 0.5)} tilt={Math.sin(theta) * 1.2} />
              </g>
              <Arm phase={theta} dark={false} />
            </g>
            <Leg phase={theta + Math.PI} hip={hip} dark={false} />
          </g>
        </g>
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#walkVignette)" />
      </svg>
    </AbsoluteFill>
  );
};
