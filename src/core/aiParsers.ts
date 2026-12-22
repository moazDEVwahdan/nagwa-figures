/** The tool's own reading of an alt text. It only accepts descriptions it understands completely: one catalogue shape with its lengths and a few standard constructions. Anything else (a word it does not know, a number it cannot place, data that contradicts itself) returns null and the AI takes over. */
import type { BuildSpec } from './agentApi';

type Spec = BuildSpec;
const NUM = '(\\d+(?:\\.\\d+)?)';
const FILL = new Set(['side', 'sides', 'each', 'long', 'a', 'an', 'the', 'with', 'and', 'is', 'are', 'of', 'has', 'have', 'where', 'cm', 'units', 'its', 'in', 'then', 'also', 'figure', 'draw', 'drawn']);
const key = (p: string) => p.split('').sort().join('');
const inRange = (...v: number[]) => v.every((x) => Number.isFinite(x) && x >= 0.5 && x <= 100);

type Found = { shape: string; name: string; rest: string };

/** Finds the one shape the description is about and removes that phrase. */
function shapeOf(s: string): Found | null {
  const pats: [string, RegExp][] = [
    ['right', /\bright(?:-| )?(?:angled )?triangle ([A-Z]{3})\b/],
    ['equilateral', /\bequilateral triangle ([A-Z]{3})\b/],
    ['isosceles', /\bisosceles triangle ([A-Z]{3})\b/],
    ['scalene', /\b(?:scalene )?triangle ([A-Z]{3})\b/],
    ['rectangle', /\brectangle ([A-Z]{4})\b/],
    ['square', /\bsquare ([A-Z]{4})\b/],
    ['circle', /\bcircle with (?:centre|center) ([A-Z])(?:,| and)? (?:and )?radius (\d+(?:\.\d+)?)(?: cm)?/],
  ];
  let hits = pats.map(([k, re]) => [k, re.exec(s)] as const).filter(([, m]) => m);
  if (hits.length > 1) hits = hits.filter(([k]) => k !== 'scalene'); // "right triangle ABC" also matches the generic "triangle ABC"
  if (hits.length !== 1) return null;
  const [shape, m] = hits[0];
  return { shape, name: m![1] + (shape === 'circle' ? ':' + m![2] : ''), rest: s.replace(m![0], ' ') };
}

export function tryParsers(text: string): Spec | null {
  try { return parse(text); } catch { return null; }
}

