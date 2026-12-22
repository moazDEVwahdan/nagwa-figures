import { buildWorld } from './world';
import type { Ref, SceneData, ShapeInstance, Vec } from './types';

/** Centre and radius of the circle a pin describes, or null when a point is missing or the circle is impossible. */
export function circleOfPin(data: SceneData, pin: NonNullable<ShapeInstance['pin']>): { c: Vec; r: number } | null {
  const w = buildWorld(data);
  const at = (r: Ref) => w.ref(r);
  let c: Vec, r: number;
  if (pin.center) {
    const o = at(pin.center), q = pin.through[0] ? at(pin.through[0]) : null;
    if (!o || !q) return null;
    c = o; r = Math.hypot(q.x - o.x, q.y - o.y);
  } else {
    const P = pin.through.map(at);
    if (P.length < 2 || P.some((q) => !q)) return null;
    const Q = P as Vec[];
    if (Q.length === 2) { c = { x: (Q[0].x + Q[1].x) / 2, y: (Q[0].y + Q[1].y) / 2 }; r = Math.hypot(Q[0].x - Q[1].x, Q[0].y - Q[1].y) / 2; }
    else {
      const [A, B, C] = Q, D = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
      if (Math.abs(D) < 1e-9) return null;
      const a2 = A.x * A.x + A.y * A.y, b2 = B.x * B.x + B.y * B.y, c2 = C.x * C.x + C.y * C.y;
      c = { x: (a2 * (B.y - C.y) + b2 * (C.y - A.y) + c2 * (A.y - B.y)) / D, y: (a2 * (C.x - B.x) + b2 * (A.x - C.x) + c2 * (B.x - A.x)) / D };
      r = Math.hypot(A.x - c.x, A.y - c.y);
    }
  }
  return r >= 0.5 && r <= 100 && Number.isFinite(r) && Number.isFinite(c.x) && Number.isFinite(c.y) ? { c, r } : null;
}

/** Re-places every pinned circle from its points. Returns the new shape list, or null when nothing changed. A circle whose points are gone loses its pin. */
export function repinShapes(data: SceneData): ShapeInstance[] | null {
  if (!data.shapes.some((s) => s.pin)) return null;
  let changed = false;
  const shapes = data.shapes.map((s) => {
    if (!s.pin) return s;
    const res = circleOfPin(data, s.pin);
    if (!res) { changed = true; const { pin: _gone, ...rest } = s; return rest as ShapeInstance; }
    // The circle shows in each language exactly where the shape it passes through does.
    const first = s.pin.center ?? s.pin.through[0];
    const host = first && 's' in first ? data.shapes.find((x) => x.id === first.s) : undefined;
    const shift = host?.langShift;
    const same = Math.abs(s.offset.x - res.c.x) < 1e-7 && Math.abs(s.offset.y - res.c.y) < 1e-7 && Math.abs((s.params.r ?? 0) - res.r) < 1e-7
      && JSON.stringify(s.langShift ?? null) === JSON.stringify(shift ?? null);
    if (same) return s;
    changed = true;
    return { ...s, offset: res.c, params: { ...s.params, r: res.r }, langShift: shift ? { ...shift } : undefined };
  });
  return changed ? shapes : null;
}
