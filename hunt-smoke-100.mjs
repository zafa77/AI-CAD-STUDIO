// Student lab check in the real app: practice (one right, one wrong answer) and a full Test A, in Romanian and English, on a desktop and on a
// phone, and the whole path of the start button with a reload in the middle. Screenshots in audit-artifacts/. usage: node hunt-smoke-100.mjs [ro|en|path]
import {launch,built,hunt,ready,openLab,part,fill,S} from './hunt-smoke-lib-100.mjs';
import {readFileSync} from 'node:fs';
const L=await launch(),fails=[],only=process.argv[2];const ok=(n,c,x='')=>{console.log(c?'ok  ':'FAIL',n,x);if(!c)fails.push(n)};
const run=async(lang,o)=>{
 const p=await L.page(o),shot=n=>p.waitForTimeout(250).then(()=>p.screenshot({path:S+'/lab-'+lang+'-'+n+'.png'})),T=n=>lang+': '+n;await p.goto(L.url);await built(p);
 await openLab(p);ok(T('language follows the browser'),(await hunt(p)).lang===lang);await shot('1-start');
 const hidden=()=>p.evaluate(()=>['.left','.right','#prompt','#history','#save','#open','#parameters','#stats','#kernelStatus','#settings'].filter(s=>document.querySelector(s).getClientRects().length));
 // ---- practice: one right answer, one wrong answer, then the load demonstration
 await p.fill('#huntCode','X7');await part(p,'practice');await shot('2-case');ok(T('panels that give dimensions away are hidden'),!(await hidden()).length,await hidden());
 const text=await p.locator('#huntPanel').innerText();ok(T('nothing reveals the origin or the truth'),!/inteligen|generat|autor|author/i.test(text)&&!/\bAI\b/.test(text));
 ok(T('submit is disabled with a reason'),await p.locator('#huntSubmit').isDisabled()&&(await p.locator('#huntNeed').innerText()).length>5);
 const vis=()=>p.evaluate(()=>{const r=document.getElementById('viewport').getBoundingClientRect();return r.top>=0&&r.height>180&&r.bottom<=innerHeight});
 const seen=()=>p.evaluate(()=>['huntError','huntReasons','huntSureBox'].filter(i=>document.getElementById(i).getClientRects().length).join());ok(T('only right or wrong is asked first'),await seen()==='');
 await p.check('#huntOk-no');ok(T('then the place, and no reasons yet'),await seen()==='huntError');await p.check('#huntOk-yes');ok(T('a right part needs only the confidence'),await seen()==='huntSureBox');
 let a=await fill(p,true,{text:'Am măsurat.'});await shot('3-filled');ok(T('3D view visible while answering'),await vis());await p.click('#huntSubmit');await p.waitForTimeout(200);await shot('4-right');let h=await hunt(p);ok(T('right answer: feedback'),h.screen==='feedback'&&await p.locator('#huntFeedback.good').count()===1,h.case+' '+a.far);
 let loadDone=false,fixedDone=false;const cases=await p.evaluate(()=>window.__cadAudit.huntCases());
 const look=async()=>{h=await hunt(p);const c=cases.find(c=>c.id===h.case);
  if(c.fixed&&!fixedDone||c.load&&!loadDone){if(c.load&&!loadDone){await p.click('#huntLoad');await p.waitForFunction(()=>{const s=window.__cadAudit.hunt().stress;return s.result||s.issue},null,{timeout:60000});h=await hunt(p);ok(T('load demonstration runs'),h.stress.colored&&!h.stress.issue,JSON.stringify(h.stress.result));await p.locator('#huntLoadResult').scrollIntoViewIfNeeded();await shot('6-load');loadDone=true}
   await p.click('#huntVersion');await ready(p);h=await hunt(p);ok(T('correct version shown'),h.shown===c.fixed);if(c.load)await p.waitForFunction(()=>window.__cadAudit.hunt().stress.result,null,{timeout:60000});await p.locator('#huntVersion').scrollIntoViewIfNeeded();await shot(c.load?'7-load-correct':'7-correct');fixedDone=true;
   await p.click('#huntVersion');await ready(p);h=await hunt(p);ok(T('and back'),h.shown===c.id)}
 };
 await look();
 await p.click('#huntNext');await ready(p);a=await fill(p,false,{sure:'high'});await p.click('#huntSubmit');await shot('5-wrong');h=await hunt(p);ok(T('wrong answer: feedback'),await p.locator('#huntFeedback.bad').count()===1,h.case);
 for(let i=0;i<14&&!(loadDone&&fixedDone);i++){await look();
  if(loadDone&&fixedDone||(await p.locator('#huntNext').innerText()).match(/rezultat|result/i))break;await p.click('#huntNext');await ready(p);if((await hunt(p)).screen!=='case')break;await fill(p,true);await p.click('#huntSubmit');await p.waitForTimeout(100)}
 ok(T('a load case was met in practice'),loadDone);
 if(await p.locator('#huntEnd').count())await p.click('#huntEnd');else await p.click('#huntNext');await p.waitForTimeout(150);ok(T('practice result'),(await hunt(p)).screen==='result');await shot('8-practice-result');await p.click('#huntHome');
 // ---- full test A: every second answer wrong; no feedback before the end
 await part(p,'A');let n=0,leak=false,right=0;
 while((await hunt(p)).screen==='case'&&n<30){const w=n%2===0;await fill(p,w,{sure:['low','mid','high'][n%3]});if(w)right++;if(n===1)await shot('9-test');n++;await p.click('#huntSubmit');await ready(p);if((await hunt(p)).screen==='feedback'||await p.locator('#huntFeedback').count())leak=true}
 ok(T('test has no feedback until the end'),!leak&&n===cases.filter(c=>c.form==='A').length,n+' parts');await shot('10-test-result');const res=await p.locator('#huntPanel').innerText();ok(T('score is right'),res.includes(right+' / '+n));
 await p.locator('#huntPanel').evaluate(e=>e.scrollTop=e.scrollHeight);await shot('11-test-result-end');
 await p.click('#huntReview-1');await ready(p);await shot('12-review');ok(T('review of a part'),(await hunt(p)).screen==='feedback');await p.click('#huntBack');await p.waitForTimeout(100);
 for(const k of ['CSV','JSON']){const w=p.waitForEvent('download');await p.click('#hunt'+k);const d=await w,f=await d.path(),x=readFileSync(f,'utf8');ok(T('download '+k),x.length>200&&(k!=='JSON'||!!JSON.parse(x)),d.suggestedFilename()+' '+x.length+' bytes');if(k==='CSV')console.log(x.slice(0,500))}
 ok(T('no sideways scrolling'),await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.getElementById('huntPanel').scrollWidth<=document.getElementById('huntPanel').clientWidth));
 await p.click('#huntExit');await p.waitForTimeout(500);const w=await p.evaluate(()=>window.__cadAudit.workspace());ok(T('the lab leaves no trace in the workspace'),!w.lab&&w.cursor===0&&!w.dirty&&JSON.parse(w.history).length===1);await p.close()};
