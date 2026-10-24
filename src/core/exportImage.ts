import { zipSync, strToU8 } from 'fflate';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { SceneSvg } from '../components/SceneSvg';
import { embeddedFontCss } from './fonts';
import { bakeCaptionMath } from './mathliveHost';
import type { Lang, SceneData } from './types';

export async function buildSvg(data: SceneData, lang: Lang): Promise<string> {
  await Promise.all(data.shapes.filter((s) => s.caption).map((s) => bakeCaptionMath(s.caption![lang], lang)));
  const css = await embeddedFontCss();
  const markup = renderToStaticMarkup(createElement(SceneSvg, { data, lang, css }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
}

export async function svgToPng(svg: string, w: number, h: number, pixelRatio: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Could not rasterise the SVG'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * pixelRatio);
    canvas.height = Math.round(h * pixelRatio);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encode failed'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export type ExportFormat = 'png' | 'svg';

export async function exportOne(data: SceneData, lang: Lang, name: string, fmt: ExportFormat, ratio: number) {
  const svg = await buildSvg(data, lang);
  if (fmt === 'svg') return download(new Blob([svg], { type: 'image/svg+xml' }), `${name}_${lang}.svg`);
  download(await svgToPng(svg, data.canvas.w, data.canvas.h, ratio), `${name}_${lang}.png`);
}

/** Both languages in one ZIP: {name}_ar.png, {name}_en.png (+ svg when asked). */
export async function exportZip(data: SceneData, name: string, fmt: ExportFormat | 'both', ratio: number) {
  const files: Record<string, Uint8Array> = {};
  for (const lang of ['ar', 'en'] as Lang[]) {
    const svg = await buildSvg(data, lang);
    if (fmt === 'svg' || fmt === 'both') files[`${name}_${lang}.svg`] = strToU8(svg);
    if (fmt === 'png' || fmt === 'both') {
      const png = await svgToPng(svg, data.canvas.w, data.canvas.h, ratio);
      files[`${name}_${lang}.png`] = new Uint8Array(await png.arrayBuffer());
    }
  }
  download(new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }), `${name}.zip`);
}
