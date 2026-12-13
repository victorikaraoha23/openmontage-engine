import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { gait, type GaitKind } from "./gait";
import { limbPaths } from "./geometry";
import type { Vec } from "./types";

export type LineArtWalkerProps = {
  durationInFrames: number;
  title?: string;
  gaitKind?: GaitKind;
  accent?: string;
};

const SCALE = 0.9;
const WIDTH = 480;
const HEIGHT = 240;
const GROUND = 188;
const INK = "#25231f";
const PAPER = "#fdfcf8";

const Limb: React.FC<{ joints: readonly Vec[]; width: number }> = ({ joints, width }) => {
  const paths = limbPaths(joints, width);
  return (
    <g>
      <path d={paths.fill} fill={PAPER} stroke="none" />
      <path d={paths.near} fill="none" stroke={INK} strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" />
      <path d={paths.far} fill="none" stroke={INK} strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
};

export const LineArtWalker: React.FC<LineArtWalkerProps> = ({
  durationInFrames,
  title,
  gaitKind = "walk",
  accent = "#b34d3c",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const elapsed = frame / fps;
  const walk = gait({ kind: gaitKind });
  const pose = walk.pose(elapsed / walk.period);
  const x = 30 + walk.speed * SCALE * elapsed;
  const bob = pose.bob;
  const shoulder: Vec = [41, 41 + bob];
  const head: Vec = [42.6, 31.6 + bob];
  const front = pose.feet[pose.front];
  const rearIndex = pose.front === 0 ? 1 : 0;
  const rear = pose.feet[rearIndex];
  const legSwing = (pose.feet[0].ankle[0] - 40) / (walk.stride / 2);
  const farArmAngle = -legSwing * 13 * Math.PI / 180;
  const nearArmAngle = legSwing * 12 * Math.PI / 180;
  const farShoulder: Vec = [shoulder[0] - 1, shoulder[1] + 2];
  const nearShoulder: Vec = [shoulder[0] + 1.6, shoulder[1] + 2.4];
  const farElbow: Vec = [farShoulder[0] + 17 * Math.sin(farArmAngle), farShoulder[1] + 17 * Math.cos(farArmAngle)];
  const farHand: Vec = [farElbow[0] + 16 * Math.sin(farArmAngle + 0.25), farElbow[1] + 16 * Math.cos(farArmAngle + 0.25)];
  const nearElbow: Vec = [nearShoulder[0] + 17 * Math.sin(nearArmAngle), nearShoulder[1] + 17 * Math.cos(nearArmAngle)];
  const nearHand: Vec = [nearElbow[0] + 16 * Math.sin(nearArmAngle + 0.1), nearElbow[1] + 16 * Math.cos(nearArmAngle + 0.1)];
  const coatFrontX = Math.max(front.knee[0] + 2.4, 46.4);
  const coatPath = `M${shoulder[0] - 6} ${shoulder[1] + 1} Q${shoulder[0] - 1} ${shoulder[1] - 2.4} ${shoulder[0] + 5} ${shoulder[1] + 1} L${coatFrontX - 0.6} ${70 + bob} Q${coatFrontX} ${82 + bob * 0.5} ${Math.max(coatFrontX, front.ankle[0] - 4)} 92 L30.6 93 L33.2 ${70 + bob} Z`;
  const hatPath = `M${head[0] - 6.4} ${head[1] - 3.6} L${head[0] + 6.6} ${head[1] - 3.6} Q${head[0] + 4.4} ${head[1] - 5} ${head[0] + 4} ${head[1] - 8} Q${head[0]} ${head[1] - 11} ${head[0] - 3.8} ${head[1] - 8} Q${head[0] - 4.2} ${head[1] - 5} ${head[0] - 6.4} ${head[1] - 3.6} Z`;
  const shoePath = (ankle: Vec, pitch: number) => {
    const radians = (pitch * Math.PI) / 180;
    const c = Math.cos(radians), s = Math.sin(radians);
    const p = (dx: number, dy: number): Vec => [ankle[0] + dx * c - dy * s, ankle[1] + dx * s + dy * c];
    const a = p(-1.6, -0.6), b = p(4.6, -0.2), c1 = p(6.6, 0.4), d = p(5.6, 1.6), e = p(-1.4, 1.5), f = p(-2.2, 0.5);
    return `M${a[0]} ${a[1]} L${b[0]} ${b[1]} Q${c1[0]} ${c1[1]} ${d[0]} ${d[1]} L${e[0]} ${e[1]} Q${f[0]} ${f[1]} ${a[0]} ${a[1]} Z`;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, color: INK, justifyContent: "center" }}>
      {title ? (
        <div style={{ position: "absolute", top: "12%", left: "9%", right: "9%", zIndex: 2, fontSize: 62, lineHeight: 1.08, fontWeight: 700, color: INK }}>
          {title}
        </div>
      ) : null}
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ width: "100%", height: "58%", overflow: "visible" }} role="img" aria-label="Animated hand-drawn walking character">
        <path d={`M0 ${GROUND} H${WIDTH} M0 ${GROUND + 8} H${WIDTH}`} fill="none" stroke={INK} strokeWidth="0.9" />
        <path d={Array.from({ length: 16 }, (_, i) => `M${i * 32 + 10} ${GROUND} v8`).join(" ")} fill="none" stroke={INK} strokeWidth="0.55" />
        <g transform={`translate(${x} ${GROUND}) scale(${SCALE}) translate(-40 -120)`}>
          <Limb joints={[pose.hip, rear.knee, rear.ankle]} width={4.2} />
          <path d={shoePath(rear.ankle, rear.pitch)} fill={INK} />
          <Limb joints={[farShoulder, farElbow, farHand]} width={3.6} />
          <path d={coatPath} fill={PAPER} stroke={INK} strokeWidth="1.35" strokeLinejoin="round" />
          <path d={`M${shoulder[0] + 2.6} ${shoulder[1] + 4} L${shoulder[0] + 3.8} ${66 + bob}`} fill="none" stroke={INK} strokeWidth="0.8" />
          <ellipse cx={head[0]} cy={head[1]} rx="3.6" ry="4.6" fill={PAPER} stroke={INK} strokeWidth="1.35" />
          <path d={hatPath} fill={INK} />
          <path d={`M${head[0] - 4.6} ${head[1] + 4.6} Q${head[0]} ${head[1] + 8.4} ${head[0] + 4} ${head[1] + 4.8} L${head[0] + 4.4} ${head[1] + 7.6} Q${head[0]} ${head[1] + 11} ${head[0] - 4.8} ${head[1] + 7.4} Z`} fill={accent} stroke={INK} strokeWidth="0.8" />
          <path d={`M${head[0] - 3.6} ${head[1] + 6} Q${head[0] - 7} ${head[1] + 10} ${head[0] - 4} ${head[1] + 17} L${head[0] - 1} ${head[1] + 17.6} Q${head[0] - 3} ${head[1] + 11} ${head[0] - 0.8} ${head[1] + 7.4} Z`} fill={accent} stroke={INK} strokeWidth="0.8" />
          <Limb joints={[nearShoulder, nearElbow, nearHand]} width={3.6} />
          <path d={shoePath(front.ankle, front.pitch)} fill={INK} />
          <Limb joints={[pose.hip, front.knee, front.ankle]} width={4.2} />
        </g>
      </svg>
      <div style={{ position: "absolute", bottom: "13%", left: "9%", fontSize: 18, letterSpacing: 3, color: "#766f64", fontWeight: 600 }}>
        LINE ART / {gaitKind.toUpperCase()}
      </div>
    </AbsoluteFill>
  );
};