/** The start button: first test, practice (one place right with a false reason, one right), second test, comparison. The page is reloaded between two steps. */
const whole=async()=>{
 const p=await L.page({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2}),shot=n=>p.waitForTimeout(250).then(()=>p.screenshot({path:S+'/lab-path-'+n+'.png'})),T=n=>'path: '+n;await p.goto(L.url);await built(p);await openLab(p);await shot('1-start');
 const test=async right=>{let n=0;const f=(await hunt(p)).form;while((await hunt(p)).screen==='case'&&n<20){await fill(p,right);n++;await p.click('#huntSubmit');await ready(p);if(await p.locator('#huntFeedback').count())ok(T('no feedback in a test'),false)}return [n,f]};
 await p.click('#huntBegin');await ready(p);const [n1,f1]=await test(false);let h=await hunt(p);ok(T('first test'),n1===7&&h.step===1&&h.screen==='result');await shot('2-between');const between=await p.locator('#huntPanel').innerText();ok(T('no result between the steps'),!/\d+ \/ \d+/.test(between)&&!await p.locator('#huntReview-0').count());
 await p.reload();await built(p);if(!(await hunt(p)).open)await openLab(p);await p.waitForFunction(()=>window.__cadAudit.hunt().entered);await shot('3-resume');await p.click('#huntContinuePath');await ready(p);h=await hunt(p);ok(T('practice comes second, also after a reload'),h.mode==='practice'&&h.step===2);
 let place=false,both=false;for(let i=0;i<8&&!(place&&both);i++){const c=await p.evaluate(()=>window.__cadAudit.huntTruth());const why=place;await fill(p,true,{why});await p.click('#huntSubmit');await p.waitForTimeout(150);
  if(!c.ok){const good=await p.locator('#huntFeedback.good').count();if(why){both=true;ok(T('place and reason right'),good===1);await shot('5-understood')}else{place=true;ok(T('right place, wrong reason: not good, and it says why'),good===0&&/motivul este altul/.test(await p.locator('#huntFeedback').innerText()));await shot('4-reason')}}
  if(!(place&&both)){await p.click('#huntNext');await ready(p)}}
 ok(T('both kinds of answers were met'),place&&both);await p.click('#huntEnd');await p.waitForTimeout(150);await p.click('#huntContinuePath');await ready(p);h=await hunt(p);ok(T('second test is the other form'),h.step===3&&h.form!==f1&&h.assigned==='other');const [n3]=await test(true);
 const rows=await p.locator('#huntCompare tbody tr').allInnerTexts();ok(T('both tests side by side'),n3===7&&/0 \/ 7\s+7 \/ 7/.test(rows[0])&&/0 \/ 5\s+5 \/ 5/.test(rows[2])&&/2 \/ 2\s+0 \/ 2/.test(rows[3]),JSON.stringify(rows));await shot('6-result');
 const w=p.waitForEvent('download');await p.click('#huntCSV');const d=await w,x=readFileSync(await d.path(),'utf8').trim().split('\r\n'),hd=x[0].split(',');ok(T('one report with all three steps'),/all-steps/.test(d.suggestedFilename())&&new Set(x.slice(1).map(l=>l.split(',')[hd.indexOf('step')])).size===3,d.suggestedFilename()+' '+(x.length-1)+' answers');
 ok(T('no sideways scrolling'),await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.getElementById('huntPanel').scrollWidth<=document.getElementById('huntPanel').clientWidth));await p.close()};
await Promise.all([!only||only==='path'?whole():0,!only||only==='ro'?run('ro',{}):0,!only||only==='en'?run('en',{viewport:{width:390,height:844},locale:'en-US',hasTouch:true,isMobile:true,deviceScaleFactor:2}):0]);
if(fails.length||L.problems.length)process.exitCode=1;console.log('problems',L.problems,fails.length?'FAILED '+fails.join(' | '):'ALL OK');await L.close();
