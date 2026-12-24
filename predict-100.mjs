import {plainGuide,MARK} from './plan-100.mjs';
// RC47 “How many kg will it hold?”: the student says it BEFORE the calculation. Pure logic, no DOM.
// The eight study requests below go unchanged to every AI. They name what the part is for, how far it reaches and the weight, never a thickness:
// how strong to make it is the AI's own decision, and judging that decision is the student's task.
// `grams` is the mass limit of the second series. It was fixed before any answer to it was seen: the solid PLA mass of a plain plate with a plain
// rectangular arm (σ = M/W at half the yield limit, so with a reserve of 2), times about 1.5. The requirement can therefore be met.
// First series (no limit, 8 answers): every part held 30–200 times the weight, so strength alone was no test of the AI, nor of a student.
export const REQUESTS=[
 {key:'coat',grams:20,kg:5,reach:60,ro:'Cârlig de perete pentru o geacă',en:'Wall hook for a coat',ask:'Cârlig de perete pentru o geacă. Iese 60 mm din perete.'},
 {key:'phones',grams:20,kg:1,reach:90,ro:'Suport de perete pentru căști',en:'Wall holder for headphones',ask:'Suport de perete pentru căști audio. Iese 90 mm din perete.'},
 {key:'bags',grams:65,kg:10,reach:80,ro:'Cârlig dublu pentru genți',en:'Double hook for bags',ask:'Cârlig dublu de perete pentru două genți. Iese 80 mm din perete.'},
 {key:'plant',grams:55,kg:4,reach:180,ro:'Braț pentru o plantă agățată',en:'Arm for a hanging plant',ask:'Braț de perete de care se agață un ghiveci cu o plantă. Iese 180 mm din perete.'},
 {key:'shelf',grams:370,kg:10,reach:150,ro:'Raft mic de perete',en:'Small wall shelf',ask:'Raft mic de perete, lat de 300 mm. Iese 150 mm din perete.'},
 {key:'bracket',grams:200,kg:15,reach:200,ro:'Consolă pentru un raft',en:'Bracket for a shelf',ask:'Consolă de perete pentru un raft, lată de 30 mm. Iese 200 mm din perete.'},
 {key:'hose',grams:105,kg:8,reach:160,ro:'Suport pentru furtunul de grădină',en:'Holder for a garden hose',ask:'Suport de perete pentru un furtun de grădină strâns colac. Iese 160 mm din perete.'},
 {key:'bike',grams:230,kg:15,reach:250,ro:'Suport de perete pentru bicicletă',en:'Wall holder for a bicycle',ask:'Suport de perete pentru o bicicletă agățată de cadru. Iese 250 mm din perete.'}];
const swap=(s,a,b)=>{if(!s.includes(a))throw Error('The guide has changed: '+a);return s.replace(a,b)};
/** The full text for an AI chat. limited: with the mass limit. */
export function studyRequest(key,limited=true){const r=REQUESTS.find(r=>r.key===key);if(!r)throw Error('Unknown request '+key);
 let g=plainGuide();g=swap(g,'The object is centred on x=0, y=0 and stands on z=0.','The part hangs on a wall: its back is flat and lies in the plane y=0, it reaches from the wall towards the front (-Y), it is centred on x=0 and its lowest point is at z=0.');
 g=swap(g,'6-25 parts. Real proportions, and every part that makes the object recognisable. ','2-15 parts. ');
 return g+'\n\nAnswer with the JSON object only, in one code block. Write the part names in Romanian.\n'+MARK+' '+r.ask+' Trebuie să țină '+r.kg+' kg, atârnate la capătul din față. Material: PLA, printat 3D. Prinderea de perete este pe toată suprafața din spate. Alege tu grosimile și forma.'+(limited?' Masa maximă a piesei: '+r.grams+' g (PLA plin, 1,24 g/cm³).':'')}

// ---------- the pieces of the game ----------
// Weak and strong parts written by us, so that “it holds” is not always the answer. They are labelled as ours after the answer.
export const OWN=[{id:'own-hook',type:'hook',values:{d:7,L:50,r:0},kg:5,ro:'Cârlig de perete',en:'Wall hook'},{id:'own-bracket',type:'bracket',values:{t:6,L:150,b:30,r:0},kg:15,ro:'Consolă pentru un raft',en:'Bracket for a shelf'},
 {id:'own-pot',type:'pot',values:{t:4,T:120,b:12,r:0},kg:3,ro:'Suport pentru ghiveci',en:'Flower pot support'},{id:'own-hook-2',type:'hook',values:{d:11,L:60,r:0},kg:5,ro:'Cârlig de perete',en:'Wall hook'}];
