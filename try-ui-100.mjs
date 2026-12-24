// “Make a part and try it” (RC46): write → see the part → load it → see where and why it gives way → repair → compare.
// Only the interface. Parts, places and verdicts: try-parts-100.mjs · stress: fea-worker-100.mjs · texts: try-text-100.mjs.
// It borrows the 3D view through the same stage as the student lab, so the user's own model comes back untouched. Nothing leaves the device.
import * as T from './try-parts-100.mjs';
import {TRY_TEXT} from './try-text-100.mjs';
import {MATERIAL_NAMES} from './hunt-text-100.mjs';
import {MATERIALS,solveStress} from './fea-100.mjs';
import {startSolver} from './solver-100.mjs';
import {stressRGB,sampler,refined,bender} from './stress-view-100.mjs';
import {planRequest,decodePlan} from './plan-100.mjs';
import * as P from './predict-100.mjs';
import {collector} from './predict-ui-100.mjs';
const PREF='cadLabLanguage',$=id=>document.getElementById(id);
function h(tag,attrs={},...kids){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v===undefined||v===null||v===false)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e[k]=v;else if(['checked','value','hidden','disabled','open'].includes(k))e[k]=v;else e.setAttribute(k,v===true?'':String(v))}for(const c of kids.flat(3))if(c!==null&&c!==undefined&&c!==false)e.append(c);return e}
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

