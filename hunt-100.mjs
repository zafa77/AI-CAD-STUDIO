import {CASES,CASE_SET,ERROR_TYPES} from './hunt-cases-100.mjs';
import {REASONS} from './hunt-reasons-100.mjs';
// RC44 student lab: sessions, order of the cases, scoring, profile, export and storage. Pure logic, no DOM, no network.
//  path:     (RC45) first test → practice → second test, one session each, joined by `path` and `step`. The second test is the other form.
// The student says right or wrong, marks the place and picks one of three reasons (hunt-reasons-100.mjs). The type of the error follows from the
// place; `type` is only given by answers stored before RC45.
// A session is plain JSON. Times are given by the caller in ms (Date.now()). The written explanation is stored, never graded.
//  practice: the cases without a test form. The result comes at once; the next case is drawn at random, with more weight on what the student misses.
//  test:     the cases of form A or B in an order fixed by the seed. answer() tells nothing until the last case is answered.
// Not AI: scoring compares the answer with the truth written for each case, and the choice of the next case is a weighted draw.
const MODES=['practice','test'],TOOLS=['measure','section','stress','rotate'],KEY='cad-lab-sessions-v1',WEIGHT=4;
const ASKED=CASES.filter(c=>!c.reference),byId=new Map(ASKED.map(c=>[c.id,c]));
const pool=(mode,form)=>ASKED.filter(c=>mode==='test'?c.form===form:c.form===null);
function random(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const count=v=>Number.isFinite(v)&&v>0?Math.min(9999,Math.floor(v)):0,round=(v,d=2)=>Math.round(v*10**d)/10**d;
/** Only letters, digits, “-” and “_”, at most 24: a self-chosen code, not a name or an address. */
export const cleanCode=c=>String(c??'').replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,24);

const same=(s,code)=>cleanCode(s?.code)===cleanCode(code);
/** Which form comes next for this code: a random one first, then the other one. Half of the students start with B, so a difference between
 *  the forms does not look like progress. `draw` is a number from 0 to 1. */
export function assignForm(sessions=[],code='',draw=Math.random()){
 const done=[sessions].flat().filter(s=>s?.mode==='test'&&same(s,code)&&s.answers.length),n=f=>done.filter(s=>s.form===f).length;
 return n('A')===n('B')?{form:draw<.5?'A':'B',assigned:'random'}:{form:n('A')<n('B')?'A':'B',assigned:'other'}}

/** `assigned`: how the form was chosen ('random', 'other' = the one not done yet, 'chosen' by the student or teacher). `previous`: the sessions
 *  stored so far; from them the session records its place in the sequence: which test of this code it is, and how many practice answers came before. */
export function newSession({mode='practice',form=null,seed,lang='en',code='',assigned='chosen',previous=[],path=null,step=null}={}){
 if(!MODES.includes(mode))throw Error('mode must be practice or test');if(mode==='test'&&form!=='A'&&form!=='B')throw Error('a test needs form A or B');
 const s=Number.isFinite(seed)?Math.floor(Math.abs(seed))%4294967296:Math.floor(Math.random()*4294967296),ids=pool(mode,form).map(c=>c.id);
 if(mode==='test'){const r=random(s);for(let i=ids.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}}
 // without a code only the sessions of the same path are surely the same student
 const own=[previous].flat().filter(p=>p&&(path&&!cleanCode(code)?p.path===path:same(p,code)));
 return {v:1,id:Math.floor(Math.random()*2**48).toString(36),caseSet:CASE_SET,mode,form:mode==='test'?form:null,seed:s,lang:lang==='ro'?'ro':'en',code:cleanCode(code),assigned:mode==='test'?assigned:null,testNumber:mode==='test'?1+own.filter(p=>p.mode==='test'&&p.answers.length).length:null,
  practiceBefore:own.filter(p=>p.mode==='practice').reduce((n,p)=>n+p.answers.length,0),path,step,order:mode==='test'?ids:null,answers:[],current:null,shownAt:null,startedAt:null}}

/** The next step of the last path on this device: {path,step,mode,form,assigned,code}, or null when there is none, it is complete, a step is still
 *  open, or a test of it was given up. The second test is the form that the first one was not. */
export function pathNext(sessions){
 const last=[sessions].flat().filter(s=>s?.path).at(-1);if(!last)return null;const own=sessions.filter(s=>s.path===last.path),step=Math.max(...own.map(s=>s.step))+1;
 if(step>3||own.some(s=>s.mode==='test'?!finished(s):!finished(s)&&!s.endedByStudent))return null;
 return {path:last.path,step,...(step===2?{mode:'practice',form:null}:{mode:'test',form:own.find(s=>s.step===1)?.form==='A'?'B':'A',assigned:'other'}),code:last.code}}
