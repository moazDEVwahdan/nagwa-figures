/** "Draw with AI": the user's own Claude (through a local bridge + the Claude CLI) turns an alt text into a BuildSpec. */
import { MANUAL } from './aiManual';
import { tryParsers } from './aiParsers';
export const BRIDGE_URL = 'http://127.0.0.1:8787';

export interface BridgeHealth { ok: boolean; bridge?: string; claude?: { found: boolean; version?: string; loggedIn: boolean; email?: string } }
export type AiLog = (line: string) => void;

const nagwa = () => (window as any).nagwa as Record<string, (...a: any[]) => any>;
const call = async (path: string, init?: RequestInit, ms = 200000) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    // targetAddressSpace asks Chrome to show its one-time "access local network" prompt when needed.
    const r = await fetch(BRIDGE_URL + path, { ...init, signal: ctl.signal, targetAddressSpace: 'loopback' } as any);
    return await r.json();
  } finally { clearTimeout(t); }
};

export async function bridgeHealth(): Promise<BridgeHealth | null> {
  try { return await call('/health', undefined, 4000); } catch { return null; }
}

const SPEC_TYPE = `type PointRef = string | { shape: number; vertex: number };   // string = id of a spec point; {shape,vertex} = vertex of shapes[shape]
interface BuildSpec {
  shapes?: {
    def: string; params?: Record<string, number>; rotation?: number; scale?: number;
    sides?: (string | number | null)[];            // length label per side; side i joins vertex i to vertex i+1
    angleLabels?: (boolean | string | number | null)[]; // per vertex: true = measured value with an arc, number/string = that text
    names?: string[];                              // vertex names, only if the description does not use A, B, C ...
    hideRightMarks?: boolean;
  }[];
  points?: { id: string; name?: string; dot?: boolean; circled?: boolean; color?: string;
    x?: number; y?: number;                        // fixed
    ratio?: { a: PointRef; b: PointRef; k: number };  // a + k(b-a)
    foot?: { from: PointRef; a: PointRef; b: PointRef }; // foot of the perpendicular from "from" onto line a-b
    polar?: { from: PointRef; angle: number; dist: number }; // dist from "from" at angle degrees (CCW from +x, y up)
  }[];
  circles?: ({ through: PointRef[] } | { center: PointRef; through: [PointRef] })[]; // pinned circles: 2 points = diameter ends, 3+ = circle through them
  tools?: { tool: string; picks?: { shape?: number; vertex?: number; side?: number; k?: number; point?: string; x?: number; y?: number }[]; opts?: Record<string, unknown> }[];
  lines?: { a: PointRef; b: PointRef; dashed?: boolean; arrow?: string; force?: boolean; color?: string; symbol?: string; vec?: boolean; heads?: 1 | 2; caps?: boolean; text?: string }[];
  angles?: { at: PointRef; a: PointRef; b: PointRef; text?: string; color?: string; fill?: boolean; size?: number }[]; // at = the vertex
  rights?: [PointRef, PointRef, PointRef][];       // [VERTEX, armPoint1, armPoint2] — the vertex is FIRST
  note?: string;                                   // optional: what you could not draw
}`;

function catalogueText(): string {
  const d = nagwa().describe();
  const shapes = (d.shapes as any[]).map((s) => `- ${s.id} (${s.group}; ${s.label}): ${s.tip}\n    params: ${(s.params as any[]).map((p) => `${p.key} = ${p.label}${p.options ? ' {' + p.options.map((o: any) => `${o.value}: ${o.label}`).join('; ') + '}' : ''} (default ${p.def}, ${p.min}..${p.max})`).join(' | ')}`).join('\n');
  const tools = (d.tools as any[]).map((t) => `- ${t.id} (${t.label}): ${t.tip}\n    picks: ${(t.steps as string[]).join(', ')}${t.openEnded ? ' (any number)' : ''}`).join('\n');
  const opts = Object.entries(d.toolOptions as Record<string, unknown>).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ');
  return `## Catalogue: shapes\n${shapes}\n\n## Catalogue: tools (use in "tools"; a pick is {shape:index,vertex} | {shape:index,side,k?} | {point:id} | {x,y})\n${tools}\n\nTool options (defaults; pass only what you change, in "opts"): ${opts}`;
}

