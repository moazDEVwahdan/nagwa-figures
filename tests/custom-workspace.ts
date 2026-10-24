import assert from 'node:assert/strict';
import { useStore } from '../src/core/store';
import { useCustomStore } from '../src/core/customStore';
import { useCustomEditor,openCustomWorkspace,closeCustomWorkspace,newCustomDraft,draftFromDrawing,saveCustomDraft,editCustomDraft,deleteCustom } from '../src/core/customWorkspace';
import { currentProject } from '../src/core/project';
import { previewCsv } from '../src/core/csv';
import { importCsvBatch,installBatchTracking,useBatchStore,switchBatchRow,workspaceText,setBatchReviewed } from '../src/core/batch';
const memory=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>memory.set(key,value)},configurable:true});
const st=()=>useStore.getState();const stop=installBatchTracking();
st().addShape('quad-square');st().patchShape(st().shapes[0].id,{rotation:17});st().setSeparateLabels(true);st().beginDrag();st().moveLabel('shape',st().shapes[0].id,'v0','ar',{x:10,y:-8});
const before=workspaceText(),past=st().past,selected=st().selectedId;
openCustomWorkspace();assert.equal(st().workspaceMode,'custom');assert.equal(st().shapes.length,0);assert.equal(workspaceText(),before);assert.equal(useCustomStore.getState().shapes.length,0);
st().addShape('solid-cube');const id=st().shapes[0].id;st().setTool('midpoint');st().pickTarget({kind:'line',a:{s:id,i:0},b:{s:id,i:1},k:.5});useCustomEditor.setState({name:'مكعب مع نقطة'});saveCustomDraft();assert.equal(useCustomStore.getState().shapes.length,1);assert.equal(workspaceText(),before);
closeCustomWorkspace();assert.equal(workspaceText(),before);assert.equal(st().past,past);assert.equal(st().selectedId,selected);
const item=useCustomStore.getState().shapes[0];st().insertScene(item.project.scene);const copiedId=st().shapes[1].id,mainWithCopy=workspaceText();
openCustomWorkspace();editCustomDraft(item);st().patchShape(st().shapes[0].id,{rotation:35});useCustomEditor.setState({name:'Updated cube'});saveCustomDraft();assert.equal(useCustomStore.getState().shapes[0].name,'Updated cube');assert.equal(useCustomStore.getState().shapes[0].project.scene.shapes[0].rotation,35);closeCustomWorkspace();assert.equal(workspaceText(),mainWithCopy);assert.equal(st().shapes.find(s=>s.id===copiedId)?.rotation,0);
openCustomWorkspace();newCustomDraft();useCustomEditor.setState({name:'Updated cube'});st().addShape('quad-square');assert.throws(saveCustomDraft,/already/);useCustomEditor.setState({name:'Other figure'});saveCustomDraft();assert.equal(useCustomStore.getState().shapes.length,2);editCustomDraft(useCustomStore.getState().shapes[0]);useCustomEditor.setState({name:'Other figure'});assert.throws(saveCustomDraft,/already/);assert.equal(useCustomStore.getState().shapes[0].name,'Updated cube');
deleteCustom(useCustomStore.getState().shapes[0]);assert.equal(useCustomStore.getState().shapes.length,1);useCustomStore.getState().undo();assert.equal(useCustomStore.getState().shapes.length,2);closeCustomWorkspace();assert.equal(workspaceText(),mainWithCopy);
// The editor is an isolated workspace even while a CSV row is active.
importCsvBatch(previewCsv('id,shape\nfirst,quad-square\nsecond,solid-cube'));switchBatchRow(1);st().patchShape(st().shapes[0].id,{rotation:22});setBatchReviewed(true);const batch=workspaceText(),rows=useBatchStore.getState().rows,batchPast=st().past;
openCustomWorkspace();newCustomDraft();draftFromDrawing();assert.equal(st().shapes[0].defId,'solid-cube');assert.notEqual(st().shapes[0].id,rows[1].project.scene.shapes[0].id);st().patchShape(st().shapes[0].id,{rotation:68});useCustomEditor.setState({name:'From batch'});saveCustomDraft();assert.equal(workspaceText(),batch);assert.equal(useBatchStore.getState().rows,rows);assert.equal(rows[1].reviewed,true);closeCustomWorkspace();assert.equal(workspaceText(),batch);assert.equal(st().past,batchPast);st().undo();assert.equal(st().shapes[0].rotation,0);
// Reloading the editor draft restores only the draft, never the main image.
const restored=useCustomStore.getState().shapes.find(s=>s.name==='From batch')!;openCustomWorkspace();assert.equal(st().shapes[0].rotation,68);assert.equal(currentProject().scene.shapes[0].rotation,restored.project.scene.shapes[0].rotation);closeCustomWorkspace();stop();
console.log('PASS: Dedicated custom draft, add/update/rename/delete, independent copies, main and batch isolation, review/history preservation and draft restore.');
