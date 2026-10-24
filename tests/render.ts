import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { SceneSvg } from '../src/components/SceneSvg';
import { buildSvg } from '../src/core/exportImage';
import { newShape, geometryOf, DEFAULT_CANVAS, DEFAULT_STYLE } from '../src/core/scene';
import { SOLID_DEFS } from '../src/core/shapes3d';
import { fitScene } from '../src/core/world';
import { labelSize } from '../src/core/labelSizing';
import type { SceneData } from '../src/core/types';
const out=process.env.FIGURE_RENDER_DIR;
if(out)mkdirSync(out,{recursive:true});
for(const def of SOLID_DEFS){
 const shape=newShape(def.id);
 const g=geometryOf(shape).solid!;
 shape.solid={...shape.solid!,showHeight:true,showRadius:true,showDiagonal:true};
 shape.center.show=true;
 shape.sides=shape.sides.map((sd,i)=>({...sd,text:i===0?'5':''}));
 for(const guide of g.guides)shape.solid.labels[guide.key]={text:String(Math.round(guide.length*100)/100),unit:true};
 const data:SceneData=fitScene({canvas:DEFAULT_CANVAS,style:DEFAULT_STYLE,shapes:[shape],points:[],lines:[],marks:[],viewScale:40});
 const en=renderToStaticMarkup(createElement(SceneSvg,{data,lang:'en'}));
 const ar=renderToStaticMarkup(createElement(SceneSvg,{data,lang:'ar'}));
 assert.ok(en.includes('cm'));assert.ok(ar.includes('سم'));
 assert.ok(!/NaN|Infinity|undefined/.test(en+ar));
 assert.equal((en.match(/data-solid-edge=/g)||[]).length,g.edges.length);
 assert.ok(en.includes('stroke-dasharray="9 7"'));
 // Strip text nodes: changing the language must not change a single solid line.
 const geom=(m:string)=>m.replace(/<text[\s\S]*?<\/text>/g,'').replace(/data-lang="(?:ar|en)"/g,'');
 assert.equal(geom(en),geom(ar));
 if(out){
   writeFileSync(`${out}/${def.id}_en.svg`,await buildSvg(data,'en'));
   writeFileSync(`${out}/${def.id}_ar.svg`,await buildSvg(data,'ar'));
 }
 const hiddenOff={...data,shapes:[{...data.shapes[0],solid:{...data.shapes[0].solid!,showHidden:false,showHeight:false,showRadius:false,showDiagonal:false}}]};
 const clean=renderToStaticMarkup(createElement(SceneSvg,{data:hiddenOff,lang:'en'}));
 assert.ok(!clean.includes('stroke-dasharray'));
 if(g.edges.length)assert.equal((clean.match(/data-solid-edge=/g)||[]).length,g.edges.filter(e=>!e.hidden).length);
 // Per-language label nudges change Arabic text only, including solid guide labels.
 const independent={...data,shapes:[{...data.shapes[0],nudgeByLang:{ar:{'g-radius':{x:20,y:10},v0:{x:20,y:10},s0:{x:20,y:10}}}}]};
 assert.equal(renderToStaticMarkup(createElement(SceneSvg,{data:independent,lang:'en'})),en);
 assert.notEqual(renderToStaticMarkup(createElement(SceneSvg,{data:independent,lang:'ar'})),ar);
}
console.log('PASS: bilingual SVG geometry identity, dashed/hidden toggles, solid guides and labels, no non-finite render values, language isolation, portable SVG export.');

// A small shape, its added points and line labels all share its own proportional size.
const large=newShape('solid-cube'),small=newShape('solid-cube');small.scale=0.2;small.offset.x=8;
const mixed:SceneData={canvas:DEFAULT_CANVAS,style:DEFAULT_STYLE,viewScale:50,shapes:[large,small],points:[{id:'added',name:'P',showLabel:true,dot:true,def:{t:'ratio',a:{s:small.id,i:0},b:{s:small.id,i:1},k:0.5}}],lines:[{id:'diagonal',a:{s:small.id,i:0},b:{s:small.id,i:2},dashed:false,label:{text:'5',unit:true}}],marks:[]};
for(const lang of ['ar','en'] as const){
  const markup=renderToStaticMarkup(createElement(SceneSvg,{data:mixed,lang,interactive:true}));
  const tags=markup.match(/<text[^>]+>/g)!;
  const font=(tag:string)=>Number(/font-size="([^"]+)"/.exec(tag)![1]);
  const big=tags.find(t=>t.includes(`data-shape-id="${large.id}"`)&&t.includes('data-label-key="v0"'))!;
  const little=tags.find(t=>t.includes(`data-shape-id="${small.id}"`)&&t.includes('data-label-key="v0"'))!;
  assert.ok(Math.abs(font(little)/font(big)-0.2)<1e-8);
  assert.equal(font(tags.find(t=>t.includes('data-con="point:added"'))!),labelSize(mixed,small,lang));
  assert.equal(font(tags.find(t=>t.includes('data-con="line:diagonal"'))!),labelSize(mixed,small,lang)*0.9);
}
console.log('PASS: per-shape font sizes in both rendered languages, including attached construction point and line labels.');
