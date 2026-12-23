// Student lab (RC44, simpler since RC45): “find the error”. Four steps for each part: read the requirement, say right or wrong, mark the place,
// pick the reason. One button runs first test → practice → second test; single parts of that path are under “For teachers”. Cases: hunt-cases-100.mjs. Scoring: hunt-100.mjs.
// This file is only the interface: it never decides what is right. Nothing leaves the device.
import {CASES,ERROR_TYPES,TYPE_TEXT} from './hunt-cases-100.mjs';
import {newSession,assignForm,pathNext,reasonsFor,SURE,nextCase,answer,finished,profile,report,save,load,merge,canSave,cleanCode,STORAGE_KEY} from './hunt-100.mjs';
import {MATERIALS} from './fea-100.mjs';
import {INSPECT_LABELS,INSPECT_LABELS_RO} from './inspect-ui-100.mjs';
import {REASONS} from './hunt-reasons-100.mjs';
import {TEXT,EXERCISES,MATERIAL_NAMES} from './hunt-text-100.mjs';
const AMBER=0xffb020,RED=0xff4d4d,PREF='cadLabLanguage',OPEN='cadLabOpen';
const $=id=>document.getElementById(id);
/** Small DOM builder: h('button',{class:'primary',onclick},'text',child). Text is always set as text, never as HTML. */
function h(tag,attrs={},...kids){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v===undefined||v===null||v===false)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e[k]=v;else if(k==='checked'||k==='value'||k==='hidden'||k==='disabled')e[k]=v;else e.setAttribute(k,v===true?'':String(v))}for(const c of kids.flat(3))if(c!==null&&c!==undefined&&c!==false)e.append(c);return e}
const store=()=>{try{return window.localStorage}catch{return null}};
const flag=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem(k);if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v)}catch{}return null};

