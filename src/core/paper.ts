import type { MeasureUnit, StyleSettings } from './types';

/** CSS px at 96dpi. 1pt = 1/72 in. */
export const PX_PER_PT = 96 / 72;
/** 1cm = 28.3465pt, so a line's on-page length is its length in pt divided by this. */
export const PT_PER_CM = 28.3465;
export const STROKE_PT = 0.797;
export const FONT_PT = 11.25;
/** Dot radius and arrow length stay a fixed multiple of the stroke. */
export const DOT_TO_STROKE = 1.5;
export const ARROW_TO_STROKE = 8;
export const MARK_TO_STROKE = 8;
export const ARC_TO_STROKE = 16;
export const CROP_PAD_PT = 8;

export const UNIT_RATIO: Record<MeasureUnit, number> = { cm: 10, m: 100, km: 1000 };
export const UNIT_LABEL: Record<MeasureUnit, { ar: string; en: string }> = {
  cm: { ar: 'سم', en: 'cm' },
  m: { ar: 'م', en: 'm' },
  km: { ar: 'كم', en: 'km' },
};

export const ptToPx = (pt: number) => pt * PX_PER_PT;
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

const trim = (n: number) => {
  const s = (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};

/** What the pointer readout shows: on-page centimetres times the unit ratio. */
export function displayLength(lengthPx: number, unit: MeasureUnit, lang: 'ar' | 'en'): string {
  const shown = pxToCm(lengthPx) * UNIT_RATIO[unit];
  const digits = trim(shown);
  const text = lang === 'ar' ? digits.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : digits;
  return `${text} ${UNIT_LABEL[unit][lang]}`;
}
