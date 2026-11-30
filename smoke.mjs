import { chromium } from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('.');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.json':'application/json'};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);const path=p===root?resolve(root,'index.html'):p;if(!path.startsWith(root+sep))throw Error();res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');res.end(await readFile(path))}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await mkdir('audit-artifacts',{recursive:true});await page.goto('http://127.0.0.1:'+server.address().port);
 const wait=()=>page.waitForFunction(()=>document.querySelector('#kernelStatus').textContent.startsWith('Solid built'),{},{timeout:125000});
 await wait();assert.equal(await page.locator('#partTitle').textContent(),'Spur gear');await page.screenshot({path:'audit-artifacts/gear.png'});assert.match(await page.locator('#kernelStatus').textContent(),/CAD 0\.9\.0/);
 for(const type of ['plate','cylinder','washer','flange','block','gear']){await page.locator('[data-type="'+type+'"]').click();await wait();assert.equal(await page.locator('#loading').isHidden(),true)}
 await page.locator('#p-height').fill('20');assert.equal(await page.locator('[data-format="step"]').isDisabled(),true);await page.locator('#apply').click();await wait();
 assert.match(await page.locator('#stats').textContent(),/20\.00 mm/);
 for(const format of ['step','obj','stl']){const d=page.waitForEvent('download');await page.locator('[data-format="'+format+'"]').click();const dl=await d;const bytes=await readFile(await dl.path());await dl.saveAs('audit-artifacts/gear.'+(format==='step'?'step':format));assert.ok(bytes.length>100);if(format==='step')assert.ok(bytes.toString().includes('ISO-10303-21'));if(format==='obj')assert.match(bytes.toString(),/\nf /)}
 await page.locator('#prompt').fill('gear 24 teeth module 2 pressure angle 20 thickness 15 bore 10');await page.locator('#generate').click();await wait();assert.equal(await page.locator('#p-height').inputValue(),'15');
 await page.locator('#undo').click();await wait();assert.equal(await page.locator('#p-height').inputValue(),'20');
 await page.locator('#redo').click();await wait();assert.equal(await page.locator('#p-height').inputValue(),'15');
 await page.locator('#prompt').fill('vreu un con');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Cone',null,{timeout:125000});assert.equal(await page.locator('#p-height').inputValue(),'60');
 await page.locator('#prompt').fill('vreu un cub');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Cube',null,{timeout:125000});assert.equal(await page.locator('#p-side').inputValue(),'50');assert.match(await page.locator('#stats').textContent(),/50\.00 × 50\.00 × 50\.00 mm/);
 await page.locator('#prompt').fill('cub cu latura de 30 mm');await page.locator('#generate').click();await wait();assert.equal(await page.locator('#p-side').inputValue(),'30');
 await page.screenshot({path:'audit-artifacts/cube.png'});await page.locator('#prompt').fill('vreau doua cuburi');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='2 independent bodies',null,{timeout:125000});assert.equal(await page.locator('#f-0-side').inputValue(),'50');assert.equal(await page.locator('#f-1-side').inputValue(),'50');assert.match(await page.locator('#stats').textContent(),/110\.00 × 50\.00 × 50\.00 mm/);
 await page.screenshot({path:'audit-artifacts/two-cubes.png'});await page.locator('#prompt').fill('roata dintata');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Spur gear',null,{timeout:125000});assert.match(await page.locator('#aiStatus').textContent(),/no AI download/);await page.locator('#prompt').fill('vreau un ou');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Egg / ovoid',null,{timeout:125000});assert.equal(await page.locator('#p-height').inputValue(),'60');
 for(const type of ['frustum','sphere','egg','ellipsoid','custom']){await page.locator('[data-type="'+type+'"]').click();await wait();assert.ok(await page.locator('#loading').isHidden())}
 await page.locator('#f-0-length').fill('100');await page.locator('#apply').click();await wait();assert.match(await page.locator('#stats').textContent(),/100\.00 × 50\.00 × 12\.00 mm/);
 await page.locator('#examples button').first().click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Generative CAD plan',null,{timeout:125000});assert.match(await page.locator('#programEdit').inputValue(),/extrude/);await page.screenshot({path:'audit-artifacts/bracket.png'});await page.locator('#prompt').fill('tub diametru exterior 50 diametru interior 30 lungime 60');await page.locator('#generate').click();await wait();assert.match(await page.locator('#stats').textContent(),/50\.00 × 50\.00 × 60\.00 mm/);await page.screenshot({path:'audit-artifacts/tube.png'});
 for(const [index,name,extents] of [[1,'shaft','40.00 × 40.00 × 85.00 mm'],[3,'housing','100.00 × 70.00 × 30.00 mm']]){
  await page.locator('#examples button').nth(index).click();await wait();assert.ok((await page.locator('#stats').textContent()).includes(extents),name+': incorrect extents');
  await page.screenshot({path:'audit-artifacts/'+name+'.png'});const d=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const dl=await d;const bytes=await readFile(await dl.path());assert.ok(bytes.toString().includes('ISO-10303-21'));await dl.saveAs('audit-artifacts/'+name+'.step');
 }
 await page.locator('#imageMode').click();await page.locator('#generate').click();assert.match(await page.locator('#message').textContent(),/Enter a design brief|Attach a reference/);
 assert.deepEqual(errors,[]);console.log('Browser smoke passed: real Chromium CAD geometry, templates, cone, custom boolean features, independent bodies, gear routing, program parts, exact measured extents, edits, STEP/OBJ/STL downloads, image mode checks.');
}finally{await browser?.close();server.close()}