export function setupHunt({THREE,view,inspect,stress,ready,build,clear,getCurrent,restore,message=()=>{},download,fit,audit}){
 const panel=$('huntPanel'),viewport=$('viewport'),canvas=view.renderer.domElement;
 let sessions=[],session=null,lang='en',screen='',current=null,draft=null,tools=null,working=false,entered=false,isOpen=false,openSeq=0,seq=0,results=null,review=null,shownId=null,loads={},setup={mode:'practice',form:'auto',code:''},removed=[],ticking=false,marking=false,cancelPlace=null,note='',saveFailed=false,userMark=null;
 const t=(k,...a)=>{const v=TEXT[lang][k];return typeof v==='function'?v(...a):v};
 const typeName=k=>TYPE_TEXT[k]?.[lang][0]||'—';
 const byId=id=>CASES.find(c=>c.id===id)||null;
 const pct=v=>Number.isFinite(v)?Math.round(v*100)+' %':'—';
 const persist=()=>{try{const s=store();if(!s)throw Error();saveFailed=save(s,sessions,removed)===false}catch{saveFailed=true}};

 // ---------- overlays inside the 3D view ----------
 const busyBox=h('div',{id:'huntLoading',role:'status',hidden:true}),size=h('span',{id:'huntSize'});
 const aim=h('div',{id:'huntAim',tabindex:'0',role:'application',hidden:true},h('i'));viewport.append(busyBox,aim);document.querySelector('.view-footer')?.append(size);
 const sayBusy=x=>{busyBox.textContent=x||'';busyBox.hidden=!x};

 // ---------- opening and leaving ----------
 function open(){
  if(isOpen)return;isOpen=true;const me=++openSeq;flag(OPEN,'1');
  try{sessions=load(store())||[]}catch{sessions=[]}
  saveFailed=!canSave(store());setup.code||=sessions.at(-1)?.code||'';
  let saved=null;try{saved=store()?.getItem(PREF)}catch{}lang=saved==='ro'||saved==='en'?saved:/^ro\b/i.test(navigator.language||'')?'ro':'en';
  document.body.classList.add('hunt-mode');panel.hidden=false;labels();goStart();
  (async()=>{while(isOpen&&me===openSeq&&!ready())await new Promise(r=>setTimeout(r,80));if(!isOpen||me!==openSeq||entered)return;getCurrent();entered=true;sayBusy('');if(screen==='start')render()})()}
 async function leave(){
  if(!isOpen)return;stopClock();isOpen=false;shownId=null;openSeq++;seq++;working=false;flag(OPEN,null);stopMarking();stopTools();current=null;session=null;setNames(false);
  document.body.classList.remove('hunt-mode');delete document.body.dataset.hunt;panel.hidden=true;panel.replaceChildren();sayBusy('');size.textContent='';
  if(entered){entered=false;await restore()}$('learn')?.focus()}
 // Each step on its own: a tool that fails must never keep the student in the lab or the user's own model away.
 function stopTools(){for(const f of [()=>inspect.reset(),()=>stress?.startPick(null)])try{f()}catch(e){console.error(e)}tools=null}
 // Another tab of this browser stored or deleted something: keep one common list. The session in progress here stays the same object.
 addEventListener('storage',e=>{if(!isOpen||e.key!==STORAGE_KEY&&e.key!==null)return;sessions=e.newValue===null?[]:merge(sessions,load(store()),removed);if(session)sessions=sessions.some(s=>s.id===session.id)?sessions.map(s=>s.id===session.id?session:s):[...sessions,session];if(screen==='start')render(true)});
 // The view buttons belong to the page; while the lab is open they are shown in its language.
 const names=new Map();function setNames(on){for(const id of ['iso','top','front','fit','wire','resetView']){const b=$(id);if(!b)continue;if(!names.has(id))names.set(id,[b.textContent,b.getAttribute('title')]);const [a,c]=on?t('viewButtons')[id]:names.get(id);b.textContent=a;if(c===null)b.removeAttribute('title');else b.title=c}const up=document.querySelector('.axis-legend')?.childNodes[1];if(up)up.textContent=' '+(on?t('up'):'up')+' '}
 function setLang(l){lang=l;try{store()?.setItem(PREF,l)}catch{}labels();if(marking)waitForPlace(t(aim.hidden?'markHint':'aimHint'));render()}
 const labels=()=>inspect.setLabels?.(lang==='ro'?INSPECT_LABELS_RO:INSPECT_LABELS);

 // ---------- 3D view ----------
 /** Shows one case; returns false if a newer request took over. Retries once: a crashed CAD worker is restarted by the app. */
 async function showPart(c,keep=false){
  const me=++seq;stopMarking();shownId=keep?shownId:null;showSize();inspect.marks.clear();inspect.setMode(null);inspect.reset();sayBusy(t('building'));
  let bounds;for(let i=0;;i++){try{bounds=await build(c.spec,keep);break}catch(e){if(me!==seq)return false;if(i){sayBusy('');throw e}}}
  if(me!==seq)return false;shownId=c.id;inspect.refresh?.();sayBusy('');extent=bounds;showSize();return true}
 let extent=null;const showSize=()=>{size.textContent=extent&&shownId?t('overall')+' '+extent.map(v=>lang==='ro'?v.toFixed(1).replace('.',','):v.toFixed(1)).join(' × ')+' mm':''};
 const markSize=()=>{const b=new THREE.Box3();for(const g of view.parts)b.expandByObject(g);return b.isEmpty()?2:Math.max(.6,b.getSize(new THREE.Vector3()).length()*.018)};
 function drawUserMark(p,withLabel){if(p)inspect.marks.add(p,{color:AMBER,r:markSize(),label:withLabel?t('yourMark'):''})}
 function startMarking(byKey){
  if(working||screen!=='case'||!view.parts.length)return;if(marking){stopMarking();updateCase();return}
  stress?.startPick(null);marking=true;waitForPlace(t(byKey?'aimHint':'markHint'));
  if(byKey){aim.hidden=false;aim.style.left=aim.style.top='50%';aim.setAttribute('aria-label',t('aimLabel')+'. '+t('aimHint'));aim.focus()}updateCase()}
 function waitForPlace(text){const old=cancelPlace;cancelPlace=null;old?.();const mine=inspect.clickPoint(hit=>{cancelPlace=null;if(marking)place(hit.point)},{hint:text,onCancel:()=>{if(cancelPlace!==mine)return;cancelPlace=null;const byKey=!aim.hidden;stopMarking();updateCase();if(byKey)$('huntMark')?.focus()}});cancelPlace=mine}
 function stopMarking(){if(!marking)return;marking=false;aim.hidden=true;const stop=cancelPlace;cancelPlace=null;stop?.()}
 function place(p){if(!draft)return;const byKey=!aim.hidden;stopMarking();if(draft.seen)draft.revised=true;draft.point=Array.from(p,Number);inspect.marks.clear();drawUserMark(draft.point);updateCase();$('huntReasons')?.scrollIntoView({block:'nearest'});if(byKey)$('huntReason-0')?.focus({preventScroll:true})}
 // Keyboard way to mark a place: a cross moved with the arrow keys, Enter marks the surface under it.
 aim.onkeydown=e=>{
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(step){e.preventDefault();if(e.shiftKey){orbitBy(step[0]*.2,step[1]*.2);return}const b=viewport.getBoundingClientRect(),d=e.ctrlKey?2:12;aim.style.left=Math.min(b.width-4,Math.max(4,aim.offsetLeft+step[0]*d))+'px';aim.style.top=Math.min(b.height-4,Math.max(4,aim.offsetTop+step[1]*d))+'px';return}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();const b=viewport.getBoundingClientRect(),p=surfaceAt(b.left+aim.offsetLeft,b.top+aim.offsetTop);if(p)place(p);else waitForPlace(t('aimMiss'))}};
 function orbitBy(a,b){const o=view.camera.position.clone().sub(view.orbit.target),s=new THREE.Spherical().setFromVector3(new THREE.Vector3(o.x,o.z,-o.y));s.theta+=a;s.phi=Math.min(Math.PI-.02,Math.max(.02,s.phi+b));const v=new THREE.Vector3().setFromSpherical(s);view.camera.up.set(0,0,1);view.camera.position.copy(view.orbit.target).add(new THREE.Vector3(v.x,-v.z,v.y));view.orbit.update();view.invalidate();if(tools)tools.rotate++}
 function surfaceAt(x,y){const b=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((x-b.left)/b.width*2-1,-(y-b.top)/b.height*2+1),view.camera);
  const hit=ray.intersectObjects(view.parts.map(g=>g.children[0]),false).find(i=>(i.object.material.clippingPlanes||[]).every(p=>p.distanceToPoint(i.point)>=-1e-3));if(!hit)return null;
  const g=hit.object.parent;return g.worldToLocal(hit.point.clone()).add(g.userData.center).toArray()}
 let camAt=null;view.orbit.addEventListener('start',()=>{camAt=isOpen?view.camera.position.clone():null});
 view.orbit.addEventListener('end',()=>{if(tools&&camAt&&camAt.distanceTo(view.camera.position)>1e-6)tools.rotate++;camAt=null});
 function used(tool){if(tools&&tool in tools)tools[tool]++;if(tool==='measure'||tool==='section'){if(marking){stopMarking();updateCase()}stress?.startPick(null)}}

 // ---------- strength check inside the lab (the tool of stress-ui-100.mjs, shown in the lab's words) ----------
 let strength=null;
 function strengthBox(){
  const mat=h('select',{id:'huntMaterial'},Object.keys(MATERIALS).map(k=>h('option',{value:k},(MATERIAL_NAMES[k]?.[lang]||MATERIALS[k].name)))),force=h('input',{id:'huntForce',type:'number',min:'0',step:'any',value:'100'});
  const dir=h('select',{id:'huntDir'},Object.entries(t('directions')).map(([k,v])=>h('option',{value:k},v)));
  const pick=k=>h('button',{type:'button','aria-pressed':'false',onclick:()=>{if(marking){stopMarking();updateCase()}inspect.setMode(null);stress.startPick(k)}},t(k==='fixed'?'pickHeld':'pickLoaded'));
  const held=pick('fixed'),loaded=pick('load'),run=h('button',{type:'button',class:'wide',disabled:true,onclick:()=>{if(stress.run({material:mat.value,force:force.valueAsNumber,dir:dir.value})&&tools)tools.stress++}},t('run'));
  const say=h('p',{role:'status',class:'hunt-note'}),out=h('div',{class:'hunt-load'});
  strength={update(){const s=stress.state();held.setAttribute('aria-pressed',String(s.mode==='fixed'));loaded.setAttribute('aria-pressed',String(s.mode==='load'));held.classList.toggle('done',!!s.fixed);loaded.classList.toggle('done',!!s.load);held.disabled=loaded.disabled=s.running;run.disabled=s.running||!s.fixed||!s.load;
   say.textContent=s.running?t('running',Math.round(s.progress*100)):s.issue?t('loadIssue')[s.issue]||t('loadIssue').failed:s.mode==='fixed'?t('clickHeld'):s.mode==='load'?t('clickLoaded'):s.result?'':!s.fixed||!s.load?t('pickBoth'):t('readyToRun');say.hidden=!say.textContent;
   out.replaceChildren(...(s.result&&s.colored?loadResult(s.result):[]))}};
  const box=h('details',{class:'hunt-tool'},h('summary',{},t('strengthTitle')),h('p',{class:'hunt-note'},t('estimate')),h('div',{class:'hunt-two'},held,loaded),h('div',{class:'hunt-two'},h('label',{},t('material'),mat),h('label',{},t('force'),force)),h('label',{},t('direction'),dir),run,say,out);strength.update();return box}
 const num=(v,d=1)=>{if(!Number.isFinite(v))return '—';const s=Math.abs(v)>=100?v.toFixed(0):Math.abs(v)>=1?v.toFixed(d):v.toPrecision(2);return lang==='ro'?s.replace('.',','):s};
 function loadResult(r){return [h('div',{class:'hunt-scale','aria-hidden':'true'}),h('div',{class:'hunt-scale-text'},h('span',{},'0'),h('span',{},num(r.maxVonMises)+' MPa')),h('p',{},t('loadResult',num(r.maxVonMises),num(r.safetyFactor),num(r.maxDisplacement,2)),' ',h('b',{},t(r.safetyFactor<1?'loadFail':r.safetyFactor<2?'loadLow':'loadOk')))]}
 stress?.onChange(()=>{if(!isOpen)return;strength?.update();onLoadChange()});

 // ---------- session flow ----------
 const active=()=>sessions.find(s=>!closed(s))||null;
 const closed=s=>!!s.endedByStudent||finished(s);
 const hasResults=s=>s.mode!=='test'||finished(s);   // a test that was stopped keeps its results to itself
 // The time on a part starts when it is visible, and leaving or reloading the page stops the clock.
 // It also stops while the page is not visible (another tab or app).
 const startClock=()=>{if(session&&!document.hidden){session.shownAt=Date.now()-(session.seenMs||0);ticking=true}};
 const stopClock=()=>{if(ticking&&session&&session.shownAt){ticking=false;session.seenMs=Date.now()-session.shownAt;persist()}};
 document.addEventListener('visibilitychange',()=>{if(!isOpen)return;if(document.hidden)stopClock();else if(screen==='case'&&!working&&!note&&!ticking)startClock()});
 addEventListener('pagehide',()=>{if(isOpen)stopClock()});
 function begin(o){
  if(working||!entered)return;const seed=(crypto.getRandomValues?.(new Uint32Array(1))[0]??Date.now())%2147483647;
  session=newSession({seed,lang,code:cleanCode(setup.code),previous:sessions,...o});sessions.push(session);persist();next()}
 /** One part of the path on its own, as chosen under “For teachers”. */
 function start(){begin({mode:setup.mode,...(setup.mode!=='test'?{form:null}:setup.form==='auto'?assignForm(sessions,cleanCode(setup.code)):{form:setup.form,assigned:'chosen'})})}
 /** The whole path: first test, practice, second test. */
 function startPath(){const code=cleanCode(setup.code);begin({mode:'test',...assignForm(code?sessions:[],code),path:Math.floor(Math.random()*2**40).toString(36),step:1})}
 function continuePath(){const n=pathNext(sessions);if(n)begin(n);else goStart()}
 async function next(){
  if(working||!session)return;stopMarking();if(closed(session)){finish();return}
  const c=nextCase(session,Date.now());persist();if(!c){finish();return}
  current=c;draft={ok:null,point:null,why:null,seen:false,revised:false,explanation:'',confidence:null};results=review=null;loads={};note='';stopTools();tools={measure:0,section:0,stress:0,rotate:0};clear();screen='case';await load3D()}
 async function load3D(){working=true;render();const me=seq+1;try{if(await showPart(current)){note='';startClock();persist()}}catch{if(me===seq&&isOpen)note='build'}finally{if(me===seq){working=false;if(isOpen)render(true)}}}
 function missing(){const d=draft;if(d.ok===null)return t('needVerdict');if(!d.ok){if(!d.point)return t('needPlace');if(!d.why)return t('needWhy')}if(d.confidence===null)return t('needConfidence');return ''}
 function submit(){
  if(working||screen!=='case'||!current||!view.parts.length||missing())return;working=true;stopMarking();const d=draft;
  try{results=answer(session,{ok:d.ok,point:d.ok?null:d.point,why:d.ok?null:d.why,revised:d.revised,explanation:d.ok?'':d.explanation.trim(),confidence:d.confidence,tools:{...tools}},Date.now());ticking=false;delete session.seenMs;persist()}catch(e){working=false;note='save';render(true);return}
  tools=null;working=false;userMark=d.ok?null:d.point;
  if(session.mode==='practice'){screen='feedback';review={c:current,given:{...d},res:results,back:null};inspect.setMode(null);inspect.reset();stress?.reset();drawTruth();render()}else next()}
 function endPractice(){if(working)return;session.endedByStudent=true;persist();finish()}
 function finish(){stopMarking();stopTools();clear();current=null;shownId=null;results=null;review=null;screen='result';render()}
 function goStart(){stopMarking();stopTools();if(entered)clear();session=null;current=null;review=null;shownId=null;screen='start';render()}

 // ---------- feedback ----------
 // Several errors are numbered, on the part and in the list; on a narrow screen the label is only the number.
 const mainNumber=(c,i)=>errorsOf(c).length>1||viewport.clientWidth<560?(i+1)+'. ':'';
 const typesOf=c=>[...new Set(errorsOf(c).map(e=>typeName(e.type)))].join(', ');
 const errorsOf=c=>c.truth.ok?[]:c.truth.errors||[];
 function drawTruth(){inspect.marks.clear();if(!review)return;if(shownId===review.c.id)errorsOf(review.c).forEach((e,i)=>inspect.marks.add(e.at,{color:RED,r:markSize()*1.25,label:viewport.clientWidth<560?String(i+1):mainNumber(review.c,i)+t('markLabel',local(e.required),local(e.actual))}));if(shownId===review.c.id)drawUserMark(review.given.point,true)}
 // Values such as “39.4 mm” are stored once; Romanian shows a decimal comma.
 const local=v=>v&&typeof v==='object'?v[lang]??v.en:lang==='ro'?String(v??'').replace(/(\d)\.(?=\d)/g,'$1,'):String(v??'');
 async function toggleVersion(){
  if(working||!review)return;const other=shownId===review.c.id?byId(review.c.fixed):review.c;if(!other)return;const auto=!!loads.on;working=true;render(true);
  try{if(await showPart(other,true)){drawTruth();if(auto)runLoad()}}catch{note='build'}finally{working=false;if(isOpen)render(true)}}
 function runLoad(){
  const l=review?.c.load;if(!l||!stress)return;loads.on=shownId;stress.reset();
  if(!stress.pick('fixed',0,l.held)||!stress.pick('load',0,l.loaded)||!stress.run({material:l.material,force:l.force,dir:l.dir||'into',scaleMax:loads[review.c.id]?.maxVonMises}))loads.failed=true;else loads.failed=false;onLoadChange()}
 function onLoadChange(){if(screen!=='feedback'||!loads.on)return;const s=stress.state();if(s.result&&s.colored&&shownId)loads[shownId]=s.result;const box=$('huntLoadResult');if(!box)return;
  const rows=[[review.c.id,'versionShown'],[review.c.fixed,'versionFixed']].filter(([id])=>id&&loads[id]).map(([id,k])=>h('p',{},h('b',{},t(k)+': '),t('loadResult',num(loads[id].maxVonMises),num(loads[id].safetyFactor),num(loads[id].maxDisplacement,2)),' ',t(loads[id].safetyFactor<1?'loadFail':loads[id].safetyFactor<2?'loadLow':'loadOk')));
  box.replaceChildren(...(s.running?[h('p',{},t('running',Math.round(s.progress*100)))]:s.issue||loads.failed?[h('p',{},t('loadIssue').failed)]:[]),...(rows.length?[h('div',{class:'hunt-scale','aria-hidden':'true'}),h('div',{class:'hunt-scale-text'},h('span',{},'0'),h('span',{},num((loads[review.c.id]||loads[shownId]||{}).maxVonMises)+' MPa')),...rows]:[]));const b=$('huntLoad');if(b)b.disabled=s.running}
 async function openReview(i,s=session){if(working)return;const r=s&&hasResults(s)&&records(s)[i];if(!r)return;review={...r,back:'result'};shownId=null;loads={};userMark=r.given.point;current=r.c;screen='feedback';working=true;render();try{if(await showPart(r.c))drawTruth()}catch{note='build'}finally{working=false;if(isOpen)render(true)}}
 function records(s){return (s.answers||[]).map(a=>({c:byId(a.id),given:a,res:a})).filter(r=>r.c)}

 // ---------- screens ----------
 let lastScreen='',teacherOpen=false;
 function render(keepScroll=false){
  if(!isOpen)return;document.body.dataset.hunt=screen==='start'||screen==='result'?'page':'part';setNames(true);showSize();panel.lang=lang;strength=null;const top=panel.scrollTop,focus=document.activeElement?.id&&panel.contains(document.activeElement)?document.activeElement.id:null;
  panel.replaceChildren(bar(),h('div',{class:'hunt-body'},screen==='start'?startScreen():screen==='case'?caseScreen():screen==='feedback'?feedbackScreen():resultScreen()));
  if(screen==='case')updateCase();if(screen==='feedback')onLoadChange();
  if(keepScroll||lastScreen===screen&&screen!=='case')panel.scrollTop=top;else panel.scrollTop=0;if(focus)$(focus)?.focus({preventScroll:true});else if(!keepScroll)panel.querySelector('h2')?.focus({preventScroll:true});lastScreen=screen}
 const bar=()=>h('div',{class:'hunt-bar'},h('b',{},t('lab')),h('div',{class:'hunt-lang',role:'group','aria-label':t('language')},['ro','en'].map(l=>h('button',{type:'button',id:'huntLang-'+l,lang:l,'aria-pressed':String(lang===l),title:l==='ro'?'Română':'English','aria-label':l==='ro'?'Română':'English',onclick:()=>setLang(l)},l.toUpperCase()))),h('button',{type:'button',id:'huntExit',onclick:leave},t('exit')));
 const title=x=>h('h2',{tabindex:'-1'},x);
 function radio(name,value,label,sub,checked,on){return h('label',{class:'hunt-option'},h('input',{type:'radio',name,value:String(value),id:name+'-'+value,checked,onchange:on}),h('span',{},h('b',{},label),sub?h('small',{},sub):null))}
 function startScreen(){
  const open=active(),nextStep=open?null:pathNext(sessions),done=sessions.filter(s=>s.answers.length),choice=(m,f)=>setup.mode===m&&(m!=='test'||setup.form===f),codeNote=h('small',{id:'huntCodeNote',role:'status'}),pick=(m,f)=>()=>{setup.mode=m;if(f)setup.form=f},busy=open||nextStep;
  return [h('div',{class:'hunt-page'},title(t('title')),h('p',{class:'hunt-lead'},t('intro')),h('ol',{class:'hunt-steps'},t('steps').map(s=>h('li',{},s))),
   open?h('section',{class:'hunt-card hunt-open'},h('h3',{},t('unfinished')),h('p',{},t('unfinishedText',t('modeName',open),open.answers.length)),open.mode==='test'?h('p',{class:'hunt-note'},t('stopTest')):null,h('div',{class:'hunt-row'},h('button',{type:'button',class:'primary',id:'huntContinue',disabled:!entered,onclick:()=>{if(working||!entered)return;session=open;next()}},t('continue')),h('button',{type:'button',id:'huntDrop',onclick:()=>{if(working)return;if(open.answers.length)open.endedByStudent=true;else{removed.push(open.id);sessions=sessions.filter(s=>s!==open)}persist();render()}},t('close')))):null,
   nextStep?h('section',{class:'hunt-card hunt-open'},h('h3',{},t('stepsDone',nextStep.step-1)),h('p',{},t('nextIs',t('stepName',nextStep.step))),h('button',{type:'button',class:'primary',id:'huntContinuePath',disabled:!entered,onclick:continuePath},t('continue'))):null,
   h('section',{class:'hunt-card'},busy?h('h3',{},t('startOver')):null,h('label',{for:'huntCode'},t('code')),h('input',{id:'huntCode',type:'text',maxlength:'24',autocomplete:'off',spellcheck:'false',value:setup.code,oninput:e=>{if(e.isComposing)return;const v=cleanCode(e.target.value),same=v===e.target.value;if(!same)e.target.value=v;setup.code=v;codeNote.textContent=same?'':t('codeCleaned')}}),codeNote,h('small',{},t('codeText')),
    h('button',{type:'button',class:busy?'wide':'primary',id:'huntBegin',disabled:!entered||!!open,onclick:startPath},entered?t('start'):t('preparing')),h('p',{class:'hunt-note'},t('pathText'))),
   saveWarning()||h('p',{class:'hunt-note'},t('private')),
   done.length?h('section',{class:'hunt-card'},h('h3',{},t('saved')),h('p',{},t('savedText',done.length,done.reduce((n,s)=>n+s.answers.length,0))),h('div',{class:'hunt-row'},h('button',{type:'button',id:'huntAll',onclick:()=>{session=null;screen='result';render()}},t('viewAll')),removeButton())):null,
   h('details',{class:'hunt-tool',id:'huntTeacher',open:teacherOpen,ontoggle:e=>{teacherOpen=e.target.open}},h('summary',{},t('teacher')),h('fieldset',{},h('legend',{},t('choose')),radio('huntMode','practice',t('practice'),t('practiceText'),choice('practice'),pick('practice')),radio('huntMode','auto',t('testAuto'),t('testAutoText'),choice('test','auto'),pick('test','auto')),radio('huntMode','A',t('testName','A'),t('testAText'),choice('test','A'),pick('test','A')),radio('huntMode','B',t('testName','B'),t('testBText'),choice('test','B'),pick('test','B'))),
    h('button',{type:'button',class:'wide',id:'huntStart',disabled:!entered,onclick:start},t('startPart')),
    h('h3',{},t('more')),h('p',{class:'hunt-note'},t('moreText')),EXERCISES[lang].map(([a,b])=>h('p',{},h('b',{},a),h('br'),b))))]}
 function removeButton(){let armed=false;const b=h('button',{type:'button',class:'hunt-danger',id:'huntDelete',onclick:()=>{if(!armed){armed=true;b.textContent=t('confirmDelete');setTimeout(()=>{if(armed&&b.isConnected){armed=false;b.textContent=t('delete')}},6000);return}armed=false;removed.push(...[...sessions,...load(store())].map(s=>s.id));sessions=[];session=null;try{store()?.removeItem(STORAGE_KEY);store()?.removeItem(PREF)}catch{}setup.code='';teacherOpen=false;goStart();message('')}},t('delete'));return b}
 const saveWarning=()=>saveFailed?h('p',{class:'hunt-warn',role:'alert',id:'huntNotSaved'},t('notSaved')):null;
 const requirement=c=>[title(c.title[lang]),h('h3',{},t('stepRead')),h('ul',{class:'hunt-req'},c.requirement[lang].map(l=>h('li',{},l)))];
 function progress(){const n=session.answers.length||0,total=session.mode==='test'?(session.order||session.cases||[]).length||null:null,i=Math.min(n+(screen==='case'?1:0),total||Infinity);return h('div',{class:'hunt-progress'},h('span',{},(session.step?t('stepOf',session.step)+' · ':'')+t('modeName',session)+' · '+(total?t('partOf',i,total):t('part',i))),total?h('progress',{max:String(total),value:String(n),'aria-label':t('partOf',i,total)}):null)}
 const failed=again=>note==='build'?h('div',{class:'hunt-warn',role:'alert'},h('p',{},t('buildFailed')),h('button',{type:'button',onclick:()=>{note='';again()}},t('again'))):note==='save'?h('p',{class:'hunt-warn',role:'alert'},t('answerFailed')):null;
 function caseScreen(){
  const d=draft,set=(k,v)=>()=>{d[k]=v;updateCase()},turn=ok=>()=>{if(d.seen&&d.ok!==ok)d.revised=true;stopMarking();inspect.marks.clear();d.ok=ok;if(!ok&&d.point)drawUserMark(d.point);updateCase()};
  return [progress(),saveWarning(),...requirement(current),failed(load3D),
   h('form',{id:'huntForm',onsubmit:e=>{e.preventDefault();submit()}},
    h('fieldset',{},h('legend',{},t('verdict')),h('small',{},t('verdictHint')),h('div',{class:'hunt-two'},radio('huntOk','yes',t('meets'),'',d.ok===true,turn(true)),radio('huntOk','no',t('hasError'),'',d.ok===false,turn(false)))),
    h('div',{id:'huntError',hidden:true},h('h3',{},t('where')),h('button',{type:'button',id:'huntMark',class:'wide','aria-pressed':'false',onclick:e=>startMarking(e.detail===0)},t('mark')),h('p',{id:'huntPlace',class:'hunt-note',role:'status'})),
    h('div',{id:'huntReasons',hidden:true},h('fieldset',{},h('legend',{},t('why')),reasonsFor(session,current).map((r,i)=>radio('huntReason',i,r[lang],'',d.why===r.en,set('why',r.en)))),
     h('details',{class:'hunt-tool',open:!!d.explanation},h('summary',{},t('ownWords')),h('textarea',{id:'huntWhy',rows:'2',maxlength:'600','aria-label':t('ownWords'),placeholder:t('whyPlaceholder'),value:d.explanation,oninput:e=>{d.explanation=e.target.value}}))),
    h('fieldset',{id:'huntSureBox',hidden:true},h('legend',{},t('confidence')),h('div',{class:'hunt-levels'},Object.entries(SURE).map(([k,v])=>h('label',{},h('input',{type:'radio',name:'huntSure',id:'huntSure-'+k,value:k,checked:d.confidence===v,onchange:set('confidence',v)}),h('span',{},t('sureNames')[k]))))),
    stress?strengthBox():null),
   session.mode==='practice'?h('button',{type:'button',class:'subtle',id:'huntEnd',onclick:endPractice},t('endPractice')):null,
   // Outside the form, so that it can stay at the bottom of the panel while the form is still below the fold.
   h('div',{class:'hunt-send'},h('p',{id:'huntNeed',role:'status'}),h('button',{class:'primary',id:'huntSubmit',form:'huntForm',disabled:true},t('submit')))]}
 // One question at a time: the place after “wrong”, the reasons after the place, the confidence last. The reasons are never visible before a place is
 // marked, because they could give the error away; a change after that is stored as `revised`.
 function updateCase(){
  if(screen!=='case'||!$('huntForm'))return;const d=draft,need=working?t('building'):missing(),reasons=d.ok===false&&!!d.point;if(reasons)d.seen=true;$('huntError').hidden=d.ok!==false;$('huntReasons').hidden=!reasons;$('huntSureBox').hidden=!(d.ok||reasons&&d.why);
  $('huntMark').textContent=marking?t('markCancel'):d.point?t('markAgain'):t('mark');$('huntMark').setAttribute('aria-pressed',String(marking));$('huntMark').disabled=working||!view.parts.length;$('huntPlace').textContent=marking?t('markHint'):d.point?t('marked'):t('reportOne');$('huntPlace').classList.toggle('done',!!d.point&&!marking);
  const n=$('huntNeed');if(n.textContent!==need)n.textContent=need;$('huntSubmit').disabled=working||!!need||!view.parts.length}
 const line=(ok,name,text)=>h('li',{class:ok?'yes':'no'},h('b',{},name+': '),t(ok?'right':'wrong'),text?' — '+text:'');
 function feedbackScreen(){
  const {c,given,res,back}=review,errs=errorsOf(c),verdictRight=given.ok===c.truth.ok,full=res.correct&&res.whyRight!==false,said=REASONS[c.id]?.find(r=>r.en===given.why),because=REASONS[c.id]?.find(r=>r.error===(res.matched??0)),onFixed=shownId&&shownId!==c.id,fixed=c.fixed&&c.fixed!==c.id&&byId(c.fixed);
  const verdict=t(c.truth.ok?'meets':'hasError');
  return [back?null:progress(),saveWarning(),title(c.title[lang]),failed(()=>{working=false;shownId=null;openAgain()}),
   h('section',{class:'hunt-card '+(full?'good':'bad'),id:'huntFeedback'},h('h3',{},full&&errs.length>1?t('foundOne',errs.length):t(full?'allRight':res.correct?'placeOnly':verdictRight?'partlyRight':c.truth.ok?'falseAlarm':'missedError')),
    h('ul',{class:'hunt-check'},line(verdictRight,t('verdictName'),verdictRight?t('itIs',c.truth.ok):t('youSaid',t(given.ok?'meets':'hasError'),verdict)),
     !c.truth.ok&&!given.ok&&given.type?line(!!res.typeRight,t('typeName'),res.typeRight?typeName(given.type)+(errs.length>1&&Number.isInteger(res.matched)?' ('+t('errorNumber',res.matched+1)+')':''):t('youSaid',typeName(given.type),typesOf(c))):null,
     !c.truth.ok&&!given.ok?line(!!res.placeRight,t('placeName'),res.placeRight?'':t('placeWrong')):null,
     said?line(!!res.whyRight,t('whyName'),res.whyRight?said[lang]:c.truth.ok?t('notSo',said[lang]):t('youSaid',said[lang],because?.[lang]??'')):null)),
   errs.map((e,i)=>h('section',{class:'hunt-card'},h('h3',{},mainNumber(c,i)+typeName(e.type)),h('table',{class:'hunt-values'},h('tbody',{},h('tr',{},h('th',{scope:'row'},t('required')),h('td',{},local(e.required))),h('tr',{},h('th',{scope:'row'},t('actual')),h('td',{},local(e.actual))))),h('p',{},local(e.explain)))),
   c.remark?h('p',{class:'hunt-note',id:'huntRemark'},h('b',{},t('remark')+' '),c.remark[lang]):null,c.truth.ok?h('p',{},t('wasCorrect')):null,given.explanation?h('p',{class:'hunt-note'},t('yourWords',given.explanation)):null,
   h('p',{class:'hunt-origin',id:'huntOrigin'},t(c.origin==='ai'?'originAI':c.truth.ok?'originAuthorsOk':'originAuthors')),
   c.request?h('p',{class:'hunt-note',id:'huntRequest'},t('requestWas')+' ',h('q',{lang:'en'},c.request),' '+t('requestMore')):null,
   fixed?h('div',{},h('button',{type:'button',class:'wide',id:'huntVersion',disabled:working,onclick:toggleVersion},t(onFixed?'showOriginal':'showFixed')),h('p',{class:'hunt-note',role:'status',id:'huntShown'},t(onFixed?'nowFixed':'nowOriginal'))):null,
   c.load&&stress?h('section',{class:'hunt-card'},h('h3',{},t('loadTitle')),h('p',{class:'hunt-note'},t('loadText',num(c.load.force,0),MATERIAL_NAMES[c.load.material]?.[lang]||c.load.material)),h('button',{type:'button',class:'wide',id:'huntLoad',disabled:working,onclick:()=>{if(!working&&!stress.state().running)runLoad()}},t('showLoad')),h('div',{id:'huntLoadResult',class:'hunt-load',role:'status'})):null,
   h('details',{class:'hunt-tool'},h('summary',{},t('requirement')),h('ul',{class:'hunt-req'},c.requirement[lang].map(l=>h('li',{},l)))),
   h('div',{class:'hunt-send'+(back||closed(session)?'':' hunt-pair')},back?h('button',{type:'button',class:'primary',id:'huntBack',onclick:()=>{if(!working||note)finishReview()}},t('back')):[h('button',{type:'button',class:'primary',id:'huntNext',disabled:working,onclick:()=>{if(!working)next()}},t(closed(session)?session.path?'continue':'seeResult':'next')),closed(session)?null:h('button',{type:'button',id:'huntEnd',disabled:working,onclick:endPractice},t('endPractice'))])]}
 async function openAgain(){working=true;note='';render(true);try{if(await showPart(review.c))drawTruth()}catch{note='build'}finally{working=false;if(isOpen)render(true)}}
 function finishReview(){finish()}
 /** Between two steps of the path: no results, only what comes next. */
 function stepScreen(n){return [h('div',{class:'hunt-page'},title(t('stepsDone',n.step-1)),h('p',{class:'hunt-lead'},t('stepText')[n.step]),h('div',{class:'hunt-row'},h('button',{type:'button',class:'primary',id:'huntContinuePath',onclick:continuePath},t('continueTo',t('stepName',n.step))),h('button',{type:'button',id:'huntHome',onclick:goStart},t('pause'))),saveWarning())]}
 function resultScreen(){
  const coming=session?.path?pathNext(sessions):null;if(coming&&coming.path===session.path)return stepScreen(coming);
  const path=session?.path&&session.step===3?sessions.filter(s=>s.path===session.path):null,tests=path?[1,3].map(k=>path.find(s=>s.step===k)).filter(Boolean):[];
  const list=path||(session?[session]:sessions.filter(s=>s.answers.length)),shown=path?tests:list,p=profile(shown),n=p.answers,singles=path?tests:session&&hasResults(session)?[session]:[];
  const time=ms=>{const s=Math.round(ms/1000);return s<60?s+' s':Math.floor(s/60)+' min '+(s%60)+' s'},rows=ERROR_TYPES.filter(k=>p.types[k].shown),of=(a,b)=>b?a+' / '+b:'—',high=p.sure.high;
  const actions=[h('div',{class:'hunt-row'},h('button',{type:'button',class:'primary',id:'huntHome',onclick:goStart},t('toStart')),h('button',{type:'button',id:'huntCSV',onclick:()=>save2('csv',list)},t('downloadCSV')),h('button',{type:'button',id:'huntJSON',onclick:()=>save2('json',list)},t('downloadJSON')),removeButton()),saveWarning()||h('p',{class:'hunt-note'},t('private'))];
  if(!n)return [h('div',{class:'hunt-page'},title(t('result')),h('p',{},t('noAnswers')),actions)];
  const measures=q=>[['verdictsRight',of(q.verdictsRight,q.answers)],['errorsFound',of(q.found,q.faultyPartsShown)],['errorsUnderstood',of(q.understood,q.reasonsAsked)],['falseAlarms',of(q.falseAlarms,q.correctPartsShown)]],both=tests.length===2?tests.map(s=>measures(profile([s]))):null;
  return [h('div',{class:'hunt-page'},title(path?t('pathResult'):session?t('resultOf',t('modeName',session)):t('resultAll',list.filter(hasResults).length)),
   both?h('table',{class:'hunt-table',id:'huntCompare'},h('thead',{},h('tr',{},h('th',{scope:'col'},''),[1,3].map(k=>h('th',{scope:'col'},t('stepName',k))))),h('tbody',{},both[0].map(([k,v],i)=>h('tr',{},h('th',{scope:'row'},t(k)),h('td',{},v),h('td',{},both[1][i][1]))))):
    h('div',{class:'hunt-tiles'},[...measures(p),['medianTime',time(p.medianMs)]].map(([k,v])=>h('div',{},h('b',{},v),h('span',{},t(k))))),
   high.given?h('p',{id:'huntSureText'},t('sureSentence',high.given,high.right)):null,n<30?h('p',{class:'hunt-note',id:'huntFew'},t('few',n)):null,
   rows.length?[h('h3',{},t('perType')),h('table',{class:'hunt-table'},h('thead',{},h('tr',{},['errorType','shown','noticed','found','understood'].map(k=>h('th',{scope:'col'},t(k))))),h('tbody',{},rows.map(k=>h('tr',{},h('th',{scope:'row'},typeName(k)),['shown','noticed','found','understood'].map(q=>h('td',{},String(p.types[k][q]))))))),h('p',{class:'hunt-note'},t('foundMeans'))]:null,
   singles.map((s,q)=>[h('h3',{},singles.length>1?t('stepName',s.step):t('everyPart')),h('ul',{class:'hunt-list'},records(s).map((r,i)=>{const a=r.given,full=a.correct&&a.whyRight!==false;return h('li',{class:full?'yes':a.verdictRight?'part':'no'},h('div',{},h('b',{},(i+1)+'. '+r.c.title[lang]),h('small',{},t('truthWas')+' '+t(r.c.truth.ok?'meets':'hasError')+(r.c.truth.ok?'':' ('+typesOf(r.c).toLowerCase()+')')+' · '+t('youAnswered')+' '+t(a.ok?'meets':'hasError'))),h('button',{type:'button',id:'huntReview-'+(q?q+'-':'')+i,'aria-label':t('look')+' '+(i+1),onclick:()=>openReview(i,s)},t('look')))}))]),actions)]}
 function save2(kind,list){const r=report(list),body=kind==='csv'?'\ufeff'+r.csv:typeof r.json==='string'?r.json:JSON.stringify(r.json,null,2);download(new Blob([body],{type:kind==='csv'?'text/csv;charset=utf-8':'application/json'}),fileName(list)+'.'+kind)}
 // The name tells the files of a class apart: code, what it holds, date, session.
 function fileName(list){const codes=[...new Set(list.map(s=>s.code).filter(Boolean))],d=new Date(),two=v=>String(v).padStart(2,'0'),one=list.length===1?list[0]:null;return ['cad-student-lab',codes.length===1?codes[0]:codes.length?'several-codes':'no-code',one?one.mode==='test'?'test-'+one.form:'practice':list.every(s=>s.path&&s.path===list[0].path)?'all-steps':list.length+'-sessions',d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()),(one||list.at(-1))?.id].filter(Boolean).join('_')}

 // ---------- local automated checks only (?audit=1 on 127.0.0.1) ----------
 if(audit)Object.assign(audit,{
  hunt:()=>({open:isOpen,entered,screen,working,lang,case:current?.id??null,shown:shownId,mode:session?.mode??null,form:session?.form??null,path:session?.path??null,step:session?.step??null,assigned:session?.assigned??null,ticking,seenMs:session?.seenMs??null,saveFailed,answers:session?.answers.length??0,draft:draft&&structuredClone(draft),tools:tools&&{...tools},marking,note,sessions:sessions.length,stress:stress?.state(),parts:view.parts.length}),
  huntInspect:()=>inspect.state(),huntTruth:()=>current?structuredClone(current.truth):null,huntReasons:()=>current&&session?reasonsFor(session,current).map(r=>REASONS[current.id].find(q=>q.en===r.en).error):null,huntCases:()=>CASES.map(c=>({id:c.id,form:c.form,origin:c.origin,ok:c.truth.ok,fixed:c.fixed||null,load:!!c.load,types:errorsOf(c).map(e=>e.type),title:c.title[lang]})),
  /** Pixel of a program point in the present view. */
  huntPixel:p=>{const v=new THREE.Vector3(...p).project(view.camera),b=canvas.getBoundingClientRect();return {x:b.left+(v.x+1)*b.width/2,y:b.top+(1-v.y)*b.height/2}},
  /** Turns the camera until the wanted point lies on a visible surface; returns the pixel to click and how far (mm) that surface point is. */
  huntAim:(p,reach=Infinity)=>{let best=null;for(const d of [[1,-1,.85],[-1,-1,.85],[1,1,.85],[-1,1,.85],[0,-1,.05],[0,1,.05],[1,0,.05],[-1,0,.05],[0,0,1],[.6,-1,-.8],[-.6,1,-.8]]){fit(d);view.camera.updateMatrixWorld();const v=new THREE.Vector3(...p).project(view.camera),b=canvas.getBoundingClientRect(),x=b.left+(v.x+1)*b.width/2,y=b.top+(1-v.y)*b.height/2;const near=[0,6,14,30,55,90,130].flatMap(q=>q?[[q,0],[-q,0],[0,q],[0,-q],[q*.7,q*.7],[-q*.7,-q*.7],[q*.7,-q*.7],[-q*.7,q*.7]]:[[0,0]]);for(const [i,j] of near){const s=surfaceAt(x+i,y+j);if(!s)continue;const far=Math.hypot(...s.map((q,k)=>q-p[k]));if(!best||far<best.far-1e-6)best={x:x+i,y:y+j,far,dir:d,point:s}}if(best&&best.far<=reach*.6)break}if(best){fit(best.dir)}return best}});
 return {open,used,leave};
}
