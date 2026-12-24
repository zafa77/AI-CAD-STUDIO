// RC48: starts a calculation in a background worker and does not give up when the browser cannot load the worker's file
// (network drop, an extension or antivirus that blocks it). Such an event has no message, unlike an error inside the calculation.
// Order: worker → worker again under a fresh address → `solve` on this page (the page freezes for a few seconds, the result is the same).
// Same surface as a Worker: onmessage, onerror, postMessage, terminate. `mode` says where the last attempt ran.
export function startSolver(url,{solve=null,make=u=>new Worker(u,{type:'module'})}={}){
 let worker=null,data=null,dead=false,heard=false,tries=0;
 const self={onmessage:null,onerror:null,mode:'worker',postMessage(d){data=d;worker?.postMessage(d)},terminate(){dead=true;worker?.terminate();worker=null}};
 const emit=d=>{if(!dead)self.onmessage?.({data:d})},give=message=>{if(!dead)self.onerror?.({message})};
 function next(){
  if(dead)return;worker?.terminate();worker=null;
  if(++tries>2){if(!solve){give('');return}self.mode='page';setTimeout(()=>{if(dead)return;let out;try{const {id,...input}=data,result=solve(input);out=result.ok===false?{id,ok:false,error:result.error}:{id,ok:true,result}}catch(e){out={id:data.id,ok:false,error:String(e?.message||e)}}emit(out)},60);return}
  let w;try{const u=new URL(url);if(tries>1){u.searchParams.set('again',Date.now());self.mode='again'}w=worker=make(u)}catch{next();return}
  w.onmessage=e=>{if(w!==worker)return;heard=true;emit(e.data)};
  w.onerror=e=>{e.preventDefault?.();if(w!==worker)return;if(e.message||heard)give(e.message||'');else next()};
  if(data)w.postMessage(data)}
 next();return self}
