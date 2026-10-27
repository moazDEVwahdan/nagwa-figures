import { placeShape } from './scene';
import type { SceneData } from './types';
import { buildWorld, toPx } from './world';
import { ARROW_TO_STROKE, CROP_PAD_PT, ptToPx } from './paper';

export const CROP_MESSAGE = 'برجاء تقريب الرموز من النقط الخاصة بها قدر الامكان وعدم ترك فراغات غير مرغوب بها علي جوانب الشكل الاربعة';

export interface InkBox { minX: number; minY: number; maxX: number; maxY: number }

/** Axis-aligned ink of shapes, constructions and a margin for letters and arrowheads. */
export function inkBoundsPx(data: SceneData): InkBox | null {
  if (!data.shapes.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  };
  for (const s of data.shapes) {
    const pl = placeShape(s, data.viewScale, data.canvas);
    for (const p of [...pl.pts, ...(pl.boundsPts ?? [])]) add(p.x, p.y);
    if (pl.circle) {
      add(pl.circle.c.x - pl.circle.r, pl.circle.c.y - pl.circle.r);
      add(pl.circle.c.x + pl.circle.r, pl.circle.c.y + pl.circle.r);
    }
  }
  const world = buildWorld(data);
  for (const p of data.points) {
    const u = world.pt.get(p.id);
    if (u) { const q = toPx(data, u); add(q.x, q.y); }
  }
  for (const l of data.lines) {
    for (const r of [l.a, l.b, ...(l.via ?? [])]) {
      const u = world.ref(r);
      if (u) { const q = toPx(data, u); add(q.x, q.y); }
    }
  }
  if (!Number.isFinite(minX)) return null;
  const extra = data.style.fontSize + data.style.stroke * ARROW_TO_STROKE;
  return { minX: minX - extra, minY: minY - extra, maxX: maxX + extra, maxY: maxY + extra };
}

function shiftScene(data: SceneData, w: number, h: number, deltaSx: number, deltaSy: number): SceneData {
  return {
    ...data,
    canvas: { w, h },
    shapes: data.shapes.map((s) => ({ ...s, offset: { x: s.offset.x + deltaSx, y: s.offset.y + deltaSy } })),
    points: data.points.map((p) => p.def.t === 'world' ? { ...p, def: { ...p.def, x: p.def.x + deltaSx, y: p.def.y + deltaSy } } : p),
  };
}

/** Pull the canvas in until the ink sits about 8pt from every edge. */
export function cropScene(data: SceneData): { scene: SceneData; changed: boolean } {
  const box = inkBoundsPx(data);
  if (!box) return { scene: data, changed: false };
  const pad = ptToPx(CROP_PAD_PT);
  const gaps = [box.minX, box.minY, data.canvas.w - box.maxX, data.canvas.h - box.maxY];
  if (!gaps.some((g) => g > pad + 3)) return { scene: data, changed: false };
  const w = Math.min(4000, Math.max(200, Math.ceil(box.maxX - box.minX + 2 * pad)));
  const h = Math.min(4000, Math.max(200, Math.ceil(box.maxY - box.minY + 2 * pad)));
  const vs = data.viewScale || 1;
  const deltaSx = (data.canvas.w / 2 - w / 2 - box.minX + pad) / vs;
  const deltaSy = (h / 2 - data.canvas.h / 2 + box.minY - pad) / vs;
  if (w === data.canvas.w && h === data.canvas.h && Math.abs(deltaSx) < 1e-6 && Math.abs(deltaSy) < 1e-6) return { scene: data, changed: false };
  return { scene: shiftScene(data, w, h, deltaSx, deltaSy), changed: true };
}
