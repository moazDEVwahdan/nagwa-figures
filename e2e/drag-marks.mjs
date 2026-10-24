import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {addShape} from './helpers.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),out=process.argv[2]||'/tmp/drag-marks';mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4179'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:4179')).ok)break;}catch{}await new Promise(r=>setTimeout(r,50));}
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});const page=await browser.newPage({viewport:{width:1800,height:1100},acceptDownloads:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4179');
 const button=name=>page.getByRole('button',{name,exact:true}),en=page.locator('svg[data-lang="en"]'),ar=page.locator('svg[data-lang="ar"]');
 const field=name=>page.locator('label.field').filter({has:page.locator('span').filter({hasText:new RegExp(`^${name}$`)})}).locator('input');
 const save=async name=>{const event=page.waitForEvent('download');await button('Save').click();const dl=await event,path=join(out,name+'.figure.json');await dl.saveAs(path);return JSON.parse(readFileSync(path,'utf8'));};
 await addShape(page,'Square');await field('Scale').fill('1200');await field('Scale').press('Enter');await button('Fit').click();assert.equal(Number(await field('Scale').inputValue()),1200);
 const handle=en.locator('[data-handle]').last(),box=await handle.boundingBox(),svgbox=await en.boundingBox(),center={x:svgbox.x+svgbox.width/2,y:svgbox.y+svgbox.height/2},start={x:box.x+box.width/2,y:box.y+box.height/2};
 await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(center.x+(start.x-center.x)*1.2,center.y+(start.y-center.y)*1.2,{steps:5});assert.ok(Number(await field('Scale').inputValue())>1200);
 // Release outside the image, then return without pressing: scaling must be over.
 await page.mouse.move(1790,1050,{steps:5});await page.mouse.up();const released=Number(await field('Scale').inputValue());await page.mouse.move(center.x,center.y,{steps:5});assert.equal(Number(await field('Scale').inputValue()),released);
 await page.locator('.workspace-heading h1').click();await page.keyboard.press('Control+z');await page.waitForTimeout(50);assert.equal(Number(await field('Scale').inputValue()),1200);
 // Losing capture or window focus also terminates a pressed drag.
 for(const reason of ['capture','blur','no-buttons']){
  await button('Fit').click();const b=await en.locator('[data-handle]').last().boundingBox();await en.locator('..').evaluate(frame=>frame.addEventListener('pointerdown',e=>window.dragPointer=e.pointerId,{once:true}));await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+20,b.y+b.height/2+20,{steps:3});
  if(reason==='capture')await en.locator('..').evaluate(frame=>frame.releasePointerCapture(window.dragPointer));
  if(reason==='blur')await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  if(reason==='no-buttons')await en.locator('..').evaluate(frame=>frame.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:window.dragPointer,buttons:0})));
  const stopped=Number(await field('Scale').inputValue());await page.mouse.move(b.x+b.width/2-25,b.y+b.height/2-25,{steps:4});assert.equal(Number(await field('Scale').inputValue()),stopped);await page.mouse.up();
 }
 // A fresh triangle is tested with both constructions from its right-angle vertex.
 await page.locator('.layer').first().click();await page.keyboard.press('Delete');await addShape(page,'Right');assert.equal(await en.locator('[data-right-mark]').count(),1);
 await save('base-triangle');
 for(const tool of ['Median of a triangle','Altitude of a triangle']){
  await page.locator('input[type="file"][accept=".json"]').setInputFiles(join(out,'base-triangle.figure.json'));await page.locator('.layer').first().click();await button(tool).click();await en.locator('[data-hot="p"]').nth(1).click({force:true});assert.equal(await en.locator('[data-right-mark]').count(),1);assert.equal(await ar.locator('[data-right-mark]').count(),1);
  await page.getByLabel('Hide marks split by constructions').check();assert.equal(await en.locator('[data-right-mark]').count(),0);await page.getByLabel('Hide marks split by constructions').uncheck();assert.equal(await en.locator('[data-right-mark]').count(),1);
 }
 await page.getByLabel('Hide marks split by constructions').check();const saved=await save('right-marks');await page.waitForTimeout(800);await page.reload();assert.equal(await en.locator('[data-right-mark]').count(),0);await page.locator('.layer').first().click();assert.equal(await page.getByLabel('Hide marks split by constructions').isChecked(),true);await page.locator('input[type="file"][accept=".json"]').setInputFiles(join(out,'right-marks.figure.json'));assert.deepEqual(await save('roundtrip'),saved);
 await page.locator('.layer').first().click();await page.getByLabel('Hide marks split by constructions').uncheck();await page.screenshot({path:join(out,'right-marks.png')});assert.deepEqual(errors,[]);
 console.log('PASS: scaling beyond 1000%, outside release, lost capture, blur, zero-button guard, one-step Undo, median/altitude right marks, optional suppression and bilingual Save/Load/Autosave.');
}finally{await browser?.close();server.kill();}
