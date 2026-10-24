import type { Lang, StyleSettings } from './types';

/** English letter -> Arabic letter used in Egyptian math figures. */
export const AR_MAP: Record<string, string> = {
  A: 'ا',
  B: 'ب',
  C: 'ج',
  D: 'د',
  E: 'هـ',
  F: 'و',
  G: 'ز',
  H: 'ح',
  I: 'ط',
  J: 'ي',
  K: 'ك',
  L: 'ل',
  M: 'م',
  N: 'ن',
  O: 'و',
  X: 'س',
  Y: 'ص',
  Z: 'ع',
};

const DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toArabicDigits(s: string): string {
  return s
    .replace(/[0-9]/g, (d) => DIGITS[Number(d)])
    .replace(/\./g, '٫')
    .replace(/-/g, '−');
}

export function arLetter(ch: string, style: Pick<StyleSettings, 'dAsHamza'>): string {
  const up = ch.toUpperCase();
  if (up === 'D' && style.dAsHamza) return 'ء';
  return AR_MAP[up] ?? ch;
}

/** Vertex / point name as displayed in the given language. */
export function localizeName(
  name: string,
  lang: Lang,
  caseMode: 'upper' | 'lower',
  style: Pick<StyleSettings, 'dAsHamza'>,
): string {
  if (lang === 'ar') return [...name].map((c) => arLetter(c, style)).join('');
  return caseMode === 'lower' ? name.toLowerCase() : name.toUpperCase();
}

/** Free text (side values, angle values): digits + single latin letters get localised. */
export function localizeText(
  text: string,
  lang: Lang,
  style: Pick<StyleSettings, 'dAsHamza'>,
): string {
  if (lang === 'en') return text;
  return toArabicDigits(text).replace(/[A-Za-z]/g, (c) => arLetter(c, style));
}

export function unitLabel(lang: Lang): string {
  return lang === 'ar' ? 'سم' : 'cm';
}

export function formatNumber(n: number): string {
  const r = Math.round(n * 100) / 100;
  return String(r);
}

/** Common LaTeX symbol names, written with or without a leading backslash. */
const SYMBOLS: Record<string, string> = {
  pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ',
  sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  infty: '∞', inf: '∞', pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', leq: '≤', geq: '≥',
  neq: '≠', approx: '≈', equiv: '≡', sim: '∼', degree: '°', circ: '°', angle: '∠', perp: '⊥',
  parallel: '∥', sqrt: '√', partial: '∂', nabla: '∇', forall: '∀', exists: '∃',
};

/** Turn a short label such as `pi` or `\theta` into its symbol. Unknown commands are shown as plain text. */
export function renderSymbol(input: string): string {
  const s = input.trim();
  if (!s) return '';
  const replaced = s.replace(/\\([A-Za-z]+)/g, (_, cmd: string) => SYMBOLS[cmd.toLowerCase()] ?? cmd);
  return SYMBOLS[replaced.toLowerCase()] ?? replaced;
}
