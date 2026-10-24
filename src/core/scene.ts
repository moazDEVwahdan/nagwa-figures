import { axesBounds, defaultAxes } from './axes';
import { DEF_BY_ID, defaultParams, type Geometry } from './shapes2d';
import { DEFAULT_SOLID, solidSettings } from './shapes3d';
import type { CanvasSize, SceneData, ShapeInstance, StyleSettings, UploadedClip, UploadedSymbol, Vec } from './types';

export const DEFAULT_STYLE: StyleSettings = {
  stroke: 2.6,
  fontSize: 38,
  markSize: 24,
  arcRadius: 38,
  dotRadius: 4.5,
  fill: 0.66,
  dAsHamza: false,
  italicLetters: true,
  arabicTatweel: false,
  alefForm: 'hamza',
};

export const DEFAULT_CANVAS: CanvasSize = { w: 900, h: 1200 }; // 3:4

const LETTERS = 'ABCDEFGHIJKLMNOPQRST';

let counter = 0;
export function uid(): string {
  counter += 1;
  return `s${Date.now().toString(36)}${counter}`;
}

function stampBox(ratio: number): Geometry {
  const w = ratio <= 1 ? 4 : 4 / ratio, h = ratio <= 1 ? 4 * ratio : 4;
  return { points: [{ x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }] };
}

export function geometryOf(s: ShapeInstance): Geometry {
  if(s.axes)return {points:axesBounds(s.params,s.axes)};
  if(s.symbol){
    const vector=s.symbol.variants.en??s.symbol.variants.ar;
    return stampBox(vector?vector.height/vector.width:1);
  }
  if(s.clip){
    const raster=s.clip.variants.en??s.clip.variants.ar;
    return stampBox(raster?raster.height/raster.width:1);
  }
  return DEF_BY_ID[s.defId].build(s.params, s.solid ? solidSettings(s.solid) : undefined);
}

export function newShape(defId: string): ShapeInstance {
  const def = DEF_BY_ID[defId];
  const params = defaultParams(def);
  const geo = def.build(params);
  const n = def.kind==='axes'?0:geo.points.length;
  const sideCount = geo.solid?.edges.length ?? (geo.open ? Math.max(0, n - 1) : n);
  const particle = def.id === 'mech-particle' || def.id === 'mech-roller';
  return {
    id: uid(),
    defId,
    params,
    ...(def.kind==='axes'?{axes:defaultAxes(defId==='axes-3d'?3:2)}:{}),
    ...(def.kind === "solid" ? { solid: JSON.parse(JSON.stringify({ ...DEFAULT_SOLID, ...(defId === "solid-sphere" || defId === "solid-cylinder" || defId === "solid-cone" ? { projection: "orthographic", angle: 25 } : {}) })) } : {}),
    offset: { x: 0, y: 0 },
    rotation: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    flipX: false,
    flipY: false,
    names: Array.from({ length: n }, (_, i) => LETTERS[i % LETTERS.length]),
    caseMode: 'upper',
    showVertexLabels: n > 2,
    showVertexDots: false,
    showRightMarks: def.kind !== 'mechanics',
    sides: Array.from({ length: sideCount }, () => ({ text: '', unit: true })),
    angles: Array.from({ length: n }, () => ({ show: false, text: '', arc: true })),
    nudge: {},
    center: { show: particle, name: def.id === 'mech-charge' ? '' : 'O' },
    locked: false,
  };
}

export function newSymbolShape(symbol: UploadedSymbol): ShapeInstance {
  return {
    ...newShape('uploaded-symbol'),
    symbol: structuredClone(symbol),
    names: [],
    sides: [],
    angles: [],
    showVertexLabels: false,
    showVertexDots: false,
    showRightMarks: false,
  };
}

export function newClipShape(clip: UploadedClip): ShapeInstance {
  return {
    ...newShape('uploaded-clip'),
    clip: structuredClone(clip),
    names: [],
    sides: [],
    angles: [],
    showVertexLabels: false,
    showVertexDots: false,
    showRightMarks: false,
    center: { show: false, name: 'O' },
  };
}

