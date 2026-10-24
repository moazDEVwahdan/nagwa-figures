import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compileFunction, curveGeometry, evalConstant } from '../src/core/functions';
import { addAxisFunction, patchAxes, removeAxisFunction, updateAxisFunction } from '../src/core/axisActions';
import { useStore } from '../src/core/store';
import { loadProjectText, parseProjectText, projectText } from '../src/core/project';
import { SceneSvg } from '../src/components/SceneSvg';
import { cloneScene } from '../src/core/sceneClone';
const st=()=>useStore.getState();
const v=(s:string,x=0)=>compileFunction(s).fn(x),close=(a:number,b:number,e=1e-9)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
// arithmetic, precedence, implicit multiplication
close(v('2+3*4'),14);close(v('-x^2',3),-9);close(v('2^3^2'),512);close(v('2^-1'),.5);close(v('2x+1',4),9);close(v('3(x+1)',2),9);close(v('(x+1)(x-1)',3),8);close(v('x(x+1)',2),6);close(v('1/2x',4),2);close(v('2sin(x)',Math.PI/2),2);close(v('x sin(x)',Math.PI/2),Math.PI/2);close(v('xe',2),2*Math.E);close(v('2pi'),2*Math.PI);
close(v('y = x^2',3),9);close(v('f(x)=2x',3),6);close(v('٢س+١',4),9);close(v('x²',3),9);close(v('x**2',3),9);close(v('٣٫٥*2'),7);
// logarithms
close(v('ln(e)'),1);close(v('ln(e^2)'),2);close(v('log(100)'),2);close(v('log(0.001)'),-3);close(v('log_2(8)'),3);close(v('log_10(1000)'),3);close(v('log_e(e)'),1);close(v('log_3(81)'),4);close(v('log(8, 2)'),3);close(v('log(x, 2)',32),5);close(v('log_2(x+3)-1',5),2);close(v('ln(x)+log(x)',10),Math.log(10)+1);
assert.ok(Number.isNaN(v('ln(x)',-1)));assert.ok(!Number.isFinite(v('log(x)',0)));assert.ok(Number.isNaN(v('log_2(x)',-4)));
for(const bad of ['log_1(x)','log(x, 1)','log(x, -2)','log_0(x)'])assert.throws(()=>compileFunction(bad),/base/,bad);
// composition of several functions
close(v('ln(sin(x)+2)',Math.PI/2),Math.log(3));close(v('x^2*ln(x)',Math.E),Math.E**2);close(v('sin(x)/x',1),Math.sin(1));close(v('e^(-x^2)',1),Math.exp(-1));close(v('sqrt(x)+ln(x-1)',5),Math.sqrt(5)+Math.log(4));close(v('abs(x-2)+cos(2x)',0),3);close(v('x^(1/3)',-8),-2);close(v('(x^2-1)/(x+1)',3),2);
assert.ok(Number.isNaN(v('sqrt(x)+ln(x-1)',0.5)));assert.ok(Number.isNaN(v('x^0.5',-1)));
// errors
for(const bad of ['','2+','(x','x)','2**','sin x','foo(x)','x y z q','2x3','log_a(x)','1 2','sin(x,2)','@','ln()','xsin'])assert.throws(()=>compileFunction(bad),Error,bad);
assert.throws(()=>compileFunction('x'.repeat(201)));assert.throws(()=>compileFunction('('.repeat(60)+'x'+')'.repeat(60)),/nested/);
assert.equal(compileFunction('2+3').usesX,false);assert.equal(compileFunction('sin(x)').usesX,true);assert.equal(evalConstant('-pi'),-Math.PI);assert.equal(evalConstant('2*3'),6);assert.throws(()=>evalConstant('x+1'),/cannot contain x/);assert.throws(()=>evalConstant('1/0'),/finite/);
// curve geometry
const params={xMin:-5,xMax:5,yMin:-5,yMax:5},fn=(expr:string,extra={})=>({id:'f',expr,dashed:false,arrows:false,showLabel:false,label:'f(x)',...extra});
const geo=(expr:string,extra={},p=params)=>curveGeometry(fn(expr,extra),p);
const allFinite=(g:ReturnType<typeof geo>)=>g.every(c=>c.pts.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=-5-1e-6&&p.x<=5+1e-6&&p.y>=-5-1e-6&&p.y<=5+1e-6));
let g=geo('x^2');assert.equal(g.length,1);assert.ok(allFinite(g));assert.ok(g[0].pts.some(p=>Math.abs(p.x)<.01&&Math.abs(p.y)<.01));assert.ok(g[0].startClipped&&g[0].endClipped);
g=geo('1/x');assert.equal(g.length,2,'1/x breaks at the pole');assert.ok(allFinite(g));for(const c of g){const xs=c.pts.map(p=>p.x);assert.ok(xs.every(x=>x>0)||xs.every(x=>x<0));}
g=geo('1/(x-2)');assert.equal(g.length,2);assert.ok(g.every(c=>c.pts.every(p=>Math.abs(p.x-2)>1e-9)));
g=geo('tan(x)');assert.ok(g.length>=3);assert.ok(allFinite(g));for(const c of g)for(let i=1;i<c.pts.length;i++)assert.ok(Math.abs(c.pts[i].y-c.pts[i-1].y)<12,'no false vertical connection');
g=geo('ln(x)');assert.equal(g.length,1);assert.ok(g[0].pts.every(p=>p.x>0));assert.ok(Math.min(...g[0].pts.map(p=>p.x))<.01);assert.ok(allFinite(g));assert.ok(g[0].startClipped,'ln leaves the view downward near x=0');
g=geo('log(x)');assert.ok(g[0].pts.every(p=>p.x>0));g=geo('log_2(x)');close(g[0].pts.find(p=>Math.abs(p.x-1)<.01)!.y,0,.05);
g=geo('sqrt(x)');assert.equal(g.length,1);assert.ok(g[0].pts[0].x>=0&&g[0].pts[0].x<1e-6&&Math.abs(g[0].pts[0].y)<1e-3);assert.equal(g[0].startClipped,false);
g=geo('sqrt(x)+ln(x-1)');assert.ok(g.every(c=>c.pts.every(p=>p.x>1)));
g=geo('sin(x)/x');assert.equal(g.length,1,'removable singularity at 0 is not a gap');assert.ok(allFinite(g));
g=geo('sin(x)/x');assert.ok(g[0].startClipped&&g[0].endClipped,'curves reaching the axis ends get arrowheads');g=geo('sin(x)/x',{from:-2});assert.ok(!g[0].startClipped&&g[0].endClipped,'only the unrestricted end');
g=geo('x^2',{from:-1,to:2});assert.equal(g.length,1);assert.ok(g[0].pts[0].x===-1&&g[0].pts[g[0].pts.length-1].x===2);assert.ok(!g[0].startClipped&&!g[0].endClipped,'domain ends get no arrowheads');
g=geo('x^2',{from:6});assert.equal(g.length,0);g=geo('100');assert.equal(g.length,0);g=geo('2');assert.equal(g.length,1);
g=geo('e^x');assert.ok(allFinite(g));g=geo('e^(1000x)');assert.ok(allFinite(g));g=geo('sin(1/x)');assert.ok(allFinite(g));g=geo('x^x');assert.ok(allFinite(g));
g=geo('1/x',{},{xMin:-1000,xMax:1000,yMin:-3,yMax:3});assert.ok(allFinite(g.map(c=>({...c,pts:c.pts.map(p=>({x:p.x/200,y:p.y}))}))));
// store integration: add, validation, persistence, undo, copies, render
st().addShape('axes-2d');const id=st().selectedId!;
const history=st().past.length,before=projectText();
assert.throws(()=>addAxisFunction(id,{expr:'sin('}),Error);assert.throws(()=>addAxisFunction(id,{expr:'5000'}),/no visible part/);assert.throws(()=>addAxisFunction(id,{expr:'x',from:3,to:1}),/smaller/);
assert.equal(projectText(),before);assert.equal(st().past.length,history);
addAxisFunction(id,{expr:'ln(x)',showLabel:true});addAxisFunction(id,{expr:'x^2 - 2',dashed:true,arrows:true});addAxisFunction(id,{expr:'sin(x)/x',label:'g(x)',showLabel:true});
let a=st().shapes[0].axes!;assert.equal(a.functions!.length,3);assert.deepEqual(a.functions!.map(f=>f.label),['f(x)','g(x)','g(x)']);
assert.equal(new Set(a.functions!.map(f=>f.id)).size,3);
const fid=a.functions![0].id;updateAxisFunction(id,fid,{expr:'log_2(x)',showLabel:true,arrows:true});assert.equal(st().shapes[0].axes!.functions![0].expr,'log_2(x)');
assert.throws(()=>updateAxisFunction(id,fid,{expr:'bad(('}),Error);assert.equal(st().shapes[0].axes!.functions![0].expr,'log_2(x)');
const svg=(lang:'en'|'ar')=>renderToStaticMarkup(createElement(SceneSvg,{data:parseProjectText(projectText()).scene,lang}));
let en=svg('en'),ar=svg('ar');assert.ok(en.includes('data-axis-function'));assert.ok(!/NaN|Infinity/.test(en+ar));assert.ok(en.includes('stroke-dasharray="9 6"'));assert.ok(en.includes('>g(x)<'));assert.ok(ar.includes('>د(س)<'),'Arabic label maps f(x) to د(س)');assert.ok(ar.includes('marker-end')||ar.includes('markerEnd'));
const saved=projectText();st().clearAll();loadProjectText(saved);assert.equal(projectText(),saved,'A: load roundtrip');
const count=st().past.length;removeAxisFunction(id,st().shapes[0].axes!.functions![1].id);assert.equal(st().shapes[0].axes!.functions!.length,2);st().undo();assert.equal(projectText(),saved,'B: undo');assert.ok(count>=0);
st().duplicateShape(id);const copy=st().shapes[st().shapes.length-1];copy.axes!.functions![0].expr='x';assert.equal(st().shapes[0].axes!.functions![0].expr,'log_2(x)');
const cl=cloneScene(parseProjectText(saved).scene);cl.shapes[0].axes!.functions![0].expr='x';assert.equal(st().shapes[0].axes!.functions![0].expr,'log_2(x)');
// invalid saved files are rejected atomically
loadProjectText(saved);assert.equal(projectText(),saved);
for(const mutate of [(f:any)=>{f.expr='sin(('},(f:any)=>{f.expr=42},(f:any)=>{f.dashed='yes'},(f:any)=>{f.from=3;f.to=1},(f:any)=>{f.id=''},(f:any)=>{f.from='a'}]){const bad=JSON.parse(saved);mutate(bad.scene.shapes[0].axes.functions[0]);assert.throws(()=>loadProjectText(JSON.stringify(bad)),Error);assert.equal(projectText(),saved);}
const dup=JSON.parse(saved);dup.scene.shapes[0].axes.functions[1].id=dup.scene.shapes[0].axes.functions[0].id;assert.throws(()=>loadProjectText(JSON.stringify(dup)),/unique/);
const many=JSON.parse(saved);many.scene.shapes[0].axes.functions=Array.from({length:21},(_,i)=>({id:'f'+i,expr:'x',dashed:false,arrows:false,showLabel:false,label:'f'}));assert.throws(()=>loadProjectText(JSON.stringify(many)),/Maximum 20/);
// changing the axis range keeps functions valid and 3D axes reject them
patchAxes(id,{},{xMin:-8,xMax:8,yMin:-8,yMax:8});assert.ok(!/NaN|Infinity/.test(svg('en')));
const old=JSON.parse(saved);delete old.scene.shapes[0].axes.functions;loadProjectText(JSON.stringify(old));assert.ok(!svg('en').includes('data-axis-function'));
st().clearAll();st().addShape('axes-3d');assert.throws(()=>patchAxes(st().selectedId!,{functions:[{id:'f',expr:'x',dashed:false,arrows:false,showLabel:false,label:'f'}]}),/2D axes/);assert.throws(()=>addAxisFunction(st().selectedId!,{expr:'x'}),/2D axes/);
console.log('PASS: safe expression parser, ln/log/log_a, composed functions, domains, poles and jumps, clipping, add/edit/delete, Undo, persistence, validation, copies and bilingual rendering.');
