import type { StyleSettings } from './types';

/** CSS px at 96dpi. 1pt = 1/72 in. */
export const DEFAULT_VIEW_SCALE = 40;

export const PX_PER_PT = 96 / 72;
/** 1cm = 28.3465pt, so a line's on-page length is its length in pt divided by this. */
export const PT_PER_CM = 28.3465;
export const STROKE_PT = 0.797;
/** Vertex letters and shape symbols. */
export const FONT_PT = 11.25;
/** Regular text on a figure (lengths, angle values, line labels). Same sizes as the geometry figure tool. */
export const TEXT_PT = 13.5;
export const TEXT_RATIO = TEXT_PT / FONT_PT;
/** Dot radius and arrow length stay a fixed multiple of the stroke. */
export const DOT_TO_STROKE = 1.5;
export const ARROW_TO_STROKE = 8;
/** Right-angle mark side: 8 pt at the 0.797 pt line weight (same as the geometry figure tool). */
export const MARK_TO_STROKE = 8 / 0.797;
export const ARC_TO_STROKE = 16;
/** A hair of white after the last ink, so the stroke is not clipped. */
export const CROP_PAD_PT = 1.5;

export const ptToPx = (pt: number) => pt * PX_PER_PT;

/** Caption layout size in world units so mixed notes match paper type, not 1-em overlays. */
export function captionEm(fontSize = ptToPx(FONT_PT), viewScale = DEFAULT_VIEW_SCALE): number {
  return fontSize / viewScale;
}

/** World-unit wrap width that stays inside the 200px question portrait at the default view scale. */
export const CAPTION_FIT_WORLD = 4.5;
export const pxToPt = (px: number) => px / PX_PER_PT;
/** On-page centimetres of a length measured in viewBox pixels. */
export const pxToCm = (px: number) => pxToPt(px) / PT_PER_CM;

export function tiedInk(style: StyleSettings, stroke = style.stroke): StyleSettings {
  return {
    ...style,
    stroke,
    dotRadius: stroke * DOT_TO_STROKE,
    markSize: stroke * MARK_TO_STROKE,
    arcRadius: stroke * ARC_TO_STROKE,
  };
}

/** Line weight and label size stay on paper values until the sliders are reopened. */
export function lockedPaperInk(style: StyleSettings): StyleSettings {
  const stroke = ptToPx(STROKE_PT);
  return tiedInk({ ...style, stroke, fontSize: ptToPx(FONT_PT) }, stroke);
}

/**
 * Angle arcs (same table and rule as the geometry figure tool). [upper bound in degrees, radius in pt, centre offset in pt].
 * The arc ends sit `radius` along each arm. The arc centre is pulled `offset` away from the vertex along the exterior
 * bisector, so the arc is a little flatter than a circle around the vertex. The line stays at the figure line weight.
 * Radius in pt = table value / 0.8 x 35 (table values 1.8 ... 0.25).
 */
const ANGLE_ARC_TABLE: readonly (readonly [number, number, number])[] = [
  [10, 78.75, 1.4], [15, 61.25, 1.5], [20, 52.5, 1.5], [25, 43.75, 1.6], [35, 35, 1.7], [45, 30.625, 1.7],
  [55, 26.25, 1.8], [65, 21.875, 1.9], [89, 19.6875, 2.0], [110, 17.5, 2.1], [250, 13.125, 2.2], [360, 10.9375, 2.9],
];
/** Arc radius, centre offset and line width (all px) for an angle of `deg` degrees. Smaller angles get a bigger arc so the label fits. */
export function angleArcFor(deg: number, stroke: number): { r: number; ecc: number; width: number } {
  const d = Math.min(360, Math.max(0, Math.abs(deg)));
  const row = ANGLE_ARC_TABLE.find(([hi]) => d < hi) ?? ANGLE_ARC_TABLE[ANGLE_ARC_TABLE.length - 1];
  return { r: ptToPx(row[1]), ecc: ptToPx(row[2]), width: stroke };
}
/** SVG pieces of an angle arc at `v` between unit directions `u1` and `u2` (y down). `size` scales radius and offset together. */
export function angleArcPath(v: { x: number; y: number }, u1: { x: number; y: number }, u2: { x: number; y: number }, spec: { r: number; ecc: number }, size = 1): { a: { x: number; y: number }; b: { x: number; y: number }; arc: string; d: string } {
  const r = spec.r * size;
  const sx = u1.x + u2.x, sy = u1.y + u2.y, sl = Math.hypot(sx, sy);
  const ecc = sl < 1e-6 ? 0 : spec.ecc * size;
  const c = sl < 1e-6 ? v : { x: v.x - (sx / sl) * ecc, y: v.y - (sy / sl) * ecc };
  const a = { x: v.x + u1.x * r, y: v.y + u1.y * r }, b = { x: v.x + u2.x * r, y: v.y + u2.y * r };
  const rho = Math.hypot(a.x - c.x, a.y - c.y);
  const cross = u1.x * u2.y - u1.y * u2.x;
  const arc = `A${rho} ${rho} 0 0 ${cross > 0 ? 1 : 0} ${b.x} ${b.y}`;
  return { a, b, arc, d: `M${a.x} ${a.y} ${arc}` };
}

