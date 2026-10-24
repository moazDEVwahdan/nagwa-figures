import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SceneSvg } from '../src/components/SceneSvg';
import { useStore } from '../src/core/store';
import type { SceneData } from '../src/core/types';
import { validateClip } from '../src/core/clips';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const out = join(process.cwd(), 'public', 'mechanics-review');
mkdirSync(out, { recursive: true });

function data(): SceneData {
  const s = useStore.getState();
  return { canvas: s.canvas, style: s.style, viewScale: s.viewScale, shapes: s.shapes, points: s.points, lines: s.lines, marks: s.marks };
}

const cases: { id: string; title: string }[] = [];

function capture(id: string, title: string, extra?: { selectedId?: string | null; tool?: string | null }) {
  const scene = data();
  const en = renderToStaticMarkup(createElement(SceneSvg, { data: scene, lang: 'en', interactive: true, selectedId: extra?.selectedId ?? scene.shapes[0]?.id ?? null, tool: extra?.tool ?? null }));
  const ar = renderToStaticMarkup(createElement(SceneSvg, { data: scene, lang: 'ar', interactive: true, selectedId: extra?.selectedId ?? scene.shapes[0]?.id ?? null, tool: extra?.tool ?? null }));
  assert.ok(!/NaN|Infinity/.test(en + ar), id);
  writeFileSync(join(out, `${id}_en.svg`), `<?xml version="1.0" encoding="UTF-8"?>\n${en}`);
  writeFileSync(join(out, `${id}_ar.svg`), `<?xml version="1.0" encoding="UTF-8"?>\n${ar}`);
  cases.push({ id, title });
}

useStore.getState().clearAll();
useStore.getState().setDrawingKit('mechanics');
useStore.getState().addShape('mech-particle');
capture('01-particle-anchors-off', 'Particle selected: no 9-position points on the figure until chosen in the sidebar', { selectedId: useStore.getState().shapes[0].id });

const particle = useStore.getState().shapes[0];
useStore.getState().toggleAnchor(particle.id, 'center');
useStore.getState().toggleAnchor(particle.id, 'top');
useStore.getState().toggleAnchor(particle.id, 'bottom-right');
capture('02-particle-anchors-on', 'Particle: centre, top and bottom-right shown from the sidebar grid', { selectedId: particle.id });

useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { p: useStore.getState().points.find(p => p.anchor === 'center')!.id } });
useStore.getState().pickTarget({ kind: 'free', shape: particle.id, x: 0, y: 2.2 });
capture('03-force-end-single', 'Single end-arrow force labelled F / ق (no number)');

useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { p: useStore.getState().points.find(p => p.anchor === 'top')!.id } });
useStore.getState().pickTarget({ kind: 'free', shape: particle.id, x: 2.2, y: 0 });
capture('04-force-end-two', 'Two end-arrow forces numbered F₁ F₂ and ق١ ق٢');

useStore.getState().clearAll();
useStore.getState().addShape('mech-rod');
const rod = useStore.getState().shapes[0];
useStore.getState().setToolOpts({ attachSize: 3 });
useStore.getState().setTool('attach-hinge');
useStore.getState().pickTarget({ kind: 'line', a: { s: rod.id, i: 0 }, b: { s: rod.id, i: 1 }, k: 0.5 });
capture('05-hinge-default', 'Hinge under rod, tip touching the rod');

useStore.getState().patchMark(useStore.getState().marks[0].id, { size: 7 });
capture('06-hinge-large', 'Same hinge scaled up');

useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: rod.id, i: 0 } });
useStore.getState().pickTarget({ kind: 'free', shape: rod.id, x: -1, y: 2 });
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: rod.id, i: 1 } });
useStore.getState().pickTarget({ kind: 'free', shape: rod.id, x: 1, y: 2 });
capture('07-rod-hinge-two-forces', 'Rod + hinge + two end forces');

useStore.getState().clearAll();
useStore.getState().addShape('mech-ground');
const ground = useStore.getState().shapes[0];
useStore.getState().setToolOpts({ attachSize: 2, hatchSide: -1 });
useStore.getState().setTool('attach-wall');
useStore.getState().pickTarget({ kind: 'point', ref: { s: ground.id, i: 0 } });
useStore.getState().setTool('attach-particle');
useStore.getState().pickTarget({ kind: 'line', a: { s: ground.id, i: 0 }, b: { s: ground.id, i: 1 }, k: 0.35 });
useStore.getState().setToolOpts({ attachSize: 5 });
useStore.getState().setTool('attach-block');
useStore.getState().pickTarget({ kind: 'line', a: { s: ground.id, i: 0 }, b: { s: ground.id, i: 1 }, k: 0.75 });
capture('08-ground-wall-particle-block', 'Ground + wall + small particle + large block');

useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: ground.id, i: 1 } });
useStore.getState().pickTarget({ kind: 'free', shape: ground.id, x: 2, y: 3 });
capture('09-ground-end-force', 'Force from ground endpoint into empty space');

useStore.getState().clearAll();
useStore.getState().addShape('mech-wedge');
const wedge = useStore.getState().shapes[0];
useStore.getState().setToolOpts({ attachSize: 3.5 });
useStore.getState().setTool('attach-block');
useStore.getState().pickTarget({ kind: 'line', a: { s: wedge.id, i: 0 }, b: { s: wedge.id, i: 1 }, k: 0.45 });
useStore.getState().addShape('mech-block');
const loose = useStore.getState().shapes.find(s => s.defId === 'mech-block')!;
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: wedge.id, i: 0 } });
useStore.getState().pickTarget({ kind: 'point', ref: { s: loose.id, i: 0 } });
capture('10-incline-block-mid-force', 'Block on incline + mid-arrow force onto another block');

