import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { findCrossings } from '../src/core/intersections';
import { useStore } from '../src/core/store';
import { buildWorld, toPx } from '../src/core/world';
import { projectText, loadProjectText, parseProjectText } from '../src/core/project';
import { cloneScene } from '../src/core/sceneClone';
import { SceneSvg } from '../src/components/SceneSvg';
import { previewCsv } from '../src/core/csv';
import { DEFAULT_STYLE } from '../src/core/scene';
import type { Ref, SceneData, Vec } from '../src/core/types';
const st=()=>useStore.getState();
const data=():SceneData=>({canvas:st().canvas,shapes:st().shapes,points:st().points,lines:st().lines,marks:st().marks,style:st().style,viewScale:st().viewScale});
// pure geometry: an X crossing is found once, T-junctions, shared ends, parallels and existing points are not reported
const seg=(a:Vec,b:Vec,n:string,m:string)=>({a:{p:n} as Ref,b:{p:m} as Ref,pa:a,pb:b});
let c=findCrossings([seg({x:0,y:0},{x:10,y:10},'a','b'),seg({x:0,y:10},{x:10,y:0},'c','d')],[]);assert.equal(c.length,1);assert.ok(Math.abs(c[0].at.x-5)<1e-9&&Math.abs(c[0].k-.5)<1e-9);
assert.equal(findCrossings([seg({x:0,y:0},{x:10,y:10},'a','b'),seg({x:0,y:10},{x:10,y:0},'c','d')],[{x:5.5,y:5}]).length,0,'a crossing on an existing point is already pickable');
assert.equal(findCrossings([seg({x:0,y:0},{x:10,y:0},'a','b'),seg({x:5,y:0},{x:5,y:9},'c','d')],[]).length,0,'T junction = existing end point');
assert.equal(findCrossings([seg({x:0,y:0},{x:10,y:0},'a','b'),seg({x:0,y:0},{x:0,y:9},'c','d')],[]).length,0,'shared vertex');
assert.equal(findCrossings([seg({x:0,y:0},{x:10,y:0},'a','b'),seg({x:0,y:2},{x:10,y:2},'c','d')],[]).length,0,'parallel');
assert.equal(findCrossings([seg({x:0,y:0},{x:4,y:4},'a','b'),seg({x:0,y:10},{x:10,y:0},'c','d')],[]).length,0,'segments that only meet when extended');
assert.equal(findCrossings([seg({x:0,y:0},{x:10,y:10},'a','b'),seg({x:0,y:10},{x:10,y:0},'c','d'),seg({x:5,y:0},{x:5,y:10},'e','f')],[]).length,1,'three lines through one spot are reported once');
// a triangle with two medians: the centroid is found, and the point follows the lines when the figure changes
st().addShape('tri-scalene');const id=st().selectedId!;
const refs=[0,1,2].map(i=>({s:id,i}));
const tool=(name:string,...targets:any[])=>{st().setTool(name as any);for(const t of targets)st().pickTarget(t);};
tool('midpoint',{kind:'line',a:refs[1],b:refs[2],k:.5});tool('midpoint',{kind:'line',a:refs[0],b:refs[2],k:.5});
const [m1,m2]=st().points.map(p=>({p:p.id}));
tool('segment',{kind:'point',ref:refs[0]},{kind:'point',ref:m1});tool('segment',{kind:'point',ref:refs[1]},{kind:'point',ref:m2});
assert.equal(st().lines.length,2);
const svg=(hot:any)=>renderToStaticMarkup(createElement(SceneSvg,{data:data(),lang:'en',interactive:true,hot}));
assert.equal((svg('lineOrCircle').match(/data-hot="x"/g)||[]).length,1,'side tool shows the centroid');assert.equal((svg('canvas').match(/data-hot="x"/g)||[]).length,1,'free point tool shows it too');
assert.equal((svg('point').match(/data-hot="x"/g)||[]).length,0);assert.equal((svg(null).match(/data-hot="x"/g)||[]).length,0);assert.ok(!/NaN/.test(svg('lineOrCircle')));
// click the snap spot (as Preview does): a point defined as the crossing of both lines
const spot=svg('lineOrCircle').match(/data-a="([^"]+)" data-b="([^"]+)" data-c="([^"]+)" data-d="([^"]+)" data-k="([^"]+)"/)!;
const dec=(s:string)=>JSON.parse(s.replace(/&quot;/g,'"'));
const target={kind:'line' as const,a:dec(spot[1]),b:dec(spot[2]),k:Number(spot[5]),via:{a:dec(spot[3]),b:dec(spot[4])}};
const before=st().points.length;tool('side-point',target);assert.equal(st().points.length,before+1);
const g=st().points[st().points.length-1];assert.equal(g.def.t,'cross');
const centroid=()=>{const w=buildWorld(data());return w.ref({p:g.id})!;};
const u=(r:Ref)=>buildWorld(data()).ref(r)!;
const expect=()=>{const [A,B,C]=refs.map(u);return {x:(A.x+B.x+C.x)/3,y:(A.y+B.y+C.y)/3};};
assert.ok(Math.hypot(centroid().x-expect().x,centroid().y-expect().y)<1e-9,'the crossing of two medians is the centroid');
// a second attempt at the same place is refused with the usual message, nothing is added
tool('side-point',target);assert.equal(st().points.length,before+1);assert.match(st().notice!.text,/already exists/);
// figure changes: point stays on the crossing
st().patchShape(id,{params:{...st().shapes[0].params,a:7}},{fit:true});assert.ok(Math.hypot(centroid().x-expect().x,centroid().y-expect().y)<1e-9);
st().patchShape(id,{rotation:33,scale:1.7},{fit:true});assert.ok(Math.hypot(centroid().x-expect().x,centroid().y-expect().y)<1e-9);
// the centroid is now a point, so it is no longer offered as a snap spot
assert.equal((svg('lineOrCircle').match(/data-hot="x"/g)||[]).length,0);
// Undo, save/load, copies
st().undo();st().undo();st().redo();st().redo();assert.equal(st().points.length,before+1);
const saved=projectText();st().clearAll();loadProjectText(saved);assert.equal(projectText(),saved);
const copy=cloneScene(parseProjectText(saved).scene);const cp=copy.points.find(p=>p.def.t==='cross')!;assert.ok(cp&&buildWorld(copy).ref({p:cp.id}));assert.ok(!JSON.stringify(cp).includes(refs[0].s));
const bad=JSON.parse(saved);bad.scene.points.find((p:any)=>p.def.t==='cross').def.c={bogus:1};assert.throws(()=>loadProjectText(JSON.stringify(bad)),Error);assert.equal(projectText(),saved);
// free point tool can also use a crossing; solids and circles never offer one
st().clearAll();st().addShape('tri-scalene');const id2=st().selectedId!;const r2=[0,1,2].map(i=>({s:id2,i}));
tool('midpoint',{kind:'line',a:r2[1],b:r2[2],k:.5});tool('midpoint',{kind:'line',a:r2[0],b:r2[2],k:.5});const mm=st().points.map(p=>({p:p.id}));
tool('segment',{kind:'point',ref:r2[0]},{kind:'point',ref:mm[0]});tool('segment',{kind:'point',ref:r2[1]},{kind:'point',ref:mm[1]});
const fspot=svg('canvas').match(/data-a="([^"]+)" data-b="([^"]+)" data-c="([^"]+)" data-d="([^"]+)" data-k="([^"]+)"/)!;
tool('free-point',{kind:'line',a:dec(fspot[1]),b:dec(fspot[2]),k:Number(fspot[5]),via:{a:dec(fspot[3]),b:dec(fspot[4])}});assert.equal(st().points.at(-1)!.def.t,'cross');
st().clearAll();st().addShape('solid-cube');assert.equal((svg('lineOrCircle').match(/data-hot="x"/g)||[]).length,0);st().clearAll();st().addShape('circle');assert.equal((svg('lineOrCircle').match(/data-hot="x"/g)||[]).length,0);assert.equal((svg('lineOrCircle').match(/data-hot="xc"/g)||[]).length,0,'a circle alone has no line to cross');
// a circle that cuts a square side: the crossing is offered, and the point stays on it when the circle grows
st().clearAll();st().addShape('quad-square');st().addShape('circle');
const square=st().shapes.find(s=>s.defId==='quad-square')!,circ=st().shapes.find(s=>s.defId==='circle')!.id;
st().patchShape(circ,{offset:{x:square.offset.x+2,y:square.offset.y+2},params:{r:2.5}},{fit:true});
const ring=svg('lineOrCircle');assert.ok((ring.match(/data-hot="xc"/g)||[]).length>=2,'a side through a circle is marked');
const hit=ring.match(/data-hot="xc"[^>]*data-a="([^"]+)" data-b="([^"]+)" data-circle="([^"]+)" data-which="(\d)" data-k="([^"]+)"/)!;
tool('side-point',{kind:'line',a:dec(hit[1]),b:dec(hit[2]),k:Number(hit[5]),via:{circle:hit[3],which:Number(hit[4])}});
const ip=st().points.at(-1)!;assert.equal(ip.def.t,'lineCircle');
const place=()=>{const w=buildWorld(data()),p=w.ref({p:ip.id})!,c=st().shapes.find(s=>s.id===circ)!;return {p,d:Math.hypot(p.x-c.offset.x,p.y-c.offset.y),r:c.params.r*c.scale};};
const first=place();assert.ok(Math.abs(first.d-first.r)<1e-6,'the point is on the circle');
st().patchShape(circ,{params:{r:3.4}},{fit:true});
const grown=place();assert.ok(Math.abs(grown.d-grown.r)<1e-6,'it stays on the circle after the radius changes');assert.ok(Math.hypot(grown.p.x-first.p.x,grown.p.y-first.p.y)>0.2,'and it moves with that intersection');
// CSV import takes the current drawing's line weight, label size and figure size
const style={...DEFAULT_STYLE,stroke:1.8,fontSize:30,fill:.5};
const csv=previewCsv('id,shape,params\na,tri-right,l1=4;l2=3\nb,quad-square,s=5',[],style);assert.deepEqual(csv.issues,[]);
for(const row of csv.rows)assert.deepEqual(row.project.scene.style,style);
assert.deepEqual(previewCsv('id,shape\na,quad-square').rows[0].project.scene.style,DEFAULT_STYLE,'default style when none is given');
const a=csv.rows[0].project.scene,b=previewCsv('id,shape,params\na,tri-right,l1=4;l2=3').rows[0].project.scene;assert.ok(a.viewScale<b.viewScale,'a smaller "figure size" gives a smaller figure');
console.log('PASS: crossing detection, snap hotspots, cross points follow the figure, Undo/Save/Load/copies, validation, solids and circles excluded, CSV rows use the current style.');
