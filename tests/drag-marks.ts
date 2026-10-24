import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {useStore} from '../src/core/store';
import {currentProject,projectText,loadProjectText} from '../src/core/project';
import {SceneSvg} from '../src/components/SceneSvg';
import {previewCsv} from '../src/core/csv';
const st=()=>useStore.getState();
const render=(lang:'ar'|'en')=>renderToStaticMarkup(createElement(SceneSvg,{data:currentProject().scene,lang}));
for(const tool of ['median','altitude']){
 st().clearAll();st().addShape('tri-right');const id=st().selectedId!;
 st().setTool(tool);st().pickTarget({kind:'point',ref:{s:id,i:1}});assert.equal(st().notice?.kind,'info');
 for(const lang of ['ar','en'] as const)assert.equal((render(lang).match(/data-right-mark=/g)||[]).length,1);
 st().patchShape(id,{hideSplitRightMarks:true});assert.equal((render('en').match(/data-right-mark=/g)||[]).length,0);
 st().undo();assert.equal((render('en').match(/data-right-mark=/g)||[]).length,1);st().redo();assert.equal((render('en').match(/data-right-mark=/g)||[]).length,0);
 const saved=projectText();loadProjectText(saved);assert.equal(projectText(),saved);assert.equal((render('en').match(/data-right-mark=/g)||[]).length,0);
 const bad=JSON.parse(saved);bad.scene.shapes[0].hideSplitRightMarks='yes';assert.throws(()=>loadProjectText(JSON.stringify(bad)));assert.equal(projectText(),saved);
 st().patchShape(id,{hideSplitRightMarks:false,showRightMarks:false});assert.equal((render('en').match(/data-right-mark=/g)||[]).length,0);
 st().patchShape(id,{scale:12,showRightMarks:true});const enlarged=projectText();loadProjectText(enlarged);assert.equal(st().shapes[0].scale,12);
}
assert.equal(previewCsv('id,shape,scale\nbig,quad-square,1200').issues.length,0);
console.log('PASS: median/altitude corner marks stay visible by default; optional suppression, global marks toggle, Undo/Redo, legacy-compatible persistence and scaling over 1000%.');
