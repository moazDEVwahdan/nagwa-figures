import { FONT_AR_NAME, FONT_EN_NAME } from './fonts';
import { pointLabel } from './labels';
import { figureMeasures } from './measures';
import { ARROW_TO_STROKE, DOT_TO_STROKE, pxToCm, pxToPt } from './paper';
import { geometryOf, placeShape, scaleXOf, scaleYOf } from './scene';
import type { Lang, SceneData, ShapeInstance, Vec } from './types';
import { buildWorld, toPx } from './world';

const num = (v: number) => {
  const s = (Math.round(v * 10000) / 10000).toFixed(4).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};
const tex = (s: string) => s.replace(/\\/g, '\\textbackslash{}').replace(/([&%$#_{}])/g, '\\$1');

function dataUrlBytes(url: string): Uint8Array {
  const b64 = url.split(',')[1] ?? '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

type Tok = string | number;
function tokenize(d: string): Tok[] {
  const out: Tok[] = [];
  const re = /[MmLlHhVvCcQqSsTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  for (const m of d.matchAll(re)) out.push(/[A-Za-z]/.test(m[0]) ? m[0] : Number(m[0]));
  return out;
}

interface PathOp { t: 'M' | 'L' | 'C' | 'Z'; x: number; y: number; x1?: number; y1?: number; x2?: number; y2?: number }

/** Absolute move/line/cubic ops. Arcs fall back to a line so the outline still closes. */
function pathOps(d: string): PathOp[] {
  const tok = tokenize(d);
  const ops: PathOp[] = [];
  let i = 0, cmd = '', cx = 0, cy = 0, sx = 0, sy = 0, px = 0, py = 0;
  const read = () => Number(tok[i++]);
  const isCmd = (v: Tok) => typeof v === 'string';
  while (i < tok.length) {
    if (isCmd(tok[i])) cmd = String(tok[i++]);
    const rel = cmd === cmd.toLowerCase();
    const c = cmd.toUpperCase();
    if (c === 'Z') { ops.push({ t: 'Z', x: sx, y: sy }); cx = sx; cy = sy; continue; }
    if (c === 'M' || c === 'L' || c === 'T') {
      const x = read() + (rel ? cx : 0), y = read() + (rel ? cy : 0);
      ops.push({ t: c === 'M' ? 'M' : 'L', x, y });
      cx = x; cy = y; if (c === 'M') { sx = x; sy = y; }
      px = x; py = y;
      if (c === 'M') cmd = rel ? 'l' : 'L';
      continue;
    }
    if (c === 'H' || c === 'V') {
      const v = read();
      const x = c === 'H' ? v + (rel ? cx : 0) : cx;
      const y = c === 'V' ? v + (rel ? cy : 0) : cy;
      ops.push({ t: 'L', x, y }); cx = x; cy = y; px = x; py = y; continue;
    }
    if (c === 'C' || c === 'S' || c === 'Q') {
      let x1: number, y1: number, x2: number, y2: number, x: number, y: number;
      if (c === 'S') {
        x1 = cx + (cx - px); y1 = cy + (cy - py);
        x2 = read() + (rel ? cx : 0); y2 = read() + (rel ? cy : 0);
        x = read() + (rel ? cx : 0); y = read() + (rel ? cy : 0);
      } else if (c === 'Q') {
        const qx = read() + (rel ? cx : 0), qy = read() + (rel ? cy : 0);
        x = read() + (rel ? cx : 0); y = read() + (rel ? cy : 0);
        x1 = cx + 2 / 3 * (qx - cx); y1 = cy + 2 / 3 * (qy - cy);
        x2 = x + 2 / 3 * (qx - x); y2 = y + 2 / 3 * (qy - y);
      } else {
        x1 = read() + (rel ? cx : 0); y1 = read() + (rel ? cy : 0);
        x2 = read() + (rel ? cx : 0); y2 = read() + (rel ? cy : 0);
        x = read() + (rel ? cx : 0); y = read() + (rel ? cy : 0);
      }
      ops.push({ t: 'C', x, y, x1, y1, x2, y2 });
      px = x2; py = y2; cx = x; cy = y; continue;
    }
    if (c === 'A') {
      i += 5;
      const x = read() + (rel ? cx : 0), y = read() + (rel ? cy : 0);
      ops.push({ t: 'L', x, y }); cx = x; cy = y; px = x; py = y; continue;
    }
    break;
  }
  return ops;
}

function stampMap(data: SceneData, s: ShapeInstance, w: number, h: number) {
  const pl = placeShape(s, data.viewScale, data.canvas);
  const xs = pl.geo.points.map((p) => p.x), ys = pl.geo.points.map((p) => p.y);
  const localW = Math.max(...xs) - Math.min(...xs), localH = Math.max(...ys) - Math.min(...ys);
  const sx = localW * s.scale * data.viewScale / w * (s.flipX ? -1 : 1);
  const sy = localH * s.scale * data.viewScale / h * (s.flipY ? -1 : 1);
  return (x: number, y: number): Vec => {
    let px = (x - w / 2) * sx, py = (y - h / 2) * sy;
    const t = (-s.rotation * Math.PI) / 180;
    const rx = px * Math.cos(t) - py * Math.sin(t);
    const ry = px * Math.sin(t) + py * Math.cos(t);
    const vx = pl.center.x + rx, vy = pl.center.y + ry;
    return { x: pxToCm(vx), y: pxToCm(data.canvas.h - vy) };
  };
}

function pathToTikz(d: string, map: (x: number, y: number) => Vec): string {
  const ops = pathOps(d);
  if (!ops.length) return '';
  const parts: string[] = [];
  for (const op of ops) {
    const p = map(op.x, op.y);
    if (op.t === 'M') parts.push(`(${num(p.x)},${num(p.y)})`);
    else if (op.t === 'L') parts.push(`-- (${num(p.x)},${num(p.y)})`);
    else if (op.t === 'Z') parts.push('-- cycle');
    else {
      const c1 = map(op.x1 ?? op.x, op.y1 ?? op.y), c2 = map(op.x2 ?? op.x, op.y2 ?? op.y);
      parts.push(`.. controls (${num(c1.x)},${num(c1.y)}) and (${num(c2.x)},${num(c2.y)}) .. (${num(p.x)},${num(p.y)})`);
    }
  }
  return `\\fill ${parts.join(' ')};`;
}

const arrowTip: Record<string, string> = { none: '', start: '<-', end: '->', both: '<->', middle: '->' };

/** TikZ that redraws the figure at its on-page size. Photos are separate PNG files. */
export function buildTikz(data: SceneData, lang: Lang): { tex: string; files: Record<string, Uint8Array> } {
  const measures = figureMeasures(data, 'cm');
  const files: Record<string, Uint8Array> = {};
  const lw = pxToPt(data.style.stroke);
  const fs = pxToPt(data.style.fontSize);
  const dot = pxToPt(data.style.stroke * DOT_TO_STROKE * 2);
  const ahead = pxToPt(data.style.stroke * ARROW_TO_STROKE);
  const lines: string[] = [
    '% Compile with XeLaTeX or LuaLaTeX.',
    '\\documentclass[tikz]{standalone}',
    '\\usepackage{fontspec}',
    '\\usepackage{graphicx}',
    `\\IfFontExistsTF{${FONT_EN_NAME}}{\\setmainfont{${FONT_EN_NAME}}}{\\setmainfont{Latin Modern Roman}}`,
    `\\IfFontExistsTF{${FONT_AR_NAME}}{\\newfontfamily\\arabicfont[Script=Arabic]{${FONT_AR_NAME}}}{%`,
    '  \\IfFontExistsTF{Noto Naskh Arabic}{\\newfontfamily\\arabicfont[Script=Arabic]{Noto Naskh Arabic}}{\\newfontfamily\\arabicfont{Amiri}}}',
    '\\begin{document}',
    `\\begin{tikzpicture}[x=1cm,y=1cm,line width=${num(lw)}pt,>={Latex[length=${num(ahead)}pt]},every node/.style={font=\\fontsize{${num(fs)}pt}{${num(fs * 1.25)}pt}\\selectfont,inner sep=1pt}]`,
  ];
  const nodeFont = lang === 'ar' ? '\\arabicfont ' : '';
  for (const p of measures.points) lines.push(`\\coordinate (${p.tikz}) at (${num(p.xCm)},${num(p.yCm)});`);
  for (const s of measures.segments) {
    const opt = [s.dashed ? 'dashed' : '', arrowTip[s.arrow] ?? ''].filter(Boolean).join(',');
    lines.push(`\\draw${opt ? `[${opt}]` : ''} (${s.a}) -- (${s.b}); % length ${num(s.lengthCm)} cm, angle ${num(s.angleDeg)} deg`);
  }
  for (const c of measures.circles) {
    const around = Math.abs(c.rotation) > 1e-6 ? `rotate around={${num(c.rotation)}:(${num(c.xCm)},${num(c.yCm)})}` : '';
    lines.push(`\\draw${around ? `[${around}]` : ''} (${num(c.xCm)},${num(c.yCm)}) ellipse (${num(c.rxCm)} and ${num(c.ryCm)}); % radius ${num(c.rCm)} cm`);
  }
  for (const a of measures.angles) lines.push(`% angle at ${a.at} between ${a.a} and ${a.b}: ${num(a.deg)} deg`);
  const world = buildWorld(data);
  for (const s of data.shapes) {
    if (s.symbol) {
      const vector = s.symbol.variants[lang] ?? s.symbol.variants.en ?? s.symbol.variants.ar;
      if (!vector) continue;
      const map = stampMap(data, s, vector.width, vector.height);
      for (const d of vector.paths) {
        const drawn = pathToTikz(d, map);
        if (drawn) lines.push(drawn);
      }
      continue;
    }
    if (s.clip) {
      const raster = s.clip.variants[lang] ?? s.clip.variants.en ?? s.clip.variants.ar;
      if (!raster) continue;
      const file = `stamps/${s.clip.libraryId}_${lang}.png`;
      files[file] = dataUrlBytes(raster.dataUrl);
      const pl = placeShape(s, data.viewScale, data.canvas);
      const geo = geometryOf(s);
      const xs = geo.points.map((p) => p.x), ys = geo.points.map((p) => p.y);
      const w = Math.abs((Math.max(...xs) - Math.min(...xs)) * scaleXOf(s) * data.viewScale);
      const h = Math.abs((Math.max(...ys) - Math.min(...ys)) * scaleYOf(s) * data.viewScale);
      const c = { x: pxToCm(pl.center.x), y: pxToCm(data.canvas.h - pl.center.y) };
      lines.push(`\\node[inner sep=0pt,anchor=center,rotate=${num(s.rotation)},xscale=${s.flipX ? -1 : 1},yscale=${s.flipY ? -1 : 1}] at (${num(c.x)},${num(c.y)}) {\\includegraphics[width=${num(pxToCm(w))}cm,height=${num(pxToCm(h))}cm]{${file}}};`);
      continue;
    }
    if (s.caption) {
      const text = s.caption[lang].trim();
      if (!text) continue;
      const pl = placeShape(s, data.viewScale, data.canvas);
      const c = { x: pxToCm(pl.center.x), y: pxToCm(data.canvas.h - pl.center.y) };
      lines.push(`\\node[rotate=${num(s.rotation)}] at (${num(c.x)},${num(c.y)}) {${nodeFont}${tex(text)}};`);
    }
  }
  const byName = new Map(measures.points.map((p) => [p.id, p]));
  for (const s of data.shapes) {
    if (s.showVertexDots || s.showVertexLabels) {
      s.names.forEach((name, i) => {
        const p = byName.get(`v:${s.id}:${i}`);
        if (!p) return;
        if (s.showVertexDots) lines.push(`\\fill (${p.tikz}) circle[radius=${num(dot / 2)}pt];`);
        if (s.showVertexLabels && name) lines.push(`\\node[anchor=south west] at (${p.tikz}) {${nodeFont}${tex(pointLabel(name, undefined, lang, s.caseMode, data.style))}};`);
      });
    }
    if (s.center.show) {
      const p = byName.get(`c:${s.id}`);
      const raw = s.center.name.trim();
      const name = lang === 'ar' && raw.toUpperCase() === 'O' ? 'م' : pointLabel(raw, undefined, lang, s.caseMode, data.style);
      if (p && name) lines.push(`\\node[anchor=south west] at (${p.tikz}) {${nodeFont}${tex(name)}};`);
    }
  }
  for (const p of data.points) {
    const q = byName.get(`p:${p.id}`);
    const pos = world.ref({ p: p.id });
    if (!q || !pos) continue;
    if (p.dot) lines.push(`\\fill (${q.tikz}) circle[radius=${num(dot / 2)}pt];`);
    const label = pointLabel(p.name, p.nameAr, lang, 'upper', data.style);
    if (p.showLabel && label) lines.push(`\\node[anchor=south west] at (${q.tikz}) {${nodeFont}${tex(label)}};`);
  }
  for (const l of data.lines) {
    if (!l.label.text.trim() || l.kind === 'force') continue;
    const a = world.ref(l.a), b = world.ref(l.b);
    if (!a || !b) continue;
    const mid = toPx(data, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    lines.push(`\\node at (${num(pxToCm(mid.x))},${num(pxToCm(data.canvas.h - mid.y))}) {${nodeFont}${tex(l.label.text)}};`);
  }
  lines.push('\\end{tikzpicture}', '\\end{document}', '');
  return { tex: lines.join('\n'), files };
}
