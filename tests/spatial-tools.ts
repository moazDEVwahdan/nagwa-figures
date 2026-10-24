import assert from 'node:assert/strict';
import { newShape, DEFAULT_STYLE, DEFAULT_CANVAS, geometryOf } from '../src/core/scene';
import { DEFAULT_OPTS, TOOL_BY_ID, type Target } from '../src/core/tools';
import { useStore } from '../src/core/store';
import { projectText, loadProjectText } from '../src/core/project';
import { buildWorld, spatialRef, spatialDistance } from '../src/core/world';
import { labelSize } from '../src/core/labelSizing';
import { dot, sub3, length3, solidHits } from '../src/core/spatial';
import type { SceneData, Ref, ConstructionPlane } from '../src/core/types';
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const make=(id='solid-cube'):SceneData=>({canvas:DEFAULT_CANVAS,style:DEFAULT_STYLE,shapes:[newShape(id)],points:[],lines:[],marks:[],viewScale:50});
let data=make();
const vertex=(i:number):Ref=>({s:data.shapes[0].id,i});
const point=(i:number):Target=>({kind:'point',ref:vertex(i)});
const edge=(i:number,j:number,k=0.5):Target=>({kind:'line',a:vertex(i),b:vertex(j),k});
const run=(tool:string,picks:Target[],options={})=>{
  const result=TOOL_BY_ID[tool].run(data,picks,{...DEFAULT_OPTS,...options});
  assert.ok(result.ok,result.ok?'':`${tool}: ${result.error}`);
  if(result.ok)data={...data,points:[...data.points,...result.points],lines:[...data.lines,...result.lines],marks:[...data.marks,...result.marks]};
  return result;
};
// Distances and direction components belong to the solid, even with scale/rotation/flips.
for(const plane of ['xy','xz','yz'] as ConstructionPlane[]){
  data=make();Object.assign(data.shapes[0],{scale:2,rotation:30,flipX:true});
  run('rel-point',[point(0)],{plane,angle:35,dist:3});
  const ref={p:data.points[0].id},a=spatialRef(data,vertex(0))!,b=spatialRef(data,ref)!;
  close(spatialDistance(data,vertex(0),ref)!,3);
  const delta=sub3(b.position,a.position);close(plane==='xy'?delta.z:plane==='xz'?delta.y:delta.x,0);
  const projected=buildWorld(data).ref(ref)!;
  data.shapes[0].solid={...data.shapes[0].solid!,yaw:95,projection:'orthographic'};
  assert.notDeepEqual(buildWorld(data).ref(ref),projected);close(spatialDistance(data,vertex(0),ref)!,3);
}
data=make();run('rel-point',[point(0)],{angle:45,hit:true});
close(spatialDistance(data,vertex(0),vertex(2))!,5*Math.sqrt(2));assert.equal(data.lines.length,1);
data=make();run('perp',[point(6),edge(0,1)]);assert.equal(data.lines.length,1);assert.equal(data.marks[0].kind,'right');
const m=data.marks[0];if(m.kind==='right'){
  const o=spatialRef(data,m.at)!.position,a=spatialRef(data,m.a)!.position,b=spatialRef(data,m.b)!.position;
  close(dot(sub3(a,o),sub3(b,o)),0);
}
data=make();run('midpoint',[edge(0,1)]);const mid={p:data.points[0].id};
run('perp-at',[{kind:'point',ref:mid},edge(0,1)],{plane:'xy'});close(spatialDistance(data,mid,{p:data.points[1].id})!,5);
data=make();run('midpoint',[edge(1,2)]);run('parallel',[{kind:'point',ref:{p:data.points[0].id}},edge(0,1)]);
assert.equal(data.lines.length,1);close(spatialDistance(data,data.lines[0].a,data.lines[0].b)!,5);
data=make();run('extend',[edge(0,1,0.8)],{extendPct:40});close(spatialDistance(data,vertex(1),{p:data.points[0].id})!,2);
run('mark',[edge(0,1)],{markKind:'tick',markN:2});assert.equal(data.marks.length,1);
data=make();run('bisector',[point(0)],{face:0});assert.equal(data.lines.length,1);close(spatialDistance(data,data.lines[0].a,data.lines[0].b)!,5*Math.sqrt(2));
for(const type of ['solid-prism','solid-pyramid'])for(const tool of ['median','altitude','bisector']){
  data=make(type);run(tool,[point(type==='solid-pyramid'?3:0)]);assert.ok(data.lines.length>0);
}
data=make();run('free-point',[{kind:'free',shape:data.shapes[0].id,x:0.6,y:0.8}],{plane:'xz'});
close(spatialRef(data,{p:data.points[0].id})!.position.y,0);
const freeRef={p:data.points[0].id},freePosition=spatialRef(data,freeRef)!.position,freeProjection=buildWorld(data).ref(freeRef);
data.shapes[0].solid={...data.shapes[0].solid!,yaw:80};
assert.deepEqual(spatialRef(data,freeRef)!.position,freePosition);assert.notDeepEqual(buildWorld(data).ref(freeRef),freeProjection);
// Real surface intersections for all seven solids, including cap/curved surfaces.
for(const type of ['solid-cube','solid-cuboid','solid-prism','solid-pyramid','solid-cylinder','solid-cone','solid-sphere']){
  data=make(type);const hits=solidHits(data.shapes[0],{x:0,y:0,z:0},{x:1,y:0,z:0});assert.ok(hits.length);
  assert.ok(hits.every(h=>h.t>0&&Number.isFinite(h.t)));
}
for(const type of ['solid-cylinder','solid-cone','solid-sphere'])for(const tool of ['side-point','radius','diameter','tangent']){
  data=make(type);run(tool,[{kind:'circle',shape:data.shapes[0].id,angle:30}]);
  assert.ok(data.points.length);assert.ok(data.points.every(p=>spatialRef(data,{p:p.id})));
  if(tool==='radius')close(spatialDistance(data,data.lines[0].a,data.lines[0].b)!,data.shapes[0].params.radius);
  if(tool==='diameter')close(spatialDistance(data,data.lines[0].a,data.lines[0].b)!,2*data.shapes[0].params.radius);
}
// Project persistence validates every spatial point and mark, and keeps definitions dynamic.
const st=()=>useStore.getState();st().clearAll();st().addShape('solid-cube');
let id=st().shapes[0].id;st().setTool('rel-point');st().setToolOpts({plane:'xz',angle:30,dist:2});st().pickTarget({kind:'point',ref:{s:id,i:0}});
assert.equal(st().points.length,1);assert.equal(st().lines.length,1);st().undo();assert.equal(st().points.length,0);st().redo();assert.equal(st().points.length,1);
st().setTool('perp');st().pickTarget({kind:'point',ref:{s:id,i:6}});st().pickTarget({kind:'line',a:{s:id,i:0},b:{s:id,i:1},k:0.5});assert.equal(st().marks.length,1);
const saved=projectText();st().clearAll();loadProjectText(saved);assert.equal(projectText(),saved);
const invalid=JSON.parse(saved);invalid.scene.points[0].def.plane='invalid';assert.throws(()=>loadProjectText(JSON.stringify(invalid)));assert.equal(projectText(),saved);
st().addShape('solid-cube');st().setTool('segment');st().pickTarget({kind:'point',ref:{s:id,i:0}});st().pickTarget({kind:'point',ref:{s:st().shapes[1].id,i:0}});assert.equal(st().notice?.kind,'error');
// Every label type uses the owner's proportional font, with no pixel minimum breaking scaling.
for(const type of ['solid-cube','solid-sphere','quad-square','circle']){
  data=make(type);const s=data.shapes[0],original=labelSize(data,s,'en');
  s.scale=0.25;close(labelSize(data,s,'en'),original/4);
  data.viewScale*=2;close(labelSize(data,s,'en'),original/2);
  data.style={...DEFAULT_STYLE,fontSize:76};close(labelSize(data,s,'en'),original);
  close(labelSize(data,s,'ar')/labelSize(data,s,'en'),1.18);
  assert.ok(geometryOf(s));
}
console.log('PASS: proportional labels, all spatial construction tools, planes, triangular faces, physical intersections, curved-solid circle tools, projection invariance, undo and Save/Load.');