/** The three reasons offered for a case, in an order fixed by the session: [{ro,en}]. */
export function reasonsFor(session,c){const l=[...(REASONS[c.id]||[])],r=random(session.seed+[...c.id].reduce((n,x)=>n*31+x.charCodeAt(0)>>>0,7));for(let i=l.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[l[i],l[j]]=[l[j],l[i]]}return l.map(({ro,en})=>({ro,en}))}

/** Test: every case answered. Practice: every case of the pool answered once (nextCase would start a second round). */
export function finished(session){return session.answers.length>=(session.mode==='test'?session.order.length:pool('practice').length)}

/** The case to show now; the same one again until it is answered. null when a test is over. */
export function nextCase(session,now=Date.now()){
 if(session.current&&byId.has(session.current))return byId.get(session.current);
 let c;
 if(session.mode==='test')c=byId.get(session.order[session.answers.length]);
 else{
  const all=pool('practice'),n=session.answers.length,seen=new Set(session.answers.slice(n-n%all.length).map(a=>a.id)),last=session.answers[n-1];
  let left=all.filter(c=>!seen.has(c.id));for(const rule of [c=>c.id!==last?.id,c=>c.family!==last?.family]){const some=left.filter(rule);if(some.length)left=some}
  // how often this student missed each kind so far; an unknown kind counts as half missed
  const miss=k=>{const a=session.answers.filter(a=>kinds(a).includes(k));return a.length?a.filter(a=>!found(a,k)||a.whyRight===false).length/a.length:.5};
  const w=left.map(c=>1+WEIGHT*miss(c.truth.ok?'correct':c.truth.errors[0].type));let x=random(session.seed+7919*(n+1))()*w.reduce((a,b)=>a+b,0),i=0;while(i<w.length-1&&(x-=w[i])>=0)i++;c=left[i]}
 if(!c)return null;session.current=c.id;session.shownAt=now;session.startedAt??=now;return c}
const kinds=a=>a.partOk?['correct']:[...new Set(a.trueTypes)],found=(a,k)=>k==='correct'?a.correct:a.matchedType===k;

/** How far p is from the places of an error, in units of its radius: up to 1 is a hit. */
const reach=(e,p)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)?Math.min(...[e.at,...(e.also||[])].map(a=>Math.hypot(...a.map((v,i)=>v-p[i]))))/e.r:Infinity;
/** Compares an answer with the truth of a case. `matched` is the number of the error that was found, or null: the error at the marked place, and
 *  where two lie close together the one the reason speaks of. `why` is the English text of the chosen reason; whyRight tells whether it explains the
 *  error at the place (with a wrong place: any error of the part), null when no reason was asked. `correct` = verdict and place; the reason is
 *  judged apart. With a `type` (answers before RC45) the type must be right too, and the place is judged for the errors of that type. */
export function grade(c,{ok,type=null,point=null,why=null}){
 const T=c.truth,verdictRight=!!ok===T.ok;if(T.ok)return {correct:verdictRight,verdictRight,typeRight:null,placeRight:null,whyRight:null,matched:null};
 if(ok)return {correct:false,verdictRight,typeRight:false,placeRight:false,whyRight:null,matched:null};
 const reason=(REASONS[c.id]||[]).find(r=>r.en===why),all=T.errors.map((e,i)=>({i,d:reach(e,point),named:type===null||e.type===type||(e.accept||[]).includes(type)})),named=all.filter(e=>e.named),at=(named.length?named:all).filter(e=>e.d<=1).sort((a,b)=>(b.i===reason?.error)-(a.i===reason?.error)||a.d-b.d);
 const typeRight=type===null?null:named.length>0,placeRight=at.length>0,matched=typeRight!==false&&placeRight?at[0].i:null;
 return {correct:matched!==null,verdictRight,typeRight,placeRight,whyRight:why===null?null:!!reason&&reason.error!==null&&(!placeRight||at[0].i===reason.error),matched}}

/** Stores the answer to the current case. In a test all results are null: nothing is told before the end. */
export function answer(session,{ok,type=null,point=null,why=null,revised=false,explanation='',confidence=null,tools={}}={},now=Date.now()){
 const c=byId.get(session.current);if(!c)throw Error('No case is open: call nextCase first');if(typeof ok!=='boolean')throw Error('ok must be true or false');
 const p=!ok&&Array.isArray(point)&&point.length===3&&point.every(Number.isFinite)?point.map(v=>round(v)):null,t=!ok&&ERROR_TYPES.includes(type)?type:null,w=!ok&&(REASONS[c.id]||[]).some(r=>r.en===why)?why:null,g=grade(c,{ok,type:t,point:p,why:w});
 session.answers.push({id:c.id,family:c.family,origin:c.origin,partOk:c.truth.ok,trueTypes:c.truth.errors.map(e=>e.type),acceptedTypes:[...new Set(c.truth.errors.flatMap(e=>[e.type,...(e.accept||[])]))],ok,type:t,point:p,why:w,revised:!ok&&!!revised,explanation:String(explanation??'').trim().slice(0,2000),
  confidence:Number.isFinite(confidence)?Math.min(100,Math.max(50,Math.round(confidence))):null,tools:Object.fromEntries(TOOLS.map(k=>[k,count(tools?.[k])])),shownAt:session.shownAt,ms:Math.max(0,now-session.shownAt),...g,matchedType:g.matched===null?null:c.truth.errors[g.matched].type});
 session.current=session.shownAt=null;
 return session.mode==='test'?{correct:null,verdictRight:null,typeRight:null,placeRight:null,whyRight:null,matched:null,truth:null}:{...g,truth:c.truth}}

