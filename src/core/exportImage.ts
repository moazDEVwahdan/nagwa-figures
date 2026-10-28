import { cropScene } from './crop';
import { zipSync, strToU8 } from 'fflate';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { SceneSvg } from '../components/SceneSvg';
import { embeddedFontCss } from './fonts';
import { bakeCaptionMath } from './mathliveHost';
import { documentFor } from './project';
import { buildTikz } from './tikz';
import type { Lang, ProjectSettings, SceneData } from './types';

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

/** PNG, SVG and TikZ for one language, plus the shared stamps. */
export async function figureFiles(data: SceneData, lang: Lang, name: string, ratio: number): Promise<Record<string, Uint8Array>> {
  const files: Record<string, Uint8Array> = {};
  const scene = cropScene(data, lang).scene;
  const svg = await buildSvg(scene, lang);
  files[`${name}_${lang}.svg`] = strToU8(svg);
  files[`${name}_${lang}.png`] = new Uint8Array(await (await svgToPng(svg, scene.canvas.w, scene.canvas.h, ratio)).arrayBuffer());
  const tikz = buildTikz(scene, lang);
  files[`${name}_${lang}.tex`] = strToU8(tikz.tex);
  for (const [path, bytes] of Object.entries(tikz.files)) files[path] = bytes;
  return files;
}

/** Both languages, the project JSON, and any picture-stamp PNGs the TikZ files include. */
export async function exportZip(data: SceneData, settings: ProjectSettings, name: string, ratio: number) {
  const files: Record<string, Uint8Array> = {};
  for (const lang of ['ar', 'en'] as Lang[]) Object.assign(files, await figureFiles(data, lang, name, ratio));
  files[`${name}.figure.json`] = strToU8(JSON.stringify(documentFor(data, { ...settings, fileName: name }), null, 2));
  download(new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }), `${name}.zip`);
}