/** Keep per-vertex arrays in sync when the vertex count changes (regular n-gon). */
export function syncArrays(s: ShapeInstance): ShapeInstance {
  if(s.axes||s.symbol||s.clip)return s;
  const geo = geometryOf(s);
  const n = geo.points.length;
  const edges = geo.solid?.edges.length ?? (geo.open ? Math.max(0, n - 1) : n);
  if (s.names.length === n && s.sides.length === edges) return s;
  const fix = <T,>(arr: T[], make: (i: number) => T) => Array.from({ length: n }, (_, i) => arr[i] ?? make(i));
  return {
    ...s,
    names: fix(s.names, (i) => LETTERS[i % LETTERS.length]),
    sides: Array.from({ length: edges }, (_, i) => s.sides[i] ?? { text: '', unit: true }),
    angles: fix(s.angles, () => ({ show: false, text: '', arc: true })),
  };
}

/** Sit a particle or block on a supporting line so its lower midpoint (or the particle’s bottom) is at `at`. */
export function sitOnPoint(shape: ShapeInstance, at: Vec, along: Vec): ShapeInstance {
  const len = Math.hypot(along.x, along.y) || 1;
  let ux = along.x / len, uy = along.y / len;
  let nx = -uy, ny = ux;
  if (ny < 0) { ux = -ux; uy = -uy; nx = -nx; ny = -ny; }
  const rotation = Math.atan2(uy, ux) * 180 / Math.PI;
  const geo = geometryOf(shape);
  const foot = geo.circle
    ? { x: geo.circle.cx ?? 0, y: (geo.circle.cy ?? 0) - geo.circle.r }
    : (() => {
      const xs = geo.points.map(p => p.x), ys = geo.points.map(p => p.y);
      return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.min(...ys) };
    })();
  const t = (rotation * Math.PI) / 180, sx = foot.x * scaleXOf(shape), sy = foot.y * scaleYOf(shape);
  return { ...shape, rotation, offset: { x: at.x - (sx * Math.cos(t) - sy * Math.sin(t)), y: at.y - (sx * Math.sin(t) + sy * Math.cos(t)) }, sit: { at, along } };
}

export function applySit(s: ShapeInstance): ShapeInstance {
  return s.sit ? sitOnPoint(s, s.sit.at, s.sit.along) : s;
}

/** Keep contact when resizing a sitting body; drop sit when the body is moved or rotated by hand. */
export function mergeShapePatch(s: ShapeInstance, patch: Partial<ShapeInstance>): ShapeInstance {
  const next = { ...s, ...patch };
  const resized = patch.scale !== undefined || patch.scaleX !== undefined || patch.scaleY !== undefined || patch.params !== undefined;
  const moved = patch.offset !== undefined || patch.rotation !== undefined;
  if (moved && !resized) return { ...next, sit: undefined };
  if (next.sit && resized) return sitOnPoint(next, next.sit.at, next.sit.along);
  return next;
}

export function scaleXOf(s: ShapeInstance): number {
  return s.scale * (s.scaleX ?? 1);
}
export function scaleYOf(s: ShapeInstance): number {
  return s.scale * (s.scaleY ?? 1);
}

export function toUnits(s: ShapeInstance, p: Vec): Vec {
  const x = p.x * (s.flipX ? -1 : 1) * scaleXOf(s);
  const y = p.y * (s.flipY ? -1 : 1) * scaleYOf(s);
  const t = (s.rotation * Math.PI) / 180;
  return {
    x: x * Math.cos(t) - y * Math.sin(t) + s.offset.x,
    y: x * Math.sin(t) + y * Math.cos(t) + s.offset.y,
  };
}

/** Inverse of toUnits: scene units -> the shape's local coordinates. */
export function fromUnits(s: ShapeInstance, u: Vec): Vec {
  const t = (-s.rotation * Math.PI) / 180;
  const dx = u.x - s.offset.x;
  const dy = u.y - s.offset.y;
  const x = (dx * Math.cos(t) - dy * Math.sin(t)) / scaleXOf(s);
  const y = (dx * Math.sin(t) + dy * Math.cos(t)) / scaleYOf(s);
  return { x: x * (s.flipX ? -1 : 1), y: y * (s.flipY ? -1 : 1) };
}