// ---------- results
const open=s=>s.mode==='test'&&!finished(s);   // a test that is not over keeps its results to itself
const rate=(a,b)=>b?a/b:null;
/** The three answers to “how sure are you”; the number is only a label for the export. Answers before RC45 gave 50 to 100 and are sorted in. */
export const SURE={low:60,mid:80,high:95};
const sureOf=a=>a.confidence===null?null:a.confidence<=60?'low':a.confidence<=80?'mid':'high';
const understood=a=>!a.partOk&&a.correct&&a.whyRight===true;
/** Results over any sessions (one form, one student, all). Rates are 0–1, or null without data. An error counts as found when verdict and place are
 *  right (before RC45: the type too), and as understood when the reason is right as well. `reasonsAsked` = faulty parts answered since RC45.
 *  An error is counted under its own type, never under another error of the same part: a part with several errors is `shown` once for each of
 *  its types, and only the type of the error that was reported can be `found` (one report per part). sensitivity = faulty parts judged faulty, specificity = correct parts judged correct. */
export function profile(sessions){
 const A=[sessions].flat().filter(s=>s&&!open(s)).flatMap(s=>s.answers),bad=A.filter(a=>!a.partOk),good=A.filter(a=>a.partOk),sure=A.filter(a=>a.confidence!==null),yes=l=>l.filter(a=>a.verdictRight).length;
 const types=Object.fromEntries(ERROR_TYPES.map(t=>{const l=bad.filter(a=>kinds(a).includes(t)),n=l.filter(a=>found(a,t)).length;return [t,{shown:l.length,noticed:yes(l),found:n,understood:l.filter(a=>found(a,t)&&understood(a)).length,rate:rate(n,l.length)}]}));
 const ms=A.map(a=>a.ms).sort((a,b)=>a-b),n=ms.length,confidence=sure.length?sure.reduce((s,a)=>s+a.confidence,0)/sure.length/100:null,accuracy=rate(yes(sure),sure.length),alarms=good.length-yes(good);
 const levels=Object.fromEntries(Object.keys(SURE).map(k=>{const l=A.filter(a=>sureOf(a)===k);return [k,{given:l.length,right:yes(l)}]}));
 return {answers:n,correct:A.filter(a=>a.correct).length,verdictsRight:yes(A),found:bad.filter(a=>a.correct).length,understood:bad.filter(understood).length,reasonsAsked:bad.filter(a=>a.why!==undefined).length,sure:levels,types,falseAlarms:alarms,falseAlarmRate:rate(alarms,good.length),correctPartsShown:good.length,faultyPartsShown:bad.length,sensitivity:rate(yes(bad),bad.length),specificity:rate(yes(good),good.length),
  confidence,accuracy,overconfidence:confidence===null?null:confidence-accuracy,medianMs:n?(ms[n-1>>1]+ms[n>>1])/2:null}}

