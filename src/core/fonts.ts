import amiri400 from '@fontsource/amiri/files/amiri-arabic-400-normal.woff2?url';
import stix400 from '@fontsource/stix-two-text/files/stix-two-text-latin-400-normal.woff2?url';
import stix400i from '@fontsource/stix-two-text/files/stix-two-text-latin-400-italic.woff2?url';

/** Fonts used inside the figures. Everything is bundled: no CDN, no external requests. */
const FACES = [
  { family: 'FigArabic', url: amiri400, style: 'normal' },
  { family: 'FigSerif', url: stix400, style: 'normal' },
  { family: 'FigSerif', url: stix400i, style: 'italic' },
];

export const FONT_AR = "'FigArabic','FigSerif',serif";
export const FONT_EN = "'FigSerif',serif";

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
