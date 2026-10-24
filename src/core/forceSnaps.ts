import { geometryOf } from './scene';
import type { ShapeInstance, Vec } from './types';

/** Block: four corners, four side midpoints, centre. Particle: centre plus N/E/S/W and 45° on the rim. */
export function forceSnapLocals(s: ShapeInstance): Vec[] {
  const g = geometryOf(s);
  if (s.defId === 'mech-block' && g.points.length >= 4) {
    const p = g.points;
    const mid = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const c = { x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length };
    return [p[0], p[1], p[2], p[3], mid(p[0], p[1]), mid(p[1], p[2]), mid(p[2], p[3]), mid(p[3], p[0]), c];
  }
  if (s.defId === 'mech-particle' && g.circle) {
    const c = { x: g.circle.cx ?? 0, y: g.circle.cy ?? 0 };
    const r = g.circle.r;
    const rim = [0, 45, 90, 135, 180, 225, 270, 315].map(d => {
      const t = (d * Math.PI) / 180;
      return { x: c.x + Math.cos(t) * r, y: c.y + Math.sin(t) * r };
    });
    return [c, ...rim];
  }
  return [];
}