export const SERIES=6,FROM_AI=4,NEAR=1.5;
/** raw: try-ai-raw-100.json. Only the series with the mass limit is played. → [{id, ai, kg, reach?, ro, en, answer? , type?, values?}] */
export function poolOf(raw){const l=[...OWN];for(const s of raw)if(s.series==='light')for(const a of s.answers){const r=REQUESTS.find(r=>r.key===a.key);if(r)l.push({id:s.ai.toLowerCase()+'-'+a.key,ai:s.ai,key:a.key,kg:r.kg,reach:r.reach,grams:r.grams,ro:r.ro,en:r.en,answer:a.answer})}return l}
const rng=seed=>{let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
/** Six pieces: four from an AI (different requests), two of ours; pieces not seen before come first. */
export function newSeries(pool,{seed=Math.floor(Math.random()*2**31),lang='ro',previous=[]}={}){
 const r=rng(seed),seen={};for(const s of previous)for(const a of s.answers)seen[a.id]=(seen[a.id]||0)+1;
 const order=l=>l.map(x=>[(seen[x.id]||0)+r()*.9,x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),keys=new Set(),ai=order(pool.filter(p=>p.ai)).filter(p=>!keys.has(p.key)&&keys.add(p.key)).slice(0,FROM_AI),own=order(pool.filter(p=>!p.ai)).slice(0,SERIES-ai.length);
 return {v:1,id:Math.floor(r()*2**40).toString(36),seed,lang,started:new Date().toISOString().slice(0,10),items:[...ai,...own].map(x=>[r(),x.id]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),answers:[]}}
export const pieceOf=(s,pool)=>s.answers.length<s.items.length?pool.find(p=>p.id===s.items[s.answers.length])||null:null;
/** 'over': believed to hold more than NEAR times what it holds · 'under' · 'near' */
export const compareGuess=(guess,real)=>{const x=guess/real;return {x,kind:x>NEAR?'over':x<1/NEAR?'under':'near'}};
export function record(s,piece,{guess,sure,real,mass}){if(s.items[s.answers.length]!==piece.id)throw Error('Not the current piece');if(!(guess>0)||!(real>0)||!['low','mid','high'].includes(sure))throw Error('Incomplete answer');s.answers.push({id:piece.id,source:piece.ai||'own',need:piece.kg,guess,sure,real:Math.round(real*10)/10,mass:Math.round(mass*10)/10,limit:piece.grams||null});return s}
/** off: how many times the guesses are typically off (geometric mean, 1 = exact) · trusted: believed to carry the asked weight, but does not */
export function summary(answers){const off=l=>l.length?Math.exp(l.reduce((s,a)=>s+Math.abs(Math.log(a.guess/a.real)),0)/l.length):null,k=q=>answers.filter(a=>compareGuess(a.guess,a.real).kind===q).length,half=Math.floor(answers.length/2);
 return {n:answers.length,near:k('near'),over:k('over'),under:k('under'),off:off(answers),first:off(answers.slice(0,half)),last:off(answers.slice(-half||answers.length)),trusted:answers.filter(a=>a.guess>=a.need&&a.real<a.need).length,doubted:answers.filter(a=>a.guess<a.need&&a.real>=a.need).length,sureWrong:answers.filter(a=>a.sure==='high'&&compareGuess(a.guess,a.real).kind!=='near').length}}
export function csv(list){const H=['series','date','position','piece','source','asked_kg','guess_kg','sure','computed_kg','guess_over_computed','mass_g','mass_limit_g'];return [H,...list.flatMap(s=>s.answers.map((a,i)=>[s.id,s.started,i+1,a.id,a.source,a.need,a.guess,a.sure,a.real,(a.guess/a.real).toFixed(3),a.mass,a.limit??'']))].map(r=>r.join(',')).join('\n')+'\n'}
const KEY='cadPredict1',good=s=>s?.v===1&&Array.isArray(s.items)&&Array.isArray(s.answers)&&s.answers.every(a=>a.guess>0&&a.real>0);
export const loadSeries=store=>{try{const l=JSON.parse(store.getItem(KEY));return Array.isArray(l)?l.filter(good):[]}catch{return []}};
export const saveSeries=(store,s)=>{try{store.setItem(KEY,JSON.stringify([...loadSeries(store).filter(x=>x.id!==s.id),s].slice(-60)));return true}catch{return false}};

/** Sizes of the solid parts in words, for judging the part by eye. Names of our own parts are given in Romanian like those of the AI parts. */
const NAME={Plate:'Placă de perete','Back plate':'Placă de perete',Arm:'Braț',Board:'Raft',Elbow:'Colț rotunjit',Tip:'Vârf','Tip end':'Capătul vârfului',Tray:'Tavă',Hollow:'Golul tăvii',Rib:'Nervură','Screw hole':'Gaură de șurub'};
export const sizesOf=parts=>parts.map(p=>({n:NAME[p.n]||p.n,cut:p.op==='cut',copies:(p.mir?p.mir.length*2:1)*(p.rep?[p.rep].flat(Array.isArray(p.rep[0])?1:0).reduce((n,r)=>n*r[0],1):1)*(p.ring||1),s:p.s,d:p.s==='prism'?[p.h]:p.s==='lathe'?[]:p.d}));
