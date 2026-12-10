import { chromium } from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {RELEASE,LABEL} from './version-100.mjs';
const root=resolve('.');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.json':'application/json'};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);const path=p===root?resolve(root,'index.html'):p;if(!path.startsWith(root+sep))throw Error();res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');res.end(await readFile(path))}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:1280,height:720}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await mkdir('audit-artifacts',{recursive:true});await page.goto('http://127.0.0.1:'+server.address().port+'/?audit=1');
 const wait=()=>page.waitForFunction(()=>document.querySelector('#kernelStatus').textContent.startsWith('Solid built'),{},{timeout:125000});
 await wait();assert.equal(await page.locator('#partTitle').textContent(),'Spur gear');await page.screenshot({path:'audit-artifacts/gear.png'});assert.ok((await page.locator('#kernelStatus').textContent()).includes('CAD '+RELEASE));assert.equal(await page.locator('header .version').textContent(),LABEL);
 await page.locator('#p-module').fill('3');
 await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('78.00'),null,{timeout:30000});
 assert.equal(await page.locator('#p-module').inputValue(),'3');
 await page.locator('#p-module').fill('');
 await page.waitForFunction(()=>document.querySelector('#kernelStatus').textContent.includes('Invalid dimensions'),null,{timeout:10000});
 assert.match(await page.locator('#stats').textContent(),/78\.00/);
 await page.locator('#liveDimensions').uncheck();
 await page.locator('#p-module').fill('2');
 await page.locator('#apply').click();await wait();
 await page.waitForFunction(()=>document.querySelector('#stats').textContent.includes('52.00'),null,{timeout:30000});
 console.log('Live dimension update, temporary invalid input and manual fallback passed.');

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
 // A simulated provider exercises the actual browser + CAD preflight, not real LLM inference.
 await page.locator('#textMode').click();
 let calls=0;const fixPlan=offset=>({type:'program',params:{},steps:[
 {id:'s1',op:'extrude',args:[8],refs:[],points:[[-40,-20],[40,-20],[0,20]]},
 {id:'s2',op:'cylinder',args:[8,10],refs:[],points:[]},
 {id:'s3',op:'translate',args:[offset,-5,-1],refs:['s2'],points:[]},
 {id:'s4',op:'cut',args:[],refs:['s1','s3'],points:[]}],result:'s4'});
 await page.route('https://cad-audit.example/api',async route=>{
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const payload=route.request().postDataJSON();calls++;
  if(calls>1)assert.ok(payload.repair);
  const spec=fixPlan(calls===2?300:0);
  if(calls===1)spec.steps[0].points=[[0,0],[10,10],[0,10],[10,0]];
  return route.fulfill({json:{spec,model:'audit-mock',notes:'Simulated provider only'},headers});
 });
 await page.locator('#settings').click();await page.locator('#engineMode').selectOption('cloud');await page.locator('#cloudURL').fill('https://cad-audit.example/api');await page.locator('#cloudToken').fill('test-token');await page.locator('button[value=connect]').click();
 await page.locator('#prompt').fill('Generate a triangular support with a through hole of diameter 8 mm and thickness 8 mm');
 await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#message').textContent.startsWith('New model generated and displayed.'),null,{timeout:125000});await wait();
 assert.equal(calls,3);assert.ok(await page.locator('#proposalPanel').isHidden());assert.ok(await page.locator('#generationState').isHidden());
 assert.match(await page.locator('#stats').textContent(),/80\.00 × 40\.00 × 8\.00 mm/);await page.screenshot({path:'audit-artifacts/repair-preflight.png'});
 const v=await page.locator('#viewport').boundingBox();assert.ok(v.y>=0&&v.y+v.height<=720&&v.height>100,'Viewport clipped');
 // Actual independent body selection, color, exact coordinates, rotation and pointer drag.
 await page.locator('#prompt').fill('vreau doua cuburi');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='2 independent bodies');
 await page.locator('#selectTool').click();
 const p2=await page.evaluate(()=>window.__cadAudit.screen(1));await page.mouse.click(...p2);
 assert.equal(await page.locator('#bodySelect').inputValue(),'1');
 await page.locator('#pieceColor').fill('#ff3355');await page.locator('#pieceColor').dispatchEvent('change');await wait();
 await page.locator('aside.right .precise summary').filter({hasText:'Exact position / rotation'}).click();await page.locator('#pose0').fill('70');await page.locator('#pose1').fill('15');await page.locator('#pose2').fill('25');await page.locator('#pose5').fill('45');await page.locator('#poseApply').click();await wait();
 const pos=await page.evaluate(()=>window.__cadAudit.pose());
 assert.equal(pos[0].color,'#b6cfbe');assert.equal(pos[1].color,'#ff3355');assert.ok(Math.abs(pos[1].rotation[2]-Math.sin(Math.PI/8))<.0001);
 await page.locator('#fit').click();await page.locator('#moveTool').click();await page.screenshot({path:'audit-artifacts/move-gizmo.png'});
 // Find X-axis handle by hovering projected axis positions (actual TransformControls pointer events).
 const center=await page.evaluate(()=>window.__cadAudit.screen(1));const endpoint=await page.evaluate(()=>window.__cadAudit.screen(1,[50,0,0]));let handle=null;
 for(let j=10;j<200;j+=3){const q=[center[0]+(endpoint[0]-center[0])*j/100,center[1]+(endpoint[1]-center[1])*j/100];await page.mouse.move(...q);if(await page.evaluate(()=>window.__cadAudit.axis())==='X'){handle=q;break}}
 assert.ok(handle,'X gizmo axis not pickable');await page.mouse.down();await page.mouse.move(handle[0]+(endpoint[0]-center[0])*.4,handle[1]+(endpoint[1]-center[1])*.4,{steps:10});await page.mouse.up();await wait();
 const moved=await page.evaluate(()=>window.__cadAudit.pose());assert.ok(Math.abs(moved[1].offset[0]-pos[1].offset[0])>1,'Drag must move selected body');assert.ok(Math.abs(moved[1].offset[1]-pos[1].offset[1])<.001);
 await page.locator('#rotateTool').click();await page.screenshot({path:'audit-artifacts/rotate-gizmo.png'});
 for(const format of ['step','obj','stl']){const d=page.waitForEvent('download');await page.locator('[data-format="'+format+'"]').click();const dl=await d;await dl.saveAs('audit-artifacts/placed.'+format)}
 const projectD=page.waitForEvent('download');await page.locator('#save').click();const project=await projectD;const saved=JSON.parse(await readFile(await project.path(),'utf8'));assert.equal(saved.spec.placements[1].color,'#ff3355');await project.saveAs('audit-artifacts/placed.json');
 await page.locator('#undo').click();await wait();assert.ok(Math.abs((await page.evaluate(()=>window.__cadAudit.pose()))[1].offset[0]-pos[1].offset[0])<.001);
 await page.locator('#redo').click();await wait();assert.ok(Math.abs((await page.evaluate(()=>window.__cadAudit.pose()))[1].offset[0]-moved[1].offset[0])<.001);
 await page.locator('#projectFile').setInputFiles('audit-artifacts/placed.json');await wait();assert.equal(await page.locator('#pieceColor').inputValue(),'#ff3355');

 // Rotate by actually dragging a colored rotation ring, not only entering an angle.
 await page.locator('#fit').click();await page.locator('#rotateTool').click();
 const ringCenter=await page.evaluate(()=>window.__cadAudit.screen(1));let ring=null;
 const beforeRot=(await page.evaluate(()=>window.__cadAudit.pose()))[1];
 for(let rad=24;rad<=94&&!ring;rad+=5)for(let angle=0;angle<360;angle+=15){
  const ang=angle*Math.PI/180,q=[ringCenter[0]+Math.cos(ang)*rad,ringCenter[1]+Math.sin(ang)*rad];await page.mouse.move(...q);
  if(['X','Y','Z'].includes(await page.evaluate(()=>window.__cadAudit.axis()))){ring={q,ang};break}
 }
 assert.ok(ring,'Colored rotation ring not pickable');await page.mouse.down();await page.mouse.move(ring.q[0]-Math.sin(ring.ang)*36,ring.q[1]+Math.cos(ring.ang)*36,{steps:10});await page.mouse.up();await wait();
 const afterRot=(await page.evaluate(()=>window.__cadAudit.pose()))[1];
 const dot=Math.abs(beforeRot.rotation.reduce((s,x,i)=>s+x*afterRot.rotation[i],0));assert.ok(dot<.99999,'Rotation ring drag did not rotate body');
 const ringCenterAfter=await page.evaluate(()=>window.__cadAudit.screen(1));assert.ok(Math.hypot(ringCenterAfter[0]-ringCenter[0],ringCenterAfter[1]-ringCenter[1])<.1,'Rotation must keep center fixed');
 await page.screenshot({path:'audit-artifacts/rotated-by-drag.png'});
 const rotD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const rotFile=await rotD;await rotFile.saveAs('audit-artifacts/rotated-by-drag.step');
 console.log('Placement audit: selection, color, numeric rotation, actual translation AND rotation pointer drags, undo/redo, save/reopen, CAD exports.');
 // Exact reported request. Conceptual car is deterministic, not live inference.
 await page.locator('#prompt').fill('genereaza o masina din forme geometrice');await page.locator('#generate').click();await wait();
 assert.equal(await page.locator('#partTitle').textContent(),'Generative CAD plan');assert.match(await page.locator('#aiStatus').textContent(),/Smart CAD · no AI download/);assert.match(await page.locator('#stats').textContent(),/120\.00 × 82\.00 × 58\.00 mm/);
 assert.match(await page.locator('#message').textContent(),/Conceptual car, not AI output/);await page.locator('#selectTool').click();await page.locator('#fit').click();await page.screenshot({path:'audit-artifacts/geometric-car.png'});
 const carD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const carFile=await carD;await carFile.saveAs('audit-artifacts/geometric-car.step');
 // Reported scenario: replace old gear, directly display new rhombus, export.
 await page.locator('[data-type="gear"]').click();await wait();
 await page.locator('#prompt').fill('fa un romb');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Rhombus prism');await wait();
 assert.match(await page.locator('#stats').textContent(),/60\.00 × 40\.00 × 10\.00 mm/);assert.match(await page.locator('#aiStatus').textContent(),/Smart CAD · no AI download/);assert.ok(await page.locator('#generationState').isHidden());
 await page.locator('#fit').click();await page.screenshot({path:'audit-artifacts/rhombus.png'});
 const rombD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const rombFile=await rombD;await rombFile.saveAs('audit-artifacts/rhombus.step');
 // An actual clarification should explicitly label old geometry, not pretend a model was generated.
 await page.unroute('https://cad-audit.example/api');
 await page.route('https://cad-audit.example/api',async route=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'};
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
 return route.fulfill({json:{question:'What is the outer diameter?',model:'audit-mock'},headers});
 });
 await page.locator('#prompt').fill('Design a custom industrial bearing assembly');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#generationState').textContent==='Generation failed — previous model shown');
 assert.equal(await page.locator('#partTitle').textContent(),'Rhombus prism');assert.match(await page.locator('#message').textContent(),/CAD_OUTPUT_QUESTION/);
 console.log('Direct generation audit: text proposal auto-applied, reported rhombus replaced gear, clarification retains labeled old model.');
 // DEL removes the current solid, keeps inputs safe, and supports empty history.
 await page.locator('#prompt').fill('fa un romb');await page.locator('#generate').click();await wait();
 await page.locator('#prompt').focus();await page.keyboard.press('Delete');assert.equal(await page.locator('#partTitle').textContent(),'Rhombus prism');
 await page.locator('#moveTool').click();await page.keyboard.press('Delete');await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Empty workspace');
 assert.ok(await page.locator('[data-format="step"]').isDisabled());assert.ok(await page.locator('#apply').isDisabled());await page.screenshot({path:'audit-artifacts/empty-workspace.png'});
 await page.locator('#undo').click();await wait();assert.equal(await page.locator('#partTitle').textContent(),'Rhombus prism');
 await page.locator('#redo').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Empty workspace');
 const emptyD=page.waitForEvent('download');await page.locator('#save').click();const emptyFile=await emptyD;await emptyFile.saveAs('audit-artifacts/empty-project.json');assert.equal(JSON.parse(await readFile(await emptyFile.path(),'utf8')).spec,null);
 await page.locator('#prompt').fill('vreau doua cuburi');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='2 independent bodies');await wait();
 await page.locator('#bodySelect').selectOption('0');await page.locator('#deleteBody').click();await wait();assert.match(await page.locator('#stats').textContent(),/50\.00 × 50\.00 × 50\.00 mm/);assert.equal(await page.locator('#bodySelect option').count(),1);
 await page.locator('#undo').click();await wait();assert.equal(await page.locator('#bodySelect option').count(),2);
 await page.locator('#projectFile').setInputFiles('audit-artifacts/empty-project.json');await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Empty workspace');
 console.log('Delete audit: actual DEL key, protected text input, empty scene, disabled export, undo/redo, individual body deletion, save/reopen empty project.');
 // Reported prism request, then edit base side and height without JSON.
 await page.locator('#prompt').fill('fa o prisma');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Triangular prism');await wait();
 assert.match(await page.locator('#aiStatus').textContent(),/Smart CAD · no AI download/);assert.equal(await page.locator('#dim-height').inputValue(),'50');
 await page.locator('#dim-side').fill('60');await page.locator('#dim-height').fill('80');await page.locator('#apply').click();await wait();assert.match(await page.locator('#stats').textContent(),/60\.00 × 51\.96 × 80\.00 mm/);assert.ok(await page.locator('#programEdit').isHidden());await page.screenshot({path:'audit-artifacts/prism-dimensions.png'});
 const prismD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const prism=await prismD;await prism.saveAs('audit-artifacts/prism-edited.step');
 await page.locator('#prompt').fill('fa un romb');await page.locator('#generate').click();await wait();await page.locator('#dim-d1').fill('90');await page.locator('#dim-d2').fill('30');await page.locator('#dim-height').fill('7');await page.locator('#apply').click();await wait();assert.match(await page.locator('#stats').textContent(),/90\.00 × 30\.00 × 7\.00 mm/);
 console.log('Demo-first audit: automatic prism, linked numerical side/height, rhombus diagonals, real STEP export, JSON hidden.');
 // Novel designs not in the fast router; these plans were authored by an external AI, not local inference.
 await page.locator('#prompt').fill('fa o casca');await page.locator('#externalPlan').click();await page.locator('#externalJSON').fill("{\"s\":[{\"o\":\"sphere\",\"a\":[100],\"r\":[],\"p\":[]},{\"o\":\"sphere\",\"a\":[90],\"r\":[],\"p\":[]},{\"o\":\"cut\",\"a\":[],\"r\":[1,2],\"p\":[]},{\"o\":\"box\",\"a\":[120,120,60],\"r\":[],\"p\":[]},{\"o\":\"translate\",\"a\":[0,0,-60],\"r\":[4],\"p\":[]},{\"o\":\"cut\",\"a\":[],\"r\":[3,5],\"p\":[]}],\"n\":\"Simplified hollow helmet demonstration: outside diameter 100 mm, wall 5 mm, open bottom. Not certified protective equipment.\"}");await page.locator('#buildExternal').click();await page.waitForFunction(()=>document.querySelector('#aiStatus').textContent.startsWith('Imported AI plan'));await wait();assert.match(await page.locator('#stats').textContent(),/100\.00 × 100\.00 × 50\.00 mm|99\.\d+ × 99\.\d+ × 50\.00 mm/);
 await page.locator('#selectTool').click();await page.locator('#fit').click();await page.screenshot({path:'audit-artifacts/novel-helmet.png'});
 const helmetD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const helmetFile=await helmetD;await helmetFile.saveAs('audit-artifacts/novel-helmet.step');
 await page.locator('#prompt').fill('Generate a spool');await page.locator('#externalPlan').click();await page.locator('#externalJSON').fill("{\"s\":[{\"o\":\"revolve\",\"a\":[],\"r\":[],\"p\":[[6,0],[30,0],[30,6],[15,6],[15,34],[30,34],[30,40],[6,40]]}],\"n\":\"Spool: 60 mm flanges, 30 mm core, 40 mm length, 12 mm axial hole.\"}");await page.locator('#buildExternal').click();await page.waitForFunction(()=>!document.querySelector('#externalDialog').open);await wait();
 assert.match(await page.locator('#stats').textContent(),/60\.00 × 60\.00 × 40\.00 mm|59\.\d+ × 59\.\d+ × 40\.00 mm/);await page.screenshot({path:'audit-artifacts/novel-spool.png'});
 console.log('Novel plan import audit: helmet and spool, actual browser solids, external AI plans not local inference.');
 // Mock only the local neural worker; actual browser CAD validation, ranking and export.
 await page.route('**/ai-worker-097.mjs',route=>route.fulfill({contentType:'text/javascript',body:"import {decodeFlatPlan} from './flat-plan-097.mjs';\nself.onmessage=({data})=>{try{let raw;if(data.modelChoice==='coder')raw=JSON.stringify({s:[{o:'cube',v:[30]}],n:'Wrong overall size'});else if(data.modelChoice==='strong')raw=\"{\\\"s\\\":[{\\\"o\\\":\\\"revolve\\\",\\\"v\\\":[130,0,150,0,150,20,130,20]},{\\\"o\\\":\\\"cylinder\\\",\\\"v\\\":[70,20]},{\\\"o\\\":\\\"box\\\",\\\"v\\\":[110,18,20]},{\\\"o\\\":\\\"translate\\\",\\\"v\\\":[3,82,0,0]},{\\\"o\\\":\\\"rotate\\\",\\\"v\\\":[4,120,0,0,0,0,0,1]},{\\\"o\\\":\\\"rotate\\\",\\\"v\\\":[4,240,0,0,0,0,0,1]},{\\\"o\\\":\\\"add\\\",\\\"v\\\":[1,4]},{\\\"o\\\":\\\"add\\\",\\\"v\\\":[7,5]},{\\\"o\\\":\\\"add\\\",\\\"v\\\":[8,6]},{\\\"o\\\":\\\"add\\\",\\\"v\\\":[9,2]}],\\\"n\\\":\\\"Demonstration steering wheel, three spokes; not for vehicle use.\\\"}\";else raw=JSON.stringify({s:[{o:'cube',v:[20]},{o:'cut',v:[1,1,7]}],n:'Malformed'});self.postMessage({id:data.id,ok:true,result:{...decodeFlatPlan(raw),model:'audit-'+data.modelChoice}})}catch(e){self.postMessage({id:data.id,ok:false,error:e.message})}};"}));
 await page.locator('#settings').click();await page.locator('#engineMode').selectOption('auto');await page.locator('#modelChoice').selectOption('ensemble');await page.locator('button[value=connect]').click();
 await page.locator('#prompt').fill('genereaza un volan de masina, gabarit 300 x 300 x 20 mm');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#aiStatus').textContent==='Local ensemble · 1/3 valid',null,{timeout:125000});await wait();
 assert.match(await page.locator('#message').textContent(),/audit-strong/);assert.equal(await page.locator('#candidateSelect option').count(),1);await page.locator('#fit').click();await page.screenshot({path:'audit-artifacts/steering-wheel-ensemble.png'});
 const wheelD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const wheelFile=await wheelD;await wheelFile.saveAs('audit-artifacts/steering-wheel-ensemble.step');
 console.log('Ensemble regression: wrong measured size and malformed vector rejected, valid multi-operation steering wheel selected and STEP exported. Mock neural outputs only.');
 // Actual browser raster upload, tracing, hole review, dimensions, CAD and STEP.
 const drawingPng=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=480;c.height=360;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,480,360);g.strokeStyle='black';g.lineWidth=4;g.strokeRect(50,50,380,260);g.beginPath();g.arc(140,180,40,0,2*Math.PI);g.stroke();g.beginPath();g.arc(140,180,56,0,2*Math.PI);g.stroke();g.beginPath();g.moveTo(270,152);g.lineTo(354,152);g.arc(354,180,28,-Math.PI/2,Math.PI/2);g.lineTo(270,208);g.arc(270,180,28,Math.PI/2,Math.PI*1.5);g.closePath();g.stroke();g.strokeStyle='#c8c8c8';g.lineWidth=1;g.beginPath();g.moveTo(20,180);g.lineTo(460,180);g.stroke();g.fillStyle='black';g.font='12px sans-serif';g.fillText('Ø40',100,24);return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#imageMode').click();await page.locator('#prompt').fill('');await page.locator('#image').setInputFiles({name:'synthetic-drawing.png',mimeType:'image/png',buffer:Buffer.from(drawingPng,'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingTraceStatus').textContent.includes('2 candidate openings'),null,{timeout:30000});
 assert.equal(await page.locator('#traceHoles input').count(),2);await page.locator('#drawingWidth').fill('150');await page.locator('#drawingThickness').fill('8');await page.locator('#drawingBuild').click();await page.waitForFunction(()=>document.querySelector('#partTitle').textContent==='Traced drawing');await wait();
 assert.match(await page.locator('#stats').textContent(),/150\.00 × .* × 8\.00 mm/);await page.locator('#liveDimensions').check();await page.locator('#drawing-dim-thickness').fill('12');await page.waitForFunction(()=>document.querySelector('#stats').textContent.endsWith('triangles')&&document.querySelector('#stats').textContent.includes('× 12.00 mm'),null,{timeout:30000});await wait();assert.equal(await page.locator('#drawing-dim-thickness').inputValue(),'12');await page.locator('#liveDimensions').uncheck();console.log('Live traced drawing thickness update passed.');
 await page.screenshot({path:'audit-artifacts/drawing-traced-solid.png'});
 const drawnD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const drawn=await drawnD;await drawn.saveAs('audit-artifacts/drawing-traced.step');assert.ok((await readFile(await drawn.path(),'utf8')).includes('ISO-10303-21'));
 console.log('Drawing audit: uploaded real raster, automatic outer and two openings, no text prompt, real CAD build, linked thickness edit and STEP export.');
 // A different low-contrast technical drawing, two concentric circular holes and a central slot.
 const faintPng=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=440;c.height=340;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,440,340);g.strokeStyle='#aaa';g.lineWidth=3;g.beginPath();g.moveTo(60,150);g.quadraticCurveTo(220,-10,380,150);g.lineTo(380,200);g.quadraticCurveTo(340,230,290,220);g.lineTo(290,280);g.lineTo(150,280);g.lineTo(150,220);g.quadraticCurveTo(100,230,60,200);g.closePath();g.stroke();for(const x of [100,340]){for(const r of [18,30]){g.beginPath();g.arc(x,174,r,0,2*Math.PI);g.stroke()}}g.beginPath();g.roundRect(202,132,36,92,18);g.stroke();g.strokeStyle='#eee';g.lineWidth=1;g.beginPath();g.moveTo(20,174);g.lineTo(420,174);g.stroke();return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#image').setInputFiles({name:'faint-drawing.png',mimeType:'image/png',buffer:Buffer.from(faintPng,'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingTraceStatus').textContent.includes('3 candidate openings'),null,{timeout:30000});assert.equal(await page.locator('#traceHoles input').count(),3);assert.ok(await page.locator('#drawingVariants option').count()>=1);
 await page.locator('#drawingBuild').click();await wait();assert.equal(await page.locator('#parameters details:not([data-reference])').count(),3);await page.screenshot({path:'audit-artifacts/adaptive-faint-drawing.png'});
 console.log('Adaptive drawing audit: faint curved silhouette, two concentric circular holes and central slot, three cuts built in real Chromium.');
 // Capsule has no holes: exported circles must come from its outer arcs.
 const capsulePng=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=480;c.height=280;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,480,280);g.strokeStyle='black';g.lineWidth=3;g.beginPath();g.roundRect(55,70,370,140,70);g.stroke();return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#image').setInputFiles({name:'capsule-profile.png',mimeType:'image/png',buffer:Buffer.from(capsulePng,'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingTraceStatus').textContent.includes('0 candidate openings'),null,{timeout:30000});
 const curveSummary=await page.locator('#drawingCurveSummary').textContent();assert.match(curveSummary,/[1-9][0-9]* fitted arcs/);
 await page.locator('#drawingBuild').click();await wait();assert.equal(await page.locator('#drawing-dim-curved').isChecked(),true);await page.screenshot({path:'audit-artifacts/analytic-capsule.png'});
 const curveD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const curveFile=await curveD;await curveFile.saveAs('audit-artifacts/analytic-capsule.step');assert.match(await readFile(await curveFile.path(),'utf8'),/CIRCLE\s*\(/);
 console.log('Analytic curve audit: '+curveSummary+' STEP contains actual CIRCLE entities in outer profile without holes.');
 // Manually recover an opening missing from the source image, then build.
 await page.locator('#drawingAddCircle').evaluate(el=>el.closest('details').open=true);
 await page.locator('#drawingAddCircle').click();const rect=await page.locator('#drawingOverlay').boundingBox();await page.locator('#drawingOverlay').click({position:{x:rect.width*.5,y:rect.height*.5}});await page.locator('#drawingOverlay').click({position:{x:rect.width*.55,y:rect.height*.5}});
 assert.equal(await page.locator('#traceHoles input').count(),1);await page.locator('#drawingBuild').click();await wait();assert.ok(await page.locator('#drawing-hole-0-w').count());await page.screenshot({path:'audit-artifacts/manual-hole-recovery.png'});
 console.log('Precision drawing audit: manual circular opening recovered through two actual clicks, CAD rebuild passed.');
 // Annotated profile: dimension-extension cell and two axis-crossed holes.
 const annotated=await page.evaluate(async()=>{const {annotationFixture}=await import('/annotation-fixture-0912.mjs');const {gray,w,h}=annotationFixture(),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),d=ctx.createImageData(w,h);for(let i=0;i<gray.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=gray[i];d.data[i*4+3]=255}ctx.putImageData(d,0,0);return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#image').setInputFiles({name:'annotated-profile.png',mimeType:'image/png',buffer:Buffer.from(annotated,'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingTraceStatus').textContent.includes('2 candidate openings'),null,{timeout:30000});
 assert.match(await page.locator('#drawingCurveSummary').textContent(),/2 circles/);await page.locator('#drawingBuild').click();await wait();assert.equal(await page.locator('#parameters details:not([data-reference])').count(),2);await page.screenshot({path:'audit-artifacts/annotation-aware-solid.png'});
 const annoD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const annoFile=await annoD;await annoFile.saveAs('audit-artifacts/annotation-aware.step');assert.match(await readFile(await annoFile.path(),'utf8'),/CYLINDRICAL_SURFACE/);
 console.log('Annotation-aware audit: 2 axis-crossed circles reconstructed as two cylindrical holes, external dimension cell excluded in unit check, browser STEP exported.');
 // Nested profile with attached short leader: keep reference, then build a shallow pocket.
 const nestedPng=await page.evaluate(async()=>{const {nestedFixture}=await import('/nested-fixture-0913.mjs');const {gray,w,h}=nestedFixture(),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),d=ctx.createImageData(w,h);for(let i=0;i<gray.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=gray[i];d.data[i*4+3]=255}ctx.putImageData(d,0,0);return c.toDataURL('image/png').split(',')[1]});
 await page.locator('#image').setInputFiles({name:'nested-contour.png',mimeType:'image/png',buffer:Buffer.from(nestedPng,'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingTraceStatus').textContent.includes('1 nested contours'),null,{timeout:30000});
 assert.equal(await page.locator('#nestedMode0').inputValue(),'reference');await page.locator('#drawingBuild').click();await wait();assert.equal(await page.locator('#drawing-hole-1-mode').inputValue(),'reference');await page.locator('#parameters details[data-reference] summary').click();await page.locator('#drawing-hole-1-mode').selectOption('pocket');await page.locator('#drawing-hole-1-depth').fill('2');await page.locator('#apply').click();await wait();assert.match(await page.locator('#insight').textContent(),/1 pockets/);await page.locator('#fit').click();await page.screenshot({path:'audit-artifacts/nested-pocket.png'});const pocketD=page.waitForEvent('download');await page.locator('[data-format="step"]').click();const pocket=await pocketD;await pocket.saveAs('audit-artifacts/nested-pocket.step');assert.match(await readFile(await pocket.path(),'utf8'),/ISO-10303-21/);
 console.log('Nested-contour audit: inner boundary retained as reference, converted to editable depth pocket, real CAD rebuilt and exported.');
 // SVG import and genuine high-resolution processing.
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="600" viewBox="0 0 1000 600"><rect x="100" y="100" width="800" height="400" fill="none" stroke="black" stroke-width="4"/><circle cx="500" cy="300" r="80" fill="none" stroke="black" stroke-width="4"/></svg>';
 await page.locator('#drawingPrecision').selectOption('high');await page.locator('#image').setInputFiles({name:'vector-profile.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingResolutionInfo').textContent.includes('actual 2000 × 1200 px'),null,{timeout:120000});
 assert.equal(await page.locator('#traceHoles input').count(),1);await page.locator('#drawingBuild').click();await wait();assert.equal(await page.locator('#parameters details:not([data-reference])').count(),1);
 await page.locator('#drawingPrecision').selectOption('ultra');await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingResolutionInfo').textContent.includes('actual 4000 × 2400 px'),null,{timeout:120000});assert.equal(await page.locator('#traceHoles input').count(),1);await page.locator('#drawingBuild').click();await wait();await page.screenshot({path:'audit-artifacts/ultra-svg.png'});
 console.log('Precision audit: SVG rasterized at 2000 and 4000 pixels, actual full-resolution refinement and CAD rebuild confirmed.');
 // Regression: filled silhouette, dark background, open outline, and 12-hole pattern.
 const rcPng=async kind=>page.evaluate(async kind=>{const {reliabilityFixture}=await import('/drawing-reliability-fixture-100.mjs'),{gray,w,h}=reliabilityFixture(kind),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),d=ctx.createImageData(w,h);for(let i=0;i<gray.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=gray[i];d.data[i*4+3]=255}ctx.putImageData(d,0,0);return c.toDataURL('image/png').split(',')[1]},kind);
 await page.locator('#drawingPrecision').selectOption('fast');
 for(const [kind,count] of [['filled',2],['inverted',2],['many',12]]){
 await page.locator('#image').setInputFiles({name:kind+'.png',mimeType:'image/png',buffer:Buffer.from(await rcPng(kind),'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(n=>document.querySelector('#drawingTraceStatus').textContent.includes(n+' candidate openings'),count,{timeout:60000});assert.equal(await page.locator('#traceHoles input').count(),count);
 await page.locator('#drawingBuild').click();await wait();assert.match(await page.locator('#insight').textContent(),new RegExp('Cut volume checks: '+count+'/'+count+' passed'));await page.screenshot({path:'audit-artifacts/rc1-'+kind+'.png'});
 }
 await page.locator('#image').setInputFiles({name:'open.png',mimeType:'image/png',buffer:Buffer.from(await rcPng('open'),'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingTraceStatus').textContent.includes('much smaller'),null,{timeout:60000});assert.ok(await page.locator('#drawingBuild').isDisabled());
 console.log('RC1 image gate: filled/inverted/12-hole models built with cut-volume validation; open outline rejected.');
 // Native SVG subset, no raster trace: exact rectangle and cylinder hole.
 await page.locator('#drawingNativeSVG').check();await page.locator('#image').setInputFiles({name:'exact.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelector('#drawingResolutionInfo').textContent.includes('Native SVG'),null,{timeout:30000});assert.equal(await page.locator('#traceHoles input').count(),1);await page.locator('#drawingBuild').click();await wait();assert.match(await page.locator('#insight').textContent(),/Cut volume checks: 1\/1 passed/);
 await page.locator('#drawingNativeSVG').uncheck();
 console.log('RC1 native SVG audit: rectangle and circle parsed as vector coordinates, CAD built.');
 const logD=page.waitForEvent('download');await page.locator('#report').click();const logFile=await logD;await logFile.saveAs('audit-artifacts/browser-log.json');
 const log=JSON.parse(await readFile(await logFile.path(),'utf8'));const builds=log.events.filter(e=>e.event==='build');
 assert.ok(builds.some(e=>e.spec.type==='cube'&&e.spec.params.side===30&&Math.abs(e.quality.volume-27000)<0.01));
 assert.ok(builds.some(e=>e.spec.type==='custom'&&e.spec.ops.some(o=>o.op==='body')&&Math.abs(e.quality.volume-250000)<0.01));
 assert.ok(builds.some(e=>e.source==='cloud-ai'&&e.preflight&&e.attempts===3));
 console.log('Real CAD preflight with mocked provider: invalid profile rejected, nonintersecting cut rejected, repaired solid accepted. No live AI inference tested.');
 await page.evaluate(()=>window.__cadAudit.crashWorker());await page.waitForFunction(()=>!document.querySelector('#apply').disabled,null,{timeout:10000});await page.locator('#apply').click();await wait();assert.ok((await page.locator('#kernelStatus').textContent()).includes('CAD '+RELEASE));console.log('Worker recovery audit: simulated CAD worker crash, engine restarted, rebuild succeeded without page reload.');
 // Scan to print: real browser upload of a phone-style OBJ, overall-size scaling and STL export.
 {const obj='v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nv 0 0 1\nv 1 0 1\nv 1 1 1\nv 0 1 1\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8';await page.locator('#scanMode').click();assert.equal(await page.locator('#generate').isVisible(),false);
 await page.locator('#scanFile').setInputFiles({name:'phone-scan.obj',mimeType:'text/plain',buffer:Buffer.from(obj)});await page.waitForFunction(()=>/12 triangles/.test(document.querySelector('#scanStats').textContent));assert.match(await page.locator('#scanStats').textContent(),/Closed mesh/);
 await page.locator('#scanSizeValue').fill('40');await page.locator('#scanSize').click();await page.waitForFunction(()=>/40\.00 × 40\.00 × 40\.00 mm/.test(document.querySelector('#scanStats').textContent));await page.screenshot({path:'audit-artifacts/scan-to-print.png'});
 const sd=page.waitForEvent('download');await page.locator('#scanExport').click();const sf=await sd;await sf.saveAs('audit-artifacts/phone-scan-scaled.stl');const {readFileSync:rf}=await import('node:fs'),{parseSTL:ps,meshStats:ms}=await import('./scan-mesh-100.mjs'),sb=rf('audit-artifacts/phone-scan-scaled.stl'),st=ms(ps(sb.buffer.slice(sb.byteOffset,sb.byteOffset+sb.length)));
 assert.ok(st.watertight&&Math.abs(st.volume-64000)<1&&Math.abs(st.min[2])<1e-6);
 // Photo scan: ray-traced photos of a 50 x 40 mm cylinder on the mat, uploaded as PNG files and reconstructed in the page.
 const {orbit:po,cylinder:pc}=await import('./photo-scan-fixture-100.mjs'),shots=po(pc(25,40),12,{w:420,h:315,f:370}),files=[];for(const [i,p] of shots.entries()){const b64=await page.evaluate(([d,w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d),w,h),0,0);return c.toDataURL('image/png').split(',')[1]},[Array.from(p.rgba),p.w,p.h]);files.push({name:'shot'+i+'.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')})}
 await page.locator('#photoPick').setInputFiles(files);await page.waitForFunction(()=>/16 photo/.test(document.querySelector('#photoCount').textContent));await page.locator('#photoHeight').fill('70');await page.locator('#photoBuild').click();await page.waitForFunction(()=>/^Used /.test(document.querySelector('#photoReport').textContent),null,{timeout:120000});
 const rep=await page.locator('#photoReport').textContent(),stats=await page.locator('#scanStats').textContent(),dims=/Size: ([\d.]+) × ([\d.]+) × ([\d.]+) mm/.exec(stats).slice(1).map(Number);assert.match(stats,/Closed mesh/);assert.ok(dims[0]>48&&dims[0]<59&&dims[2]>38&&dims[2]<48,stats);await page.screenshot({path:'audit-artifacts/photo-scan.png'});
 // Quick scan: canvas-drawn top and side photos of an 80 x 40 x 30 mm box, built without the mat.
 const qpng=async(w,h,draw)=>Buffer.from(await page.evaluate(([w,h,draw])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#e4e4e0';g.fillRect(0,0,w,h);g.fillStyle='#2d2d2d';new Function('g',draw)(g);return c.toDataURL('image/png').split(',')[1]},[w,h,draw]),'base64');
 await page.locator('#quickTop').setInputFiles({name:'top.png',mimeType:'image/png',buffer:await qpng(640,480,'g.translate(320,240);g.rotate(.4);g.fillRect(-160,-80,320,160)')});await page.locator('#quickSide').setInputFiles({name:'side.png',mimeType:'image/png',buffer:await qpng(480,360,'g.fillRect(120,200,240,90)')});await page.locator('#quickFront').setInputFiles({name:'front.png',mimeType:'image/png',buffer:await qpng(400,300,'g.fillRect(100,100,200,150)')});await page.locator('#quickLength').fill('80');await page.locator('#quickRound').selectOption('0');await page.locator('#quickBuild').click();await page.waitForFunction(()=>/^Solid /.test(document.querySelector('#quickReport').textContent),null,{timeout:60000});
 {const st=await page.locator('#scanStats').textContent(),d=/Size: ([\d.]+) × ([\d.]+) × ([\d.]+) mm/.exec(st).slice(1).map(Number);assert.match(st,/Closed mesh/);assert.ok(Math.abs(d[0]-80)<2&&Math.abs(d[1]-40)<2&&Math.abs(d[2]-30)<2,st);await page.screenshot({path:'audit-artifacts/quick-scan.png'});assert.match(await page.locator('#quickReport').textContent(),/front profile measured/);console.log('Quick scan: 3 photos, no mat -> '+d.join(' × ')+' mm (truth 80 × 40 × 30), closed mesh.')}
 // Isometric drawing -> 3D: a generated isometric sketch, axes and features marked by clicks, built by the real kernel.
 {const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=700;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,900,700);const k=4,cs=Math.cos(Math.PI/6),O=[420,420],P=([a,b,z])=>[O[0]+(a-b)*k*cs,O[1]+(a+b)*k*.5-z*k];x.strokeStyle='#000';x.lineWidth=2;const L=(...q)=>{x.beginPath();q.map(P).forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.stroke()};
   for(const z of [0,15])L([0,0,z],[70,0,z],[70,40,z],[0,40,z]);for(const [a,b] of [[0,0],[70,0],[70,40],[0,40]])L([a,b,0],[a,b,15]);return c.toDataURL('image/png').split(',')[1]});
  await page.locator('#imageMode').click();await page.locator('#image').setInputFiles({name:'iso.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await page.locator('#preview').waitFor({state:'visible'});await page.locator('#isoOpen').click();await page.locator('#isoCanvas').waitFor();
  const k=4,cs=Math.cos(Math.PI/6),O=[420,420],P=(a,b,z)=>[O[0]+(a-b)*k*cs,O[1]+(a+b)*k*.5-z*k],click=async p=>{const v=JSON.parse(await page.locator('#isoCanvas').getAttribute('data-view')),r=await page.locator('#isoCanvas').boundingBox();await page.mouse.click(r.x+v.ox+p[0]*v.k,r.y+v.oy+p[1]*v.k)};
  await click(P(0,0,0));await click(P(70,0,0));await click(P(0,40,0));await click(P(0,0,15));await page.locator('#isoLX').fill('70');assert.match(await page.locator('#isoHelp').textContent(),/first corner/);
  const feat=async(kind,from,to,pts)=>{await page.locator('#isoKind').selectOption(kind);await page.locator('#isoFrom').fill(String(from));await page.locator('#isoTo').fill(String(to));for(const p of pts){if(p==='arc')await page.locator('#isoArc').click();else await click(p)}if(kind!=='hole')await page.locator('#isoAdd').click()};
  await feat('prism-z',0,15,[P(0,0,15),P(70,0,15),P(70,40,15),P(0,40,15),'arc',P(-20,20,15),P(0,0,15)]);
  await feat('prism-y',40,50,[P(25,50,15),P(40,50,15),P(40,50,40)]);await feat('prism-x',70,80,[P(80,0,0),P(80,40,0),P(80,40,10),P(80,0,10)]);
  await feat('hole',0,15,[0,2,4].map(t=>P(10+8*Math.cos(t),20+8*Math.sin(t),15)));assert.match(await page.locator('#isoList').textContent(),/4\. hole Ø1[56]\.\d/);await page.screenshot({path:'audit-artifacts/isometric-editor.png'});
  await page.locator('#isoBuild').click();await page.waitForFunction(()=>/isometric drawing/.test(document.querySelector('#message').textContent)&&/Solid built/.test(document.querySelector('#kernelStatus').textContent),null,{timeout:125000});const st=await page.locator('#stats').textContent(),dims=/([\d.]+) × ([\d.]+) × ([\d.]+) mm/.exec(st).slice(1).map(Number);assert.ok(Math.abs(dims[0]-100)<.5&&Math.abs(dims[1]-50)<.5&&Math.abs(dims[2]-40)<.5,st);await page.screenshot({path:'audit-artifacts/isometric-3d.png'});console.log('Isometric drawing -> 3D: 4 features clicked -> '+st.slice(0,80));await page.locator('#scanMode').click()}
 // Guided capture: Chromium's fake camera plus simulated compass/tilt; the guide must refuse a flat tilt, then fill the low round by itself.
 {await page.locator('#pgGuide').click();await page.waitForFunction(()=>document.querySelector('#pgOverlay video')?.videoWidth>0,null,{timeout:20000});
  await page.evaluate(()=>{window.__ori={alpha:0,beta:85};window.__oriT=setInterval(()=>dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',{alpha:window.__ori.alpha,beta:window.__ori.beta,gamma:0,absolute:true})),50)});
  await page.waitForFunction(()=>/Raise the phone/.test(document.querySelector('#pgGuideMsg').textContent),null,{timeout:10000});
  await page.evaluate(()=>{window.__ori.beta=55;window.__walk=setInterval(()=>{window.__ori.alpha=(window.__ori.alpha+2)%360},160)});
  await page.waitForFunction(()=>/Low round done|high round/i.test(document.querySelector('#pgGuideMsg').textContent),null,{timeout:120000});await page.screenshot({path:'audit-artifacts/guided-capture.png'});
  await page.evaluate(()=>{clearInterval(window.__walk);clearInterval(window.__oriT)});await page.locator('#pgGuideDone').click();await page.waitForFunction(()=>!document.querySelector('#pgOverlay'));
  const c=await page.locator('#pgCount').textContent();assert.match(c,/^2[4-6] photo/,c);console.log('Guided capture: tilt refused at 5°, low round filled automatically -> '+c);await page.locator('#pgClear').click()}
 // Photogrammetry: 24 ray-traced PNG photos without markers, reconstructed in the page's worker.
 {const {pocketBox:pb,orbitViews:ov}=await import('./pg-fixture-100.mjs'),views=ov(pb(),{n:24,els:[40],dist:200}),files=[];for(const [i,p] of views.entries()){const b64=await page.evaluate(([d,w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d),w,h),0,0);return c.toDataURL('image/png').split(',')[1]},[Array.from(p.rgba),p.w,p.h]);files.push({name:'pg'+String(i).padStart(2,'0')+'.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')})}
  await page.locator('#pgPick').setInputFiles(files);await page.waitForFunction(()=>/24 photo/.test(document.querySelector('#pgCount').textContent));await page.locator('#pgLength').fill('60');await page.locator('#pgBuild').click();
  await page.waitForFunction(()=>/^Placed /.test(document.querySelector('#pgReport').textContent),null,{timeout:400000});const st=await page.locator('#scanStats').textContent(),d=/Size: ([\d.]+) × ([\d.]+) × ([\d.]+) mm/.exec(st).slice(1).map(Number);assert.match(st,/Closed mesh/);assert.ok(Math.abs(d[0]-60)<1&&Math.abs(d[1]-40)<3&&Math.abs(d[2]-30)<3,st);await page.screenshot({path:'audit-artifacts/photogrammetry.png'});
  console.log('Photogrammetry: '+(await page.locator('#pgReport').textContent()).split(' · ').slice(0,4).join(' · ')+' -> '+d.join(' × ')+' mm (truth 60 × 40 × 30), closed mesh.')}
 const md=page.waitForEvent('download');await page.locator('#photoMat').click();const mf=await md;assert.match(mf.suggestedFilename(),/mat-A4\.svg$/);console.log('Photo scan: '+rep.split(' · ').slice(0,3).join(' · ')+' · '+dims.join(' × ')+' mm (truth 50 × 50 × 40), mat download OK.');await page.locator('#textMode').click();assert.equal(await page.locator('#generate').isVisible(),true);console.log('Scan to print: OBJ loaded, scaled to 40 mm, closed 64 cm³ STL exported on the bed.')}
 assert.deepEqual(errors,[]);console.log('Browser smoke passed: real Chromium CAD geometry, templates, cone, custom boolean features, independent bodies, gear routing, program parts, exact measured extents, edits, STEP/OBJ/STL downloads, image mode checks.');
}finally{await browser?.close();server.close()}
