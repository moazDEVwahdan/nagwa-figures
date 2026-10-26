import type { CanvasSize, StyleSettings } from './types';

/** Ink tuned for a canvas whose shorter side is 900px (the old 900×1200 sheet). */
const INK_REFERENCE = 900;

export type ImageUse = 'question' | 'mcq';
export type ImageOrient = 'portrait' | 'landscape' | 'square';

export interface ImageFrame {
  id: string;
  use: ImageUse;
  orient: ImageOrient;
  label: string;
  w: number;
  h: number;
  /** The side the author can change. Square keeps both sides equal. */
  free: 'w' | 'h' | 'both';
  maxW?: number;
  maxH?: number;
}

/**
 * Question images: portrait height ≤ 360, landscape width ≤ 560, square ≤ 360×360.
 * MCQ choice images: the limited side is 320. The other side starts at 400 and stays editable.
 */
export const IMAGE_FRAMES: ImageFrame[] = [
  { id: 'question-portrait', use: 'question', orient: 'portrait', label: 'Portrait', w: 270, h: 360, free: 'w', maxH: 360 },
  { id: 'question-landscape', use: 'question', orient: 'landscape', label: 'Landscape', w: 560, h: 420, free: 'h', maxW: 560 },
  { id: 'question-square', use: 'question', orient: 'square', label: 'Square', w: 360, h: 360, free: 'both', maxW: 560, maxH: 360 },
  { id: 'mcq-portrait', use: 'mcq', orient: 'portrait', label: 'Portrait', w: 400, h: 320, free: 'w', maxH: 320 },
  { id: 'mcq-landscape', use: 'mcq', orient: 'landscape', label: 'Landscape', w: 320, h: 400, free: 'h', maxW: 320 },
  { id: 'mcq-square', use: 'mcq', orient: 'square', label: 'Square', w: 320, h: 320, free: 'both', maxW: 320, maxH: 320 },
];

export const QUESTION_PORTRAIT = IMAGE_FRAMES[0];

export const CANVAS_PRESETS: Record<string, CanvasSize> = {
  '3:4': { w: 270, h: 360 },
  '4:3': { w: 560, h: 420 },
  '1:1': { w: 360, h: 360 },
  '16:9': { w: 560, h: 315 },
  portrait: { w: 270, h: 360 },
  landscape: { w: 560, h: 420 },
  square: { w: 360, h: 360 },
  'mcq-portrait': { w: 400, h: 320 },
  'mcq-landscape': { w: 320, h: 400 },
  'mcq-square': { w: 320, h: 320 },
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/** Locked side stays on its limit. The free side keeps what the author typed. */
export function frameSize(frame: ImageFrame, w: number, h: number): CanvasSize {
  if (frame.free === 'both') {
    const cap = Math.min(frame.maxW ?? 4000, frame.maxH ?? 4000);
    const side = clamp(Number.isFinite(w) ? w : frame.w, 200, cap);
    return { w: side, h: side };
  }
  if (frame.free === 'w') return { w: clamp(w, 200, frame.maxW ?? 4000), h: frame.h };
  return { w: frame.w, h: clamp(h, 200, frame.maxH ?? 4000) };
}

function fitsQuestion(w: number, h: number): boolean {
  if (w === h) return w <= 360;
  if (h > w) return h <= 360;
  return w <= 560;
}

/** MCQ allows 320 on the limited side and a longer other side (400 by default). */
function fitsMcq(w: number, h: number): boolean {
  if (w === h) return w <= 320;
  return w <= 320 || h <= 320;
}

export function canvasLimitError(w: number, h: number): string | null {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 200 || h < 200 || w > 4000 || h > 4000) return 'Canvas dimensions: integers from 200 to 4000.';
  if (fitsQuestion(w, h) || fitsMcq(w, h)) return null;
  if (w === h) return 'Square images are at most 360×360 px, or 320×320 px for an MCQ choice.';
  if (h > w) return 'Portrait images are at most 360px tall. An MCQ choice limits one side to 320px.';
  return 'Landscape images are at most 560px wide. An MCQ choice limits one side to 320px.';
}

/** Recognise a sheet after the free side was edited, so the limited side stays locked. */
export function inferFrame(w: number, h: number): ImageFrame | null {
  const exact = IMAGE_FRAMES.find((f) => f.w === w && f.h === h);
  if (exact) return exact;
  if (h === 320 && w !== h) return IMAGE_FRAMES.find((f) => f.id === 'mcq-portrait') ?? null;
  if (w === 320 && h !== w) return IMAGE_FRAMES.find((f) => f.id === 'mcq-landscape') ?? null;
  if (h === 360 && w !== h) return IMAGE_FRAMES.find((f) => f.id === 'question-portrait') ?? null;
  if (w === 560 && h !== w) return IMAGE_FRAMES.find((f) => f.id === 'question-landscape') ?? null;
  return null;
}

export function limitText(frame: ImageFrame | null): string {
  if (!frame) return 'Question images: portrait height at most 360px, landscape width at most 560px, square at most 360px.';
  if (frame.id === 'mcq-portrait') return 'MCQ portrait: height stays at 320px. Width starts at 400px and can be changed.';
  if (frame.id === 'mcq-landscape') return 'MCQ landscape: width stays at 320px. Height starts at 400px and can be changed.';
  if (frame.id === 'mcq-square') return 'MCQ square: at most 320×320 px.';
  if (frame.orient === 'portrait') return 'Portrait: height stays at 360px. Width can be changed.';
  if (frame.orient === 'landscape') return 'Landscape: width stays at 560px. Height can be changed.';
  return 'Square: at most 360×360 px (also within the 560px width limit).';
}

/** Keep line, mark, arc and dot weight in proportion to the canvas. Label size stays a ratio.
 * Floors only stop the ink from vanishing; they must stay below the weight of a 200px sheet. */
export function scaleInk(style: StyleSettings, fromMin: number, toMin: number): StyleSettings {
  if (!(fromMin > 0) || !(toMin > 0)) return style;
  const k = toMin / fromMin;
  if (Math.abs(k - 1) < 1e-6) return style;
  const n = (v: number, floor: number) => Math.max(floor, Math.round(v * k * 100) / 100);
  return { ...style, stroke: n(style.stroke, 0.35), markSize: n(style.markSize, 2), arcRadius: n(style.arcRadius, 4), dotRadius: n(style.dotRadius, 0.45) };
}

export function inkForCanvas(style: StyleSettings, canvas: CanvasSize, fromMin = INK_REFERENCE): StyleSettings {
  return scaleInk(style, fromMin, Math.min(canvas.w, canvas.h));
}
