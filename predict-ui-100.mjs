import {REQUESTS,studyRequest} from './predict-100.mjs';
import {decodePlan} from './plan-100.mjs';
// RC47: collecting parts from other AI chats for the study. The person copies each request into a new chat and pastes the answer back, unchanged.
// Kept in this browser until the file is downloaded; nothing is sent anywhere.
const KEY='cadCollect1',AIS=['ChatGPT','Gemini','Claude','other'];
export function collector({h,store,copyText,download,text}){
 let ai='ChatGPT',open=false,data={};try{data=JSON.parse(store()?.getItem(KEY))||{}}catch{}
 const set=()=>data[ai]||={model:'',answers:{}},save=()=>{try{store()?.setItem(KEY,JSON.stringify(data))}catch{}};
 const check=a=>{const t=text();if(!a?.trim())return ['',''];try{const n=decodePlan(a).parts?.length;if(!n)throw Error('no parts');return [t.okAnswer(n),'good']}catch(e){return [t.badAnswer(e.message),'bad']}};
 function element(){
  const t=text(),box=h('details',{class:'hunt-tool',id:'tryCollect',open,ontoggle:e=>{open=e.target.open}});
  const fill=()=>{const s=set(),count=h('span',{id:'colCount'}),state=h('p',{role:'status',id:'colState'}),tell=()=>{count.textContent=t.got(REQUESTS.filter(r=>s.answers[r.key]?.trim()).length,REQUESTS.length)};
   const pick=h('select',{id:'colAi',onchange:e=>{ai=e.target.value;fill()}},AIS.map(a=>h('option',{value:a},a==='other'?t.other:a)));pick.value=ai;
   box.replaceChildren(h('summary',{},t.collect),h('p',{},t.collectHow),h('label',{for:'colAi'},t.which),pick,h('label',{for:'colModel'},t.model),h('input',{type:'text',id:'colModel',maxlength:80,value:s.model,oninput:e=>{s.model=e.target.value;save()}}),
    ...REQUESTS.map((r,i)=>{const [m,c]=check(s.answers[r.key]),out=h('small',{id:'colOut-'+r.key,class:c},m),name=r[t.code];
     return h('div',{class:'col-row'},h('div',{},h('b',{},(i+1)+'. '+name),h('button',{type:'button',id:'colCopy-'+r.key,onclick:async e=>{const b=e.target,x=h('textarea',{class:'sr-only',value:studyRequest(r.key)});box.append(x);const ok=await copyText(x.value,x);x.remove();b.textContent=ok?t.copied+' ✓':t.failed('');setTimeout(()=>{b.textContent=t.copyOne},2000)}},t.copyOne)),
      h('textarea',{id:'colText-'+r.key,rows:2,'aria-label':t.paste+': '+name,placeholder:t.paste,value:s.answers[r.key]||'',oninput:e=>{s.answers[r.key]=e.target.value;save();[out.textContent,out.className]=check(e.target.value);tell()}}),out)}),
    h('div',{class:'hunt-row'},h('button',{type:'button',id:'colSave',class:'primary',onclick:()=>{if(!s.model.trim()){state.textContent=t.needModel;return}state.textContent='';download(new Blob([JSON.stringify({series:'light',ai,model:s.model.trim(),how:'pasted by hand from the chat, one new chat per request',collected:new Date().toISOString().slice(0,10),answers:REQUESTS.filter(r=>s.answers[r.key]?.trim()).map(r=>({key:r.key,answer:s.answers[r.key]}))},null,1)],{type:'application/json'}),'cad-ai-answers-'+ai.toLowerCase()+'.json')}},t.saveAll),count),state);tell()};
  fill();return box}
 return {element}}
