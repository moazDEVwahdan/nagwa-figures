import { projectAxes, ranges } from './axes';
import { geometryOf, scaleXOf, scaleYOf, toUnits } from './scene';
import type { LengthRange, Ref, SceneData, Vec } from './types';
import { buildWorld } from './world';
import { PT_PER_CM, LENGTH_FACTOR, pxToCm } from './paper';

export interface PaperPoint {
  id: string;
  name: string;
  tikz: string;
  xCm: number;
  yCm: number;
}

export interface SegmentMeasure {
  id: string;
  a: string;
  b: string;
  lengthPt: number;
  lengthCm: number;
  /** Direction of a→b, degrees counter-clockwise from +x, y up. */
  angleDeg: number;
  dashed: boolean;
  arrow: 'none' | 'start' | 'end' | 'both' | 'middle';
}

export interface AngleMeasure {
  at: string;
  a: string;
  b: string;
  deg: number;
}

export interface CircleMeasure {
  id: string;
  name: string;
  xCm: number;
  yCm: number;
  rCm: number;
  rxCm: number;
  ryCm: number;
  rotation: number;
}

export interface FigureMeasures {
  lengthRange: LengthRange;
  factor: number;
  ptPerCm: number;
  points: PaperPoint[];
  segments: SegmentMeasure[];
  angles: AngleMeasure[];
  circles: CircleMeasure[];
}

const round = (n: number) => Math.round(n * 10000) / 10000;

function sceneCm(data: SceneData, u: Vec): Vec {
  return {
    x: round(pxToCm(data.canvas.w / 2 + u.x * data.viewScale)),
    y: round(pxToCm(data.canvas.h / 2 + u.y * data.viewScale)),
  };
}

function lengthOf(data: SceneData, a: Vec, b: Vec): { lengthPt: number; lengthCm: number; angleDeg: number } {
  const px = Math.hypot(b.x - a.x, b.y - a.y) * data.viewScale;
  const lengthPt = round(px * 72 / 96);
  return { lengthPt, lengthCm: round(lengthPt / PT_PER_CM), angleDeg: round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI) };
}

function interior(a: Vec, v: Vec, b: Vec): number {
  const u1 = { x: a.x - v.x, y: a.y - v.y }, u2 = { x: b.x - v.x, y: b.y - v.y };
  const l1 = Math.hypot(u1.x, u1.y), l2 = Math.hypot(u2.x, u2.y);
  if (l1 < 1e-9 || l2 < 1e-9) return 0;
  const dot = Math.min(1, Math.max(-1, (u1.x * u2.x + u1.y * u2.y) / (l1 * l2)));
  return round(Math.acos(dot) * 180 / Math.PI);
}

function refKey(r: Ref): string {
  if ('p' in r) return `p:${r.p}`;
  if ('c' in r) return `c:${r.c}`;
  return `v:${r.s}:${r.i}`;
}