export function setupTry({THREE,view,inspect,ready,build,clear,enter,restore,use,copyText,download,audit}){
 const panel=$('huntPanel'),viewport=$('viewport'),busyBox=h('div',{id:'tryLoading',role:'status',hidden:true});viewport.append(busyBox);
 let isOpen=false,entered=false,openSeq=0,seq=0,lang='en',t=TRY_TEXT.en,worker=null,timer=0,anim=0,solving=false,making=false;
 let brief='',kg=5,material='pla',part=null,mesh=null,tried=null,before=null,note=null,extras=null,shape=null,answerText='',aiOpen=false,progress=0;
 // part: {type,values,...buildTry()} · tried: the last finished attempt, for exactly the part on screen when `fresh`
 let fresh=false;
 // RC47 the guess before the calculation. game: {series, piece, done} while the six-part game runs; pool: its pieces
 let guess=null,sure=null,game=null,pool=null,collect=null,ranIn=null;
 const F=(v,d)=>t.f(v,d),say=x=>{busyBox.textContent=x||'';busyBox.hidden=!x},matName=()=>MATERIAL_NAMES[material]?.[lang]||MATERIALS[material].name;
 const store=()=>{try{return window.localStorage}catch{return null}};

 // ---------- opening and leaving ----------
 function open(){
  if(isOpen)return;isOpen=true;const me=++openSeq;let saved=null;try{saved=store()?.getItem(PREF)}catch{}
  lang=saved==='ro'||saved==='en'?saved:/^ro\b/i.test(navigator.language||'')?'ro':'en';t=TRY_TEXT[lang];
  document.body.classList.add('hunt-mode','try-mode');panel.hidden=false;panel.setAttribute('aria-label',t.title);render();say(t.opening);$('tryBrief')?.focus({preventScroll:true});
  (async()=>{while(isOpen&&me===openSeq&&!ready())await new Promise(r=>setTimeout(r,80));if(!isOpen||me!==openSeq||entered)return;enter();entered=true;say('');render();if(part)showPart(false)})()}
 async function leave(){
  if(!isOpen)return;isOpen=false;openSeq++;seq++;halt();undress();document.body.classList.remove('hunt-mode','try-mode','try-measure');panel.hidden=true;panel.replaceChildren();panel.setAttribute('aria-label','Student lab');say('');mesh=null;fresh=false;if(game){game=null;part=tried=before=null}
  if(entered){entered=false;await restore()}$('tryIt')?.focus()}
 function halt(){clearTimeout(timer);cancelAnimationFrame(anim);anim=0;if(worker){worker.terminate();worker=null}solving=false;making=false}

 // ---------- 3D view: wall, weight arrow, coloured bending shape ----------
 const drop=o=>{o.parent?.remove(o);o.traverse(c=>{c.geometry?.dispose();c.material?.dispose()})};
 function undress(){cancelAnimationFrame(anim);anim=0;try{inspect.marks.clear()}catch(e){console.error(e)}if(shape){drop(shape.mesh);if(shape.base.material)shape.base.material.visible=true;for(const c of shape.edges)c.visible=true;shape=null}if(extras){drop(extras.group);extras=null}view.invalidate()}
 function dress(){
  const b=part.bounds,s=b.size,big=Math.max(...s),group=new THREE.Group(),wall=new THREE.Mesh(new THREE.BoxGeometry(s[0]+big*.5,big*.03,s[2]+big*.5),new THREE.MeshStandardMaterial({color:0x8fa3a0,transparent:true,opacity:.3,roughness:1,depthWrite:false}));
  wall.position.set((b.min[0]+b.max[0])/2,part.held[1][1]+big*.0155,(b.min[2]+b.max[2])/2);group.add(wall);
  const at=part.load[0].map((v,k)=>(v+part.load[1][k])/2);at[2]=part.load[1][2];const len=big*.22,r=big*.012,mat=()=>new THREE.MeshBasicMaterial({color:0xffb020}),arrow=new THREE.Group(),rod=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len*.7,16),mat()),tip=new THREE.Mesh(new THREE.ConeGeometry(r*3,len*.3,20),mat());
  rod.rotation.x=Math.PI/2;rod.position.z=len*.65;tip.rotation.x=-Math.PI/2;tip.position.z=len*.15;arrow.add(rod,tip);arrow.position.set(...at);group.add(arrow);view.scene.add(group);extras={group,arrow,at};view.invalidate()}
 async function showPart(keep){
  const me=++seq;halt();undress();mesh=null;fresh=false;making=true;say(t.building);update();
  try{for(let i=0;;i++){try{await build(part.spec,keep);break}catch(e){if(me!==seq)return;if(i)throw e}}}catch(e){if(me!==seq)return;making=false;say('');note={bad:true,text:t.failed(e.message||e)};render();return}
  if(me!==seq||!isOpen)return;making=false;say('');const g=view.parts[0],G=g.children[0].geometry,P=G.attributes.position.array,c=g.userData.center,v=new Float32Array(P.length);for(let i=0;i<P.length;i+=3){v[i]=P[i]+c.x;v[i+1]=P[i+1]+c.y;v[i+2]=P[i+2]+c.z}
  const tri=G.index?Uint32Array.from(G.index.array):Uint32Array.from({length:v.length/3},(_,i)=>i);mesh={v,tri,cm3:T.volume(v,tri)};dress();update()}

 // ---------- the game: say how many kg, then see ----------
 async function startGame(){
  try{pool||=P.poolOf(await (await fetch(new URL('./try-ai-raw-100.json',import.meta.url))).json())}catch(e){note={bad:true,text:t.loadFail};render();return}
  if(!isOpen||!entered)return;brief=$('tryBrief')?.value??brief;const old=P.loadSeries(store());game={series:P.newSeries(pool,{lang,previous:old}),piece:null,done:false};piece()}
 function piece(){
  const p=game.piece=P.pieceOf(game.series,pool);tried=before=note=guess=sure=null;material='pla';
  if(!p){game.done=true;part=null;seq++;halt();undress();mesh=null;clear();say('');render();panel.scrollTop=0;return}
  kg=p.kg;if(p.ai){const d=decodePlan(p.answer);part={type:'plan',title:p[lang],...T.tryPlan(d.parts,d.spec)}}else part={type:p.type,...T.buildTry(p.type,p.values)};render();panel.scrollTop=0;showPart(false)}
 function quit(){game=null;part=tried=before=note=guess=sure=null;kg=5;seq++;halt();undress();mesh=null;clear();say('');render();panel.scrollTop=0}
 function askBox(){return h('section',{class:'hunt-card',id:'tryAsk'},h('label',{for:'tryGuess'},game?t.guess:t.guessFree),h('input',{type:'number',id:'tryGuess',min:.1,max:100000,step:'any',inputmode:'decimal',value:guess??'',oninput:e=>{const v=e.target.valueAsNumber;guess=v>0&&v<=1e5?v:null}}),
  game&&h('fieldset',{},h('legend',{},t.sure),h('div',{class:'hunt-levels'},['low','mid','high'].map(k=>h('label',{},h('input',{type:'radio',name:'trySure',id:'trySure-'+k,checked:sure===k,onchange:()=>{sure=k}}),h('span',{},t.levels[k]))))))}
 const size=p=>p.s==='box'||p.s==='frustum'?p.d.map(v=>F(v)).join(' × '):p.s==='prism'?t.thick+' '+F(p.d[0]):p.d.length?'Ø '+p.d.map(v=>F(v)).join(' × '):'';
 function sizes(){return h('details',{class:'hunt-tool',open:true},h('summary',{},t.sizes),h('small',{},t.sizeKey),h('table',{class:'hunt-table'},h('tbody',{},P.sizesOf(part.parts).map(p=>h('tr',{},h('th',{scope:'row'},p.n+(p.copies>1?' (×'+p.copies+')':'')),h('td',{},(p.cut?t.cut+' ':'')+size(p)))))))}
 const guessed=a=>{if(!a.guess)return null;const c=P.compareGuess(a.guess,a.kg*a.safety);return h('p',{id:'trySaid',class:'try-said','data-kind':c.kind},h('b',{},t.said(F(a.guess),F(a.kg*a.safety,a.kg*a.safety<10?1:0))),' ',t.kind[c.kind](F(c.kind==='under'?1/c.x:c.x)))};
 function endPage(){const s=P.summary(game.series.answers);return [h('h2',{id:'tryEnd'},t.end),h('div',{class:'hunt-tiles'},['near','over','under'].map(k=>h('div',{},h('b',{},s[k]+' / '+s.n),h('span',{},t.tiles[k])))),h('p',{},t.off(F(s.off))),h('p',{},t.halves(F(s.first),F(s.last))),h('p',{},s.trusted?t.trusted(s.trusted):t.noTrust),
  h('table',{class:'hunt-table'},h('thead',{},h('tr',{},t.head.map(x=>h('th',{scope:'col'},x)))),h('tbody',{},game.series.answers.map(a=>h('tr',{},h('th',{scope:'row'},pool.find(p=>p.id===a.id)?.[lang]),h('td',{},F(a.guess)+' kg'),h('td',{},F(a.real,a.real<10?1:0)+' kg'),h('td',{},a.source==='own'?t.own:a.source))))),
  h('p',{class:'hunt-note'},t.few+' '+t.note),h('div',{class:'hunt-row'},h('button',{id:'tryMore',class:'primary',onclick:startGame},t.more),h('button',{id:'tryCsv',onclick:()=>download(new Blob(['\ufeff'+P.csv(P.loadSeries(store()).length?P.loadSeries(store()):[game.series])],{type:'text/csv;charset=utf-8'}),'cad-guess-results.csv')},t.csv),h('button',{id:'tryQuit',onclick:quit},t.quit)),h('p',{class:'hunt-note'},t.privacy)]}

 // ---------- the four steps ----------
 function make(text){
  brief=String(text??$('tryBrief')?.value??'').trim();if(!brief){note={bad:true,text:t.empty};render();$('tryBrief')?.focus();return}
  const r=T.readBrief(brief);if(!r){note={bad:true,text:t.unknown};aiOpen=true;render();return}
  kg=r.kg;tried=before=null;part={type:r.type,...T.buildTry(r.type,r.values)};
  note={text:[t.usual,!r.kgRead&&t.defaultKg(F(kg)),r.limited.length&&t.limited(r.limited.map(k=>t.knobs[k].toLowerCase()+' '+part.values[k]+' mm').join(', '))].filter(Boolean).join(' ')};
  render();if(entered)showPart(false);toView()}
 const toView=()=>{if(innerWidth<=850)panel.scrollTo?.({top:0})};
 function fromAnswer(){
  answerText=$('tryAnswer').value;const status=$('tryAiStatus');let p;try{p=decodePlan(answerText);if(!p.parts?.length)throw Error('no list of parts in the answer');part={type:'plan',title:p.title,...T.tryPlan(p.parts,p.spec)}}catch(e){status.textContent=t.failed(e.message||e);status.classList.add('error');return}
  brief=$('tryBrief').value.trim()||brief;before=tried?.type==='plan'?tried:null;tried=null;note={text:t.aiHeld};aiOpen=false;render();showPart(false)}
 function change(key,value){if(part.type==='plan')return;part={type:part.type,...T.buildTry(part.type,{...part.values,[key]:value})};mesh=null;stale();clearTimeout(timer);timer=setTimeout(()=>showPart(true),350);halfHalt()}
 // a change while a calculation or a build is running: stop the calculation at once, the rebuild follows after the pause
 function halfHalt(){if(worker){worker.terminate();worker=null}solving=false;say('')}
 function stale(){fresh=false;update()}
 function run(){
  if(solving){halfHalt();update();return}if(!mesh||making||!part)return;const value=game?game.piece.kg:$('tryKg').valueAsNumber;if(!(value>=.1&&value<=200)){$('tryState').textContent=t.badKg;return}kg=value;
  if(game&&!(guess&&sure)){$('tryState').textContent=t.missing;$(guess?'trySure-low':'tryGuess')?.focus();$('tryAsk')?.scrollIntoView({block:'nearest'});return}inspect.reset();
  const me=++seq,m=MATERIALS[material],own=part,cell=own.type==='plan'?0:T.cellOf(own.type,own.values,mesh.cm3),v=mesh.v.slice(),tri=mesh.tri.slice();undress();dress();solving=true;fresh=false;progress=0;say(t.solving(0));update();
  const fail=e=>{if(me!==seq)return;halfHalt();$('tryState').textContent=/not connected/.test(e)?t.apart:t.failed(e);updateRun()};
  worker=startSolver(new URL('./fea-worker-100.mjs',import.meta.url),{solve:solveStress});
  worker.onerror=e=>fail(e.message||t.noFile);
  worker.onmessage=e=>{if(me!==seq)return;const d=e.data;if(d.ok===undefined){progress=Math.round(Math.min(1,Math.max(0,d.progress))*100);say(t.solving(progress));return}
   if(!d.ok){fail(d.error);return}ranIn=worker.mode;worker.terminate();worker=null;solving=false;say('');finish(own,d.result,m)};
  worker.postMessage({id:me,vertices:v,triangles:tri,material:{E:m.E,nu:m.nu,yield:m.yield,density:m.density},fixed:{within:own.held},load:{within:own.load,force:[0,0,-kg*9.81]},maxVoxels:12000,cell,align:own.align||null,tol:1e-4})}
 function finish(own,r,m){
  const plan=own.type==='plan',next={type:own.type,values:own.values,material,kg,mass:mesh.cm3*m.density,yield:m.yield,stress:r.maxVonMises,safety:r.safetyFactor,sag:r.maxDisplacement,reach:own.reach,verdict:T.judge(r,own.reach),zone:plan?'plan':T.zoneOf(own.type,own.values,r.hottest),place:plan?T.partAt(own.parts,r.hottest)||'?':null,hot:r.hottest,formula:plan?null:T.formula(own.type,own.values,kg),converged:r.converged,picture:null,guess,sure};
  if(tried)before=tried;tried=next;if(game){P.record(game.series,game.piece,{guess,sure,real:kg*r.safetyFactor,mass:next.mass});P.saveSeries(store(),game.series)}guess=null;fresh=true;bend(r,m);render();$('tryResult')?.scrollIntoView({block:'start'})}
 /** The shape on screen: colours = stress as a share of the material limit, so red always means “at the limit”. */
 function bend(r,m){
  const g=view.parts[0],base=g.children[0],c=g.userData.center,geo=refined(THREE,base.geometry,r.h,80000),P=geo.attributes.position.array,n=P.length/3,rest=P.slice(),D=new Float32Array(P.length),col=new Float32Array(P.length),stress=sampler(r),move=bender(r),d=[0,0,0],C=new THREE.Color();
  for(let i=0;i<n;i++){const x=P[3*i]+c.x,y=P[3*i+1]+c.y,z=P[3*i+2]+c.z;move(x,y,z,d);D.set(d,3*i);const [R,G,B]=stressRGB(stress(x,y,z)/m.yield);C.setRGB(R/255,G/255,B/255,THREE.SRGBColorSpace);col.set([C.r,C.g,C.b],3*i)}
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));const o=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.05,roughness:.6}));o.frustumCulled=false;o.raycast=()=>{};
  const edges=g.children.filter(x=>x.userData.labEdges);g.add(o);base.material.visible=false;for(const x of edges)x.visible=false;
  const raw=part.reach*.16/Math.max(1e-9,r.maxDisplacement),k=raw>=10?Math.round(raw):raw>=1?Math.round(raw*10)/10:raw;tried.drawn=k;
  shape={mesh:o,base,edges,rest,D,k,load:move(...extras.at,[0,0,0]).slice(),hot:move(...r.hottest,[0,0,0]).map((v,i)=>r.hottest[i]+v*k)};play()}
 function pose(s){const P=shape.mesh.geometry.attributes.position,a=P.array,{rest,D,k}=shape;for(let i=0;i<a.length;i++)a[i]=rest[i]+D[i]*k*s;P.needsUpdate=true;extras.arrow.position.set(...extras.at.map((v,i)=>v+shape.load[i]*k*s));view.invalidate()}
 function play(){
  if(!shape)return;cancelAnimationFrame(anim);inspect.marks.clear();const end=()=>{anim=0;pose(1);shape.mesh.geometry.computeVertexNormals();picture();const size=Math.max(...part.bounds.size);inspect.marks.add(shape.hot,{color:'#ff4d4d',r:size*.022,label:t.here+': '+F(tried.stress)+' MPa'})};
  if(calm()){end();return}let from=0;const step=now=>{from||=now;const u=Math.min(1,(now-from)/1400);if(u>=1){end();return}pose(1-(1-u)**3);anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)}
 function picture(){try{const c=view.renderer.domElement;view.renderer.render(view.scene,view.camera);const s=Math.min(c.width,c.height*1.35),w=300,k=document.createElement('canvas');k.width=w;k.height=Math.round(w/1.35);const x=k.getContext('2d');x.fillStyle='#162326';x.fillRect(0,0,k.width,k.height);x.drawImage(c,(c.width-s)/2,(c.height-s/1.35)/2,s,s/1.35,0,0,k.width,k.height);tried.picture=k.toDataURL('image/jpeg',.8);const i=$('tryNow');if(i){i.src=tried.picture;i.hidden=false}}catch(e){console.error(e)}}

 // ---------- panel ----------
 function setLang(l){lang=l;t=TRY_TEXT[l];try{store()?.setItem(PREF,l)}catch{}brief=$('tryBrief')?.value??brief;answerText=$('tryAnswer')?.value??answerText;note=null;panel.setAttribute('aria-label',t.title);render();if(shape&&!anim)play()}
 const updateRun=()=>{const b=$('tryRun');if(!b)return;b.textContent=solving?t.stop:tried?t.again:t.run;b.disabled=!solving&&(!mesh||making);b.classList.toggle('primary',!solving)};
 /** Light refresh while sliders are being dragged: never rebuilds the controls under the finger. */
 function update(){updateRun();const r=$('tryResult');if(r)r.classList.toggle('stale',!fresh);const s=$('tryState');if(s)s.textContent=tried&&!game&&!fresh&&!solving&&!making?t.changed:'';
  if(part?.type!=='plan')for(const k of T.TRY[part?.type]?.knobs||[]){const o=$('tryKnob-'+k.key),v=$('tryVal-'+k.key);if(o&&document.activeElement!==o)o.value=part.values[k.key];if(v)v.textContent=k.key==='r'&&!part.values.r?t.none:part.values[k.key]+' mm'}
  const m=$('tryMass');if(m)m.textContent=mesh?t.rows.mass+': '+F(mesh.cm3*MATERIALS[material].density)+' g':''}
 const why=a=>{const x=[t.zone[a.zone](a.zone==='plan'?a.place:F(a.formula?.a??0,0)),t.stress(F(a.stress),F(a.yield,0),MATERIAL_NAMES[a.material]?.[lang]||a.material)+' '+(a.safety<1?t.over(F(1/a.safety)):t.under(F(a.safety)))+(a.verdict==='risky'?' '+t.need:'')];if(a.sag>a.reach/T.SAG)x.push(t.sag(F(a.sag),F(a.reach,0),F(a.reach/T.SAG)));return x};
 function table(){const cells=a=>[t.verdict[a.verdict],F(a.stress)+' MPa',F(a.kg*a.safety,a.kg*a.safety<10?1:0)+' kg',F(a.sag)+' mm',F(a.mass)+' g'],A=before&&cells(before),B=cells(tried),names=Object.values(t.rows);
  const sizes=before&&tried.values&&before.type===tried.type?T.TRY[tried.type].knobs.filter(k=>before.values[k.key]!==tried.values[k.key]).map(k=>[t.knobs[k.key],...[before,tried].map(a=>k.key==='r'&&!a.values.r?t.none:a.values[k.key]+' mm')]):[];
  if(before&&before.material!==tried.material)sizes.push([t.material,...[before,tried].map(a=>MATERIAL_NAMES[a.material]?.[lang]||a.material)]);if(before&&before.kg!==tried.kg)sizes.push([t.weight,...[before,tried].map(a=>F(a.kg))]);
  const row=(n,...c)=>h('tr',{},h('th',{scope:'row'},n),c.map(x=>h('td',{},x)));
  return h('table',{class:'hunt-table',id:'tryTable'},before&&h('thead',{},h('tr',{},h('td'),h('th',{scope:'col'},t.before),h('th',{scope:'col'},t.now))),h('tbody',{},sizes.map(s=>row(...s)),names.map((n,i)=>i||before?row(n,...(A?[A[i],B[i]]:[B[i]])):null)))}
 function result(){
  const a=tried,f=a.formula,good=a.verdict==='holds',scale=t.scale(F(a.yield,0));
  return h('section',{class:'hunt-card try-result '+(good?'good':a.verdict==='breaks'?'bad':'hunt-open'),id:'tryResult','aria-live':'polite','data-verdict':a.verdict},
   h('h3',{class:'try-verdict'},t.verdict[a.verdict]),guessed(a),game&&h('p',{id:'trySource'},t.source(game.piece.ai)),game?.piece.grams&&a.mass>game.piece.grams&&h('p',{id:'tryHeavy',class:'hunt-warn'},t.heavy(F(a.mass,0),game.piece.grams)),h('div',{class:'hunt-scale'}),h('div',{class:'hunt-scale-text'},h('span',{},scale[0]),h('span',{},scale[1])),
   h('h3',{},t.why),why(a).map(x=>h('p',{},x)),!a.converged&&h('p',{class:'hunt-warn'},t.rough),h('small',{},a.drawn>=1?t.drawn(F(a.drawn)):t.drawnLess),h('div',{class:'hunt-row'},h('button',{id:'tryReplay',onclick:()=>play()},t.replay)),
   before&&h('h3',{},t.compare),before&&h('div',{class:'try-pair'},[[before,t.before,'tryBefore'],[a,t.now,'tryNow']].map(([x,n,id])=>h('figure',{},h('img',{id,src:x.picture||undefined,hidden:!x.picture,alt:n+': '+t.verdict[x.verdict]}),h('figcaption',{},n+': '+t.verdict[x.verdict])))),table(),
   f&&h('details',{class:'hunt-tool'},h('summary',{},t.formula),h('p',{},t.formulaText(F(f.a,0))),h('p',{class:'try-formula'},'M = F · a = '+F(f.F)+' N · '+F(f.a,0)+' mm = '+F(f.M,0)+' N·mm'),h('p',{class:'try-formula'},(f.round?'W = π · d³ / 32':'W = b · h² / 6')+' = '+F(f.W)+' mm³'),h('p',{class:'try-formula'},'σ = M / W = '+F(f.stress)+' MPa'),h('p',{},t.diff(F(f.stress),F(a.stress)))),
   h('small',{},t.note))}
 function repair(){
  if(part.type==='plan')return tried?h('section',{class:'hunt-card'},h('h3',{},t.fixTitle),h('p',{},t.aiFix),h('button',{id:'tryCopyFix',class:'wide',onclick:e=>copy(e.target,'tryRequest',repairRequest(),t.copyFix)},t.copyFix)):null;
  const q=T.TRY[part.type];return h('section',{class:'hunt-card',id:'tryRepair'},h('h3',{},t.fixTitle),h('p',{},tried?.verdict==='holds'?t.light:t.fix),
   q.knobs.map(k=>h('div',{class:'try-knob'},h('label',{for:'tryKnob-'+k.key},t.knobs[k.key],h('output',{id:'tryVal-'+k.key,for:'tryKnob-'+k.key})),h('input',{type:'range',id:'tryKnob-'+k.key,min:k.min,max:k.max,step:k.step,value:part.values[k.key],oninput:e=>change(k.key,Number(e.target.value))}))),
   h('small',{},tried?.zone==='ribEnd'?t.tip.rib:t.tip[q.arm]))}
 const request=()=>planRequest(T.aiWish(($('tryBrief')?.value||brief||t.examples[0][1]).trim(),kg,MATERIALS[material].name));
 const repairRequest=()=>planRequest(T.aiWish(brief||part.title||'part',kg,MATERIALS[material].name)+' Your earlier version was checked with a strength estimate: highest stress '+tried.stress.toFixed(1)+' MPa at “'+tried.place+'” (limit '+tried.yield+' MPa), its end drops '+tried.sag.toFixed(1)+' mm. Repair it so that the stress is at most half of the limit and the end drops less than '+(tried.reach/T.SAG).toFixed(1)+' mm. Earlier version: '+JSON.stringify({title:part.title,parts:part.parts}));
 async function copy(b,box,text,label){const x=$(box);x.value=text;x.closest('details').open=true;const ok=await copyText(text,x);b.textContent=ok?t.copied+' ✓':t.copyFail;setTimeout(()=>{if(b.isConnected)b.textContent=label},2500)}
 function aiBox(){const link=(n,u)=>h('a',{href:u,target:'_blank',rel:'noopener noreferrer'},n);
  return h('details',{class:'hunt-tool',id:'tryAi',open:aiOpen,ontoggle:e=>{aiOpen=e.target.open}},h('summary',{},t.ai),h('p',{},t.aiSteps),h('button',{id:'tryCopy',class:'wide',onclick:e=>copy(e.target,'tryRequest',request(),t.copy)},t.copy),
   h('div',{class:'chat-links'},h('span',{},t.open),link('ChatGPT','https://chatgpt.com/'),link('Gemini','https://gemini.google.com/app'),link('Claude','https://claude.ai/new')),h('textarea',{id:'tryRequest',readonly:true,rows:2,'aria-label':t.copy}),
   h('label',{for:'tryAnswer'},t.answer),h('textarea',{id:'tryAnswer',rows:4,value:answerText}),h('button',{id:'tryLoad',class:'wide',disabled:!entered,onclick:fromAnswer},t.load),h('p',{id:'tryAiStatus',role:'status'}))}
 // Measuring helps to judge a part before the answer; afterwards the bent shape is on screen and the tool is put away.
 const measuring=()=>document.body.classList.toggle('try-measure',!!game&&!game.done&&!tried);
 function render(){
  if(!isOpen)return;const focus=document.activeElement?.id,top=panel.scrollTop,langs=h('div',{class:'hunt-lang',role:'group','aria-label':'Language'},['ro','en'].map(l=>h('button',{id:'tryLang-'+l,'aria-pressed':String(l===lang),onclick:()=>setLang(l)},l.toUpperCase())));
  const kgBox=h('input',{type:'number',id:'tryKg',min:.1,max:200,step:'any',value:kg,oninput:e=>{const v=e.target.valueAsNumber;if(v>=.1&&v<=200){kg=v;halfHalt();stale()}}}),mat=h('select',{id:'tryMaterial',onchange:e=>{material=e.target.value;halfHalt();stale()}},Object.keys(MATERIALS).map(k=>h('option',{value:k,selected:k===material},MATERIAL_NAMES[k]?.[lang]||MATERIALS[k].name)));mat.value=material;
  const bar=h('div',{class:'hunt-bar'},h('b',{},t.title),langs,h('button',{id:'tryBack',onclick:leave},t.back));
  if(game){panel.replaceChildren(bar,h('div',{class:'hunt-body'},game.done?endPage():[note&&h('p',{id:'tryNote',class:'hunt-warn',role:'alert'},note.text),h('div',{class:'hunt-progress'},h('span',{id:'tryPiece'},t.piece(Math.min(P.SERIES,game.series.answers.length+(tried?0:1)),game.series.items.length)),h('button',{id:'tryQuit',onclick:quit},t.quit)),
    h('section',{class:'hunt-card'},h('h3',{},game.piece[lang]),h('p',{},t.asked(F(game.piece.kg),game.piece.reach,game.piece.grams)),!tried&&h('p',{class:'hunt-note'},t.lookAt),h('small',{id:'tryMass'}),h('input',{type:'hidden',id:'tryKg'})),tried?result():[askBox(),sizes()],
    h('div',{class:'hunt-send'},h('p',{id:'tryState',role:'status'}),tried?h('button',{id:'tryNext',class:'primary',onclick:piece},game.series.answers.length<game.series.items.length?t.next:t.finish):h('button',{id:'tryRun',class:'primary',onclick:run},t.run))]));
   measuring();update();panel.scrollTop=top;if(focus&&$(focus)&&panel.contains($(focus)))$(focus).focus({preventScroll:true});return}
  panel.replaceChildren(bar,h('div',{class:'hunt-body'},
   h('form',{onsubmit:e=>{e.preventDefault();make()}},h('label',{for:'tryBrief'},t.brief),h('input',{type:'text',id:'tryBrief',maxlength:300,autocomplete:'off',placeholder:t.hint,value:brief}),h('div',{class:'try-chips'},t.examples.map(([n,x],i)=>h('button',{type:'button',id:'tryExample-'+i,onclick:()=>make(x)},n))),h('button',{type:'submit',id:'tryMake',class:part?'wide':'primary',disabled:!entered},t.make)),
   note&&h('p',{id:'tryNote',class:note.bad?'hunt-warn':'hunt-note',role:note.bad?'alert':undefined},note.text),
   part&&h('section',{class:'hunt-card'},h('h3',{},part.type==='plan'?part.title||t.types.plan:t.types[part.type]),!tried&&h('p',{},part.type==='plan'?t.aiMade:t.made),h('div',{class:'hunt-two'},h('div',{},h('label',{for:'tryKg'},t.weight),kgBox),h('div',{},h('label',{for:'tryMaterial'},t.material),mat)),h('small',{id:'tryMass'})),
   part&&askBox(),tried&&result(),part&&repair(),!part&&h('section',{class:'hunt-card'},h('h3',{},t.game),h('p',{},t.gameHint),h('button',{id:'tryGame',class:'wide',disabled:!entered,onclick:startGame},t.game)),aiBox(),part&&h('button',{id:'tryEditor',class:'wide',onclick:async()=>{const s=part.spec;await leave();use(s)}},t.editor),h('p',{class:'hunt-note'},t.rules),(collect||=collector({h,store,copyText,download,text:()=>t})).element(),part&&h('div',{class:'hunt-send'},h('p',{id:'tryState',role:'status'}),h('button',{id:'tryRun',class:'primary',onclick:run},t.run))));
  measuring();update();panel.scrollTop=top;if(focus&&$(focus)&&panel.contains($(focus)))$(focus).focus({preventScroll:true})}
 if(audit)audit.tryIt=()=>({open:isOpen,entered,solving,making,ready:!!mesh,fresh,animating:!!anim,colored:!!shape,part:part&&{type:part.type,values:part.values},tried,before,ranIn,game:game&&{done:game.done,piece:game.piece?.id,answers:game.series.answers,items:game.series.items},marks:inspect.state().marks});
 return {open,leave,get isOpen(){return isOpen}};
}
