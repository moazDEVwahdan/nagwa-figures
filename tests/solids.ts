import assert from 'node:assert/strict';
import { geometryOf, newShape, boundsUnits } from '../src/core/scene';
import { DEFAULT_SOLID, SOLID_DEFS, projector, dot3 } from '../src/core/shapes3d';
import { useStore } from '../src/core/store';
import { projectText, loadProjectText } from '../src/core/project';
import { spatialDistance, spatialRef, buildWorld } from '../src/core/world';
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
for(const def of SOLID_DEFS){
  const s=newShape(def.id);
  for(const projection of ['cabinet','orthographic'] as const)for(const yaw of [0,45,90,135,180,225,270,315])for(const angle of [5,35.264,80]){
    s.solid={...s.solid!,projection,yaw,angle};
    const g=geometryOf(s).solid!;
    assert.ok(g.bounds.length>0);
    assert.ok(g.bounds.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y)));
    assert.ok(g.edges.every(e=>e.length>0&&Number.isFinite(e.length)));
    // Each rim is a complete closed chain, even when a visibility cut lands on the seam.
    let start: { x:number;y:number } | undefined, last: { x:number;y:number } | undefined;
    for (const curve of g.curves.filter(c=>c.points.length>2)) {
      const a=curve.points[0],b=curve.points[curve.points.length-1];
      if (!start) start=a;
      if (last) close(Math.hypot(last.x-a.x,last.y-a.y),0);
      last=b;
      if (Math.hypot(start.x-b.x,start.y-b.y)<1e-7) { start=undefined;last=undefined; }
    }
    assert.equal(start,undefined,'every circular rim must close');
    const b=boundsUnits(s);assert.ok(b.maxx>b.minx&&b.maxy>b.miny);
  }
}
const cube=newShape('solid-cube');
const g=geometryOf(cube).solid!;
assert.equal(g.vertices.length,8);assert.equal(g.faces.length,6);assert.equal(g.edges.length,12);
assert.equal(g.edges.filter(e=>e.hidden).length,3);
assert.ok(g.edges.every(e=>e.length===5));
close(g.guides.find(g=>g.key==='diagonal')!.length,5*Math.sqrt(3));
const front=g.edges.filter(e=>e.hidden).map(e=>`${e.a}-${e.b}`).join();
cube.solid={...cube.solid!,yaw:180};assert.notEqual(geometryOf(cube).solid!.edges.filter(e=>e.hidden).map(e=>`${e.a}-${e.b}`).join(),front);
for(const n of [3,4,5,6])for(const kind of ['solid-prism','solid-pyramid']){
  const s=newShape(kind);s.params.n=n;const g=geometryOf(s).solid!;
  assert.equal(g.edges.length,kind==='solid-prism'?3*n:2*n);
  assert.equal(g.vertices.length,kind==='solid-prism'?2*n:n+1);
  close(g.guides.find(g=>g.key==='height')!.length,s.params.height);
  close(g.guides.find(g=>g.key==='radius')!.length,s.params.radius);
}
const cylinder=newShape('solid-cylinder'),cone=newShape('solid-cone'),sphere=newShape('solid-sphere');
for(const s of [cylinder,cone,sphere]){
 const g=geometryOf(s).solid!;
 assert.ok(g.curves.some(c=>c.hidden));assert.ok(g.curves.some(c=>!c.hidden));
 close(g.guides.find(g=>g.key==='radius')!.length,s.params.radius);
}
const sph=geometryOf(sphere).solid!;
for(const p of sph.curves[0].points)close(Math.hypot(p.x,p.y),sphere.params.radius);
for(const projection of ['cabinet','orthographic'] as const){
 const settings={...DEFAULT_SOLID,projection};const {view,project}=projector(settings);
 close(project(view).x,0);close(project(view).y,0);close(dot3(view,view),1);
}
// Construction tools operate in 3D, rather than treating projected overlap as coincidence.
const st=()=>useStore.getState();st().clearAll();st().addShape('solid-cube');const id=st().shapes[0].id;
st().setTool('segment');st().pickTarget({kind:'point',ref:{s:id,i:0}});st().pickTarget({kind:'point',ref:{s:id,i:6}});
assert.equal(st().lines.length,1);close(spatialDistance(st(),{s:id,i:0},{s:id,i:6})!,5*Math.sqrt(3));
st().setTool('segment');st().pickTarget({kind:'point',ref:{s:id,i:0}});st().pickTarget({kind:'point',ref:{s:id,i:1}});
assert.equal(st().lines.length,1);assert.equal(st().notice?.kind,'error');
st().setTool('midpoint');st().pickTarget({kind:'line',a:{s:id,i:0},b:{s:id,i:1},k:0.5});
assert.equal(st().points.length,1);const p={p:st().points[0].id};
close(spatialRef(st(),p)!.position.x,0);
const before=buildWorld(st()).ref(p)!;
st().patchShape(id,{solid:{...st().shapes[0].solid!,yaw:90}},{fit:true});
assert.notDeepEqual(buildWorld(st()).ref(p),before);close(spatialDistance(st(),p,{s:id,i:0})!,2.5);
st().setTool('perp');st().pickTarget({kind:'point',ref:{s:id,i:0}});assert.equal(st().notice?.kind,'info');st().setTool(null);
const saved=projectText();st().clearAll();loadProjectText(saved);assert.equal(projectText(),saved);
const bad=JSON.parse(saved);bad.scene.shapes[0].solid.angle='invalid';assert.throws(()=>loadProjectText(JSON.stringify(bad)));assert.equal(projectText(),saved);
// A malformed topology also cannot replace a valid scene.
const mismatch=JSON.parse(saved);mismatch.scene.shapes[0].sides.pop();assert.throws(()=>loadProjectText(JSON.stringify(mismatch)));
st().clearAll();st().addShape('solid-prism');const prismId=st().shapes[0].id;
st().setTool('midpoint');st().pickTarget({kind:'line',a:{s:prismId,i:0},b:{s:prismId,i:1},k:0.5});assert.equal(st().points.length,1);
st().patchShape(prismId,{params:{...st().shapes[0].params,n:4}},{fit:true});assert.equal(st().points.length,0);assert.equal(st().shapes[0].sides.length,12);
st().undo();assert.equal(st().points.length,1);assert.equal(st().shapes[0].params.n,3);
// Distinct spatial points that coincide in an isometric projection are not merged.
st().clearAll();st().addShape('solid-cube');const overlappingId=st().shapes[0].id;
st().patchShape(overlappingId,{solid:{...st().shapes[0].solid!,projection:'orthographic',angle:Math.asin(1/Math.sqrt(3))*180/Math.PI}},{fit:true});
const c={s:overlappingId,i:2},e={s:overlappingId,i:4};
const w=buildWorld(st()),cp=w.ref(c)!,ep=w.ref(e)!;close(Math.hypot(cp.x-ep.x,cp.y-ep.y),0);
st().setTool('segment');st().pickTarget({kind:'point',ref:c});st().pickTarget({kind:'point',ref:e});assert.equal(st().lines.length,1);
st().setTool('midpoint');st().pickTarget({kind:'line',a:c,b:e,k:0.5});assert.equal(st().points.length,1);
close(spatialDistance(st(),c,{p:st().points[0].id})!,5*Math.sqrt(3)/2);
// Existing 2D project files still load without new solid settings.
st().clearAll();st().addShape('quad-square');const twoD=projectText();loadProjectText(twoD);assert.equal(projectText(),twoD);
console.log('PASS: all seven solids, projection sweep, hidden edges, true dimensions, sphere silhouette, 3D construction validation, topology undo, persistence and 2D compatibility.');
