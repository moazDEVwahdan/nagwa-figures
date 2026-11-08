import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor, type LiteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/base/BaseConfiguration.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
import 'mathjax-full/js/input/tex/noundefined/NoUndefinedConfiguration.js';
import 'mathjax-full/js/input/tex/unicode/UnicodeConfiguration.js';
import 'mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js';
import { NAGWA_MATH_MACROS } from './mathliveMacros';

const EM = 16;
const EX = 8;

type Converter = {
  adaptor: LiteAdaptor;
  html: ReturnType<typeof mathjax.document>;
};

let converter: Converter | null = null;

function mathjaxMacros(): Record<string, string | [string, number]> {
  const out: Record<string, string | [string, number]> = { alt: ['#1', 1] };
  for (const [name, def] of Object.entries(NAGWA_MATH_MACROS)) {
    const inner = /^\\alt\{([\s\S]*)\}$/.exec(def);
    out[name] = inner ? inner[1] : def;
  }
  return out;
}

function engine(): Converter {
  if (converter) return converter;
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  const tex = new TeX({
    packages: ['base', 'ams', 'newcommand', 'noundefined', 'unicode', 'boldsymbol'],
    macros: mathjaxMacros(),
  });
  const svg = new SVG({ fontCache: 'local' });
  const html = mathjax.document('', { InputJax: tex, OutputJax: svg });
  converter = { adaptor, html };
  return converter;
}

function parseEx(value: string | null, fallback = 0): number {
  if (!value) return fallback;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

/** MathJax SVG from TeX. MathLive is responsible for producing that TeX (expanded macros). */
export function mathjaxTexToSvg(tex: string): { w: number; h: number; a: number; d: number; markup: string } {
  const { adaptor, html } = engine();
  const node = html.convert(tex || ' ', { display: false, em: EM, ex: EX });
  const svg = adaptor.tags(node, 'svg')[0];
  if (!svg) {
    return { w: 0.2, h: 0.4, a: 0.3, d: 0.1, markup: '' };
  }
  adaptor.setAttribute(svg, 'data-qms-math', '1');
  adaptor.setAttribute(svg, 'overflow', 'visible');
  adaptor.setAttribute(svg, 'fill', '#000');
  adaptor.setAttribute(svg, 'color', '#000');
  adaptor.removeAttribute(svg, 'role');
  adaptor.removeAttribute(svg, 'focusable');
  const widthEx = parseEx(adaptor.getAttribute(svg, 'width'));
  const heightEx = parseEx(adaptor.getAttribute(svg, 'height'));
  const style = adaptor.getAttribute(svg, 'style') || '';
  const depthEx = parseEx((/vertical-align:\s*([-0-9.]+)ex/.exec(style) || [])[1], 0);
  const w = Math.max((widthEx * EX) / EM, 0.2);
  const h = Math.max((heightEx * EX) / EM, 0.4);
  const d = Math.max(Math.abs(depthEx) * EX / EM, 0.02);
  const a = Math.max(h - d, 0.2);
  adaptor.setAttribute(svg, 'width', String(w));
  adaptor.setAttribute(svg, 'height', String(h));
  adaptor.setAttribute(svg, 'style', 'color:#000');
  const markup = adaptor.outerHTML(svg).replace(/currentColor/g, '#000');
  return { w, h, a, d, markup };
}