function systemPrompt(): string {
  return `You are the drawing engine of Figure Studio. The user gives a description (an "alt text") of one exam figure. Reply with ONE JSON object that matches the BuildSpec type below, and nothing else: no prose, no code fence. If the description cannot be drawn or contradicts itself, reply {"error":"short reason"}.

${MANUAL}
## The BuildSpec type
${SPEC_TYPE}

${catalogueText()}
`;
}

function extractJson(text: string): any {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* look for the outermost braces */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('The answer had no JSON in it.');
}


/** One self-check: show Claude what was really drawn (measured) and let it correct the spec if it differs from the description. */
async function verify(altText: string, spec: object, log: AiLog): Promise<object | null> {
  try {
    log('Checking the drawing against the description…');
    const rows = nagwa().measure().rows;
    const prompt = `Description:\n${altText.trim()}\n\nSpec that was drawn:\n${JSON.stringify(spec)}\n\nMeasured result (lengths in cm, angles in degrees; names of sides/angles use the vertex letters of the drawing):\n${JSON.stringify(rows)}\n\nCompare every length, angle and relation the description states with the measured result and with the spec (points on the circle, perpendiculars, midpoints, labels). If everything matches, reply exactly {"ok":true}. If something differs, reply with a corrected full JSON spec only (for example swap the leg params if AB and BC are exchanged).`;
    const r = await call('/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-figure-studio': '1' }, body: JSON.stringify({ prompt, system: systemPrompt() }) });
    if (!r.ok) return null;
    const j = extractJson(r.text);
    if (j.ok === true || j.error) return null;
    delete j.canvas;
    log('Fixing a mismatch found by the check…');
    await nagwa().build(j);
    const c = await nagwa().check();
    if (c.ok) return j;
    await nagwa().build(spec); await nagwa().check();
    return null;
  } catch { return null; }
}

export async function drawWithAi(altText: string, log: AiLog, tries = 3): Promise<{ spec: object; source: 'parser' | 'ai' }> {
  // 1. The tool's own reading first: fast, free and always the same for descriptions it fully understands.
  const fromParser = tryParsers(altText);
  if (fromParser) {
    try {
      await nagwa().build(fromParser);
      if ((await nagwa().check()).ok) { log('Drawn by the tool itself (no AI used).'); return { spec: fromParser, source: 'parser' }; }
    } catch { /* fall through to the AI */ }
    log('The tool could not draw this by itself, asking Claude…');
  }
  const system = systemPrompt();
  let prompt = `Description:\n${altText.trim()}`;
  let lastErr = '';
  for (let i = 1; i <= tries; i++) {
    log(i === 1 ? 'Asking Claude…' : `Asking Claude again (try ${i}/${tries})…`);
    const r = await call('/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-figure-studio': '1' }, body: JSON.stringify({ prompt, system }) });
    if (!r.ok) throw Object.assign(new Error(r.error || 'The bridge returned an error.'), { code: r.code });
    let spec: any;
    try { spec = extractJson(r.text); } catch (e: any) { lastErr = e.message; prompt = `${prompt}\n\nYour last answer was not valid JSON (${lastErr}). Reply with the JSON object only.`; continue; }
    if (spec.error) throw new Error('Claude says it cannot draw this: ' + spec.error);
    log(`Got a spec (${r.ms ? Math.round(r.ms / 1000) + ' s' : 'ok'}). Drawing…`);
    try {
      delete spec.canvas; // the page sizes the canvas itself
      if (typeof spec.note === 'string' && spec.note) { log('Note from Claude: ' + spec.note); }
      delete spec.note;
      await nagwa().build(spec);
      await nagwa().fit();
      const c = await nagwa().check();
      if (c.ok) {
        const fixed = await verify(altText, spec, log);
        return { spec: fixed ?? spec, source: 'ai' };
      }
      lastErr = 'check() reported: ' + JSON.stringify(c.issues).slice(0, 600);
    } catch (e: any) { lastErr = String(e.message || e); }
    log('Fixing: ' + lastErr.slice(0, 160));
    prompt = `Description:\n${altText.trim()}\n\nYour previous spec was:\n${JSON.stringify(spec)}\n\nIt failed: ${lastErr}\nReturn a corrected JSON object only.`;
  }
  throw new Error('Could not get a valid drawing after ' + tries + ' tries. Last problem: ' + lastErr);
}
