import { fromUnits, toUnits } from './scene';
import type { Vec } from './types';
import type { Target } from './tools';
import { buildWorld, fromPx, toPx } from './world';
import type { SceneData } from './types';

export const CARDINAL_DEG = [0, 45, 90, 135, 180, 225, 270, 315];

const wrap = (d: number) => ((d % 360) + 360) % 360;
const angDiff = (a: number, b: number) => Math.min(wrap(a - b), wrap(b - a));

export function snapCardinal(deg: number): number {
  const a = wrap(deg);
  return CARDINAL_DEG.reduce((best, c) => (angDiff(a, c) < angDiff(a, best) ? c : best), CARDINAL_DEG[0]);
}

export function sceneAngle(from: Vec, to: Vec): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

export function alongAngle(from: Vec, deg: number, dist: number): Vec {
  const t = (deg * Math.PI) / 180;
  return { x: from.x + Math.cos(t) * dist, y: from.y + Math.sin(t) * dist };
}

export function targetScenePos(data: SceneData, t: Target): Vec | null {
  const world = buildWorld(data);
  if (t.kind === 'point') return world.ref(t.ref);
  if (t.kind === 'line') {
    const a = world.ref(t.a), b = world.ref(t.b);
    if (!a || !b) return null;
    return { x: a.x + (b.x - a.x) * t.k, y: a.y + (b.y - a.y) * t.k };
  }
  if (t.kind === 'free') {
    const s = data.shapes.find(x => x.id === t.shape);
    return s ? toUnits(s, { x: t.x, y: t.y }) : null;
  }
  return null;
}

export function snapFreeToCardinal(data: SceneData, from: Target, free: Extract<Target, { kind: 'free' }>): Extract<Target, { kind: 'free' }> {
  const s = data.shapes.find(x => x.id === free.shape);
  const origin = targetScenePos(data, from);
  if (!s || !origin) return free;
  const raw = toUnits(s, { x: free.x, y: free.y });
  const dist = Math.hypot(raw.x - origin.x, raw.y - origin.y);
  if (dist < 1e-6) return free;
  const snapped = alongAngle(origin, snapCardinal(sceneAngle(origin, raw)), dist);
  const local = fromUnits(s, snapped);
  return { ...free, x: local.x, y: local.y };
}

export function cardinalGuide(data: SceneData, origin: Vec, mousePx: Vec, snap: boolean): { originPx: Vec; tipPx: Vec; rays: { angle: number; tip: Vec }[]; deg: number } {
  const mouse = fromPx(data, mousePx);
  const dist = Math.hypot(mouse.x - origin.x, mouse.y - origin.y);
  const deg = snap ? snapCardinal(sceneAngle(origin, mouse)) : sceneAngle(origin, mouse);
  const far = Math.max(data.canvas.w, data.canvas.h) / (data.viewScale || 40);
  return {
    originPx: toPx(data, origin),
    tipPx: toPx(data, alongAngle(origin, deg, dist)),
    deg,
    rays: CARDINAL_DEG.map(angle => ({ angle, tip: toPx(data, alongAngle(origin, angle, far)) })),
  };
}