/** Equal-side tick: 8 pt long, 4.5 pt apart. Fixed in pt, not scaled with the canvas. */
export const TICK_LEN_PT = 8;
export const TICK_STEP_PT = 4.5;
/** Axis tick: 5 pt long, centred on the axis. */
export const AXIS_TICK_PT = 5;
/** Axis arrow head, the tool's filled "stealth" head: length 7 pt, half width 2.65 pt, back notch 1.3 pt, shaft stops 0.35 pt past the notch. */
export const AXIS_HEAD_PT = { len: 7, half: 2.65, notch: 1.3, overlap: 0.35 };
/** Axis point dot radius (pt). */
export const AXIS_POINT_PT = 2.15;
export function stealthHead(tip: { x: number; y: number }, dir: { x: number; y: number }): { x: number; y: number }[] {
  const len = ptToPx(AXIS_HEAD_PT.len), w = ptToPx(AXIS_HEAD_PT.half), notch = ptToPx(AXIS_HEAD_PT.notch);
  const base = { x: tip.x - dir.x * len, y: tip.y - dir.y * len }, nx = -dir.y, ny = dir.x;
  return [tip, { x: base.x + nx * w, y: base.y + ny * w }, { x: base.x + dir.x * notch, y: base.y + dir.y * notch }, { x: base.x - nx * w, y: base.y - ny * w }];
}
/** Distance from the tip back to where the axis line stops under the head. */
export const stealthShaftEnd = () => ptToPx(AXIS_HEAD_PT.len - AXIS_HEAD_PT.notch - AXIS_HEAD_PT.overlap);
/** Coordinate grid and function curves, as in the tool. */
export const GRID_STROKE_PT = 0.55;
export const GRID_COLOR = '#D3D3D3';
export const CURVE_STROKE_PT = 1.0;
/** Parallel mark: the tool's PGF "to" arrow. Line 1.2 pt, unit 0.9593 pt, 5.597 pt between arrows of one mark. */
export const PARALLEL_STROKE_PT = 1.2;
const PARALLEL_UNIT_PT = 0.9593;
export const PARALLEL_STEP_PT = 5.597;
/** Path of one parallel arrow centred on `center`, tip along `dir` (unit vector). */
export function parallelArrowPath(center: { x: number; y: number }, dir: { x: number; y: number }): string {
  const u = ptToPx(PARALLEL_UNIT_PT), mid = -1.125 * u, nx = -dir.y, ny = dir.x;
  const pt = (x: number, y: number) => ({ x: center.x + dir.x * (x * u - mid) + nx * y * u, y: center.y + dir.y * (x * u - mid) + ny * y * u });
  const s0 = pt(-3, 4), c1 = pt(-2.75, 2.5), c2 = pt(0, 0.25), tip = pt(0.75, 0), c3 = pt(0, -0.25), c4 = pt(-2.75, -2.5), e = pt(-3, -4);
  return `M${s0.x} ${s0.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${tip.x} ${tip.y} C${c3.x} ${c3.y} ${c4.x} ${c4.y} ${e.x} ${e.y}`;
}

/** Barbed arrow head used by charts and axes: length factor, half width and notch depth (shares of the head length). */
export const HEAD_LEN = 1.35;
export const HEAD_BODY = 0.72;
export function barbedHead(tip: { x: number; y: number }, dir: { x: number; y: number }, len: number): { x: number; y: number }[] {
  const base = { x: tip.x - dir.x * len, y: tip.y - dir.y * len }, nx = -dir.y, ny = dir.x, w = len * 0.4;
  return [tip, { x: base.x + nx * w, y: base.y + ny * w }, { x: base.x + dir.x * len * 0.28, y: base.y + dir.y * len * 0.28 }, { x: base.x - nx * w, y: base.y - ny * w }];
}