useStore.getState().clearAll();
useStore.getState().addShape('mech-pulley');
const pulley = useStore.getState().shapes[0];
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: pulley.id, i: 0 } });
useStore.getState().pickTarget({ kind: 'free', shape: pulley.id, x: -2, y: -2 });
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: pulley.id, i: 1 } });
useStore.getState().pickTarget({ kind: 'free', shape: pulley.id, x: 2, y: -2 });
capture('11-pulley-two-hanging-forces', 'Pulley with two hanging end-arrow forces');

useStore.getState().clearAll();
useStore.getState().addShape('mech-roller');
capture('12-roller', 'Roller support');

useStore.getState().clearAll();
useStore.getState().addShape('mech-wall');
capture('13-wall-library', 'Standalone vertical rough wall');

useStore.getState().clearAll();
useStore.getState().addShape('mech-ground');
const g2 = useStore.getState().shapes[0];
useStore.getState().addShape('mech-rod');
const r2 = useStore.getState().shapes.find(s => s.defId === 'mech-rod')!;
useStore.getState().setTool('attach-wall');
useStore.getState().pickTarget({ kind: 'point', ref: { s: g2.id, i: 1 } });
useStore.getState().setTool('attach-hinge');
useStore.getState().pickTarget({ kind: 'point', ref: { s: r2.id, i: 0 } });
useStore.getState().setTool('attach-particle');
useStore.getState().pickTarget({ kind: 'line', a: { s: r2.id, i: 0 }, b: { s: r2.id, i: 1 }, k: 0.5 });
useStore.getState().setTool('attach-block');
useStore.getState().pickTarget({ kind: 'line', a: { s: g2.id, i: 0 }, b: { s: g2.id, i: 1 }, k: 0.4 });
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { s: r2.id, i: 1 } });
useStore.getState().pickTarget({ kind: 'free', shape: r2.id, x: 0, y: 3 });
capture('14-combo-ground-rod-wall-hinge-bodies-force', 'Ground+wall+rod+hinge+particle+block+force');

useStore.getState().clearAll();
useStore.getState().addShape('mech-block');
const blk = useStore.getState().shapes[0];
useStore.getState().select(blk.id);
capture('15-block-anchors-force-tool', 'Block selected for Force: 9-position dots appear only after choosing them in the sidebar', { selectedId: blk.id, tool: 'force-line' });
for (const key of ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const) {
  useStore.getState().toggleAnchor(blk.id, key);
}
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { p: useStore.getState().points.find(p => p.anchor === 'center')!.id } });
useStore.getState().pickTarget({ kind: 'free', shape: blk.id, x: 0, y: 3 });
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({ kind: 'point', ref: { p: useStore.getState().points.find(p => p.anchor === 'right')!.id } });
useStore.getState().pickTarget({ kind: 'free', shape: blk.id, x: 4, y: 0 });
capture('16-block-all-anchors-two-forces', 'Block with all 9 anchors on and two forces');

useStore.getState().clearAll();
const clip = validateClip({ libraryId: 'clip_review', name: 'Stamp', language: 'both', threshold: 245, variants: { ar: { width: 10, height: 10, dataUrl: png }, en: { width: 10, height: 10, dataUrl: png } }, createdAt: 1 });
useStore.getState().addClip(clip);
const stamp = useStore.getState().shapes[0];
useStore.getState().setTool('free-point');
useStore.getState().pickTarget({ kind: 'free', shape: stamp.id, x: -1, y: 1 });
useStore.getState().setTool('free-point');
useStore.getState().pickTarget({ kind: 'free', shape: stamp.id, x: 1, y: -1 });
useStore.getState().setTool('segment');
useStore.getState().pickTarget({ kind: 'point', ref: { p: useStore.getState().points[0].id } });
useStore.getState().pickTarget({ kind: 'point', ref: { p: useStore.getState().points[1].id } });
capture('17-clip-points-segment', 'Picture stamp with two points and a segment');

useStore.getState().clearAll();
useStore.getState().addShape('mech-wedge');
const incline = useStore.getState().shapes[0];
useStore.getState().patchShape(incline.id, { params: { ...incline.params, rough: 0 } }, { fit: true });
capture('18-smooth-incline', 'Inclined plane with hatching hidden');

const cards = cases.map(c => `
  <article>
    <h2>${c.id}. ${c.title}</h2>
    <div class="pair">
      <figure><img src="${c.id}_en.svg" alt="${c.title} English"/><figcaption>EN</figcaption></figure>
      <figure><img src="${c.id}_ar.svg" alt="${c.title} Arabic"/><figcaption>AR</figcaption></figure>
    </div>
  </article>`).join('\n');

writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><title>Mechanics review</title>
<style>
body{font:16px/1.4 sans-serif;margin:24px;background:#f4f5f8;color:#222}
h1{margin-top:0}
article{background:#fff;border:1px solid #d8dbe3;border-radius:12px;padding:16px;margin:16px 0}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
img{width:100%;background:#fff;border:1px solid #eceff4}
figcaption{text-align:center;color:#667;font-size:13px}
</style></head>
<body>
<h1>Mechanics review gallery</h1>
<p>${cases.length} cases × English and Arabic. While the app is running open <code>http://localhost:5173/mechanics-review/</code>.</p>
${cards}
</body></html>`);

assert.equal(cases.length, 18);
console.log(`PASS: mechanics review gallery (${cases.length} cases) written to public/mechanics-review/index.html`);
