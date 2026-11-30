import {textGuide,textSchema,decodeTextCompletion} from './text-plan-096.mjs';
import {compactGuide,compactSchema,decodeCompletion,completionBudget} from './compact-095.mjs';
export const ADVANCED_MODEL='Qwen3-4B-q4f16_1-MLC',COMPACT_MODEL='Qwen3-1.7B-q4f16_1-MLC';
let engine=null,active=null;
export async function planWithWebLLM({prompt,current,confirmDescription,modelChoice,repair,demo},status){
 const adapter=await globalThis.navigator?.gpu?.requestAdapter();
 if(!adapter)throw Error('WebGPU unavailable. Use fast CAD or configured Cloud AI.');
 const selected=modelChoice==='strong'?ADVANCED_MODEL:COMPACT_MODEL;
 const M=await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm');
 const record=M.prebuiltAppConfig.model_list.find(m=>m.model_id===selected);
 if(!record)throw Error('Model not available in the pinned WebLLM release');
 const missing=(record.required_features||[]).filter(f=>!adapter.features.has(f));
 if(missing.length)throw Error('WebGPU lacks required features: '+missing.join(', ')+'. Use configured Cloud AI.');
 if(record.buffer_size_required_bytes&&adapter.limits.maxStorageBufferBindingSize<record.buffer_size_required_bytes)throw Error('GPU buffer limit too small for this model. Use configured Cloud AI.');
 const context=current?'\nEdit current design: '+JSON.stringify(current):'';
 const image=confirmDescription?'\nUnverified image observation: '+confirmDescription:'';
 const correction=repair?'\nPrevious validation failed: '+String(repair).slice(0,1200)+'\nCorrect the plan, preserving all explicit dimensions.':'';
 for(let attempt=0;attempt<2;attempt++){
  try{
   if(!engine||active!==selected){
    if(engine){try{await engine.unload()}catch{}}
    engine=null;active=null;
    const candidate=new M.MLCEngine({initProgressCallback:p=>status(p.text||('Loading AI '+Math.round(p.progress*100)+'%'))});
    engine=candidate;
    await candidate.reload(selected,{context_window_size:4096});
    await candidate.resetChat(false,selected);
    active=selected;
   }
   status(repair?'Repairing CAD plan…':'Planning geometry…');
   const out=await engine.chat.completions.create({model:selected,messages:[{role:'system',content:demo?textGuide:compactGuide},{role:'user',content:prompt+context+image+correction}],temperature:0.1,max_tokens:completionBudget(repair),enable_thinking:false,response_format:{type:'json_object',schema:JSON.stringify(demo?textSchema:compactSchema)}});
   return {...(demo?decodeTextCompletion(out.choices[0]):decodeCompletion(out.choices[0])),model:selected,device:'webgpu'};
  }catch(e){
   if(!/not loaded|device lost|device is lost|out of memory|GPUDeviceLost/i.test(String(e?.message||e))){if(!active&&engine){try{await engine.unload()}catch{}engine=null}throw e;}
   if(engine){try{await engine.unload()}catch{}}engine=null;active=null;
   if(attempt||/memory|device lost|device is lost|GPUDeviceLost/i.test(String(e?.message||e)))throw Error('Local AI could not stay loaded on this device. Choose the smaller model or configured Cloud AI.');
   status('AI model unloaded unexpectedly. Reloading from cache once…');
  }
 }
 throw Error('AI model load failed');
}