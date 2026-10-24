import { addShape } from './helpers.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),out=process.argv[2]||'/tmp/crossings-e2e';mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4183'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:4183')).ok)break;}catch{}await new Promise(r=>setTimeout(r,50));}
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1800,height:1100},acceptDownloads:true});await page.goto('http://127.0.0.1:4183');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const button=name=>page.getByRole('button',{name,exact:true}),en=page.locator('svg[data-lang="en"]');
 const save=async(name)=>{const event=page.waitForEvent('download');await button('Save').click();const dl=await event,path=join(out,name+'.figure.json');await dl.saveAs(path);return JSON.parse(readFileSync(path,'utf8'));};
 await addShape(page,'Scalene');
 // two medians
 await button('Midpoint').click();await en.locator('line.hot[data-hot="l"]').nth(1).click({force:true});
 await button('Midpoint').click();await en.locator('line.hot[data-hot="l"]').nth(2).click({force:true});
 let data=await save('mids');assert.equal(data.scene.points.length,2);
 const pointHot=async(i)=>{await button('Segment').click();return en.locator('[data-hot="p"]').nth(i);};
 // segment: vertex A (opposite side BC) to midpoint of BC, then B to midpoint of AC. Pick by refs.
 await button('Segment').click();await en.locator('[data-hot="p"]').first().click({force:true});await en.locator('[data-hot="p"]').filter({has:page.locator('xx')}).count();
 const refsOf=async()=>en.locator('[data-hot="p"]').evaluateAll(els=>els.map(e=>e.getAttribute('data-ref')));
 let refs=await refsOf();assert.ok(refs.length>=5,'vertices and midpoints are pickable: '+refs.length);
 const pick=async(ref)=>en.locator(`[data-hot="p"][data-ref='${ref}']`).click({force:true});
 await page.keyboard.press('Escape');
 const vertex=i=>refs.find(r=>r.includes('"i":'+i)&&r.includes('"s"')),mids=refs.filter(r=>r.includes('"p"'));
 await button('Segment').click();await pick(vertex(0));await pick(mids[0]);
 await button('Segment').click();await pick(vertex(1));await pick(mids[1]);
 data=await save('medians');assert.equal(data.scene.lines.length,2);
 // side tool: the crossing is highlighted when the pointer is near, and shows nothing special far away
 await button('Point on side').click();
 const spot=en.locator('[data-hot="x"]');assert.equal(await spot.count(),1,'exactly one crossing is offered');
 const box=await spot.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2;
 const fillAt=async(x,y)=>{await page.mouse.move(x,y);return spot.evaluate(e=>getComputedStyle(e).fill);};
 const near=await fillAt(cx+2,cy+2),far=await fillAt(cx+60,cy+60);
 assert.notEqual(near,far,'cursor near the crossing highlights it: '+near+' vs '+far);assert.ok(near.includes('0.28')||near.includes('79'),near);
 await page.mouse.move(cx+2,cy+2);await page.screenshot({path:join(out,'snap-hover.png'),clip:{x:cx-160,y:cy-160,width:320,height:320}});
 await page.mouse.move(cx+3,cy+3);await page.mouse.down();await page.mouse.up();
 data=await save('snapped');const crossPt=data.scene.points.find(p=>p.def.t==='cross');assert.ok(crossPt,'a point defined as an intersection was created');
 // move away from the crossing: normal point on a side (ratio), not a crossing
 await button('Point on side').click();
 assert.equal(await spot.count(),0,'the crossing is now a point; no further snap spot');
 const side=en.locator('line.hot[data-hot="l"]').first();
 const at=await side.evaluate(l=>{const m=l.ownerSVGElement.getScreenCTM(),f=.31,x=+l.getAttribute('x1')+(+l.getAttribute('x2')-+l.getAttribute('x1'))*f,y=+l.getAttribute('y1')+(+l.getAttribute('y2')-+l.getAttribute('y1'))*f;return {x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f};});
 await page.mouse.move(at.x,at.y);await page.mouse.down();await page.mouse.up();
 data=await save('plain');assert.ok(data.scene.points.some(p=>p.def.t==='ratio'&&p.name!==''&&p.def.k!==.5),'a normal point on the side was added elsewhere');
 assert.equal(data.scene.points.filter(p=>p.def.t==='cross').length,1);
 // the intersection point follows the figure when it changes
 await page.screenshot({path:join(out,'after.png')});
 assert.deepEqual(errors,[]);
 console.log('PASS: crossing snap — highlighted only near the crossing, creates an intersection point there, plain side point elsewhere.');
}finally{await browser?.close();server.kill();}