export interface Bounds {
  minx: number;
  maxx: number;
  miny: number;
  maxy: number;
}

export function boundsUnits(s: ShapeInstance): Bounds {
  const geo = geometryOf(s);
  const extras: Vec[] = [];
  if (geo.circle) {
    const c = { x: geo.circle.cx ?? 0, y: geo.circle.cy ?? 0 }, r = geo.circle.r;
    extras.push({ x: c.x - r, y: c.y }, { x: c.x + r, y: c.y }, { x: c.x, y: c.y - r }, { x: c.x, y: c.y + r });
  }
  for (const extra of geo.circles ?? []) extras.push({ x: extra.cx - extra.r, y: extra.cy }, { x: extra.cx + extra.r, y: extra.cy }, { x: extra.cx, y: extra.cy - extra.r }, { x: extra.cx, y: extra.cy + extra.r });
  for (const stroke of geo.strokes ?? []) extras.push(...stroke.pts);
  const local = [...(geo.solid?.bounds ?? geo.points), ...extras];
  if (!local.length) {
    const r = 0.5 * Math.max(scaleXOf(s), scaleYOf(s));
    return { minx: s.offset.x - r, maxx: s.offset.x + r, miny: s.offset.y - r, maxy: s.offset.y + r };
  }
  const pts = local.map((p) => toUnits(s, p));
  return {
    minx: Math.min(...pts.map((p) => p.x)),
    maxx: Math.max(...pts.map((p) => p.x)),
    miny: Math.min(...pts.map((p) => p.y)),
    maxy: Math.max(...pts.map((p) => p.y)),
  };
}

export function unionBounds(list: Bounds[]): Bounds {
  return {
    minx: Math.min(...list.map((b) => b.minx)),
    maxx: Math.max(...list.map((b) => b.maxx)),
    miny: Math.min(...list.map((b) => b.miny)),
    maxy: Math.max(...list.map((b) => b.maxy)),
  };
}

/** Place a freshly created shape to the right of the existing group (then the caller re-fits). */
export function placeNextTo(existing: ShapeInstance[], s: ShapeInstance): ShapeInstance {
  if (existing.length === 0) return s;
  const group = unionBounds(existing.map(boundsUnits));
  const mine = boundsUnits(s);
  const gap = Math.max((group.maxx - group.minx) * 0.4, 2);
  return { ...s, offset: { x: group.maxx + gap - mine.minx, y: (group.miny + group.maxy) / 2 } };
}

export interface Placed {
  /** Vertices in image pixels (y down). */
  pts: Vec[];
  center: Vec;
  circle?: { c: Vec; r: number };
  geo: Geometry;
  boundsPts?: Vec[];
}

export function placeShape(s: ShapeInstance, G: number, canvas: CanvasSize): Placed {
  const geo = geometryOf(s);
  const map = (p: Vec): Vec => {
    const u = toUnits(s, p);
    return { x: canvas.w / 2 + u.x * G, y: canvas.h / 2 - u.y * G };
  };
  const center = map({ x: 0, y: 0 });
  const circle = geo.circle ? { c: map({ x: geo.circle.cx ?? 0, y: geo.circle.cy ?? 0 }), r: geo.circle.r * Math.max(scaleXOf(s), scaleYOf(s)) * G } : undefined;
  const extra = [
    ...(geo.solid?.bounds ?? []),
    ...(geo.strokes ?? []).flatMap(stroke => stroke.pts),
    ...(geo.circles ?? []).flatMap(c => [{ x: c.cx - c.r, y: c.cy }, { x: c.cx + c.r, y: c.cy }, { x: c.cx, y: c.cy - c.r }, { x: c.cx, y: c.cy + c.r }]),
  ].map(map);
  return { pts: geo.points.map(map), center, circle, geo, ...(extra.length || geo.solid ? { boundsPts: extra.length ? extra : geo.solid!.bounds.map(map) } : {}) };
}