function parse(text: string): Spec | null {
  let s = ' ' + text.replace(/[\u2212\u2013]/g, '-').replace(/\u00b0/g, '°').replace(/\s+/g, ' ').trim() + ' ';
  s = s.replace(/[A-Za-z]+/g, (w) => (/[a-z]/.test(w) ? w.toLowerCase() : w)); // words to lower case; all-capital vertex names stay
  s = s.replace(/(\d)\s*(?:centimet(?:re|er)s?|cms?)\b/gi, '$1 cm').replace(/\.\s+/g, ' ; ').replace(/\.\s*$/, ' ').replace(/[;,]/g, ' ; ');
  const f = shapeOf(s);
  if (!f) return null;
  let rest = f.rest;

  // constructions
  const tools: NonNullable<Spec['tools']> = [];
  const lines: NonNullable<Spec['lines']> = [];
  const letters = f.shape === 'circle' ? '' : f.name;
  const idx = (c: string) => letters.indexOf(c);
  const take = (re: RegExp, fn: (m: RegExpExecArray) => boolean) => {
    for (let m = re.exec(rest); m; m = re.exec(rest)) { if (!fn(m)) return false; rest = rest.replace(m[0], ' '); }
    return true;
  };
  const isTri = ['right', 'equilateral', 'isosceles', 'scalene'].includes(f.shape);
  if (isTri) {
    const nextFoot = 'D';
    const ok1 = take(/(?:the )?altitude from ([A-Z])(?: (?:to|onto) (?:the side |side )?([A-Z]{2}))?(?: ;? ?meeting (?:it|[A-Z]{2}) at ([A-Z]))?/, (m) => {
      const v = idx(m[1]); if (v < 0) return false;
      if (m[2] && key(m[2]) !== key(letters.replace(m[1], ''))) return false;
      if (m[3] && m[3] !== nextFoot) return false;
      tools.push({ tool: 'altitude', picks: [{ shape: 0, vertex: v }] }); return true;
    });
    const ok2 = ok1 && take(/(?:the )?median from ([A-Z])(?: (?:to|onto) (?:the side |side )?([A-Z]{2}))?/, (m) => {
      const v = idx(m[1]); if (v < 0) return false;
      if (m[2] && key(m[2]) !== key(letters.replace(m[1], ''))) return false;
      tools.push({ tool: 'median', picks: [{ shape: 0, vertex: v }] }); return true;
    });
    const ok3 = ok2 && take(/(?:the )?(?:angle )?bisector (?:of angle|from|at) ([A-Z])\b/, (m) => {
      const v = idx(m[1]); if (v < 0) return false;
      tools.push({ tool: 'bisector', picks: [{ shape: 0, vertex: v }] }); return true;
    });
    if (!ok3) return null;
  }
  if (f.shape === 'rectangle' || f.shape === 'square') {
    if (!take(/(?:the )?diagonals? ([A-Z]{2})(?: and ([A-Z]{2}))?/, (m) => {
      for (const d of [m[1], m[2]].filter(Boolean)) { const a = idx(d[0]), b = idx(d[1]); if (a < 0 || b < 0 || Math.abs(a - b) % 2 !== 0 || a === b) return false; lines.push({ a: { shape: 0, vertex: a }, b: { shape: 0, vertex: b } }); }
      return true;
    })) return null;
  }

  // equal sides ("AB = AC = 5") and single lengths ("AB = 6 cm")
  const len = new Map<string, number>();
  const setLen = (p: string, v: number) => { const k = key(p); if (len.has(k) && len.get(k) !== v) return false; len.set(k, v); return true; };
  if (!take(new RegExp('\\b([A-Z]{2}) ?= ?([A-Z]{2}) ?= ?(?:([A-Z]{2}) ?= ?)?' + NUM + '(?: cm)?'), (m) => [m[1], m[2], m[3]].filter(Boolean).every((p) => setLen(p, +m[4])))) return null;
  if (!take(new RegExp('\\b([A-Z]{2}) ?= ?' + NUM + '(?: cm)?'), (m) => setLen(m[1], +m[2]))) return null;
  for (const k of len.keys()) if (![...k].every((c) => letters.includes(c))) return null;
  let rightAt = -1;
  if (f.shape === 'right') {
    if (!take(/(?:the |a )?right angle (?:is )?at ([A-Z])\b/, (m) => { rightAt = idx(m[1]); return rightAt >= 0; })) return null;
    if (rightAt < 0) return null;
  }

  // leftover words must all be harmless filler
  const words = rest.replace(/[;:]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.toLowerCase());
  if (words.some((w) => !FILL.has(w))) return null;

  const L = (p: string) => len.get(key(p));
  const sideLabels = (names: string[]) => names.map((p) => L(p) ?? null);
  const shape = (def: string, params: Record<string, number>, sides?: (number | null)[]): Spec => ({
    shapes: [{ def, params, ...(sides && sides.some((x) => x !== null) ? { sides } : {}) }],
    ...(tools.length ? { tools } : {}), ...(lines.length ? { lines } : {}),
  });

  switch (f.shape) {
    case 'circle': {
      const [c, r] = f.name.split(':');
      if (c !== 'O' || !inRange(+r) || len.size) return null;
      return shape('circle', { r: +r });
    }
    case 'square': {
      if (f.name !== 'ABCD' || len.size < 1) return null;
      const v = [...len.values()]; if (new Set(v).size !== 1 || !inRange(v[0])) return null;
      return shape('quad-square', { s: v[0] }, sideLabels(['AB', 'BC', 'CD', 'DA']));
    }
    case 'rectangle': {
      if (f.name !== 'ABCD') return null;
      const w = L('AB') ?? L('CD'), h = L('BC') ?? L('DA');
      if (w === undefined || h === undefined || !inRange(w, h)) return null;
      if ((L('AB') !== undefined && L('CD') !== undefined && L('AB') !== L('CD')) || (L('BC') !== undefined && L('DA') !== undefined && L('BC') !== L('DA'))) return null;
      return shape('quad-rectangle', { w, h }, sideLabels(['AB', 'BC', 'CD', 'DA']));
    }
    case 'equilateral': {
      if (f.name !== 'ABC' || len.size < 1) return null;
      const v = [...len.values()]; if (new Set(v).size !== 1 || !inRange(v[0])) return null;
      return shape('tri-equilateral', { s: v[0] }, sideLabels(['AB', 'BC', 'CA']));
    }
    case 'isosceles': {
      if (f.name !== 'ABC') return null;
      const leg = L('AB') ?? L('AC'), base = L('BC');
      if (leg === undefined || base === undefined || !inRange(leg, base) || (L('AB') !== undefined && L('AC') !== undefined && L('AB') !== L('AC')) || 2 * leg <= base) return null;
      return shape('tri-isosceles', { base, leg }, sideLabels(['AB', 'BC', 'CA']));
    }
    case 'scalene': {
      if (f.name !== 'ABC') return null;
      const a = L('BC'), b = L('CA'), c = L('AB');
      if (a === undefined || b === undefined || c === undefined || !inRange(a, b, c) || a + b <= c || a + c <= b || b + c <= a) return null;
      return shape('tri-scalene', { a, b, c }, sideLabels(['AB', 'BC', 'CA']));
    }
    case 'right': {
      if (f.name !== 'ABC') return null;
      const R = letters[rightAt], nx = letters[(rightAt + 1) % 3], pv = letters[(rightAt + 2) % 3];
      const next = L(R + nx), prev = L(R + pv), hyp = L(nx + pv);
      let l1 = next, l2 = prev;
      if (hyp !== undefined) {
        if (l1 !== undefined && l2 !== undefined) { if (Math.abs(Math.hypot(l1, l2) - hyp) > 1e-6 * Math.max(1, hyp)) return null; }
        else if (l1 !== undefined) { if (hyp <= l1) return null; l2 = Math.sqrt(hyp * hyp - l1 * l1); }
        else if (l2 !== undefined) { if (hyp <= l2) return null; l1 = Math.sqrt(hyp * hyp - l2 * l2); }
      }
      if (l1 === undefined || l2 === undefined) return null;
      l1 = Math.round(l1 * 1e6) / 1e6; l2 = Math.round(l2 * 1e6) / 1e6;
      if (!inRange(l1, l2)) return null;
      return shape('tri-right', { l1, l2, rightAt }, sideLabels(['AB', 'BC', 'CA']));
    }
  }
  return null;
}
