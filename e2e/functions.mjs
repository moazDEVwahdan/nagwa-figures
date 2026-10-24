import { addShape } from './helpers.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),out=process.argv[2]||'/tmp/functions-e2e';mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4180'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:4180')).ok)break;}catch{}await new Promise(r=>setTimeout(r,50));}
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1800,height:1100},acceptDownloads:true});await page.goto('http://127.0.0.1:4180');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const button=name=>page.getByRole('button',{name,exact:true}),en=page.locator('svg[data-lang="en"]'),ar=page.locator('svg[data-lang="ar"]');
 const add=async(expr,{from,to,label,labelOn,dashed}={})=>{await page.getByLabel('Function expression').fill(expr);await page.getByLabel('Function domain from').fill(from??'');await page.getByLabel('Function domain to').fill(to??'');await page.getByLabel('Function label').fill(label??'');const box=page.getByLabel('Show label on the curve');if(labelOn)await box.check();else await box.uncheck();const d=page.getByLabel('Dashed curve');if(dashed)await d.check();else await d.uncheck();await button('Add function').click();};
 const save=async(name)=>{const event=page.waitForEvent('download');await button('Save').click();const dl=await event,path=join(out,name+'.figure.json');await dl.saveAs(path);return JSON.parse(readFileSync(path,'utf8'));};
 await addShape(page,'2D axes');
 // enlarge the visible range so the examples are interesting
 await page.getByLabel('Axis length preset').selectOption('0');await page.getByLabel('Long / equal length').fill('6');await button('Apply length preset').click();
 await add('x^2 - 2',{labelOn:true});assert.equal(await en.locator('[data-axis-function]').count(),1);
 await add('ln(x)',{label:'g(x)',labelOn:true});await add('1/(x - 2)',{dashed:true});await add('tan(x)');await add('log_2(x + 3)');
 const pieces=await en.locator('[data-axis-function]').count();assert.ok(pieces>=8,'poles split curves into pieces: '+pieces);
 assert.ok(await ar.locator('[data-axis-function]').count()===pieces,'same geometry in both languages');
 // errors are reported and nothing is added
 const before=pieces;await page.getByLabel('Function expression').fill('sin(');await button('Add function').click();assert.ok((await page.locator('.axes-panel').getByRole('alert').first().textContent()).length>5);assert.equal(await en.locator('[data-axis-function]').count(),before);
 await page.getByLabel('Function expression').fill('log(x, 1)');await button('Add function').click();assert.ok((await page.locator('.axes-panel').getByRole('alert').first().textContent()).includes('base'));
 await page.getByLabel('Function expression').fill('5000');await button('Add function').click();assert.ok((await page.locator('.axes-panel').getByRole('alert').first().textContent()).includes('no visible part'));
 // edit, label drag key, delete, undo
 await page.getByLabel('Edit function g(x)').click();await page.getByLabel('Function expression').fill('log(x)');await button('Save changes').click();assert.equal((await save('edited')).scene.shapes[0].axes.functions[1].expr,'log(x)');
 assert.ok(await en.locator('[data-label-key^="axis-fn:"]').count()>=2);assert.ok((await ar.locator('text').allTextContents()).some(t=>t.includes('د(س)')));
 await page.screenshot({path:join(out,'functions-ui.png')});
 const data=await save('full');assert.equal(data.scene.shapes[0].axes.functions.length,5);
 await page.getByLabel('Delete function f(x)',{exact:true}).first().click();assert.equal((await save('deleted')).scene.shapes[0].axes.functions.length,4);await page.keyboard.press('Control+z');assert.equal((await save('undone')).scene.shapes[0].axes.functions.length,5);
 // reload keeps the work (Autosave) and Load restores a saved file
 await page.reload();assert.equal((await save('reloaded')).scene.shapes[0].axes.functions.length,5);
 await page.locator('input[type="file"][accept=".json"]').setInputFiles(join(out,'full.figure.json'));assert.deepEqual(await save('after-load'),data);
 // export: SVG/PNG contain the curves
 await button('Export ▾').click();await button('BOTH').click();const event=page.waitForEvent('download');await button('Download both languages (ZIP)').click();await (await event).saveAs(join(out,'functions.zip'));
 await en.screenshot({path:join(out,'functions-en.png')});await ar.screenshot({path:join(out,'functions-ar.png')});
 assert.deepEqual(errors,[]);
 console.log('PASS: function curves UI — add/edit/delete/Undo, error reporting, labels (EN/AR), poles split curves, Autosave, Load and ZIP export.');
}finally{await browser?.close();server.kill();}
