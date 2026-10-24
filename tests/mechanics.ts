import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SceneSvg } from '../src/components/SceneSvg';
import { DEFAULT_CANVAS, DEFAULT_STYLE, geometryOf, newShape } from '../src/core/scene';
import { MECHANICS_DEFS } from '../src/core/shapesMechanics';
import { parseProjectText } from '../src/core/project';
import { useStore } from '../src/core/store';
import { fitScene } from '../src/core/world';
import type { SceneData } from '../src/core/types';

for (const def of MECHANICS_DEFS) {
  const shape = newShape(def.id);
  const geo = geometryOf(shape);
  assert.ok(!geo.error, def.id);
  assert.equal(shape.sides.length, geo.solid?.edges.length ?? (geo.open ? Math.max(0, geo.points.length - 1) : geo.points.length), def.id);
  const scene: SceneData = fitScene({ canvas: DEFAULT_CANVAS, style: DEFAULT_STYLE, viewScale: 40, shapes: [shape], points: [], lines: [], marks: [] });
  const svg = renderToStaticMarkup(createElement(SceneSvg, { data: scene, lang: 'en' }));
  assert.match(svg, /<svg/, def.id);
  parseProjectText(JSON.stringify({ format: 'nagwa-figure-studio', version: 1, scene, settings: { fileName: def.id, theme: 'light', lockAll: true, separateLabels: false } }));
}

useStore.getState().clearAll();
useStore.getState().setDrawingKit('mechanics');
assert.equal(useStore.getState().drawingKit, 'mechanics');
useStore.getState().addShape('mech-wedge');
useStore.getState().addShape('mech-pulley');
assert.equal(useStore.getState().shapes.length, 2);
assert.ok(MECHANICS_DEFS.filter(d => !d.hidden).every(d => !['mech-force', 'mech-hinge'].includes(d.id)));
const smooth = geometryOf({ ...useStore.getState().shapes[0], params: { ...useStore.getState().shapes[0].params, rough: 0 } });
assert.ok(!(smooth.strokes ?? []).some(s => s.hatch), 'smooth incline has no hatch');
const rough = geometryOf(useStore.getState().shapes[0]);
assert.ok((rough.strokes ?? []).some(s => s.hatch), 'rough incline has hatch');
const pulley = geometryOf(useStore.getState().shapes.find(s => s.defId === 'mech-pulley')!);
assert.ok(pulley.circle && pulley.strokes?.length);
useStore.getState().setDrawingKit('free');
assert.equal(useStore.getState().drawingKit, 'free');

// Geometry additions: toggleable 9-position anchors and circular arcs.
useStore.getState().clearAll();
useStore.getState().addShape('quad-rectangle');
const rect=useStore.getState().shapes[0];
assert.equal(useStore.getState().points.length,0);
useStore.getState().toggleAnchor(rect.id,'center');
useStore.getState().toggleAnchor(rect.id,'top-left');
assert.equal(useStore.getState().points.length,2);
useStore.getState().toggleAnchor(rect.id,'center');
assert.equal(useStore.getState().points.length,1);
assert.equal(useStore.getState().points[0].anchor,'top-left');
useStore.getState().setToolOpts({arcFraction:.75,arcSide:-1});
useStore.getState().setTool('arc');
useStore.getState().pickTarget({kind:'point',ref:{s:rect.id,i:0}});
useStore.getState().pickTarget({kind:'point',ref:{s:rect.id,i:2}});
assert.equal(useStore.getState().lines[0].curve,'arc');
assert.equal(useStore.getState().lines[0].arcFraction,.75);