const COLUMNS=['session','code','case_set','mode','form','form_assigned','path','step','test_number','practice_before','seed','lang','started','finished','order','case','family','origin','part_ok','true_types','main_type','accepted_types','answer_ok','answer_type','answer_why','matched_type','verdict_right','type_right','place_right','why_right','correct','revised','sure','confidence','seconds','x_mm','y_mm','z_mm','measure','section','stress','rotate','explanation'];
/** A text a spreadsheet could run as a formula gets a leading apostrophe; numbers stay numbers. */
const cell=v=>{if(v===null||v===undefined)return '';if(typeof v==='number')return String(v);if(typeof v==='boolean')return v?'1':'0';let s=String(v);if(/^[\s]*[=+\-@\t\r|%]/.test(s))s="'"+s;return /[",;\r\n\t']/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const time=ms=>Number.isFinite(ms)&&Math.abs(ms)<8.64e15?new Date(ms).toISOString():null;
/** json: sessions, each with its own profile, and the profiles of practice, test A, test B and all together; csv: one row per answer (comma, CRLF,
 *  no BOM). matched_type is the type of the error that was found; accepted_types are the answers that would have counted as the right type.
 *  answer_why is the English text of the
 *  chosen reason; revised = place or verdict was changed after the reasons were visible. An unfinished test is exported without its results. */
export function report(sessions){
 const list=[sessions].flat().filter(Boolean),rows=[COLUMNS];
 for(const s of list){const hide=open(s);s.answers.forEach((a,i)=>{const [x,y,z]=a.point||[];
  rows.push([s.id,s.code,s.caseSet,s.mode,s.form,s.assigned,s.path,s.step,s.testNumber,s.practiceBefore,s.seed,s.lang,time(s.startedAt),finished(s),i+1,a.id,a.family,...(hide?[null,null,null,null,null]:[a.origin,a.partOk,a.trueTypes.join(' ')||'none',a.trueTypes[0]||'none',(a.acceptedTypes||[]).join(' ')]),a.ok,a.type,a.why,hide?null:a.matchedType,...(hide?[null,null,null,null,null]:[a.verdictRight,a.typeRight,a.placeRight,a.whyRight,a.correct]),a.revised,sureOf(a),a.confidence,round(a.ms/1000,1),x,y,z,...TOOLS.map(t=>a.tools[t]),a.explanation])})}
 const bare=s=>open(s)?{...s,answers:s.answers.map(({origin,partOk,trueTypes,acceptedTypes,correct,verdictRight,typeRight,placeRight,whyRight,matched,matchedType,...a})=>a)}:s;
 return {json:{app:'AI CAD Studio student lab',caseSet:CASE_SET,sessions:list.map(s=>({...structuredClone(bare(s)),profile:open(s)?null:profile(s)})),
  profile:profile(list),profiles:{practice:profile(list.filter(s=>s.mode==='practice')),testA:profile(list.filter(s=>s.form==='A')),testB:profile(list.filter(s=>s.form==='B'))}},csv:rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n'}}

// ---------- storage: only what this module can read back is kept; anything broken is dropped, never thrown
const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v),flag=v=>v===null||typeof v==='boolean';
function valid(s){
 if(!isObject(s)||s.v!==1||typeof s.id!=='string'||!MODES.includes(s.mode)||!Number.isFinite(s.seed)||typeof s.code!=='string'||!Array.isArray(s.answers))return false;
 if(s.mode==='test'&&!(['A','B'].includes(s.form)&&Array.isArray(s.order)&&s.order.length&&s.answers.length<=s.order.length&&s.order.every(id=>byId.has(id))))return false;
 return s.answers.every(a=>isObject(a)&&typeof a.id==='string'&&typeof a.partOk==='boolean'&&typeof a.ok==='boolean'&&typeof a.correct==='boolean'&&typeof a.verdictRight==='boolean'&&flag(a.typeRight)&&flag(a.placeRight)&&flag(a.whyRight??null)&&(a.why??null)===(typeof a.why==='string'?a.why:null)&&Array.isArray(a.trueTypes)&&(a.partOk||a.trueTypes.length>0)&&Number.isFinite(a.ms)&&(a.confidence===null||Number.isFinite(a.confidence))&&isObject(a.tools)&&(a.point===null||Array.isArray(a.point)&&a.point.length===3))}
const newer=(a,b)=>a.answers.length-b.answers.length||(!!a.endedByStudent)-(!!b.endedByStudent);
/** Two lists of the same browser (two tabs): every session once, the one with more answers if both have it; otherwise the first list wins. */
export function merge(mine,stored,removed=[]){
 const out=mine.filter(s=>!removed.includes(s.id)),at=new Map(out.map((s,i)=>[s.id,i]));
 for(const s of stored){if(removed.includes(s.id))continue;const i=at.get(s.id);if(i===undefined)out.push(s);else if(newer(s,out[i])>0)out[i]=s}return out}
/** true when stored, false when the browser refuses (private mode, full). What another tab stored meanwhile is kept, except the ids in `removed`. */
export function save(storage,sessions,removed=[]){try{storage.setItem(KEY,JSON.stringify({v:1,sessions:merge(sessions,load(storage),removed)}));return true}catch{return false}}
/** Whether this browser lets a page store something at all. */
export function canSave(storage){try{const k=KEY+'-test';storage.setItem(k,'1');const ok=storage.getItem(k)==='1';storage.removeItem(k);return ok}catch{return false}}
export const STORAGE_KEY=KEY;
export function load(storage){try{const d=JSON.parse(storage.getItem(KEY)),list=(Array.isArray(d?.sessions)?d.sessions:[]).filter(valid);for(const s of list){if(!byId.has(s.current))s.current=s.shownAt=null;else if(!Number.isFinite(s.shownAt))s.current=null}return list}catch{return []}}
