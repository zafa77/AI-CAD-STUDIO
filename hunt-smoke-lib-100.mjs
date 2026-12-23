// shared by the lab checks: server, browser, helpers
import {chromium} from 'playwright';
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';import {resolve,extname} from 'node:path';
export const S='audit-artifacts',root=fileURLToPath(new URL('.',import.meta.url)).replace(/[\\/]$/,''),mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json'};
export async function launch(){
 const s=createServer(async(q,r)=>{try{let p=resolve(root,'.'+new URL(q.url,'http://x').pathname);r.setHeader('Content-Type',mime[extname(p)]||'text/html');r.setHeader('Cache-Control','no-store');
  r.end(await readFile(p===root?root+'/index.html':p))}catch{r.statusCode=404;r.end()}});await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const problems=[];
 return {problems,close:async()=>{await b.close();s.close()},url:'http://127.0.0.1:'+s.address().port+'/?audit=1',
  async page(o={}){const c=await b.newContext({viewport:{width:1366,height:820},locale:'ro-RO',acceptDownloads:true,...o}),p=await c.newPage();p.on('pageerror',e=>problems.push('pageerror '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/favicon|404/.test(m.text()))problems.push('console '+m.text())});return p}}}
export const built=p=>p.waitForFunction(()=>/Solid built/.test(document.getElementById('kernelStatus').textContent),null,{timeout:90000});
export const hunt=p=>p.evaluate(()=>window.__cadAudit.hunt());
export const ready=p=>p.waitForFunction(()=>{const s=window.__cadAudit?.hunt?.();return s&&s.entered&&!s.working&&(s.screen==='start'||s.screen==='result'||s.parts>0)},null,{timeout:60000});
export async function openLab(p){await p.click('#learn');await p.waitForFunction(()=>window.__cadAudit?.hunt?.().entered,null,{timeout:60000})}
/** One part of the path on its own: practice, auto, A or B, under “For teachers”. */
export async function part(p,mode){if(!await p.locator('#huntTeacher').evaluate(e=>e.open))await p.click('#huntTeacher>summary');await p.check('#huntMode-'+mode);await p.click('#huntStart');await ready(p)}
/** Fills the form; right=true gives the true answer, false a wrong verdict. Clicks the real model for the place. why=false picks a false reason. */
export async function fill(p,right,{sure='mid',why=true,text=''}={}){
 const tr=await p.evaluate(()=>window.__cadAudit.huntTruth()),ok=right?tr.ok:!tr.ok;await p.check(ok?'#huntOk-yes':'#huntOk-no');let far=null;
 if(!ok){const e=tr.errors[0]||{type:'thin',at:[0,0,0]};await p.click('#huntMark');await p.waitForTimeout(120);const aim=await p.evaluate(a=>window.__cadAudit.huntAim(a[0],a[1]),[e.at,e.r||20]);await p.mouse.click(aim.x,aim.y);far=aim.far;
  await p.waitForFunction(()=>!window.__cadAudit.hunt().marking&&window.__cadAudit.hunt().draft.point,null,{timeout:5000});
  const l=await p.evaluate(()=>window.__cadAudit.huntReasons()),i=l.findIndex(x=>why&&!tr.ok?x===0:x===null);await p.check('#huntReason-'+i);if(text){await p.click('#huntReasons summary');await p.fill('#huntWhy',text)}}
 await p.click('label:has(#huntSure-'+sure+')');return {truth:tr,ok,far}}

export const diff=(a,b)=>Object.keys(a).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).map(k=>k+': '+JSON.stringify(a[k]).slice(0,120)+' -> '+JSON.stringify(b[k]).slice(0,120));
