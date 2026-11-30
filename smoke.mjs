import { chromium } from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('.');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.json':'application/json'};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);const path=p===root?resolve(root,'index.html'):p;if(!path.startsWith(root+sep))throw Error();res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');res.end(await readFile(path))}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const wait=()=>page.waitForFunction(()=>document.querySelector('#kernelStatus').textContent.startsWith('Solid built'),{},{timeout:125000});
 await wait();assert.equal(await page.locator('#partTitle').textContent(),'Spur gear');
 for(const type of ['plate','cylinder','washer','flange','block','gear']){await page.locator('[data-type="'+type+'"]').click();await wait();assert.equal(await page.locator('#loading').isHidden(),true)}
 await page.locator('#p-height').fill('20');assert.equal(await page.locator('[data-format="step"]').isDisabled(),true);await page.locator('#apply').click();await wait();
 assert.match(await page.locator('#stats').textContent(),/20\.00 mm/);
 for(const format of ['step','obj','stl']){const d=page.waitForEvent('download');await page.locator('[data-format="'+format+'"]').click();const dl=await d;const bytes=await readFile(await dl.path());assert.ok(bytes.length>100);if(format==='step')assert.ok(bytes.toString().includes('ISO-10303-21'));if(format==='obj')assert.match(bytes.toString(),/\nf /)}
 await page.locator('#prompt').fill('gear 24 teeth module 2 pressure angle 20 thickness 15 bore 10');await page.locator('#generate').click();await wait();assert.equal(await page.locator('#p-height').inputValue(),'15');
 await page.locator('#undo').click();await wait();assert.equal(await page.locator('#p-height').inputValue(),'20');
 await page.locator('#redo').click();await wait();assert.equal(await page.locator('#p-height').inputValue(),'15');
 await page.locator('#imageMode').click();await page.locator('#image').setInputFiles({name:'reference.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=','base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();assert.match(await page.locator('#message').textContent(),/requires connected/);
 await page.route('https://cad-test.example/api',async route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'}});const body=route.request().postDataJSON();assert.ok(body.image.startsWith('data:image/png'));return route.fulfill({json:{spec:{type:'washer',params:{diameter:50,bore:25,height:8}},notes:'Mock AI response',model:'test-mock'},headers:{'access-control-allow-origin':'*'}})});
 await page.locator('#settings').click();await page.locator('#endpoint').fill('https://cad-test.example/api');await page.locator('#token').fill('test-token');await page.locator('button[value=connect]').click();await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Ring / washer',null,{timeout:125000});assert.match(await page.locator('#message').textContent(),/Mock AI response/);
 assert.deepEqual(errors,[]);console.log('Browser smoke: six solids, parameter edit, STEP/OBJ/STL downloads, parser, undo/redo, attachment and MOCK multimodal response passed.');
}finally{await browser?.close();server.close()}
