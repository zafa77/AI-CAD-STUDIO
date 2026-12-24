import {imageType,MAX_IMAGE_BYTES} from './drawing-input-0914.mjs';
import {RELEASE,LABEL} from './version-100.mjs';
import {recordRevision,serializeProject,PROJECT_MAX_BYTES,HISTORY_LIMIT} from './history-100.mjs';
import {setupDrawing} from './drawing-ui-100.mjs'
import {setupScan} from './scan-ui-100.mjs';
import {setupStress} from './stress-ui-100.mjs';
import {setupInspect,INSPECT_LABELS} from './inspect-ui-100.mjs';
import {setupIsometric} from './isometric-ui-100.mjs';
import {ensembleOrder,evaluateCandidate,rankCandidates,modelDownloads} from './ensemble-097.mjs';
import {decodePlan,checkPlan,planRequest,correctionRequest,suggestions,unknownName} from './plan-100.mjs';
import {labels,opNames,specialFields,editSpecial} from './dimensions-095.mjs';
import {componentsOf,stepsOf,componentLabel} from './components-100.mjs';
import {removeSelected,projectSpec} from './delete-100.mjs';
import {profileTitle,meaningfulQuestion} from './profiles-095.mjs';
import {validatePlaced as validate,poses,defaultPose,cleanPose,samePose} from './placement-100.mjs';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {examples} from './program-090.mjs';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {schema,defaults,parseLocal,classifyIntent,validateIntent,unknownMessage} from './spec-095.mjs';
import {examplePrompts} from './industrial-100.mjs';
const $=id=>document.getElementById(id);
let current=defaults('gear'),history=[],cursor=-1,revision=null,busy=false,dirty=false,wire=false,mode='text',attached=null,logs=[],requestId=0,worker,pending=new Map(),model=null,view=null;
let localWorker=null,localPending=null,localSeq=0,observation=null,proposal=null;let engineMode='auto',idleAI=null,forceAI=false,modelChoice='ensemble',cloud=null,cloudAbort=null;let aiCancelled=false,availablePlans=[],aiChosen=false,hasGPU=null,unknownPrompt='',planProblem='';
let hunting=null,labLoad=null,lab=null,tryLoad=null;   // RC44 student lab: `hunting` holds the user's workspace while a lab part is on screen
let scan=null,stress=null,inspect=null,scanSaved=null,drawingFields=null,liveTimer=null,editSeq=0,liveBuilding=false,liveAt=0,workerRestarts=0;
function recordSpec(spec,source,startedAt=Date.now()){({history,cursor,liveAt}=recordRevision({history,cursor,liveAt},spec,source,startedAt));if(liveAt)liveAt=Date.now()}
function cancelLive(){clearTimeout(liveTimer);liveTimer=null;}
function scheduleLive(){cancelLive();if($('liveDimensions').checked)liveTimer=setTimeout(()=>applyDimensions(true),450);}
function markDimensions(){editSeq++;dirty=true;controls();$('kernelStatus').textContent=$('liveDimensions').checked?'Updating dimensions…':'Unapplied dimension changes';scheduleLive();}
async function applyDimensions(live=false){cancelLive();if(hunting||!current||!dirty&&live||busy||dragging)return;let next;try{next=fromForm();next=validate(current.placements?{...next,placements:current.placements}:next)}catch(e){$('kernelStatus').textContent='Invalid dimensions — previous model retained';msg(e.message,true);return}const seq=editSeq;liveBuilding=true;try{await build(next,true,null,live?'live-dimensions':'dimension-edit',{dimensionEdit:true,editSeq:seq,startedAt:Date.now()},true)}finally{liveBuilding=false;controls();if(editSeq!==seq&&dirty)scheduleLive();}}
let selection=-1,toolMode='translate',dragging=false,down=null;
const icon={program:'⎔',cube:'▣',egg:'◒',ellipsoid:'⬭',cone:'△',frustum:'⏢',sphere:'●',custom:'◈',gear:'⚙',plate:'▦',cylinder:'◉',washer:'◎',flange:'⊛',block:'◇'};
let kernelNote='';
function msg(s,err=false){if(hunting)return;$('message').textContent=s+(kernelNote&&!err?' '+kernelNote:'');$('message').classList.toggle('error',err)}
function log(event,detail={}){logs.push({event,at:new Date().toISOString(),...detail});if(logs.length>500)logs.shift()}
function controls(){const locked=busy||dragging;document.querySelectorAll('#parameters input,#parameters select,#parameters textarea').forEach(x=>x.disabled=locked&&!liveBuilding);$('liveDimensions').disabled=locked&&!liveBuilding;document.querySelectorAll('[data-type],#textMode,#imageMode,#image,#clearImage,#isoOpen,#settings,#open,#acceptProposal,#rejectProposal,#prompt,#unknownCard button,#unknownCard textarea,#externalPlan,#candidateSelect,#candidateApply,#drawingBuild,#drawingCalibrate,#drawingApplyScale,#drawingPrecision,#drawingInk,#drawingNativeSVG,#drawingContrast,#drawingThreshold,#drawingGap,#drawingAuto,#drawingSemantic,#drawingCurved,#drawingAddCircle,#drawingAddSlot,#drawingCancelEdit,#drawingVariants,#drawingWidth,#drawingThickness,#drawingUnit,#drawingRefLength,#traceHoles input,#nestedContours select,#examples button').forEach(x=>x.disabled=locked);$('tryAI').disabled=locked||engineMode!=='cloud'&&!hasGPU;const disabled=locked||!revision||dirty;document.querySelectorAll('[data-format]').forEach(x=>x.disabled=disabled);['apply','generate'].forEach(x=>$(x).disabled=locked);$('apply').disabled=locked||!current;$('drawingBuild').disabled=locked||!drawing.hasTrace();$('deleteBody').disabled=locked||!current||selection<0||dirty;$('cancelAI').disabled=!busy;$('redo').disabled=locked||cursor>=history.length-1;$('undo').disabled=locked||cursor<1;$('save').disabled=locked;for(const id of ['selectTool','moveTool','rotateTool','snapTool','bodySelect','pieceColor','resetPose','poseApply'])$(id).disabled=locked||dirty||!revision||(id!=='bodySelect'&&id!=='selectTool'&&id!=='moveTool'&&id!=='rotateTool'&&id!=='snapTool'&&selection<0);if(view?.gizmo){view.gizmo.enabled=!busy&&!dirty;view.gizmo.getHelper().visible=!busy&&!dirty&&selection>=0&&toolMode!=='select';}}
function info(){const p=current.params;let t='Parametric dimensions · mm';if(current.type==='gear')t='Pitch Ø = m × z = '+(p.module*p.teeth).toFixed(2)+' mm\nOutside Ø = m × (z + 2) = '+(p.module*(p.teeth+2)).toFixed(2)+' mm\nRoot Ø = '+(p.module*(p.teeth-2.5)).toFixed(2)+' mm\nSampled involute; approximate root/tip. Educational use.';if(current.type==='custom'&&current.ops.some(o=>o.op==='body'))t=current.ops.length+' independent bodies · edit dimensions and XYZ position for each body below. Rebuild to apply.';if(current.type==='program')t=current.steps.length+' ordered CAD operations. Edit arguments, references and sketch coordinates in the plan. Engineering intent still requires review.';if(current.type==='cube')t='Equal edges: '+p.side+' mm · Volume: '+(p.side**3).toLocaleString()+' mm³';if(current.type==='egg'||current.type==='ellipsoid')t='Smooth revolved Bézier profile · approximate organic geometry. Height and maximum diameter are editable.';if(current.type==='plate')t=p.hole?'4 through-holes · centre inset '+p.margin+' mm':'Solid plate, no holes';if(current.type==='washer')t='Radial wall = '+((p.diameter-p.bore)/2).toFixed(2)+' mm';if(current.type==='flange')t=p.holes+' holes on Ø '+p.pcd+' mm pitch circle';if(current.drawing)t='Raster reconstruction · '+current.drawing.holes.filter(h=>h.enabled&&h.mode!=='pocket').length+' through cuts · '+current.drawing.holes.filter(h=>h.enabled&&h.mode==='pocket').length+' pockets · '+current.drawing.holes.filter(h=>!h.enabled&&h.nested).length+' reference contours. '+(current.drawing.scaleVerified?'Scale calibrated by user.':'Demonstration / user-entered scale. Verify before manufacture.');$('insight').textContent=t;$('insight').style.whiteSpace='pre-line'}
async function cloudRequest(payload){if(!cloud)throw Error('Cloud AI is not configured. Open AI setup.');cloudAbort=new AbortController();const timeout=setTimeout(()=>cloudAbort?.abort(),60000);try{const r=await fetch(cloud.url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+cloud.token},body:JSON.stringify(payload),signal:cloudAbort.signal});if(!r.ok)throw Error('Cloud AI HTTP '+r.status+(r.status===429?' · quota exhausted':''));return await r.json()}finally{clearTimeout(timeout);cloudAbort=null}}
function aiRequest(payload){return engineMode==='cloud'?cloudRequest(payload):localRequest(payload)}
function localRequest(payload){clearTimeout(idleAI);return new Promise((resolve,reject)=>{
 if(!localWorker){localWorker=new Worker(new URL('./ai-worker-097.mjs',import.meta.url),{type:'module'});localWorker.onmessage=e=>{const d=e.data;if(d.kind==='status'){msg(d.message);return}if(!localPending||d.id!==localPending.id)return;const p=localPending;localPending=null;clearTimeout(p.timer);d.ok?p.resolve(d.result):p.reject(Error(d.error));idleAI=setTimeout(()=>{if(!localPending){localWorker?.terminate();localWorker=null;$('aiStatus').textContent='Local AI idle · memory released'}},120000)};localWorker.onerror=e=>{const p=localPending;localPending=null;if(p){clearTimeout(p.timer);p.reject(Error(e.message||'Local AI worker crashed'))}localWorker?.terminate();localWorker=null}}
 const id=++localSeq;const timer=setTimeout(()=>{localWorker?.terminate();localWorker=null;localPending=null;reject(Error('Local AI timed out; retry or use a template.'))},600000);localPending={id,timer,resolve,reject};localWorker.postMessage({id,modelChoice,...payload});
})}
function renderFeatures(form){current.ops.forEach((op,i)=>{const h=document.createElement('h3');h.textContent=(i+1)+'. '+(current.ops.some(o=>o.op==='body')?'Body':op.op)+' · '+op.shape;h.style.fontSize='12px';form.append(h);const values={...op.params,x:op.x,y:op.y,z:op.z};for(const [k,value] of Object.entries(values)){const row=document.createElement('div');row.className='field';const label=document.createElement('label');label.textContent=k==='fullness'?'Widest height fraction':k+' (mm)';label.htmlFor='f-'+i+'-'+k;const input=document.createElement('input');input.type='number';input.step='any';input.id=label.htmlFor;input.value=value;input.addEventListener('input',markDimensions);row.append(label,input);form.append(row)}})}
// RC33 references: every step says what it is and what it uses, and “Show” highlights it on the model.
function stepTitle(st){const op=opNames[st.op]||st.op,r=st.refs||[];const uses=st.op==='cut'?r[0]+' − '+r[1]:st.op==='add'?r[0]+' + '+r[1]:st.op==='intersect'?r[0]+' ∩ '+r[1]:r.length?(r.length>4?r.slice(0,4).join(', ')+'…':r.join(', ')):'';return st.id+' · '+(st.name?st.name+' — ':'')+op+(uses?(['cut','add','intersect'].includes(st.op)?': ':' of ')+uses:'')}
let stepMark=null,stepShown=null,stepSeq=0,lastBounds=null;
// RC38: components of a multi-part model. One mesh per component is fetched once per model, then a click on the
// model or on the list highlights that component and the panel keeps only the steps it is built from.
let compActive=null,compCache=null,compSeq=0;
function modelComponents(){return current?.type==='program'&&view?.parts?.length===1?componentsOf(current):[]}
async function componentMeshes(){
 const ids=modelComponents();if(ids.length<2)return null;if(compCache&&compCache.spec===current)return compCache.loading||compCache.meshes;
 const spec=current,entry={spec,meshes:null};compCache=entry;
 entry.loading=rpc('components',{spec:{type:'program',params:{},steps:spec.steps,result:spec.result},ids}).then(d=>{
  if(compCache!==entry||current!==spec||!view.parts.length)return null;const g=view.parts[0],c=g.userData.center,map=new Map();
  for(const m of d.components){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(m.vertices,3));geometry.setIndex(Array.from(m.triangles));geometry.computeVertexNormals();geometry.translate(-c.x,-c.y,-c.z);
   const pick=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({visible:false}));pick.userData.compPick=m.id;g.add(pick);map.set(m.id,pick)}
  entry.meshes=map;entry.loading=null;return map}).catch(e=>{if(compCache===entry)compCache=null;throw e});
 return entry.loading;
}
function filterSteps(){
 const keep=compActive?stepsOf(current,compActive):null,owners=new Map();
 if(keep)for(const k of modelComponents())for(const s of stepsOf(current,k))owners.set(s,(owners.get(s)||0)+1);
 document.querySelectorAll('#parameters details[data-step]').forEach(d=>{const id=d.dataset.step;d.hidden=!!keep&&!keep.has(id);const tag=d.querySelector('.shared-tag');if(tag)tag.hidden=!(keep&&owners.get(id)>1)});
 document.querySelectorAll('.comp-chip').forEach(b=>{const on=(b.dataset.comp||null)===compActive;b.setAttribute('aria-pressed',String(on));b.style.background=on?'#ffb020':'transparent';b.style.color=on?'#10181a':'#b8f27c';b.style.borderColor=on?'#ffb020':'#b8f27c'});
}
async function showComponent(id,quiet=false){
 if(!view||!current)return;const ids=modelComponents();if(!id||!ids.includes(id)){compActive=null;clearStepHighlight();filterSteps();if(!quiet)msg('All components shown.');return}
 compActive=id;filterSteps();const seq=++compSeq,label=componentLabel(current,id,opNames);
 let map;try{map=await componentMeshes()}catch(e){if(seq===compSeq)msg('Could not load the components: '+(e.message||e),true);return}
 if(seq!==compSeq||compActive!==id||!map)return;clearStepHighlight();
 const pick=map.get(id),g=view.parts[0];if(!pick)return;
 stepMark=new THREE.Mesh(pick.geometry,new THREE.MeshBasicMaterial({color:0xffb020,transparent:true,opacity:.62,depthTest:false}));stepMark.renderOrder=999;stepMark.userData.stepMark=true;stepMark.userData.sharedGeometry=true;stepMark.raycast=()=>{};g.add(stepMark);
 const m=g.children[0].material;m.transparent=true;m.opacity=.28;m.depthWrite=false;m.userData.dimmed=true;m.needsUpdate=true;view.invalidate?.();
 const n=stepsOf(current,id).size;if(!quiet)msg('Selected component: '+label+'. The panel shows only its '+n+' step'+(n===1?'':'s')+'; edit them and rebuild to change only this part. Click it again or “All parts” to see everything.');
}
async function pickComponent(origin,direction){
 let map;try{map=await componentMeshes()}catch(e){msg('Could not load the components: '+(e.message||e),true);return}
 if(!map)return;const r=new THREE.Raycaster(origin,direction);const hit=r.intersectObjects([...map.values()],false)[0];
 const id=hit?.object.userData.compPick||null;showComponent(id===compActive?null:id);
}
function clearStepHighlight(){stepSeq++;if(hunting)return;stepMark=null;for(const g of view?.parts||[])for(const c of [...g.children])if(c.userData.stepMark){g.remove(c);if(!c.userData.sharedGeometry)c.geometry.dispose();c.material.dispose()}stepShown=null;for(const g of view?.parts||[]){const m=g.children[0]?.material;if(m&&m.userData.dimmed){m.transparent=false;m.opacity=1;m.depthWrite=true;m.userData.dimmed=false;m.needsUpdate=true}}document.querySelectorAll('.step-show').forEach(b=>{b.textContent='Show';b.style.background='transparent';b.style.color='#b8f27c'});view?.invalidate?.()}
async function highlightStep(id,button){
 if(!view||!current?.steps||!view.parts.length)return;const again=stepShown===id;clearStepHighlight();if(again)return;
 // RC34: a step can take seconds to build. Only the latest click may draw; an older answer that arrives late is dropped.
 const seq=stepSeq;button.textContent='…';
 try{const d=await rpc('step',{spec:{type:'program',params:{},steps:current.steps,result:current.result},step:id});
  if(seq!==stepSeq||!button.isConnected||!view.parts.length)return;
  const g=view.parts[0],geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(d.vertices,3));geometry.setIndex(Array.from(d.triangles));geometry.computeVertexNormals();const c=g.userData.center;geometry.translate(-c.x,-c.y,-c.z);
  stepMark=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xffb020,transparent:true,opacity:.62,depthTest:false}));stepMark.renderOrder=999;stepMark.userData.stepMark=true;stepMark.raycast=()=>{};g.add(stepMark);
  const m=g.children[0].material;m.transparent=true;m.opacity=.28;m.depthWrite=false;m.userData.dimmed=true;m.needsUpdate=true;
  view.invalidate?.();stepShown=id;button.textContent='Hide';button.style.background='#ffb020';button.style.color='#10181a';
  const st=current.steps.find(s=>s.id===id);msg('Highlighted in orange: '+stepTitle(st)+'. Click “Hide” to return to the full model.');
 }catch(e){if(seq!==stepSeq)return;button.textContent='Show';msg('Could not show this step: '+(e.message||e))}
}
function renderProgramFields(form){
 const meta=specialFields(current),advanced=document.createElement('details');advanced.className='precise';const summary=document.createElement('summary');summary.textContent='Advanced CAD plan (JSON)';const jsonInput=document.createElement('textarea');jsonInput.id='programEdit';jsonInput.rows=12;jsonInput.value=JSON.stringify({steps:current.steps,result:current.result},null,2);advanced.append(summary,jsonInput);
 const mark=markDimensions;
 const readPlan=()=>JSON.parse(jsonInput.value);const writePlan=p=>{jsonInput.value=JSON.stringify({steps:p.steps,result:p.result},null,2);mark()};
 const field=(parent,id,label,value,fn)=>{const row=document.createElement('div');row.className='field';const l=document.createElement('label');l.textContent=label;l.htmlFor=id;const input=document.createElement('input');input.type='number';input.step='any';input.id=id;input.value=String(Math.round(value*1e8)/1e8);input.addEventListener('input',()=>{mark();try{fn(input.valueAsNumber)}catch(e){msg(e.message,true)}});row.append(l,input);parent.append(row);return input};
 if(meta){const title=document.createElement('h3');title.textContent='Model dimensions';form.append(title);const inputs={};for(const [id,label,v] of meta.fields)inputs[id]=field(form,'dim-'+id,label,v,()=>{try{const p=editSpecial(current,Object.fromEntries(Object.entries(inputs).map(([k,x])=>[k,x.valueAsNumber])));writePlan(p);jsonInput.dataset.invalid='false'}catch(e){jsonInput.dataset.invalid='true';throw e}})}
 else {const comps=modelComponents();if(compActive&&!comps.includes(compActive))compActive=null;
 if(comps.length>=2){const title=document.createElement('h3');title.textContent='Components ('+comps.length+')';const hint=document.createElement('small');hint.textContent='Click a part on the model or here: it is highlighted and only its steps stay below.';hint.style.display='block';const row=document.createElement('div');row.className='comp-list';row.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 14px';
  const chip=(id,text)=>{const b=document.createElement('button');b.type='button';b.className='comp-chip';if(id)b.dataset.comp=id;b.textContent=text;b.style.cssText='font:inherit;font-size:12px;padding:4px 10px;border-radius:8px;border:1px solid #b8f27c;background:transparent;color:#b8f27c;cursor:pointer';b.onclick=ev=>{ev.preventDefault();showComponent(id&&id!==compActive?id:null)};row.append(b)};
  chip(null,'All parts');for(const id of comps)chip(id,componentLabel(current,id,opNames));form.append(title,hint,row)}}
 if(!meta)for(const st of current.steps){const section=document.createElement('details');section.className='precise';section.dataset.step=st.id;section.open=st.args.length>0;const name=document.createElement('summary');name.textContent=stepTitle(st);const eye=document.createElement('button');eye.type='button';eye.className='step-show';eye.dataset.step=st.id;eye.textContent='Show';eye.title='Highlight this step on the model';eye.style.cssText='float:right;font:inherit;font-size:11px;padding:1px 8px;margin-left:8px;border-radius:6px;border:1px solid #b8f27c;background:transparent;color:#b8f27c;cursor:pointer';eye.onclick=ev=>{ev.preventDefault();ev.stopPropagation();highlightStep(st.id,eye)};name.append(eye);const shared=document.createElement('span');shared.className='shared-tag';shared.hidden=true;shared.textContent='shared';shared.title='Also used by another component';shared.style.cssText='margin-left:6px;font-size:10px;color:#ffb020';name.append(shared);section.append(name);st.args.forEach((v,i)=>field(section,'arg-'+st.id+'-'+i,labels[st.op]?.[i]||('Value '+(i+1)),v,n=>{const p=readPlan();p.steps.find(s=>s.id===st.id).args[i]=Number.isFinite(n)?n:null;writePlan(p)}));
 if(st.points.length){const points=document.createElement('details');points.className='precise';const title=document.createElement('summary');title.textContent='Profile coordinates (mm)';points.append(title);st.points.forEach((pt,i)=>pt.forEach((v,j)=>field(points,'pt-'+st.id+'-'+i+'-'+j,'Point '+(i+1)+' · '+(st.op==='loft'?['Diameter','Z','X','Y'][j]:st.op==='revolve'?['Radius','Z'][j]:['X','Y'][j]),v,n=>{const p=readPlan();p.steps.find(s=>s.id===st.id).points[i][j]=Number.isFinite(n)?n:null;writePlan(p)})));section.append(points)}form.append(section)}
 jsonInput.addEventListener('input',()=>{jsonInput.dataset.invalid='false';mark()});form.append(advanced);filterSteps();
}
const drawing=setupDrawing({message:msg,locked:()=>busy||dragging,mark:markDimensions,log,commit:async spec=>{const ok=await build(spec,true,null,'drawing-vectorizer',{inputType:'image',scaleVerified:spec.drawing.scaleVerified});if(ok){$('aiStatus').textContent='Drawing vectorizer · 3D built';msg('Traced drawing built. Verify outline, openings, scale and thickness. Fitted arcs use analytic CAD curves; unsupported curves retain line segments.')}}});
function renderForm(){const form=$('parameters');form.replaceChildren();drawingFields=null;if(!current){$('partTitle').textContent='Empty workspace';$('insight').textContent='Create a new model or use Undo to restore the deleted piece.';document.querySelectorAll('[data-type]').forEach(b=>b.classList.remove('selected'));return;}$('partTitle').textContent=current.type==='custom'&&current.ops.some(o=>o.op==='body')?current.ops.length+' independent bodies':(profileTitle(current)||schema[current.type].label);if(current.type==='custom')renderFeatures(form);if(current.drawing){$('partTitle').textContent='Traced drawing';drawingFields=drawing.renderFields(form,current)}else if(current.type==='program')renderProgramFields(form);for(const [k,v] of Object.entries(schema[current.type].fields)){const row=document.createElement('div');row.className='field';const label=document.createElement('label');label.htmlFor='p-'+k;label.textContent=v[4];const input=document.createElement('input');input.id='p-'+k;input.type='number';input.min=v[1];input.max=v[2];input.step=['teeth','holes'].includes(k)?'1':'any';input.value=current.params[k];input.required=true;input.addEventListener('input',markDimensions);row.append(label,input);form.append(row)}document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('selected',b.dataset.type===current.type));info()}
function fromForm(){if(current.drawing)return drawingFields();if(current.type==='program'){if($('programEdit').dataset.invalid==='true')throw Error('Correct invalid dimensions before rebuilding.');const p=JSON.parse($('programEdit').value);return validate({type:'program',params:{},steps:p.steps,result:p.result})}if(current.type==='custom'){const ops=current.ops.map((o,i)=>({...o,params:Object.fromEntries(Object.keys(o.params).map(k=>[k,$('f-'+i+'-'+k).valueAsNumber])),...Object.fromEntries(['x','y','z'].map(k=>[k,$('f-'+i+'-'+k).valueAsNumber]))}));return validate({type:'custom',params:{},ops})}const params={};for(const k of Object.keys(schema[current.type].fields)){const el=$('p-'+k);params[k]=el.valueAsNumber}return validate({type:current.type,params})}
function timeline(){const box=$('history');box.replaceChildren();history.forEach((s,i)=>{const b=document.createElement('button');b.textContent=(i+1).toString().padStart(2,'0')+' · '+(s?schema[s.type].label:'Empty workspace');b.disabled=busy;b.style.borderColor=i===cursor?'#b6ef86':'';b.onclick=()=>build(s,false,i);box.append(b)});if(!history.length)box.textContent='No revisions yet'}
function initViewer(){const host=$('viewport');const scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(42,1,.01,100000);camera.up.set(0,0,1);camera.position.set(100,-130,100);const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.25));renderer.setClearColor(0,0);host.append(renderer.domElement);const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=false;scene.add(new THREE.HemisphereLight(0xf1ffec,0x354d59,2));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(2,-3,6);scene.add(light);const fill=new THREE.DirectionalLight(0xb7dbe3,1.3);fill.position.set(-5,3,2);scene.add(fill);let grid=new THREE.GridHelper(200,20,0x638278,0x304849);grid.rotation.x=Math.PI/2;scene.add(grid);let frame=0;const invalidate=()=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=0;if(!document.hidden)renderer.render(scene,camera)})};orbit.addEventListener('change',invalidate);document.addEventListener('visibilitychange',invalidate);const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();invalidate()};view={scene,camera,orbit,grid,invalidate,renderer,parts:[]};setupManipulation();new ResizeObserver(resize).observe(host);resize();}
function fit(dir=[1,-1,.85]){if(!model||!view)return;const {camera,orbit}=view;const b=new THREE.Box3().setFromObject(model);const center=b.getCenter(new THREE.Vector3()),size=b.getSize(new THREE.Vector3()).length();const d=Math.max(2,size*.65/Math.tan(camera.fov*Math.PI/360)/Math.min(camera.aspect,1));camera.up.set(0,0,1);if(dir[0]===0&&dir[1]===0)camera.up.set(0,1,0);camera.position.copy(center).add(new THREE.Vector3(...dir).normalize().multiplyScalar(d));camera.near=Math.max(.001,d/10000);camera.far=d*100+1000;camera.updateProjectionMatrix();orbit.target.copy(center);orbit.update();view.invalidate()}
function selectionUI(){
 const g=view?.parts[selection];$('bodySelect').value=g?String(selection):'';
 $('selectionLabel').textContent=g?'Body '+(selection+1)+' / '+view.parts.length:'Click a piece to select';
 if(g){$('pieceColor').value='#'+g.children[0].material.color.getHexString();const e=new THREE.Euler().setFromQuaternion(g.quaternion,'XYZ');const vals=[...g.position.toArray(),...e.toArray().slice(0,3).map(x=>THREE.MathUtils.radToDeg(x))];for(let i=0;i<6;i++)$('pose'+i).value=String(Math.round(vals[i]*1000)/1000)}
 else for(let i=0;i<6;i++)$('pose'+i).value='';
}
function selectBody(i){
 selection=Number.isInteger(i)&&i>=0&&i<view.parts.length?i:-1;view.gizmo.detach();
 view.parts.forEach((g,j)=>{const m=g.children[0].material;m.emissive.setHex(j===selection?0x17302e:0);});
 if(selection>=0&&toolMode!=='select')view.gizmo.attach(view.parts[selection]);
 selectionUI();controls();view.invalidate();
}
function chooseTool(mode){if(busy||dragging||hunting)return;toolMode=mode;for(const [id,m] of [['selectTool','select'],['moveTool','translate'],['rotateTool','rotate']])$(id).setAttribute('aria-pressed',String(m===mode));if(mode!=='select')view.gizmo.setMode(mode);selectBody(selection)}
function setupManipulation(){
 const {scene,camera,renderer,orbit,invalidate}=view;
 const gizmo=new TransformControls(camera,renderer.domElement);view.gizmo=gizmo;gizmo.setSize(1.45);gizmo.setSpace('world');gizmo.setMode('translate');gizmo.setColors?.(0xff515b,0x55df75,0x529bff,0xffdb70);scene.add(gizmo.getHelper());
 gizmo.addEventListener('change',invalidate);gizmo.addEventListener('objectChange',()=>{selectionUI();invalidate()});
 let startPose=null;
 gizmo.addEventListener('dragging-changed',e=>{
  orbit.enabled=!e.value;
  if(e.value){dragging=true;startPose=view.parts[selection]?poseOf(view.parts[selection]):null;down=null;controls();}
  else if(dragging){dragging=false;const g=view.parts[selection],before=startPose;startPose=null;controls();if(g&&before){const p=poseOf(g);if(!samePose(p,before))commitPlacement(p);}}
 });
 const canvas=renderer.domElement,ray=new THREE.Raycaster();
 canvas.addEventListener('pointerdown',e=>{if(hunting||mode==='scan'||e.button!==0||busy||dirty||gizmo.dragging||gizmo.axis)return;down=[e.clientX,e.clientY]});
 canvas.addEventListener('pointerup',e=>{const d=down;down=null;if(e.defaultPrevented||!d||busy||dragging||dirty||Math.hypot(e.clientX-d[0],e.clientY-d[1])>5)return;const b=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1),camera);const hit=ray.intersectObjects(view.parts.map(g=>g.children[0]),false)[0];selectBody(hit?view.parts.indexOf(hit.object.parent):-1);if(modelComponents().length>=2){if(hit)pickComponent(ray.ray.origin.clone(),ray.ray.direction.clone());else if(compActive)showComponent(null)}});
 canvas.addEventListener('pointercancel',()=>{down=null;if(dragging){gizmo.reset();gizmo.pointerUp?.(null)}});
 $('selectTool').onclick=()=>chooseTool('select');$('moveTool').onclick=()=>chooseTool('translate');$('rotateTool').onclick=()=>chooseTool('rotate');
 $('snapTool').onclick=()=>{const enabled=$('snapTool').getAttribute('aria-pressed')!=='true';$('snapTool').setAttribute('aria-pressed',String(enabled));gizmo.setTranslationSnap(enabled?1:null);gizmo.setRotationSnap(enabled?Math.PI/12:null)};
 $('bodySelect').onchange=()=>selectBody(Number($('bodySelect').value));
 $('pieceColor').oninput=()=>{if(selection>=0&&!busy){view.parts[selection].children[0].material.color.set($('pieceColor').value);invalidate()}};
 $('pieceColor').onchange=()=>{if(selection>=0&&!busy)commitPlacement(poseOf(view.parts[selection]))};
 $('resetPose').onclick=()=>{if(selection>=0)commitPlacement({...defaultPose(),color:poses(current)[selection].color})};
 $('poseApply').onclick=()=>{if(selection<0||busy||dirty)return;const vals=Array.from({length:6},(_,i)=>$('pose'+i).valueAsNumber);if(vals.some(x=>!Number.isFinite(x)||Math.abs(x)>10000)){msg('Enter finite coordinates and angles within ±10000.',true);return}const g=view.parts[selection];g.position.fromArray(vals.slice(0,3));g.quaternion.setFromEuler(new THREE.Euler(...vals.slice(3).map(THREE.MathUtils.degToRad),'XYZ'));commitPlacement(poseOf(g))};
 document.addEventListener('keydown',e=>{if(hunting||mode==='scan'||e.target.matches('input,textarea,select,[contenteditable=true]')||e.ctrlKey||e.metaKey||e.altKey||busy||dragging||document.querySelector('dialog[open]'))return;if(e.key.toLowerCase()==='g')chooseTool('translate');if(e.key.toLowerCase()==='r')chooseTool('rotate');if(e.key==='Escape')selectBody(-1);if(e.key==='Delete'&&selection>=0){e.preventDefault();deleteSelected()}});
 // Only local automated audit can inspect projected handle positions. No mutation hook.
 if(location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('audit'))window.__cadAudit={stepMarks:()=>view.parts.reduce((n,g)=>n+g.children.filter(c=>c.userData.stepMark).length,0),crashWorker:()=>worker.onerror({message:'Simulated CAD worker crash'}),screen:(i,delta=[0,0,0])=>{const g=view.parts[i],v=g.position.clone().add(new THREE.Vector3(...delta)).project(camera),b=canvas.getBoundingClientRect();return [b.left+(v.x+1)*b.width/2,b.top+(1-v.y)*b.height/2]},handles:()=>{const h=gizmo.getHelper();const list=[];h.traverse(o=>{if(o.isMesh&&o.visible&&o.parent?.visible&&['X','Y','Z'].includes(o.name)&&o.material?.visible!==false){const v=o.getWorldPosition(new THREE.Vector3()).project(camera),b=canvas.getBoundingClientRect();list.push({axis:o.name,x:b.left+(v.x+1)*b.width/2,y:b.top+(1-v.y)*b.height/2})}});return list},axis:()=>gizmo.axis,pose:()=>view.parts.map(g=>poseOf(g))};
}
function poseOf(g){const offset=g.position.clone().sub(g.userData.center.clone().applyQuaternion(g.quaternion));return cleanPose({offset:offset.toArray(),rotation:g.quaternion.toArray(),color:'#'+g.children[0].material.color.getHexString()})}
async function commitPlacement(p){
 if(busy||dirty||hunting||selection<0)return;const old=current,ps=poses(old).map(x=>structuredClone(x)),idx=selection;
 try{p=cleanPose(p);if(samePose(ps[idx],p))return;ps[idx]=p;const ok=await build({...old,placements:ps},true,null,'placement',{body:idx+1},true);if(!ok)await build(old,false,cursor,'placement rollback',{},true)}
 catch(e){msg(e.message,true);await build(old,false,cursor,'placement rollback',{},true)}
}
function show(data,keepCamera=false){
 if(!view)return;stress?.reset();clearStepHighlight();view.gizmo.detach();
 compCache=null;compSeq++;if(model){view.scene.remove(model);for(const g of view.parts){for(const c of g.children)if(c.userData.compPick){c.geometry.dispose();c.material.dispose()}g.children[0].geometry.dispose();g.children[0].material.dispose()}}
 model=new THREE.Group();view.parts=[];const ps=data.parts||[{vertices:data.vertices,triangles:data.triangles,normals:data.normals,pose:defaultPose()}];
 for(const p of ps){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p.vertices,3));geometry.setIndex(Array.from(p.triangles));if(p.normals?.length===p.vertices.length)geometry.setAttribute('normal',new THREE.Float32BufferAttribute(p.normals,3));else geometry.computeVertexNormals();geometry.computeBoundingBox();const center=geometry.boundingBox.getCenter(new THREE.Vector3());geometry.translate(-center.x,-center.y,-center.z);const mat=new THREE.MeshStandardMaterial({color:p.pose.color,metalness:.18,roughness:.43,wireframe:wire});const g=new THREE.Group();g.userData.center=center;g.quaternion.fromArray(p.pose.rotation);g.position.copy(center).applyQuaternion(g.quaternion).add(new THREE.Vector3(...p.pose.offset));g.add(new THREE.Mesh(geometry,mat));model.add(g);view.parts.push(g);}
 view.scene.add(model);if(mode==='scan')model.visible=false;lastBounds=Array.from(data.bounds||[]);const extent=Math.max(...data.bounds,10);view.grid.scale.setScalar(extent/90);
 if(hunting){if(keepCamera)view.invalidate();else fit();return}
 $('bodySelect').replaceChildren(...view.parts.map((_,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent='Body '+(i+1);return o}));
 selectBody(Math.max(0,Math.min(selection,view.parts.length-1)));if(!keepCamera&&mode!=='scan')fit();else view.invalidate();inspect?.refresh();
}
// RC7: a timed-out or crashed CAD worker is replaced (at most 3 times per page) instead of
// leaving every later build failing until reload. The shown mesh stays; export needs a rebuild.
function restartWorker(){worker?.terminate();worker=null;revision=null;if(workerRestarts>=3)return false;workerRestarts++;try{startWorker();return true}catch{return false}}
function rpc(action,extra={}){return new Promise((resolve,reject)=>{if(!worker&&!restartWorker()){reject(Error('CAD worker unavailable. Reload the page.'));return}const id=++requestId;const timeout=setTimeout(()=>{pending.delete(id);const restarted=restartWorker();const error=Error(restarted?'CAD engine timed out and was restarted. Rebuild the model.':'CAD engine timed out. Reload to restart it.');for(const q of pending.values()){clearTimeout(q.timeout);q.reject(error)}pending.clear();reject(error);controls()},120000);pending.set(id,{resolve,reject,timeout});worker.postMessage({id,action,release:RELEASE,...extra})})}
function startWorker(){worker=new Worker(new URL('./kernel-100.mjs',import.meta.url),{type:'module'});worker.onmessage=e=>{const p=pending.get(e.data.id);if(!p)return;pending.delete(e.data.id);clearTimeout(p.timeout);e.data.ok?(e.data.release===RELEASE?p.resolve(e.data):p.reject(Error('CAD version mismatch. Reload the page.'))):p.reject(Error(e.data.error))};worker.onerror=e=>{e.preventDefault?.();const restarted=restartWorker(),text=(e.message||'CAD worker crashed')+(restarted?' — engine restarted, rebuild the model.':'');for(const p of pending.values()){clearTimeout(p.timeout);p.reject(Error(text))}pending.clear();controls()}}
async function build(spec,record=true,target=null,source='manual',context={},keepCamera=false){if(busy||dragging||hunting)return false;cancelLive();if(spec===null)return clearWorkspace(record,target,source);let clean;try{clean=validate(spec)}catch(e){msg(e.message,true);return false}busy=true;controls();timeline();$('loading').hidden=false;$('loading').textContent='Building solid geometry…';$('kernelStatus').textContent='Computing…';try{const data=await rpc('build',{spec:clean});show(data,keepCamera);current=clean;generationState('');revision=data.rev;dirty=!!(context.dimensionEdit&&context.editSeq!==editSeq);if(record)recordSpec(structuredClone(clean),source,context.startedAt);else if(target!==null)cursor=target;if(context.dimensionEdit)info();else renderForm();if(compActive&&modelComponents().includes(compActive))showComponent(compActive,true);else compActive=null;if(clean.drawing){const checks=data.quality?.drawingCuts||[],passed=checks.filter(q=>q.status==='passed').length;$('insight').textContent+='\nCut volume checks: '+passed+'/'+checks.length+' passed; '+(checks.length-passed)+' overlap/unavailable. Not a source accuracy certificate.';} $('stats').textContent=data.bounds.map(x=>x.toFixed(2)).join(' × ')+' mm · '+Math.round(data.triangles.length/3)+' triangles';kernelNote=(data.warnings||[]).join(' ');$('kernelStatus').textContent=dirty?'Updating dimensions…':'Solid built · '+data.ms+' ms · CAD '+data.release+(kernelNote?' · simplified':'');$('loading').hidden=true;log('build',{source,spec:clean,bounds:data.bounds,kernelMs:data.ms,quality:data.quality,...context});msg('Model rebuilt. '+(data.quality?.topology==='passed'?'Topology check passed. ':'Topology check not available; geometry not certified. ')+'Edit or export.');return true}catch(e){$('loading').hidden=!!model;$('loading').textContent=e.message;$('kernelStatus').textContent='Build failed';generationState('Build failed — previous geometry shown',true);revision=null;msg(e.message,true);log('failure',{source,error:e.message,...context});return false}finally{busy=false;controls();timeline()}}
async function clearWorkspace(record=true,target=null,source='delete'){
 if(busy||dragging||hunting)return false;cancelLive();busy=true;controls();
 try{
  await rpc('clear');
  stress?.reset();inspect?.reset();view.gizmo.detach();compCache=null;compSeq++;if(model){view.scene.remove(model);for(const g of view.parts){for(const c of g.children)if(c.userData.compPick){c.geometry.dispose();c.material.dispose()}g.children[0].geometry.dispose();g.children[0].material.dispose()}}
  model=null;view.parts=[];selection=-1;current=null;revision=null;dirty=false;
  $('bodySelect').replaceChildren();selectionUI();renderForm();resetProposal();generationState('');
  $('loading').hidden=true;$('kernelStatus').textContent='Empty workspace · CAD '+RELEASE;$('stats').textContent='—';view.invalidate();
  if(record)recordSpec(null,source);else if(target!==null)cursor=target;
  log('delete',{source,remaining:0});msg('Model removed. Generate a new model or use Undo.');return true;
 }catch(e){msg('Could not clear workspace: '+e.message,true);return false}
 finally{busy=false;controls();timeline()}
}
async function deleteSelected(){
 if(hunting||busy||dragging||dirty||!current||selection<0)return;
 try{const idx=selection,next=removeSelected(current,idx);if(await build(next,true,null,'delete',{body:idx+1},true)){if(next)msg('Selected body removed. Use Undo to restore it.');}}
 catch(e){msg(e.message,true)}
}
$('deleteBody').onclick=deleteSelected;
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function json(value,name){download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),name)}
function renderCandidates(){
 const panel=$('candidatePanel'),sel=$('candidateSelect');sel.replaceChildren(...availablePlans.map((p,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=p.model+' · '+p.preflight.bounds.map(x=>x.toFixed(1)).join(' × ');return o}));panel.hidden=!availablePlans.length;$('candidateSummary').textContent=availablePlans.length+' valid candidates. Rank uses measured checks, not visual similarity. Select an alternative to inspect it.';controls();
}
$('candidateApply').onclick=async()=>{if(busy||dragging)return;const p=availablePlans[Number($('candidateSelect').value)];if(p&&await build(p.spec,true,null,'ensemble-alternative',{model:p.model,notes:p.notes,preflight:p.preflight,evaluation:p.evaluation})){msg(p.model+' · '+p.evaluation.checked+'. '+p.notes)}};
function generationState(text,warning=false){const el=$('generationState');el.hidden=!text;el.textContent=text;el.classList.toggle('warn',warning);}
function resetProposal(){hideUnknown();proposal=null;$('proposalPanel').hidden=true;$('proposalText').textContent=''}
// RC43: nothing recognises the brief. The card under the Build button gives three ways on; none of them starts by itself.
function hideUnknown(){$('unknownCard').hidden=true;$('tryAI').hidden=true}
function planStatus(text,kind=''){const el=$('unknownError');el.textContent=text;el.className=kind}
async function showUnknown(prompt,why){
 const name=unknownName(prompt),near=suggestions(prompt);
 if(prompt!==unknownPrompt){$('unknownAnswer').value='';unknownPrompt=prompt}planStatus('');$('unknownFix').hidden=true;$('unknownRequestBox').open=false;
 $('unknownTitle').textContent='I don\'t have “'+name+'” yet';$('unknownWhy').textContent=why||'Nothing was built: the 3D view still shows the previous model. Pick a way to get it, all free:';
 $('unknownRequest').value=planRequest(prompt);
 $('closestTitle').textContent=near.similar?'Closest models I have':'Nothing similar in the library. Models I do have:';$('closestWay').hidden=!near.items.length;
 $('closest').replaceChildren(...near.items.map(({title,brief})=>{const b=document.createElement('button');b.type='button';b.textContent=title;b.title='Build: '+brief;b.onclick=()=>{if(busy||dragging)return;$('prompt').value=brief;generate().then(showModel)};return b}));
 $('unknownCard').hidden=false;$('tryAI').hidden=false;localNote();controls();$('unknownCard').scrollIntoView({block:'start'});log('unknown_object',{prompt,suggestions:near.items.map(x=>x.title)});
 if(hasGPU===null){hasGPU=false;try{hasGPU=!!await navigator.gpu?.requestAdapter()}catch{}localNote();controls()}
}
function localNote(){
 if(engineMode==='cloud'){$('localTitle').textContent=$('tryAI').textContent='Use the configured Cloud AI';$('localNote').textContent='Sends this brief to the endpoint set in AI setup.';return}
 $('localTitle').textContent=$('tryAI').textContent='Use AI on this computer';const all=aiChosen&&modelChoice==='ensemble',gb=all?Object.values(modelDownloads).reduce((a,b)=>a+b):modelDownloads[aiChosen?modelChoice:'coder'];
 $('localNote').textContent=hasGPU?'Downloads '+(all?'three models, ':'')+'about '+gb.toFixed(1).replace('.0','')+' GB the first time, then runs on your graphics card (it needs roughly 2–4 GB of free video memory). Small models: slower and less precise than a chat. Other models are in AI setup.':'Not available here: this browser or device has no WebGPU graphics. It needs a computer with a recent Chrome or Edge and a graphics card.';
}
function showModel(ok=true){if(ok&&innerWidth<=850)$('viewport').scrollIntoView({block:'center'})}
async function copyText(text,box){try{await navigator.clipboard.writeText(text);return true}catch{box.closest('details')?.setAttribute('open','');box.value=text;box.focus();box.select();try{return document.execCommand('copy')}catch{return false}}}
/** Errors of the CAD kernel name steps; a person or an AI chat needs the name of the part. */
function nameSteps(text,spec){return String(text).replace(/\bs(\d{1,2})\b/g,(m,n)=>{const at=spec?.steps?.findIndex(x=>x.id===m)??-1,named=at<0?null:spec.steps.slice(at).find(x=>x.name);return named?'part “'+named.name+'”':m})}
/** Builds a pasted AI answer; used by the card and by the “Import AI plan” dialog. ui: {say(text,kind), fix(bool), done()} */
async function buildFromAnswer(raw,prompt,ui){
 if(busy||dragging)return false;let p=null;ui.fix(false);
 try{
  p=decodePlan(raw);const spec=p.format==='parts'?validate(p.spec):validateIntent(prompt,p.spec,current);
  ui.say('Checking CAD geometry…');busy=true;controls();const q=(await rpc('validate',{spec})).quality;if(q)evaluateCandidate('',q);busy=false;controls();ui.done();
  if(!await build(spec,true,null,'external-ai-plan',{prompt,notes:p.notes}))return false;
  const problems=p.parts?checkPlan(prompt,p.parts):[],title=p.title||unknownName(prompt);
  $('aiStatus').textContent='Imported AI plan · CAD built locally';msg('New model built from imported AI plan: '+title+'. '+p.notes+(problems.length?' Check: '+problems.join('. ')+'.':''));
  if(problems.length){planProblem=problems;ui.review(title,problems)}else hideUnknown();
  return true;
 }catch(e){const text=nameSteps(e.message,p?.spec);planProblem=text;ui.say(text,'error');ui.fix(!/^Paste the|^This is the request|^No plan found/.test(text));msg(text,true);log('failure',{source:'external-ai-plan',error:text});return false}
 finally{busy=false;controls()}
}
const cardUI={say:planStatus,fix:on=>$('unknownFix').hidden=!on,done(){planStatus('')},review(title,problems){$('unknownCard').hidden=false;$('unknownTitle').textContent='“'+title+'” is built';$('unknownWhy').textContent='Look at it in the 3D view. A check found something the AI chat can improve:';planStatus(problems.join('. ')+'.');$('unknownFix').hidden=false}};
async function generate(){
 if(busy||dragging)return;cancelLive();if(mode==='image'){if(!attached){msg('Attach a reference image first.',true);return}busy=true;controls();generationState('Tracing image locally…');try{const ok=await drawing.analyze(attached);generationState(ok?'2D trace ready — review then build':'Drawing trace failed',!ok);if(ok){$('aiStatus').textContent='Drawing vectorizer · local CPU';msg('Review green outline, red openings and blue interior contours. Choose feature operations, set width / thickness, then Build 3D. No text prompt required.')}}finally{busy=false;controls()}return}aiCancelled=false;availablePlans=[];$('candidatePanel').hidden=true;const useAI=forceAI;forceAI=false;resetProposal();const prompt=$('prompt').value.trim(),inputMode=mode;
 if(!prompt&&!(mode==='image'&&attached)){msg('Enter a design brief or attach an image.',true);return}
 if(mode==='image'&&!attached){msg('Attach a reference image first.',true);return}
 const began=performance.now();generationState('Generating new model… previous geometry shown');busy=true;controls();let source='rule-parser';
 try{
  let response;
  if(mode==='text'){
   try{response=useAI?{}:parseLocal(prompt,current,lastBounds)}catch(e){response={question:e.message,blocked:true}}
   // Fast deterministic commands do not need a neural model. Missing known dimensions remain visible.
   if(response.spec){$('aiStatus').textContent=response.route==='smart'?'Smart CAD · no AI download':'Fast CAD · no AI download';busy=false;await build(response.spec,true,null,response.route==='smart'?'smart-cad':source,{prompt,inputType:mode,totalBeforeKernelMs:Math.round(performance.now()-began),notes:response.notes||''});if(response.notes&&revision)msg(response.notes);return}
   // RC43: an unknown object never starts a download by itself, unless a local mode was chosen in AI setup
   const unknown=!useAI&&!classifyIntent(prompt).edit&&(!response.blocked||response.offerAI);
   if(unknown&&!(engineMode==='local'||!response.offerAI&&(engineMode==='cloud'||aiChosen))){generationState('“'+unknownName(prompt)+'” not built · choice needed — the model shown is the previous one',true);$('aiStatus').textContent='No ready model · see the three ways below';msg(response.offerAI?response.question:unknownMessage(unknownName(prompt)),true);showUnknown(prompt);return}
   if(response.blocked&&!response.offerAI){generationState('Input needed — previous model shown',true);msg(response.question,true);return}if(engineMode==='auto'){ $('aiStatus').textContent='Complex request · local AI (first use downloads model)'; }
  }
  source=engineMode==='cloud'?'cloud-ai':'local-ai';
  if(mode==='image'&&!observation){
   const r=await aiRequest({prompt,current:null,image:attached});observation=r.observation;
   $('observationText').value=observation;$('observationPanel').hidden=false;
   generationState('Image review needed — previous model shown',true);msg('Image observation ready. Correct it, supply known measurements, then click Interpret & build again. No dimensions are verified.');
   log('image_observation',{model:r.model});return;
  }
  if(mode==='image'&&!prompt){generationState('Measurements needed — previous model shown',true);msg('Add known dimensions or scale in Design brief before creating a CAD proposal.');return}
  const editing=classifyIntent(prompt).edit,choice1=aiChosen?modelChoice:'coder';   // one model unless “compare 3” was chosen in AI setup
  const payload={prompt,demo:inputMode==='text',...(inputMode==='text'&&!editing?{format:'parts'}:{}),current:editing?current:null,confirmDescription:mode==='image'?$('observationText').value:null};
  if(inputMode==='text'&&engineMode!=='cloud'&&choice1==='ensemble'){
   const failures=[];const accepted=[];
   for(let i=0;i<ensembleOrder.length;i++){
    if(aiCancelled)throw Error('AI cancelled');
    const choice=ensembleOrder[i];let repair=null,held=null;
    for(let retry=0;retry<2;retry++){
     if(aiCancelled)throw Error('AI cancelled');
     try{
      generationState('Local AI '+(i+1)+' / '+ensembleOrder.length+' · previous geometry shown');$('aiStatus').textContent='Local ensemble · '+choice+' ('+(i+1)+'/3)';
      const candidate=await localRequest({...payload,modelChoice:choice,repair});
      if(aiCancelled)throw Error('AI cancelled');
      const spec=candidate.parts?validate(candidate.spec):validateIntent(prompt,candidate.spec,current);const preflight=await rpc('validate',{spec});
      if(aiCancelled)throw Error('AI cancelled');
      const problems=candidate.parts?checkPlan(prompt,candidate.parts):[],evaluation=evaluateCandidate(prompt,preflight.quality,problems);
      const entry={spec,model:candidate.model||choice,notes:(candidate.notes||'')+(problems.length?' Check: '+problems.join('. ')+'.':''),preflight:preflight.quality,evaluation,order:i,attempts:retry+1,problems};
      if(problems.length&&!retry){held=entry;throw Error(problems.join('. '))}
      if(held&&held.problems.length<problems.length)accepted.push(held);else accepted.push(entry);held=null;
      log('candidate',{model:candidate.model,accepted:true,evaluation,quality:preflight.quality});break;
     }catch(e){
      if(aiCancelled||/cancel/i.test(e.message))throw e;repair=String(e.message).slice(0,500);failures.push(choice+': '+repair);log('candidate',{model:choice,accepted:false,error:repair});
      if(!held&&/WebGPU|not available|timed out|GPU|memory|worker/i.test(repair))break;
     }
    }
    if(held)accepted.push(held);   // the repair round failed: keep the first plan, with what the check found
   }
   if(!accepted.length)throw Error('No valid local candidate. '+failures.at(-1));
   availablePlans=rankCandidates(accepted);
   const p=availablePlans[0];busy=false;const ok=await build(p.spec,true,null,'local-ensemble',{prompt,model:p.model,notes:p.notes,preflight:p.preflight,candidates:accepted.length,evaluation:p.evaluation});
   if(ok){$('aiStatus').textContent='Local ensemble · '+accepted.length+'/3 valid';renderCandidates();msg('Selected '+p.model+'. '+p.evaluation.checked+'. '+p.notes+' Compare other valid designs in Candidates.');}
   return;
  }
  let checked,lastError=null,held=null;
  for(let attempt=0;attempt<3;attempt++){
   try{
    response=await aiRequest({...payload,repair:lastError,modelChoice:choice1==='ensemble'?'coder':choice1});if(aiCancelled)throw Error('AI cancelled');
    if(typeof response.plan==='string')response={...response,...decodePlan(response.plan)};   // an endpoint may return the raw answer
    $('aiStatus').textContent=(engineMode==='cloud'?'Cloud AI · ':'Local AI · ')+(response.model||'ready');
    if(response.question){if(inputMode==='text')throw Error('CAD_OUTPUT_QUESTION: Return a nonempty CAD operation list, not a question.');if(!meaningfulQuestion(response.question))throw Error('CAD_OUTPUT_QUESTION: Ask a specific answerable question or return a model using declared demo dimensions. Do not restate the request.');generationState('Answer needed — previous model shown',true);msg(response.question);log('clarification',{source,prompt,question:response.question,inputType:mode});return}
    const spec=response.parts?validate(response.spec):validateIntent(prompt,response.spec,current);
    msg('Checking real CAD geometry (attempt '+(attempt+1)+'/3)…');
    checked=await rpc('validate',{spec});if(inputMode==='text')evaluateCandidate(prompt,checked.quality);
    proposal={spec,context:{source,prompt,inputType:inputMode,model:response.model,totalBeforeKernelMs:Math.round(performance.now()-began),notes:response.notes||'',preflight:checked.quality,attempts:attempt+1}};
    const problems=response.parts?checkPlan(prompt,response.parts):[];if(problems.length){proposal.context.notes+=' Check: '+problems.join('. ')+'.';if(!held&&attempt<2){held=proposal;proposal=null;throw Error(problems.join('. '))}}
    break;
   }catch(e){lastError=nameSteps(e.message,response?.spec);if(held&&(aiCancelled===false)&&(attempt===2||/WebGPU|timed out|HTTP/i.test(lastError))){proposal=held;break}log('repair_attempt',{attempt:attempt+1,error:lastError});if(/cancel|WebGPU|not available|timed out|model not available|GPU|memory|worker/i.test(lastError)||attempt===2)throw e;msg(/^CAD_OUTPUT_/.test(lastError)?'AI response was incomplete. Retrying with a compact plan…':'Validation failed; repairing plan…')}
  }
  if(!proposal)throw Error(lastError||'No validated plan');
  if(inputMode==='text'){
   const p=proposal;resetProposal();busy=false;
   const built=await build(p.spec,true,null,source,p.context);
   if(built){$('aiStatus').textContent='New model built · '+(response.model||'AI');msg('New model generated and displayed. '+(p.context.notes||'Review dimensions before use.'));}
   return;
  }
  generationState('Review image proposal — previous model shown',true);
  $('proposalText').textContent=JSON.stringify(proposal.spec,null,2);$('proposalPanel').hidden=false;
  const q=checked.quality;msg('CAD preflight passed. Extents: '+q.bounds.map(x=>x.toFixed(2)).join(' × ')+' mm. '+(q.volume===null?'':'Volume: '+q.volume.toFixed(2)+' mm³. ')+(q.topology==='passed'?'Topology passed. ':'Topology unavailable. ')+'Check the design against your brief before accepting.');

 }catch(e){generationState('Generation failed — previous model shown',true);msg('Generation failed: '+e.message+' Previous model unchanged. For a novel design, use a configured stronger AI or Import AI plan.',true);$('aiStatus').textContent='Generation failed · showing previous model';log('failure',{source,inputType:inputMode,error:e.message});if(inputMode==='text'&&!classifyIntent(prompt).edit)showUnknown(prompt,aiCancelled?'Cancelled. The 3D view still shows the previous model. Other ways:':'The AI did not produce a usable model: '+nameSteps(e.message).slice(0,300)+' The 3D view still shows the previous model. Other ways:')}
 finally{busy=false;controls()}
}
$('externalPlan').onclick=()=>{try{$('externalBrief').value=planRequest($('prompt').value);$('externalJSON').value='';$('externalError').textContent='';$('fixExternal').hidden=true;$('externalDialog').showModal()}catch(e){msg(e.message,true)}};
const dialogUI={say(text,kind=''){$('externalError').textContent=text;$('externalError').className=kind},fix:on=>$('fixExternal').hidden=!on,done(){$('externalDialog').close()},review(title,problems){const p=$('prompt').value.trim();if(p){unknownPrompt=p;$('unknownRequest').value=planRequest(p)}$('unknownAnswer').value='';$('closestWay').hidden=true;cardUI.review(title,problems)}};   // the card stays open beside the model, with the correction request
$('copyExternal').onclick=async()=>dialogUI.say(await copyText($('externalBrief').value,$('externalBrief'))?'Prompt copied.':'Copy the selected prompt manually.');
$('fixExternal').onclick=async()=>{const text=correctionRequest($('prompt').value,planProblem);dialogUI.say(await copyText(text,$('externalBrief'))?'Correction request copied. Send it in the same chat, then paste the new answer.':'Copy the selected text manually.')};
$('buildExternal').onclick=()=>buildFromAnswer($('externalJSON').value,$('prompt').value.trim(),dialogUI);
$('unknownCopy').onclick=async()=>{const ok=await copyText(planRequest(unknownPrompt),$('unknownRequest'));planStatus(ok?'Request copied. Open a chat, paste it and send; then copy the whole answer.':'Copy the selected text by hand.',ok?'ok':'')};
$('unknownFix').onclick=async()=>{const ok=await copyText(correctionRequest(unknownPrompt,planProblem),$('unknownRequest'));if(ok)$('unknownAnswer').value='';planStatus(ok?'Correction request copied. Send it in the same chat, then paste the new answer here.':'Copy the selected text by hand.',ok?'ok':'')};
$('unknownBuild').onclick=()=>buildFromAnswer($('unknownAnswer').value,unknownPrompt,cardUI).then(showModel);
$('prompt').addEventListener('input',resetProposal);$('tryAI').onclick=()=>{forceAI=true;generate()};
$('acceptProposal').onclick=async()=>{if(!proposal||busy)return;const p=proposal;try{validateIntent($('prompt').value,p.spec,current)}catch(e){resetProposal();msg(e.message,true);return}resetProposal();await build(p.spec,true,null,p.context.source||'local-ai',p.context)};
$('rejectProposal').onclick=()=>{resetProposal();generationState('Proposal rejected — previous model shown',true);msg('Proposal rejected. Refine the brief and try again.')};
for(const [id,example] of Object.entries(examples)){const b=document.createElement('button');b.textContent=example.title;b.title=example.brief;b.onclick=()=>{resetProposal();build(example.spec,true,null,'reference-example',{example:id})};$('examples').append(b)}
for(const type of Object.keys(schema)){const b=document.createElement('button');b.dataset.type=type;const s=document.createElement('span');s.textContent=icon[type];b.append(s,document.createTextNode(schema[type].label));b.onclick=()=>{resetProposal();build(defaults(type))};$('templates').append(b)}
$('parameters').onsubmit=e=>{e.preventDefault();$('apply').click()};$('apply').onclick=()=>applyDimensions(false);$('liveDimensions').onchange=()=>{if($('liveDimensions').checked&&dirty)scheduleLive();else cancelLive()};$('generate').onclick=generate;
// RC36: example parts picker under the brief box: writes the brief and builds it
for(const [group,list] of examplePrompts){const g=document.createElement('optgroup');g.label=group;for(const p of list){const o=document.createElement('option');o.value=p;o.textContent=p;g.append(o)}$('promptExamples').append(g)}
$('promptExamples').onchange=()=>{const v=$('promptExamples').value;if(!v)return;$('promptExamples').value='';if(busy||dragging)return;$('prompt').value=v;generate()};
$('undo').onclick=()=>{if(cursor>0){hideUnknown();build(history[cursor-1],false,cursor-1,'undo')}};$('redo').onclick=()=>{if(cursor<history.length-1){hideUnknown();build(history[cursor+1],false,cursor+1,'redo')}};
$('iso').onclick=()=>fit();$('fit').onclick=()=>fit();$('resetView').onclick=()=>{if(hunting){if(wire)$('wire').click();fit();return}compActive=null;compSeq++;clearStepHighlight();filterSteps();if($('wire').getAttribute('aria-pressed')==='true')$('wire').click();fit();msg('View reset.')};$('top').onclick=()=>fit([0,0,1]);$('front').onclick=()=>fit([0,-1,0]);$('wire').onclick=()=>{wire=!wire;$('wire').setAttribute('aria-pressed',String(wire));if(model){for(const g of view.parts)g.children[0].material.wireframe=wire;view?.invalidate()}};
function setMode(m){if(m!=='scan'&&mode==='scan')scan?.deactivate();resetProposal();if(m!==mode&&!busy)generationState('');mode=m;$('textMode').classList.toggle('active',m==='text');$('imageMode').classList.toggle('active',m==='image');$('imagePanel').hidden=m!=='image';$('scanMode').classList.toggle('active',m==='scan');$('scanPanel').hidden=m!=='scan';document.body.classList.toggle('scan-mode',m==='scan');if(m==='scan'&&scan&&!scan.active)scan.activate();$('generate').textContent=m==='image'?'Trace 2D drawing':'Interpret & build ↗';$('observationPanel').hidden=true;}$('textMode').onclick=()=>setMode('text');$('imageMode').onclick=()=>setMode('image');{const q=new URLSearchParams(location.search);if(q.has('scan')||q.has('allscans'))$('scanMode').hidden=false}// RC28: the browser 3D scan is hidden (unreliable on real photos; the scan is the native iPhone app); ?scan shows it
$('scanMode').onclick=()=>{if(!scan){msg('3D viewer unavailable.',true);return}setMode('scan')};
let imageLoadId=0;$('image').onchange=()=>{const loadId=++imageLoadId;drawing.reset();const f=$('image').files[0];attached=null;observation=null;$('observationPanel').hidden=true;resetProposal();$('preview').hidden=true;$('preview').removeAttribute('src');if(!f)return;const type=imageType(f.name,f.type);if(!type||f.size>MAX_IMAGE_BYTES){msg('Use PNG, JPEG/JFIF, WebP, BMP or SVG under 20 MB.',true);$('image').value='';return}const reader=new FileReader();reader.onload=()=>{if(loadId!==imageLoadId)return;attached=reader.result;$('preview').src=attached;$('preview').hidden=false;msg('Reference ready. Click Trace 2D drawing; no prompt required.')};reader.onerror=()=>msg('Could not read the image.',true);reader.readAsDataURL(new Blob([f],{type}))};$('clearImage').onclick=()=>{imageLoadId++;drawing.reset();attached=null;observation=null;$('observationPanel').hidden=true;resetProposal();$('image').value='';$('preview').removeAttribute('src');$('preview').hidden=true};
$('settings').onclick=()=>{$('engineMode').value=engineMode;$('modelChoice').value=modelChoice;$('cloudURL').value=cloud?.url||'';$('cloudToken').value='';$('aiDialog').showModal()};$('aiDialog').addEventListener('close',()=>{if($('aiDialog').returnValue!=='connect')return;const selectedMode=$('engineMode').value;if(selectedMode==='cloud'){try{const url=new URL($('cloudURL').value);if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS endpoint required');const token=$('cloudToken').value||cloud?.token;if(!token)throw Error('Tester token required');cloud={url:url.href,token};$('cloudToken').value=''}catch(e){msg(e.message,true);return}}engineMode=selectedMode;aiChosen=selectedMode!=='cloud'||aiChosen;if(modelChoice!==$('modelChoice').value){clearTimeout(idleAI);localWorker?.terminate();localWorker=null;modelChoice=$('modelChoice').value;}$('aiStatus').textContent=engineMode==='auto'?'Verified CAD · AI on request':'Verified CAD · AI for complex requests';msg(engineMode==='cloud'?'Cloud endpoint configured; requests may leave your device. Free quota must be configured by administrator.':'Mode updated. A request without a ready model now starts the local AI; the first one downloads the weights.')});$('cancelAI').onclick=()=>{aiCancelled=true;cloudAbort?.abort();clearTimeout(idleAI);if(localPending){const p=localPending;localPending=null;clearTimeout(p.timer);localWorker?.terminate();localWorker=null;p.reject(Error('AI cancelled'));}};$('learn').onclick=()=>openLab();$('tryIt').onclick=()=>openTry();
document.querySelectorAll('[data-format]').forEach(b=>b.onclick=async()=>{if(hunting||busy||dragging||dirty||!revision)return;busy=true;controls();const format=b.dataset.format;try{const r=await rpc('export',{format,rev:revision});download(r.blob,current.type+'.'+(format==='step'?'stp':format));log('export',{format,bytes:r.blob.size,spec:current});msg('Exported '+format.toUpperCase()+' · '+r.blob.size+' bytes')}catch(e){msg(e.message,true);log('export_failure',{format,error:e.message})}finally{busy=false;controls()}});
$('save').onclick=()=>{if(dirty||busy||dragging){msg('Rebuild before saving parameter changes.',true);return}let out;try{out=serializeProject(current,history,cursor)}catch(e){msg(e.message,true);return}download(new Blob([out.text],{type:'application/json'}),'cad-studio-project.json');if(out.dropped)msg('Project saved; '+out.dropped+' oldest revisions omitted to stay within the reopen limit.')};$('open').onclick=()=>$('projectFile').click();$('projectFile').onchange=async()=>{const f=$('projectFile').files[0];if(!f||busy)return;try{if(f.size>PROJECT_MAX_BYTES)throw Error('Project too large');const p=JSON.parse(await f.text());if(p.version!==1)throw Error('Unsupported project version');const s=projectSpec(p.spec);const h=Array.isArray(p.history)?p.history.slice(-HISTORY_LIMIT).map(projectSpec):[];const idx=p.cursor-(Array.isArray(p.history)?Math.max(0,p.history.length-HISTORY_LIMIT):0);const usable=Number.isInteger(idx)&&idx>=0&&idx<h.length&&JSON.stringify(h[idx])===JSON.stringify(s);if(await build(s,false,null,'project import')){history=usable?h:[s];cursor=usable?idx:0;liveAt=0;timeline();controls()}}catch(e){msg(e.message,true)}finally{$('projectFile').value=''}};$('report').onclick=()=>json({version:RELEASE+'-preview',unit:'mm',events:logs},'cad-research-log.json');
// ---------- Student lab (RC44, hunt-ui-100.mjs) ----------
// The lab shows its own parts in the same 3D view. The user's model, selection, highlights, camera and strength check are put
// aside as they are and come back untouched; lab parts are meshed with the kernel's 'step' action, so the exportable model,
// its revision, the history, the undo state and the unsaved-changes flag never change.
const labStage={
 ready:()=>!!view&&!busy&&!dragging,
 enter(){
  if(hunting)return;const was=mode;if(mode==='scan')setMode('text');cancelLive();clearStepRequests();const {camera,orbit,grid}=view,shown=model;
  const saved={mode:was,model:shown,parts:view.parts,selection,compActive,compCache:compCache?.loading?null:compCache,stepMark,stepShown,lastBounds,wire,revision,grid:grid.scale.x,
   camera:{position:camera.position.clone(),turn:camera.quaternion.clone(),up:camera.up.clone(),near:camera.near,far:camera.far,target:orbit.target.clone()},stress:stress?.suspend()};
  inspect?.reset();view.gizmo.detach();if(shown)view.scene.remove(shown);model=null;view.parts=[];selection=-1;compActive=null;compCache=null;compSeq++;stepMark=stepShown=null;wire=false;$('wire').setAttribute('aria-pressed','false');hunting=saved;controls();view.invalidate()},
 async build(spec,keepCamera=false){
  if(!hunting)throw Error('The lab is closed');const d=await rpc('step',{spec:{type:'program',params:{},steps:spec.steps,result:spec.result},step:spec.result});if(!hunting)throw Error('The lab is closed');
  if(!d.vertices.length||!d.triangles.length)throw Error('Empty model');this.dropEdges();const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<d.vertices.length;i++){const k=i%3;if(d.vertices[i]<lo[k])lo[k]=d.vertices[i];if(d.vertices[i]>hi[k])hi[k]=d.vertices[i]}
  const bounds=hi.map((v,k)=>v-lo[k]);show({vertices:d.vertices,triangles:d.triangles,bounds},keepCamera);
  // Edge lines, so that a step is visible also when both faces have the same shade (top view).
  for(const g of view.parts){const m=g.children[0],e=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry,14),new THREE.LineBasicMaterial({color:0x14211f,transparent:true,opacity:.75}));e.raycast=()=>{};e.userData.labEdges=true;Object.assign(m.material,{polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});g.add(e)}
  view.invalidate();return bounds},
 dropEdges(){for(const g of view?.parts||[])for(const c of [...g.children])if(c.userData.labEdges){g.remove(c);c.geometry.dispose();c.material.dispose()}},
 clear(){if(!hunting||!model)return;stress?.reset();this.dropEdges();view.scene.remove(model);for(const g of view.parts){g.children[0].geometry.dispose();g.children[0].material.dispose()}model=null;view.parts=[];view.invalidate()},
 async restore(){
  if(!hunting)return;const s=hunting,{camera,orbit,grid}=view;inspect?.reset();inspect?.setLabels(INSPECT_LABELS);this.clear();hunting=null;
  ({model,selection,compActive,compCache,stepMark,stepShown,lastBounds,wire}=s);view.parts=s.parts;if(model)view.scene.add(model);$('wire').setAttribute('aria-pressed',String(wire));grid.scale.setScalar(s.grid);
  const c=s.camera;camera.position.copy(c.position);camera.up.copy(c.up);camera.near=c.near;camera.far=c.far;camera.updateProjectionMatrix();orbit.target.copy(c.target);orbit.update();camera.position.copy(c.position);camera.quaternion.copy(c.turn);
  stress?.resume(s.stress);if(selection>=0&&toolMode!=='select')view.gizmo.attach(view.parts[selection]);if(s.mode==='scan')setMode('scan');controls();view.invalidate();
  if(compActive&&!stepMark)showComponent(compActive,true);
  // The CAD engine was restarted meanwhile: give it the user's model again, so that export works as before.
  if(s.revision&&!revision&&current){busy=true;controls();try{revision=(await rpc('build',{spec:current})).rev}catch(e){msg('The CAD engine was restarted. Rebuild the model before export: '+e.message,true)}finally{busy=false;controls()}}
  if(dirty)scheduleLive()}
};
function clearStepRequests(){stepSeq++;document.querySelectorAll('.step-show').forEach(b=>{if(b.textContent==='…')b.textContent='Show'})}
async function openLab(){
 try{
  labLoad??=import('./hunt-ui-100.mjs').then(ui=>ui.setupHunt({THREE,view,inspect,stress,ready:labStage.ready,build:(...a)=>labStage.build(...a),clear:()=>labStage.clear(),getCurrent:()=>labStage.enter(),restore:()=>labStage.restore(),message:msg,download,fit,audit:window.__cadAudit}));
  lab=await labLoad;lab.open();
 }catch(e){labLoad=null;msg('The student lab could not be loaded: '+(e.message||e),true)}
}
// “Make a part and try it” (RC46, try-ui-100.mjs) uses the same stage as the lab.
async function openTry(){
 try{
  tryLoad??=import('./try-ui-100.mjs').then(ui=>ui.setupTry({THREE,view,inspect,ready:labStage.ready,build:(...a)=>labStage.build(...a),enter:()=>labStage.enter(),restore:()=>labStage.restore(),clear:()=>labStage.clear(),use:spec=>build(spec,true,null,'try-it'),copyText,download,audit:window.__cadAudit}));
  (await tryLoad).open();
 }catch(e){tryLoad=null;msg('“Make & try” could not be loaded: '+(e.message||e),true)}
}
document.querySelector('header .version').textContent=LABEL;{const fv=document.getElementById('footVersion');if(fv)fv.textContent=LABEL}renderForm();controls();try{initViewer();setupIsometric({message:msg,image:()=>attached,commit:spec=>{resetProposal();return build(spec,true,null,'isometric-drawing',{inputType:'image'})}});scan=setupScan({THREE,view,message:msg,enter:()=>{inspect?.reset();view.gizmo?.detach();if(model)model.visible=false;scanSaved=[$('partTitle').textContent,$('stats').textContent];$('partTitle').textContent='Scan to print';$('stats').textContent='Mesh units: mm'},leave:()=>{if(model)model.visible=true;if(scanSaved){$('partTitle').textContent=scanSaved[0];$('stats').textContent=scanSaved[1]}}});stress=setupStress({THREE,view,message:msg});inspect=setupInspect({THREE,view,viewport:$('viewport'),onUse:t=>lab?.used(t)});if(window.__cadAudit)Object.assign(window.__cadAudit,{stressPick:(kind,i,normal)=>stress.pick(kind,i,normal),stressState:()=>{const s=stress.state();return {fixed:s.fixed,load:s.load,result:s.result,colored:s.colored}},topoState:()=>stress.topoState()});if(window.__cadAudit)window.__cadAudit.workspace=()=>({spec:JSON.stringify(current),history:JSON.stringify(history),cursor,dirty,revision,mode,selection,wire,step:stepShown,component:compActive,busy,lab:!!hunting,camera:view.camera.position.toArray(),undo:!$('undo').disabled,redo:!$('redo').disabled});startWorker();build(current);let reopen=false;try{reopen=sessionStorage.getItem('cadLabOpen')==='1'}catch{}if(reopen)openLab()}catch(e){$('loading').textContent='WebGL or worker unavailable: '+e.message;msg(e.message,true)}
