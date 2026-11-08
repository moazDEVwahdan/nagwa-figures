import { inferFrame } from './imageFrames';
import { FONT_AR, FONT_EN } from './fonts';
import { geometryOf, placeShape, toUnits } from './scene';
import { labelSize } from './labelSizing';
import { placeLabel, type Box, type Obstacles } from './labelPlacement';
import { localizeName, localizeText, pointLabel, unitLabel } from './labels';
import type { Lang, Ref, SceneData, Vec } from './types';
import { buildWorld, toPx } from './world';
import { CROP_PAD_PT, MARK_TO_STROKE, ptToPx } from './paper';

export const CROP_MESSAGE = 'برجاء تقريب الرموز من النقط الخاصة بها قدر الامكان وعدم ترك فراغات غير مرغوب بها علي جوانب الشكل الاربعة';

export interface InkBox { minX: number; minY: number; maxX: number; maxY: number }

/** Same width the drawing uses when it picks a free spot for a letter. */
const slotW = (t: string, size: number) => t.length * size * 0.56;

const glyphCache = new Map<string, { x: number; y: number; w: number; h: number }>();
let probe: SVGTextElement | null = null;

/** Ink of a letter as drawn: middle anchor, baseline 0.35em below the anchor. */
function glyphBox(text: string, size: number, lang: Lang, italic: boolean): { x: number; y: number; w: number; h: number } {
  const key = `${lang}|${italic ? 1 : 0}|${size}|${text}`;
  const hit = glyphCache.get(key);
  if (hit) return hit;
  let box: { x: number; y: number; w: number; h: number };
  if (typeof document !== 'undefined') {
    if (!probe) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;left:-9999px;top:0;overflow:visible';
      probe = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      probe.setAttribute('x', '0');
      probe.setAttribute('y', '0');
      probe.setAttribute('dy', '0.35em');
      probe.setAttribute('text-anchor', 'middle');
      svg.appendChild(probe);
      document.body.appendChild(svg);
    }
    probe.setAttribute('font-size', String(size));
    probe.setAttribute('font-family', lang === 'ar' ? FONT_AR : FONT_EN);
    probe.setAttribute('font-style', italic && lang === 'en' ? 'italic' : 'normal');
    probe.textContent = text;
    const b = probe.getBBox();
    box = { x: b.x, y: b.y, w: Math.max(b.width, 0.5), h: Math.max(b.height, 0.5) };
  } else {
    const w = slotW(text, size) + size * 0.35;
    const above = size * (lang === 'ar' ? 0.75 : 0.5);
    const below = size * (lang === 'ar' ? 1 : 0.65);
    box = { x: -w / 2, y: -above, w, h: above + below };
  }
  glyphCache.set(key, box);
  return box;
}

function addGlyph(add: (x: number, y: number) => void, at: Vec, text: string, size: number, lang: Lang, italic: boolean) {
  if (!text) return;
  const g = glyphBox(text, size, lang, italic);
  add(at.x + g.x, at.y + g.y);
  add(at.x + g.x + g.w, at.y + g.y + g.h);
}

function shapeObstacles(data: SceneData): Obstacles {
  const obs: Obstacles = { segs: [], circles: [] };
  for (const s of data.shapes) {
    if (s.axes || s.symbol || s.clip || s.caption) continue;
    const pl = placeShape(s, data.viewScale, data.canvas);
    if (pl.circle) obs.circles.push({ c: pl.circle.c, r: pl.circle.r });
    const n = pl.pts.length;
    if (n > 1) {
      const last = pl.geo.open || n < 3 ? n - 1 : n;
      for (let i = 0; i < last; i++) obs.segs.push([pl.pts[i], pl.pts[(i + 1) % n]]);
    }
  }
  return obs;
}

