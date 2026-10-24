import type { Lang } from './types';
import { mathLocale, splitQmsMath } from './qmsMath';

const EM = 48;

export type BakedMath = { w: number; h: number; a: number; d: number; markup: string };

const cache = new Map<string, BakedMath>();

export function mathCacheKey(tex: string, lang: Lang): string {
  return `${lang}\n${tex}`;
}

export function getBakedMath(tex: string, lang: Lang): BakedMath | undefined {
  return cache.get(mathCacheKey(tex, lang));
}

function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function snapshot(live: HTMLElement): { w: number; h: number; body: string } {
  const origin = live.getBoundingClientRect();
  const bits: string[] = [];
  const walk = (el: Element) => {
    const cs = getComputedStyle(el);
    if (el.classList.contains('ML__frac-line')) {
      const r = el.getBoundingClientRect();
      bits.push(`<rect x="${r.left - origin.left}" y="${r.top - origin.top}" width="${Math.max(r.width, 0.5)}" height="${Math.max(r.height, 1)}" fill="#000"/>`);
    }
    if (el.childElementCount === 0 && el.textContent && el.textContent.trim() && el.textContent !== '\u200b') {
      const r = el.getBoundingClientRect();
      const size = parseFloat(cs.fontSize) || 16;
      bits.push(
        `<text x="${r.left - origin.left}" y="${r.top - origin.top + size * 0.82}" font-size="${size}" font-family="${xml(cs.fontFamily)}" fill="#000">${xml(el.textContent)}</text>`,
      );
    }
    for (const child of el.children) walk(child);
  };
  walk(live);
  return { w: Math.max(origin.width, 1), h: Math.max(origin.height, 1), body: bits.join('') };
}

async function ensureMathlive(): Promise<void> {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get('math-field')) await import('@nagwa-limited/mathlive');
  const Ctor = customElements.get('math-field') as (CustomElementConstructor & { fontsDirectory?: string | null }) | undefined;
  if (Ctor) Ctor.fontsDirectory = null;
}

function host(): HTMLElement {
  let el = document.getElementById('figure-mathlive-host');
  if (!el) {
    el = document.createElement('div');
    el.id = 'figure-mathlive-host';
    document.body.appendChild(el);
  }
  return el;
}

export async function bakeLatex(tex: string, lang: Lang = mathLocale(tex)): Promise<BakedMath> {
  const key = mathCacheKey(tex, lang);
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') {
    const est: BakedMath = {
      w: Math.max([...tex].length, 1) * 0.42,
      h: /\\frac|\\sqrt/.test(tex) ? 1.9 : 1.15,
      a: 0.85,
      d: 0.35,
      markup: '',
    };
    cache.set(key, est);
    return est;
  }
  await ensureMathlive();
  await customElements.whenDefined('math-field').catch(() => undefined);
  await document.fonts.ready;
  const mf = document.createElement('math-field');
  mf.className = 'figure-math';
  mf.setAttribute('read-only', '');
  mf.setAttribute('virtual-keyboard-mode', 'off');
  mf.setAttribute('dir', 'ltr');
  mf.setAttribute('lang', lang);
  mf.setAttribute('locale', lang);
  mf.textContent = tex;
  host().appendChild(mf);
  let live: HTMLElement | null = null;
  for (let i = 0; i < 24; i++) {
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    live = mf.shadowRoot?.querySelector('.ML__mathlive') as HTMLElement | null;
    if (live && live.getBoundingClientRect().width > 1) break;
  }
  const shot = live ? snapshot(live) : { w: 1, h: 1, body: '' };
  mf.remove();
  const s = 1 / EM;
  const baked: BakedMath = {
    w: Math.max(shot.w * s, 0.2),
    h: Math.max(shot.h * s, 0.4),
    a: Math.max(shot.h * s * 0.72, 0.3),
    d: Math.max(shot.h * s * 0.28, 0.1),
    markup: `<svg xmlns="http://www.w3.org/2000/svg" data-qms-math="1" width="${shot.w * s}" height="${shot.h * s}" viewBox="0 0 ${shot.w} ${shot.h}" overflow="visible">${shot.body}</svg>`,
  };
  cache.set(key, baked);
  return baked;
}

export async function bakeCaptionMath(src: string, fallbackLang: Lang): Promise<void> {
  await Promise.all(
    splitQmsMath(src)
      .filter((s) => s.kind === 'math')
      .map((s) => bakeLatex(s.value, mathLocale(s.value) === 'ar' ? 'ar' : fallbackLang)),
  );
}