// Mechanics additions: smart forces and attached supports/bodies.
useStore.getState().clearAll();
useStore.getState().addShape('mech-ground');
const ground=useStore.getState().shapes[0];
useStore.getState().setTool('attach-wall');
useStore.getState().pickTarget({kind:'point',ref:{s:ground.id,i:0}});
assert.equal(useStore.getState().marks[0].kind,'attachment');
useStore.getState().setTool('attach-block');
useStore.getState().pickTarget({kind:'line',a:{s:ground.id,i:0},b:{s:ground.id,i:1},k:.5});
const sat=useStore.getState().shapes.find(s=>s.defId==='mech-block');
assert.ok(sat);
assert.equal(useStore.getState().selectedId,sat!.id);
assert.equal(useStore.getState().marks.length,1);
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({kind:'point',ref:{s:ground.id,i:0}});
useStore.getState().pickTarget({kind:'free',shape:ground.id,x:2,y:3});
assert.equal(useStore.getState().lines.at(-1)?.arrow,'end');
assert.equal(useStore.getState().lines.at(-1)?.kind,'force');
useStore.getState().addShape('mech-block');
const block=useStore.getState().shapes.find(s=>s.defId==='mech-block')!;
useStore.getState().setTool('force-line');
useStore.getState().pickTarget({kind:'point',ref:{s:ground.id,i:1}});
useStore.getState().pickTarget({kind:'point',ref:{s:block.id,i:0}});
assert.equal(useStore.getState().lines.at(-1)?.arrow,'middle');
const forceSvgEn=renderToStaticMarkup(createElement(SceneSvg,{data:{canvas:useStore.getState().canvas,style:useStore.getState().style,viewScale:useStore.getState().viewScale,shapes:useStore.getState().shapes,points:useStore.getState().points,lines:useStore.getState().lines,marks:useStore.getState().marks},lang:'en'}));
const forceSvgAr=renderToStaticMarkup(createElement(SceneSvg,{data:{canvas:useStore.getState().canvas,style:useStore.getState().style,viewScale:useStore.getState().viewScale,shapes:useStore.getState().shapes,points:useStore.getState().points,lines:useStore.getState().lines,marks:useStore.getState().marks},lang:'ar'}));
assert.equal((forceSvgEn.match(/>F/g)||[]).length,2);
assert.equal((forceSvgAr.match(/>ق/g)||[]).length,2);
assert.match(forceSvgEn,/<tspan[^>]*>1<\/tspan>/);
assert.match(forceSvgAr,/<tspan[^>]*>١<\/tspan>/);
assert.match(forceSvgAr,/direction="rtl"/);

useStore.getState().clearAll();
useStore.getState().addShape('mech-rod');
const rod=useStore.getState().shapes[0];
useStore.getState().setToolOpts({attachSize:4});
useStore.getState().setTool('attach-hinge');
useStore.getState().pickTarget({kind:'line',a:{s:rod.id,i:0},b:{s:rod.id,i:1},k:.5});
assert.equal(useStore.getState().marks[0].item,'hinge');
assert.equal(useStore.getState().marks[0].size,4);
useStore.getState().patchMark(useStore.getState().marks[0].id,{size:7});
assert.equal(useStore.getState().marks[0].size,7);
const hingeSvg=renderToStaticMarkup(createElement(SceneSvg,{data:{canvas:useStore.getState().canvas,style:useStore.getState().style,viewScale:useStore.getState().viewScale,shapes:useStore.getState().shapes,points:useStore.getState().points,lines:useStore.getState().lines,marks:useStore.getState().marks},lang:'en'}));
assert.match(hingeSvg,/<path[^>]+fill="#000"/);

useStore.getState().clearAll();
useStore.getState().addShape('mech-particle');
const particle=useStore.getState().shapes[0];
useStore.getState().ensureAnchor(particle.id,'center');
useStore.getState().ensureAnchor(particle.id,'top');
assert.equal(useStore.getState().points.filter(p=>p.anchor).length,2);
const idle=renderToStaticMarkup(createElement(SceneSvg,{data:{canvas:useStore.getState().canvas,style:useStore.getState().style,viewScale:useStore.getState().viewScale,shapes:useStore.getState().shapes,points:[],lines:[],marks:[]},lang:'en',interactive:true,selectedId:particle.id}));
assert.equal((idle.match(/data-anchor=/g)||[]).length,0);
assert.match(idle,/<circle[^>]*fill="none"/);

const mechanicsProject={format:'nagwa-figure-studio',version:1,scene:{canvas:useStore.getState().canvas,style:useStore.getState().style,viewScale:useStore.getState().viewScale,shapes:useStore.getState().shapes,points:useStore.getState().points,lines:useStore.getState().lines,marks:useStore.getState().marks},settings:{fileName:'mechanics',theme:'light',lockAll:true,separateLabels:false}};
parseProjectText(JSON.stringify(mechanicsProject));
console.log('PASS: mechanics shapes, drawing kits, anchors, arcs, smart forces, attachments, rendering and persistence.');
