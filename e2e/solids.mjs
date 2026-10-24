import { addShape } from './helpers.mjs';
/** Browser smoke test. Run with Vite preview on port 4174 and Playwright installed.
 * CHROME_PATH=/path/to/chromium PLAYWRIGHT_MODULE=playwright node e2e/solids.mjs [output_dir]
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = process.argv[2] || '/tmp/figure-e2e'; mkdirSync(out, { recursive: true });
const server = process.env.FIGURE_START_SERVER ? spawn(process.execPath, ['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174'], { stdio:'ignore' }) : null;
if (server) {
 for (let i=0;i<100;i++) { try { const response=await fetch('http://127.0.0.1:4174'); if(response.ok)break; } catch {} await new Promise(r=>setTimeout(r,50)); }
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true, args: process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : ['--no-sandbox','--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1050 }, acceptDownloads: true });
  const errors = [];page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.FIGURE_URL || 'http://127.0.0.1:4174');
  const shape = (lang, id) => page.locator(`svg[data-lang="${lang}"] g[data-solid="${id}"]`).first();
  const edges = (lang,id) => shape(lang,id).locator('[data-solid-edge]');
  const coords = async locator => [Number(await locator.getAttribute('x')), Number(await locator.getAttribute('y'))];
  const drag = async (locator, dx, dy) => {
    const b = await locator.boundingBox(); assert.ok(b);
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:8});await page.mouse.up();
  };
  await addShape(page,'Cube');
  await page.waitForTimeout(100);
  assert.equal(await edges('en','solid-cube').count(),12);
  assert.equal(await shape('en','solid-cube').locator('[data-hidden="1"]').count(),3);
  const arLabel=shape('ar','solid-cube').locator('text[data-label-key="v2"]');
  const enLabel=shape('en','solid-cube').locator('text[data-label-key="v2"]');
  const a0=await coords(arLabel),e0=await coords(enLabel);
  await drag(arLabel,35,25);assert.deepEqual(await coords(arLabel),a0); // lock
  await page.getByRole('button',{name:'🔒 Locked',exact:true}).click();
  await page.getByRole('button',{name:'Linked labels',exact:true}).click();
  await drag(arLabel,35,25);assert.notDeepEqual(await coords(arLabel),a0);assert.deepEqual(await coords(enLabel),e0);
  await page.keyboard.press('Control+z');assert.deepEqual(await coords(arLabel),a0);
  await page.keyboard.press('Control+y');assert.notDeepEqual(await coords(arLabel),a0);
  await page.getByLabel('Show hidden edges (dashed)',{exact:true}).uncheck();
  assert.equal(await edges('en','solid-cube').count(),9);
  await page.getByRole('button',{name:'Isometric',exact:true}).click();
  await page.getByRole('button',{name:'180°',exact:true}).first().click();
  await page.getByLabel('Show hidden edges (dashed)',{exact:true}).check();
  await page.getByLabel('Space diagonal',{exact:true}).check();
  await page.getByRole('button',{name:'Fill guide lengths',exact:true}).click();
  assert.equal(await shape('en','solid-cube').locator('[data-solid-guide="diagonal"]').count(),1);
  await page.getByRole('button',{name:'Fill from dimensions',exact:true}).click();
  // Save and restore the complete project through the UI.
  const saveEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save',exact:true}).click();
  const project=await saveEvent;await project.saveAs(join(out,'cube.figure.json'));
  const saved=JSON.parse(readFileSync(join(out,'cube.figure.json'),'utf8'));
  assert.equal(saved.scene.shapes[0].solid.yaw,180);assert.equal(saved.settings.separateLabels,true);
  await addShape(page,'Sphere');
  await page.locator('input[type=file][accept=".json"]').setInputFiles(join(out,'cube.figure.json'));
  await page.waitForFunction(()=>document.querySelectorAll('.layer').length===1);
  assert.equal(await page.locator('.layer').count(),1);assert.equal(await edges('en','solid-cube').count(),12);
  await page.waitForTimeout(800);await page.reload();await page.waitForTimeout(300);
  assert.equal(await edges('en','solid-cube').count(),12);assert.equal(await page.getByRole('button',{name:'Separate labels',exact:true}).count(),1);
  await page.screenshot({path:join(out,'cube-ui.png')});
  // Export both languages as PNG + SVG. The embedded fonts must render successfully.
  await page.getByRole('button',{name:'Export ▾',exact:true}).click();
  await page.getByRole('button',{name:'BOTH',exact:true}).click();
  const zipEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download both languages (ZIP)',exact:true}).click();
  const zip=await zipEvent;await zip.saveAs(join(out,'cube.zip'));
  await addShape(page,'Cube'); // selected duplicate then remove it and original
  await page.keyboard.press('Delete');await page.locator('.layer').first().click();await page.keyboard.press('Delete');
  const solids=[['Cuboid','solid-cuboid'],['Prism','solid-prism'],['Pyramid','solid-pyramid'],['Cylinder','solid-cylinder'],['Cone','solid-cone'],['Sphere','solid-sphere']];
  for(const [name,id] of solids){
    await addShape(page,name);
    assert.equal(await shape('en',id).count(),1);assert.equal(await shape('ar',id).count(),1);
    if(name==='Prism'||name==='Pyramid'){
      await page.getByLabel('Base sides').selectOption('6');
      assert.equal(await edges('en',id).count(),name==='Prism'?18:12);
    }
    for(const label of ['Height','Radius']){
      const checkbox=page.locator('label.check').filter({hasText:new RegExp(`^${label}$`)}).locator('input[type=checkbox]');
      if(await checkbox.count())await checkbox.check();
    }
    const guides=page.getByRole('button',{name:'Fill guide lengths',exact:true});if(await guides.count())await guides.click();
    if(name==='Cylinder'||name==='Cone'||name==='Sphere')await page.getByLabel(name==='Sphere'?'Show centre':'Show base centre',{exact:true}).check();
    await page.screenshot({path:join(out,`${id}-ui.png`)});
    const geom=await shape('en',id).locator('line,polyline').evaluateAll(nodes=>nodes.map(n=>n.outerHTML));
    const geomAR=await shape('ar',id).locator('line,polyline').evaluateAll(nodes=>nodes.map(n=>n.outerHTML));
    assert.deepEqual(geom,geomAR);
    const hidden=await shape('en',id).locator('[data-hidden="1"]').count();assert.ok(hidden>0);
    await page.getByLabel('Show hidden edges (dashed)',{exact:true}).uncheck();assert.equal(await shape('en',id).locator('[data-hidden="1"]').count(),0);
    await page.locator('.layer.on').click();await page.keyboard.press('Delete');
  }
  // Real 3D midpoint and segment through hotspots.
  await addShape(page,'Cube');
  await page.getByRole('button',{name:'Midpoint',exact:true}).click();
  await page.locator('svg[data-lang="en"] line.hot').first().click({force:true});
  assert.equal(await page.locator('.con-row').count(),1);
  if(await page.getByRole('button',{name:'Done (Esc)',exact:true}).isVisible()) await page.getByRole('button',{name:'Done (Esc)',exact:true}).click();
  await page.getByRole('button',{name:'Segment',exact:true}).click();
  const hot=page.locator('svg[data-lang="en"] circle.hot-pt');
  await hot.nth(0).click({force:true});await hot.nth(6).click({force:true});
  assert.equal(await page.locator('.con-row').count(),2);
  if(await page.getByRole('button',{name:'Done (Esc)',exact:true}).isVisible()) await page.getByRole('button',{name:'Done (Esc)',exact:true}).click();
  await page.getByRole('button',{name:'Fill lengths',exact:true}).click();
  const lineText=page.locator('.con-row').last().locator('input.txt');await page.waitForFunction(() => [...document.querySelectorAll('.con-row input.txt')].some(e => e.value === '8.66'));assert.equal(await lineText.inputValue(),'8.66');
  // Proportional font size responds to shape scale and the percentage slider.
  const label=shape('en','solid-cube').locator('text[data-label-key="v0"]');
  const originalFont=Number(await label.getAttribute('font-size'));
  const scaleInput=page.locator('label.field').filter({has:page.locator('span').filter({hasText:/^Scale$/})}).locator('input');
  await scaleInput.fill('50');await scaleInput.press('Enter');
  assert.ok(Math.abs(Number(await label.getAttribute('font-size'))-originalFont/2)<1e-6);
  await page.locator('.sec-head').filter({hasText:'Style'}).click();
  const sizeSlider=page.locator('label.slider').filter({hasText:'Label size'}).locator('input');
  await sizeSlider.fill('76');
  assert.ok(Math.abs(Number(await label.getAttribute('font-size'))-originalFont)<1e-6);
  await sizeSlider.fill('38');
  // Point from a point is now enabled on solids, with a persisted physical plane.
  await page.getByRole('button',{name:'Point from a point',exact:true}).click();
  await page.getByLabel('3D construction plane').selectOption('xz');
  await page.getByLabel('Angle',{exact:true}).fill('35');await page.getByLabel('Dist.',{exact:true}).fill('2');
  await page.locator('svg[data-lang="en"] circle.hot-pt').nth(0).click({force:true});
  if(await page.getByRole('button',{name:'Done (Esc)',exact:true}).isVisible()) await page.getByRole('button',{name:'Done (Esc)',exact:true}).click();
  const saveNewEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save',exact:true}).click();
  const saveNew=await saveNewEvent;await saveNew.saveAs(join(out,'spatial.figure.json'));
  const spatial=JSON.parse(readFileSync(join(out,'spatial.figure.json'),'utf8'));
  assert.equal(spatial.scene.points.at(-1).def.t,'offset');assert.equal(spatial.scene.points.at(-1).def.plane,'xz');
  assert.equal(spatial.scene.points.at(-1).def.dist,2);assert.equal(spatial.scene.lines.length,2);
  await page.locator('input[type=file][accept=".json"]').setInputFiles(join(out,'spatial.figure.json'));
  await page.waitForTimeout(800);await page.reload();await page.waitForTimeout(200);
  assert.ok(await page.locator('svg[data-lang="en"] text[data-con]').count()>=2);
  // Multiple shapes retain different font sizes instead of sharing one pixel size.
  await addShape(page,'Cube');
  const groups=page.locator('svg[data-lang="en"] g[data-solid="solid-cube"]');
  const font1=Number(await groups.nth(0).locator('text[data-label-key="v0"]').getAttribute('font-size'));
  const font2=Number(await groups.nth(1).locator('text[data-label-key="v0"]').getAttribute('font-size'));
  assert.ok(Math.abs(font2/font1-2)<1e-6);
  await page.screenshot({path:join(out,'proportional-labels-ui.png')});
  // Round-solid circle tools are reachable through their projected base rims.
  await addShape(page,'Cylinder');
  await page.getByRole('button',{name:'Radius',exact:true}).click();
  const rim=page.locator('svg[data-lang="en"] line.hot[data-hot="c"]').nth(10);
  await rim.click({force:true});if(await page.getByRole('button',{name:'Done (Esc)',exact:true}).isVisible()) await page.getByRole('button',{name:'Done (Esc)',exact:true}).click();
  const roundEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save',exact:true}).click();
  const round=await roundEvent;await round.saveAs(join(out,'round.figure.json'));
  const rd=JSON.parse(readFileSync(join(out,'round.figure.json'),'utf8'));
  assert.equal(rd.scene.points.at(-1).def.t,'circ');assert.equal(rd.scene.shapes.at(-1).center.show,true);
  assert.deepEqual(errors,[]);
  console.log('PASS: browser solid controls, separate/locked labels, undo/redo, Save/Load/Autosave restore, all seven solids, bilingual geometry, 3D hotspots and offset/circle tools, proportional labels and slider, true construction lengths and PNG/SVG ZIP export.');
} finally { await browser.close(); server?.kill(); }
