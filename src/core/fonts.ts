import stix400 from '@fontsource/stix-two-text/files/stix-two-text-latin-400-normal.woff2?url';
import stix400i from '@fontsource/stix-two-text/files/stix-two-text-latin-400-italic.woff2?url';
import katexMain from '@nagwa-limited/mathlive/dist/fonts/KaTeX_Main-Regular.woff2?url';
import katexMath from '@nagwa-limited/mathlive/dist/fonts/KaTeX_Math-Italic.woff2?url';
import katexSize1 from '@nagwa-limited/mathlive/dist/fonts/KaTeX_Size1-Regular.woff2?url';
import katexNaskh from '@nagwa-limited/mathlive/dist/fonts/KaTeX_NotoNaskhArabic-Regular.woff2?url';
import katexLooped from '@nagwa-limited/mathlive/dist/fonts/KaTeX_Looped-Regular.woff2?url';
import notoNaskh from '@nagwa-limited/mathlive/dist/fonts/NotoNaskhArabic-Regular.woff2?url';
import stix2 from '@nagwa-limited/mathlive/dist/fonts/STIX2Text-Regular.woff2?url';

/** Fonts used inside the figures. Everything is bundled: no CDN, no external requests.
 * Arabic text uses Noto Naskh Arabic, the maintained drawing of Droid Arabic Naskh. */
export const FONT_AR_NAME = 'Droid Arabic Naskh';
export const FONT_EN_NAME = 'STIX Two Text';

const FACES = [
  { family: 'FigArabic', url: notoNaskh, style: 'normal' },
  { family: 'Droid Arabic Naskh', url: notoNaskh, style: 'normal' },
  { family: 'FigSerif', url: stix400, style: 'normal' },
  { family: 'STIX Two Text', url: stix400, style: 'normal' },
  { family: 'FigSerif', url: stix400i, style: 'italic' },
  { family: 'KaTeX_Main', url: katexMain, style: 'normal' },
  { family: 'KaTeX_Math', url: katexMath, style: 'italic' },
  { family: 'KaTeX_Size1', url: katexSize1, style: 'normal' },
  { family: 'KaTeX_NotoNaskhArabic', url: katexNaskh, style: 'normal' },
  { family: 'KaTeX_Looped', url: katexLooped, style: 'normal' },
  { family: 'NotoNaskhArabic', url: notoNaskh, style: 'normal' },
  { family: 'STIX2Text', url: stix2, style: 'normal' },
];

export const FONT_AR = "'Droid Arabic Naskh','FigArabic',serif";
export const FONT_EN = "'STIX Two Text','FigSerif',serif";
export const FONT_ALEF = 'KaTeX_Main';
export const ALEF_GLYPH = 'ا';

export function appFontCss(): string {
  return FACES.map(
    (f) =>
      `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:400;font-display:block;src:url(${f.url}) format('woff2');}`,
  ).join('\n');
}

let cached: string | null = null;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** @font-face rules with the font data inlined, so exported SVG/PNG look identical anywhere. */
export async function embeddedFontCss(): Promise<string> {
  if (cached) return cached;
  const rules = await Promise.all(
    FACES.map(async (f) => {
      const res = await fetch(f.url);
      const b64 = toBase64(await res.arrayBuffer());
      return `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:400;src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
    }),
  );
  cached = rules.join('\n');
  return cached;
}
