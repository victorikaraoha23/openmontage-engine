// Adapted from the limb drawing primitive in JDhruv14/line-art-animation (MIT).
// Produces SVG path data rather than mutating browser DOM, so Remotion can render
// any frame deterministically. See UPSTREAM-LICENSE.
import type { Vec } from "./types";

const point = (p: Vec) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
const path = (points: Vec[]) => points.map((p, i) => `${i === 0 ? "M" : "L"}${point(p)}`).join(" ");

export type LimbPaths = { fill: string; near: string; far: string };

export function limbPaths(joints: readonly Vec[], width: number, penWidth = 1.35): LimbPaths {
  if (joints.length < 2) throw new Error("A limb requires at least two joints.");
  const start = joints[0];
  const end = joints[joints.length - 1];
  let control: Vec = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
  if (joints.length === 3) {
    const middle = joints[1];
    control = [middle[0] + 0.55 * (middle[0] - control[0]), middle[1] + 0.55 * (middle[1] - control[1])];
  }
  const center: Vec[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const u = 1 - t;
    center.push([
      u * u * start[0] + 2 * u * t * control[0] + t * t * end[0],
      u * u * start[1] + 2 * u * t * control[1] + t * t * end[1],
    ]);
  }
  const half = (width - penWidth) / 2;
  const side = (sign: number): Vec[] => center.map((p, i) => {
    const next = center[Math.min(center.length - 1, i + 1)];
    const previous = center[Math.max(0, i - 1)];
    const dx = next[0] - previous[0];
    const dy = next[1] - previous[1];
    const length = Math.hypot(dx, dy) || 1;
    return [p[0] - (dy / length) * half * sign, p[1] + (dx / length) * half * sign];
  });
  const left = side(1);
  const right = side(-1);
  const trim = (points: Vec[], gap: number) => points.slice(0, points.length - Math.round(gap * 2));
  return {
    fill: `${path(left)} ${right.slice().reverse().map(point).map((p) => `L${p}`).join(" ")} Z`,
    near: path(trim(left, 0.4)),
    far: path(trim(right, 0.9)),
  };
}
