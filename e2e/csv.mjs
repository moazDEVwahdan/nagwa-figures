import { addShape } from './helpers.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=process.argv[2]||'/tmp/figure-csv';mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4175'],{stdio:'ignore'});
let browser;
try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:4175')).ok)break;}catch{}await new Promise(r=>setTimeout(r,50));}
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1800,height:1100},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4175');await addShape(page,'Square');await page.getByLabel('File name').fill('baseline');
  await page.getByRole('button',{name:'CSV batch',exact:true}).click();
  await page.getByLabel('CSV content').fill('id,shape\nx,quad-square\ny,unknown');await page.getByRole('button',{name:'Preview CSV',exact:true}).click();
  assert.ok(await page.getByRole('alert').textContent());assert.equal(await page.getByRole('button',{name:'Import 1 images',exact:true}).isDisabled(),true);
  assert.equal(await page.locator('.layer').count(),1);
  // Download the exact template offered to users and exercise file input too.
  const templateEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download CSV template',exact:true}).click();
  const template=await templateEvent;await template.saveAs(join(out,'template.csv'));
  await page.getByLabel('CSV file').setInputFiles(join(out,'template.csv'));
  await page.getByRole('button',{name:'Import 4 images',exact:true}).waitFor();assert.equal(await page.getByRole('alert').count(),0);
  await page.screenshot({path:join(out,'csv-preview.png')});
  await page.getByRole('button',{name:'Import 4 images',exact:true}).click();assert.equal(await page.getByLabel('Batch image').inputValue(),'0');
  const field=(name)=>page.locator('label.field').filter({has:page.locator('span').filter({hasText:new RegExp(`^${name}$`)})}).locator('input');
  await field('Rotation').fill('30');await field('Rotation').press('Enter');await page.getByLabel('Reviewed',{exact:true}).check();
  await page.getByRole('button',{name:'Next image',exact:true}).click();assert.equal(await page.getByLabel('Batch image').inputValue(),'1');
  await page.getByRole('button',{name:'Midpoint',exact:true}).click();await page.locator('svg[data-lang="en"] line.hot').first().click({force:true});if(await page.getByRole('button',{name:'Done (Esc)',exact:true}).isVisible()) await page.getByRole('button',{name:'Done (Esc)',exact:true}).click();
  await page.getByRole('button',{name:'Previous image',exact:true}).click();assert.equal(await field('Rotation').inputValue(),'30');assert.equal(await page.getByLabel('Reviewed',{exact:true}).isChecked(),true);
  await page.getByRole('button',{name:'↶',exact:true}).click();await page.waitForFunction(()=>[...document.querySelectorAll('label.field')].find(l=>l.querySelector('span')?.textContent==='Rotation')?.querySelector('input')?.value==='0');assert.equal(await field('Rotation').inputValue(),'0');assert.equal(await page.getByLabel('Reviewed',{exact:true}).isChecked(),false);await page.getByRole('button',{name:'↷',exact:true}).click();
  await page.getByRole('button',{name:'Next image',exact:true}).click();assert.equal(await page.locator('.con-row').count(),1);
  await page.keyboard.press('Control+z');assert.equal(await page.locator('.con-row').count(),0);await page.keyboard.press('Control+y');assert.equal(await page.locator('.con-row').count(),1);
  await page.getByRole('button',{name:'Return to single image',exact:true}).click();assert.equal(await page.getByLabel('File name').inputValue(),'baseline');
  await page.getByRole('button',{name:'Resume batch',exact:true}).click();assert.equal(await page.getByLabel('Batch image').inputValue(),'1');
  const saveEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save',exact:true}).click();const save=await saveEvent;await save.saveAs(join(out,'batch.figure.json'));
  const saved=JSON.parse(readFileSync(join(out,'batch.figure.json'),'utf8'));assert.equal(saved.format,'nagwa-figure-batch');assert.equal(saved.rows[0].project.scene.shapes[0].rotation,30);assert.equal(saved.rows[1].project.scene.points.length,1);
  await page.getByLabel('Batch image').selectOption('2');assert.equal(await page.locator('svg[data-lang="en"] [data-solid="solid-cuboid"]').count(),1);
  await page.locator('input[type=file][accept=".json"]').setInputFiles(join(out,'batch.figure.json'));await page.waitForFunction(()=>document.querySelector('select[aria-label="Batch image"]')?.value==='1');
  await page.waitForTimeout(800);await page.reload();await page.waitForFunction(()=>document.querySelector('select[aria-label="Batch image"]')?.value==='1');assert.equal(await page.locator('.con-row').count(),1);
  const malformed=structuredClone(saved);malformed.rows[3].project.scene.viewScale=-1;writeFileSync(join(out,'invalid.json'),JSON.stringify(malformed));
  await page.locator('input[type=file][accept=".json"]').setInputFiles(join(out,'invalid.json'));await page.waitForTimeout(100);assert.equal(await page.getByLabel('Batch image').inputValue(),'1');assert.equal(await page.locator('.con-row').count(),1);
  await page.getByLabel('Batch export format').selectOption('both');
  const zipEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Export batch ZIP',exact:true}).click();const zip=await zipEvent;await zip.saveAs(join(out,'batch.zip'));
  const files=unzipSync(new Uint8Array(readFileSync(join(out,'batch.zip'))));assert.equal(Object.keys(files).length,18);assert.equal(JSON.parse(strFromU8(files['manifest.json'])).length,4);
  for(const [i,row] of saved.rows.entries())for(const lang of ['ar','en']){
    const name=row.project.settings.fileName;const png=files[`${name}_${lang}.png`];assert.ok(png);const dv=new DataView(png.buffer,png.byteOffset,png.byteLength);
    assert.equal(dv.getUint32(16),row.project.scene.canvas.w);assert.equal(dv.getUint32(20),row.project.scene.canvas.h);
    const svg=strFromU8(files[`${name}_${lang}.svg`]);assert.ok(svg.includes('data:font/woff2;base64,'));assert.ok(svg.includes(`data-lang="${lang}"`));
    if(i===2)writeFileSync(join(out,`cuboid_${lang}.png`),png);
  }
  assert.equal(JSON.parse(strFromU8(files['batch.figure.json'])).rows[1].project.scene.points.length,1);
  await page.getByLabel('Batch image').selectOption('2');await page.screenshot({path:join(out,'csv-review.png')});
  assert.deepEqual(errors,[]);console.log('PASS: CSV preview errors, template upload, per-row edits/review/undo, pause/resume, batch Save/Load/Autosave, transactional invalid load and bilingual PNG/SVG ZIP at each row size.');
}finally{await browser?.close();server.kill();}
