/** "Draw with AI": the user's own Claude (through a local bridge + the Claude CLI) turns an alt text into a BuildSpec. */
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

const SPEC_TYPE = `type PointRef = string | { shape: number; vertex: number };   // string = id of a spec point; shape = index in "shapes"
interface BuildSpec {
  canvas?: { w: number; h: number };
  shapes?: { def: string; params?: Record<string, number>; rotation?: number; offset?: { x: number; y: number }; scale?: number }[];
  /** A point is EITHER fixed {x,y}, OR on a segment {ratio:{a,b,k}} = a + k(b-a) (k in 0..1 lies on it), OR {foot:{from,a,b}} = foot of the perpendicular from "from" onto line a-b. ratio/foot points move together with their shapes. */
  points?: { id: string; x?: number; y?: number; ratio?: { a: PointRef; b: PointRef; k: number }; foot?: { from: PointRef; a: PointRef; b: PointRef }; polar?: { from: PointRef; angle: number; dist: number }; name?: string; nameAr?: string; dot?: boolean; circled?: boolean; color?: string }[];
  /** Circles through points already declared/built: through with 2 points = diameter ends, 3+ = the circle through them; or {center, through:[pt]}. */
  circles?: ({ through: PointRef[] } | { center: PointRef; through: [PointRef] })[];
  lines?: { a: PointRef; b: PointRef; dashed?: boolean; arrow?: string; force?: boolean; color?: string; symbol?: string; vec?: boolean; heads?: 1 | 2; caps?: boolean; text?: string }[];
  /** angles: at = the vertex, a and b = a point on each arm. */
  angles?: { at: PointRef; a: PointRef; b: PointRef; text?: string; color?: string; fill?: boolean; size?: number }[];
  /** rights: [vertex, pointOnArm1, pointOnArm2]. The VERTEX COMES FIRST, e.g. right angle at B in triangle ABC is ["B","A","C"]. */
  rights?: [PointRef, PointRef, PointRef][];
}`;

function systemPrompt(): string {
  const d = nagwa().describe();
  const shapes = (d.shapes as any[]).map((s) => `${s.id} [${s.group}] ${s.label}: ${s.tip} params: ${(s.params as any[]).map((p) => `${p.key}(${p.label}, def ${p.def}, ${p.min}..${p.max})`).join(', ')}`).join('\n');
  return `You are the drawing engine of Figure Studio, a tool that draws Arabic/English maths and physics figures for exam questions.
The user gives a short description (an "alt text") of one figure. Reply with ONE JSON object that matches this TypeScript type, and nothing else (no prose, no code fence).

${SPEC_TYPE}

Rules:
- Prefer a catalogue shape (shapes[].def) over building from points and lines. Use its params for sizes; vertices are named automatically (A, B, C ...), and vertex i of a shape is the i-th vertex in that order (0-based).
- Use "points" and "lines" only for things the catalogue lacks, or to add construction lines (altitude, median, extra segments) between existing vertices.
- A figure made only of fixed x,y points cannot be moved or rotated as a whole in the app. So whenever the figure IS a catalogue shape (triangle, quadrilateral, circle...), build it with "shapes", and add extra points with ratio/foot referring to its vertices ({"shape":0,"vertex":1}), never with fixed x,y. Example: altitude from B to AC in a triangle shape: points:[{"id":"D","name":"D","foot":{"from":{"shape":0,"vertex":1},"a":{"shape":0,"vertex":0},"b":{"shape":0,"vertex":2}}}], lines:[{"a":{"shape":0,"vertex":1},"b":"D","dashed":true}].
- A circle that must pass through or be centred on given points is NOT a catalogue circle shape: use "circles" (never a "circle" shape for such a circle). Put a point on that circle with a polar point from its centre.
- Check the numbers before drawing. Compute what you can (Pythagoras, angle sums, similar triangles). If the description contradicts itself (e.g. a stated angle that does not match the stated sides), do NOT draw: return {"error":"what is inconsistent and what the correct value would be"}.
- Side lengths of a catalogue shape are shown by its own labels; do not add lines just to carry a length unless needed. Tell the shape its sizes through params.
- tri-right: its vertices are A(0), B(1), C(2); with rightAt=1 (the default) the right angle is at B, l1 is the leg BC and l2 is the leg AB. Other values of rightAt move the right angle to that vertex.
- Never set "canvas"; the page sizes it.
- Coordinates are scene units, y up, about 1 unit = 1 cm. Keep the whole figure within roughly 0..30 on each axis.
- Add a right-angle mark ("rights") or an angle mark ("angles") ONLY for an angle the description explicitly names (e.g. "right angle at B", "angle ABC = 40°"). Never add marks the description does not state, even if something is implied (an altitude gets no right-angle mark unless the text asks for it).
- Do not invent numbers that the description does not give. Use "text" on lines/angles only for values the description states.
- If the description cannot be drawn with this spec, return {"error":"short reason"}.

Catalogue (id [group] label: tip params):
${shapes}

Rules of the project: ${(d.rules as string[]).join(' ')}`;
}

function extractJson(text: string): any {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* look for the outermost braces */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('The answer had no JSON in it.');
}

/** Parsers-first hook: later this will return a spec for descriptions the built-in parsers recognise. */
export function tryParsers(_text: string): object | null { return null; }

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
  const fromParser = tryParsers(altText);
  if (fromParser) { await nagwa().build(fromParser); return { spec: fromParser, source: 'parser' }; }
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