/** Lengths are the on-page centimetres. Angles use the same y-up frame as standard coordinate systems. */
export function figureMeasures(data: SceneData, lengthRange: LengthRange = '1-100'): FigureMeasures {
  const world = buildWorld(data);
  const used = new Set<string>();
  const points = new Map<string, PaperPoint>();
  const at = new Map<string, Vec>();
  const segments: SegmentMeasure[] = [];
  const angles: AngleMeasure[] = [];
  const circles: CircleMeasure[] = [];

  const tikzName = (raw: string) => {
    let base = raw.replace(/[^A-Za-z0-9]/g, '');
    if (!base || /^[0-9]/.test(base)) base = `P${base}`;
    let name = base, n = 2;
    while (used.has(name)) name = `${base}${n++}`;
    used.add(name);
    return name;
  };
  const ensure = (id: string, name: string, pos: Vec) => {
    const prev = points.get(id);
    if (prev) return prev;
    const cm = sceneCm(data, pos);
    const point: PaperPoint = { id, name, tikz: tikzName(name || id), xCm: cm.x, yCm: cm.y };
    points.set(id, point);
    at.set(id, pos);
    return point;
  };
  const refName = (r: Ref): string => {
    if ('p' in r) return data.points.find((p) => p.id === r.p)?.name || r.p;
    if ('c' in r) return data.shapes.find((s) => s.id === r.c)?.center.name || 'O';
    const s = data.shapes.find((s) => s.id === r.s);
    return s?.names[r.i] || `V${r.i}`;
  };
  const ensureRef = (r: Ref) => {
    const pos = world.ref(r);
    return pos ? ensure(refKey(r), refName(r), pos) : null;
  };
  const addSegment = (id: string, a: PaperPoint, b: PaperPoint, dashed = false, arrow: SegmentMeasure['arrow'] = 'none') => {
    const pa = at.get(a.id), pb = at.get(b.id);
    if (!pa || !pb) return;
    segments.push({ id, a: a.tikz, b: b.tikz, dashed, arrow, ...lengthOf(data, pa, pb) });
  };

  for (const s of data.shapes) {
    if (s.axes) {
      const zero = { x: 0, y: 0, z: 0 };
      for (const ray of ranges(s.params, s.axes.dimension)) {
        const pa = toUnits(s, projectAxes({ ...zero, [ray.key]: ray.min }, s.axes));
        const pb = toUnits(s, projectAxes({ ...zero, [ray.key]: ray.max }, s.axes));
        const a = ensure(`axis:${s.id}:${ray.key}:0`, ray.key, pa);
        const b = ensure(`axis:${s.id}:${ray.key}:1`, ray.key, pb);
        addSegment(`axis:${s.id}:${ray.key}`, a, b, false, 'both');
      }
      continue;
    }
    const geo = geometryOf(s);
    geo.points.forEach((p, i) => ensure(`v:${s.id}:${i}`, s.names[i] || `V${i}`, toUnits(s, p)));
    if (geo.circle) {
      const c = toUnits(s, { x: geo.circle.cx ?? 0, y: geo.circle.cy ?? 0 });
      const cm = sceneCm(data, c);
      const name = s.center.name || 'O';
      ensure(`c:${s.id}`, name, c);
      circles.push({
        id: s.id, name, xCm: cm.x, yCm: cm.y, rotation: round(s.rotation),
        rCm: round(pxToCm(geo.circle.r * s.scale * data.viewScale)),
        rxCm: round(pxToCm(geo.circle.r * scaleXOf(s) * data.viewScale)),
        ryCm: round(pxToCm(geo.circle.r * scaleYOf(s) * data.viewScale)),
      });
    }
    const n = geo.points.length;
    const edges = geo.solid
      ? geo.solid.edges.map((e, i) => ({ i, a: e.a, b: e.b, dashed: e.hidden }))
      : Array.from({ length: geo.open ? Math.max(0, n - 1) : n }, (_, i) => ({ i, a: i, b: (i + 1) % n, dashed: !!s.pathDashed }));
    if (n >= 2) for (const e of edges) {
      const a = points.get(`v:${s.id}:${e.a}`), b = points.get(`v:${s.id}:${e.b}`);
      if (a && b) addSegment(`edge:${s.id}:${e.i}`, a, b, e.dashed);
    }
    if (!geo.solid && !geo.open && n >= 3) {
      for (let i = 0; i < n; i++) {
        const v = points.get(`v:${s.id}:${i}`), a = points.get(`v:${s.id}:${(i + n - 1) % n}`), b = points.get(`v:${s.id}:${(i + 1) % n}`);
        const pv = at.get(`v:${s.id}:${i}`), pa = at.get(`v:${s.id}:${(i + n - 1) % n}`), pb = at.get(`v:${s.id}:${(i + 1) % n}`);
        if (v && a && b && pv && pa && pb) angles.push({ at: v.tikz, a: a.tikz, b: b.tikz, deg: interior(pa, pv, pb) });
      }
    }
  }
  for (const p of data.points) {
    const pos = world.pt.get(p.id);
    if (pos) ensure(`p:${p.id}`, p.name || p.id, pos);
  }
  for (const l of data.lines) {
    const chain = [l.a, ...(l.via ?? []), l.b].map(ensureRef).filter((p): p is PaperPoint => !!p);
    for (let k = 1; k < chain.length; k++) addSegment(`line:${l.id}:${k}`, chain[k - 1], chain[k], l.dashed, k === chain.length - 1 ? (l.arrow ?? 'none') : 'none');
  }

  return { lengthRange, factor: LENGTH_FACTOR[lengthRange], ptPerCm: PT_PER_CM, points: [...points.values()], segments, angles, circles };
}