/** Axis-aligned ink of shapes, constructions and this language's drawn letters. */
export function inkBoundsPx(data: SceneData, lang: Lang = 'en'): InkBox | null {
  if (!data.shapes.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  };
  const italic = data.style.italicLetters;
  const taken: Box[] = [];
  const obs = shapeObstacles(data);
  const sit = (anchor: Vec, outward: Vec, text: string, size: number, nudge?: Vec) => {
    const w = slotW(text, size);
    const h = size * 0.8;
    const c = placeLabel(anchor, outward, w, h, obs, taken);
    taken.push({ c, w, h });
    addGlyph(add, { x: c.x + (nudge?.x ?? 0), y: c.y + (nudge?.y ?? 0) }, text, size, lang, italic);
  };
  for (const s of data.shapes) {
    const pl = placeShape(s, data.viewScale, data.canvas);
    const size = labelSize(data, s, lang);
    for (const p of [...pl.pts, ...(pl.boundsPts ?? [])]) add(p.x, p.y);
    if (pl.circle) {
      add(pl.circle.c.x - pl.circle.r, pl.circle.c.y - pl.circle.r);
      add(pl.circle.c.x + pl.circle.r, pl.circle.c.y + pl.circle.r);
    }
    if (pl.circle && s.center.show && s.center.name.trim()) {
      const name = lang === 'ar' && s.center.name.trim().toUpperCase() === 'O' ? 'م' : localizeName(s.center.name, lang, s.caseMode, data.style);
      sit(pl.circle.c, { x: -0.7, y: 0.7 }, name, size, s.nudgeByLang?.[lang]?.c ?? s.nudge.c);
    }
    const n = pl.pts.length;
    if (n) {
      const centroid = { x: pl.pts.reduce((a, p) => a + p.x, 0) / n, y: pl.pts.reduce((a, p) => a + p.y, 0) / n };
      for (let i = 0; i < n; i++) {
        const v = pl.pts[i];
        const nudge = s.nudgeByLang?.[lang]?.[`v${i}`] ?? s.nudge[`v${i}`];
        if (s.showVertexLabels) {
          const text = localizeName(s.names[i] ?? '', lang, s.caseMode, data.style);
          if (text) sit(v, { x: v.x - centroid.x, y: v.y - centroid.y }, text, size, nudge);
        } else if (nudge) add(v.x + nudge.x, v.y + nudge.y);
        const sl = s.sides[i];
        if (sl?.text.trim() && (n >= 3 && !pl.geo.open || i < n - 1)) {
          const next = pl.pts[(i + 1) % n];
          const mid = { x: (v.x + next.x) / 2, y: (v.y + next.y) / 2 };
          const ex = next.x - v.x, ey = next.y - v.y;
          const el = Math.hypot(ex, ey) || 1;
          let nx = -ey / el, ny = ex / el;
          if (nx * (mid.x - centroid.x) + ny * (mid.y - centroid.y) < 0) { nx = -nx; ny = -ny; }
          const raw = localizeText(sl.text.trim(), lang, data.style);
          const text = sl.unit ? `${raw} ${unitLabel(lang)}` : raw;
          const fs = size * 0.9;
          const ext = Math.abs(nx) * slotW(text, fs) * 0.5 + Math.abs(ny) * fs * 0.45;
          const gap = ext + size / 38 * 14;
          const sn = s.nudgeByLang?.[lang]?.[`s${i}`] ?? s.nudge[`s${i}`];
          addGlyph(add, { x: mid.x + nx * gap + (sn?.x ?? 0), y: mid.y + ny * gap + (sn?.y ?? 0) }, text, fs, lang, italic);
        }
      }
    }
  }
  const world = buildWorld(data);
  for (const p of data.points) {
    const u = world.pt.get(p.id);
    if (!u) continue;
    const q = toPx(data, u);
    add(q.x, q.y);
    if (p.showLabel) {
      const own = data.shapes.find((s) => s.id === (p.def.t === 'local' || p.def.t === 'circ' ? p.def.shape : undefined));
      const text = pointLabel(p.name, p.nameAr, lang, own?.caseMode ?? 'upper', data.style).trim();
      if (text) {
        const n = p.nudgeByLang?.[lang] ?? p.nudge;
        const size = labelSize(data, own, lang);
        let at = { x: q.x, y: q.y };
        if (own) {
          const pl = placeShape(own, data.viewScale, data.canvas);
          const pts = pl.pts;
          if (pts.length) {
            const cen = { x: pts.reduce((a, pt) => a + pt.x, 0) / pts.length, y: pts.reduce((a, pt) => a + pt.y, 0) / pts.length };
            const outward = { x: q.x - cen.x, y: q.y - cen.y };
            const c = placeLabel(q, Math.hypot(outward.x, outward.y) < 1e-6 ? { x: 0, y: -1 } : outward, slotW(text, size), size * 0.8, obs, taken);
            taken.push({ c, w: slotW(text, size), h: size * 0.8 });
            at = c;
          }
        }
        addGlyph(add, { x: at.x + (n?.x ?? 0), y: at.y + (n?.y ?? 0) }, text, size, lang, italic);
      }
    }
  }
  for (const l of data.lines) {
    for (const r of [l.a, l.b, ...(l.via ?? [])]) {
      const u = world.ref(r);
      if (u) { const q = toPx(data, u); add(q.x, q.y); }
    }
    if (l.label.text.trim()) {
      const a = world.ref(l.a), b = world.ref(l.b);
      if (a && b) {
        const pa = toPx(data, a), pb = toPx(data, b);
        const raw = localizeText(l.label.text.trim(), lang, data.style);
        const text = l.label.unit ? `${raw} ${unitLabel(lang)}` : raw;
        const n = l.nudgeByLang?.[lang] ?? l.nudge;
        addGlyph(add, { x: (pa.x + pb.x) / 2 + (n?.x ?? 0), y: (pa.y + pb.y) / 2 + (n?.y ?? 0) }, text, data.style.fontSize, lang, italic);
      }
    }
  }
  const markR = data.style.markSize || data.style.stroke * MARK_TO_STROKE;
  const addRef = (r: Ref, pad = markR) => {
    const u = world.ref(r);
    if (!u) return;
    const q = toPx(data, u);
    add(q.x - pad, q.y - pad);
    add(q.x + pad, q.y + pad);
  };
  for (const m of data.marks) {
    if ('at' in m) addRef(m.at, m.kind === 'attachment' ? data.style.stroke * 12 : markR);
    if ('a' in m) addRef(m.a);
    if ('b' in m) addRef(m.b);
    if ('circle' in m) {
      const s = data.shapes.find((x) => x.id === m.circle);
      const circ = s ? geometryOf(s).circle : undefined;
      if (s && circ) {
        const a = (m.angle * Math.PI) / 180;
        const q = toPx(data, toUnits(s, { x: (circ.cx ?? 0) + circ.r * Math.cos(a), y: (circ.cy ?? 0) + circ.r * Math.sin(a) }));
        add(q.x - markR, q.y - markR);
        add(q.x + markR, q.y + markR);
      }
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

export function cropViewBox(data: SceneData, lang: Lang): { x: number; y: number; w: number; h: number } | null {
  const box = inkBoundsPx(data, lang);
  if (!box) return null;
  const pad = ptToPx(CROP_PAD_PT);
  const w = Math.min(4000, Math.max(1, box.maxX - box.minX + 2 * pad));
  const h = Math.min(4000, Math.max(1, box.maxY - box.minY + 2 * pad));
  return { x: box.minX - pad, y: box.minY - pad, w, h };
}

function shiftScene(data: SceneData, w: number, h: number, deltaSx: number, deltaSy: number): SceneData {
  return {
    ...data,
    canvas: { w, h },
    shapes: data.shapes.map((s) => ({ ...s, offset: { x: s.offset.x + deltaSx, y: s.offset.y + deltaSy } })),
    points: data.points.map((p) => p.def.t === 'world' ? { ...p, def: { ...p.def, x: p.def.x + deltaSx, y: p.def.y + deltaSy } } : p),
  };
}

function snapCanvasToBox(data: SceneData, box: InkBox, maxW = 4000, maxH = 4000): SceneData {
  const pad = ptToPx(CROP_PAD_PT);
  const inkW = box.maxX - box.minX;
  const inkH = box.maxY - box.minY;
  const w = Math.min(maxW, Math.max(1, Math.ceil(inkW + 2 * pad)));
  const h = Math.min(maxH, Math.max(1, Math.ceil(inkH + 2 * pad)));
  const insetX = (w - inkW) / 2;
  const insetY = (h - inkH) / 2;
  const vs = data.viewScale || 1;
  const deltaSx = (data.canvas.w / 2 - w / 2 - box.minX + insetX) / vs;
  const deltaSy = (h / 2 - data.canvas.h / 2 + box.minY - insetY) / vs;
  if (w === data.canvas.w && h === data.canvas.h && Math.abs(deltaSx) < 1e-6 && Math.abs(deltaSy) < 1e-6) return data;
  return shiftScene(data, w, h, deltaSx, deltaSy);
}

export function unionInkBounds(data: SceneData): InkBox | null {
  const boxes = (['ar', 'en'] as const).map((lang) => inkBoundsPx(data, lang)).filter((b): b is InkBox => !!b);
  if (!boxes.length) return null;
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
  };
}

/** Shrink (or grow within the frame max) so the canvas ends at the figure, labels and constructions. Does not rescale the drawing. */
export function fitCanvasToInk(data: SceneData): SceneData {
  const box = unionInkBounds(data);
  if (!box) return data;
  const frame = inferFrame(data.canvas.w, data.canvas.h);
  return snapCanvasToBox(data, box, frame.maxW, frame.maxH);
}

/** Pull the canvas in until this language's ink sits about 1.5pt from every edge. */
export function cropScene(data: SceneData, lang: Lang = 'en'): { scene: SceneData; changed: boolean } {
  const box = inkBoundsPx(data, lang);
  if (!box) return { scene: data, changed: false };
  const scene = snapCanvasToBox(data, box);
  const changed = scene.canvas.w !== data.canvas.w || scene.canvas.h !== data.canvas.h
    || scene.viewScale !== data.viewScale
    || scene.shapes.some((s, i) => s.offset.x !== data.shapes[i]?.offset.x || s.offset.y !== data.shapes[i]?.offset.y);
  return { scene, changed };
}
