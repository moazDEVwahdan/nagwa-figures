import assert from 'node:assert/strict';
import { CSV_TEMPLATE, csvRecords, previewCsv } from '../src/core/csv';
import { SHAPE_DEFS } from '../src/core/shapes2d';
import { useStore } from '../src/core/store';
import { currentProject, parseProjectText, projectText } from '../src/core/project';
import { installBatchTracking, importCsvBatch, useBatchStore, switchBatchRow, pauseBatch, resumeBatch, workspaceText, loadWorkspaceText, setBatchReviewed, batchExportNames } from '../src/core/batch';
import { exportBatchZip } from '../src/core/exportBatch';
const template=previewCsv(CSV_TEMPLATE);assert.deepEqual(template.issues,[]);assert.equal(template.rows.length,4);
assert.equal(template.rows[2].project.scene.canvas.w,1200);assert.equal(template.rows[2].project.scene.shapes[0].params.depth,3);
for(const d of SHAPE_DEFS.filter(d=>!d.hidden)){const p=previewCsv(`shape,params\n${d.id},${d.params.map(p=>`${p.key}=${p.def}`).join(';')}\n`);assert.deepEqual(p.issues,[],d.id);assert.equal(p.rows.length,1);parseProjectText(JSON.stringify(p.rows[0].project));}
assert.equal(previewCsv('id\tshape\tparams\r\nx\tSquare\ts=٥٫٥').rows[0].project.scene.shapes[0].params.s,5.5);
assert.equal(previewCsv('id;shape;params\nx;quad-square;s=5').rows.length,1);
assert.equal(previewCsv('shape,RIGHTAT\ntri-right,0').rows[0].project.scene.shapes[0].params.rightAt,0);
assert.equal(previewCsv('shape,n\nsolid-prism,6').rows[0].project.scene.shapes[0].sides.length,18);
assert.deepEqual(csvRecords('a,b\n"line\none","a""b"\n\nx,y').map(r=>[r.line,...r.cells]),[[1,'a','b'],[2,'line\none','a"b'],[5,'x','y']]);
for(const text of ['','shape\n','foo\nSquare','shape,shape\nSquare,Square','shape,unknown\nSquare,1','shape\nUnknown','shape,params\nSquare,s=0','shape,params\nSquare,s=5;s=6','shape,params,s\nSquare,s=5,6','shape,params\nSquare,side=5','shape,n\nsolid-prism,4.5','shape,params\ntri-scalene,a=1;b=1;c=4','shape,names\nSquare,A|B','shape,canvas_width\nSquare,900','shape,canvas_width,canvas_height\nSquare,199,900','shape,canvas_size\nSquare,2:7','shape,params\nSquare,s=Infinity','shape,params\nSquare,s=5px','shape,show_dimensions\nSquare,yes','id,shape\n../escape,Square','id,shape\nx,Square\nX,Cube','shape\n"Square','shape,params\nSquare,"s=5"oops','shape,params\nSquare,__proto__=5']){
  assert.ok(previewCsv(text).issues.length>0,text);
}
assert.ok(previewCsv('shape\n'+'Square\n'.repeat(201)).issues.length);assert.ok(previewCsv(' '.repeat(2_000_001)).issues.length);
const st=()=>useStore.getState();st().clearAll();st().addShape('quad-square');st().setFileName('single');
const single=projectText(),stop=installBatchTracking();
try{
  importCsvBatch(template);assert.equal(useBatchStore.getState().enabled,true);assert.equal(st().fileName,'figure_001');
  const id=st().shapes[0].id;st().patchShape(id,{rotation:35});setBatchReviewed(true);assert.equal(useBatchStore.getState().rows[0].reviewed,true);
  st().patchShape(id,{rotation:45});assert.equal(useBatchStore.getState().rows[0].reviewed,false);
  switchBatchRow(1);assert.equal(st().fileName,'figure_002');assert.equal(st().past.length,0);
  st().setTool('midpoint');st().pickTarget({kind:'line',a:{s:st().shapes[0].id,i:0},b:{s:st().shapes[0].id,i:1},k:0.5});assert.equal(st().points.length,1);
  switchBatchRow(0);assert.equal(st().shapes[0].rotation,45);st().undo();assert.equal(st().shapes[0].rotation,35);
  switchBatchRow(1);assert.equal(st().points.length,1);st().undo();assert.equal(st().points.length,0);st().redo();assert.equal(st().points.length,1);
  setBatchReviewed(true);const saved=workspaceText();loadWorkspaceText(saved);assert.equal(workspaceText(),saved);assert.equal(st().points.length,1);
  pauseBatch();assert.equal(projectText(),single);st().setFileName('single-edited');resumeBatch();assert.equal(st().fileName,'figure_002');pauseBatch();assert.equal(st().fileName,'single-edited');
  const paused=workspaceText();loadWorkspaceText(paused);assert.equal(useBatchStore.getState().enabled,false);assert.equal(st().fileName,'single-edited');resumeBatch();
  const before=workspaceText(),bad=JSON.parse(before);bad.rows[3].project.scene.viewScale=-1;
  assert.throws(()=>loadWorkspaceText(JSON.stringify(bad)));assert.equal(workspaceText(),before);
  const csvbad=previewCsv('shape\nUnknown');assert.throws(()=>importCsvBatch(csvbad));assert.equal(workspaceText(),before);
  assert.equal(batchExportNames().length,4);st().setFileName('figure_001');assert.throws(()=>batchExportNames());st().setFileName('figure_002');
  const controller=new AbortController();controller.abort();await assert.rejects(exportBatchZip('png',1,()=>{},controller.signal),/cancelled/);
  st().clearAll();assert.throws(()=>batchExportNames());loadWorkspaceText(before);
  loadWorkspaceText(single);assert.equal(useBatchStore.getState().rows.length,0);assert.equal(currentProject().settings.fileName,'single');
}finally{stop();}
console.log('PASS: CSV parser, every shape, Arabic numbers, validation and limits, transactional import/load, row edits and undo isolation, review status, single/batch switching, persistence and export name checks.');
