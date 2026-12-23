import {flatGuide,flatSchema,decodeFlatCompletion} from './flat-plan-097.mjs';
import {planGuide,planSchema,decodePlan,planTokens} from './plan-100.mjs';
import {localModels} from './ensemble-097.mjs';
import {compactGuide,compactSchema,decodeCompletion,completionBudget} from './compact-095.mjs';
export const ADVANCED_MODEL='Qwen3-4B-q4f16_1-MLC',COMPACT_MODEL='Qwen3-1.7B-q4f16_1-MLC';
let engine=null,active=null;
const WINDOW=4096;   // tokens the local models hold: request and answer together
export async function planWithWebLLM({prompt,current,confirmDescription,modelChoice,repair,demo},status){
 const adapter=await globalThis.navigator?.gpu?.requestAdapter();
 if(!adapter)throw Error('WebGPU unavailable. Use fast CAD or configured Cloud AI.');
 const selected=localModels[modelChoice]||localModels.coder;
 const M=await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm');
 const record=M.prebuiltAppConfig.model_list.find(m=>m.model_id===selected);
 if(!record)throw Error('Model not available in the pinned WebLLM release');
 const missing=(record.required_features||[]).filter(f=>!adapter.features.has(f));
 if(missing.length)throw Error('WebGPU lacks required features: '+missing.join(', ')+'. Use configured Cloud AI.');
 if(record.buffer_size_required_bytes&&adapter.limits.maxStorageBufferBindingSize<record.buffer_size_required_bytes)throw Error('GPU buffer limit too small for this model. Use configured Cloud AI.');
 const context=current?'\nEdit current design: '+JSON.stringify(current):'';
 const image=confirmDescription?'\nUnverified image observation: '+confirmDescription:'';
 const correction=repair?'\nPrevious validation failed: '+String(repair).slice(0,1200)+'\nCorrect the plan, preserving all explicit dimensions.':'';
 // RC43: a new object from text is planned as a list of parts (plan-100.mjs); edits keep the older operation format.
 const plan=demo&&!current,user=prompt+context+image+correction;let answer=completionBudget(repair);
 const system=plan?planGuide(prompt,{budget:WINDOW-answer-planTokens(user)-120,examples:1}):demo?flatGuide:compactGuide;
 if(plan)answer=Math.max(600,Math.min(answer,WINDOW-planTokens(system)-planTokens(user)-120));
 const read=choice=>{if(!plan)return demo?decodeFlatCompletion(choice):decodeCompletion(choice);if(choice?.finish_reason==='length')throw Error('CAD_OUTPUT_LIMIT: the plan was cut off. Use fewer parts, and rep, mir or ring for repeated ones');return decodePlan(choice?.message?.content)};
 for(let attempt=0;attempt<2;attempt++){
  try{
   if(!engine||active!==selected){
    if(engine){try{await engine.unload()}catch{}}
    engine=null;active=null;
    const candidate=new M.MLCEngine({initProgressCallback:p=>status(p.text||('Loading AI '+Math.round(p.progress*100)+'%'))});
    engine=candidate;
    await candidate.reload(selected,{context_window_size:WINDOW});
    await candidate.resetChat(false,selected);
    active=selected;
   }
   await engine.resetChat(false,selected);status((repair?'Repairing CAD plan · ':'Planning geometry · ')+selected);
   const out=await engine.chat.completions.create({model:selected,messages:[{role:'system',content:system},{role:'user',content:user}],temperature:0.1,max_tokens:answer,...(selected.startsWith('Qwen3')?{extra_body:{enable_thinking:false}}:{}),response_format:{type:'json_object',schema:JSON.stringify(plan?planSchema:demo?flatSchema:compactSchema)}});
   return {...read(out.choices[0]),model:selected,device:'webgpu'};
  }catch(e){
   if(!/not loaded|device lost|device is lost|out of memory|GPUDeviceLost/i.test(String(e?.message||e))){if(!active&&engine){try{await engine.unload()}catch{}engine=null}throw e;}
   if(engine){try{await engine.unload()}catch{}}engine=null;active=null;
   if(attempt||/memory|device lost|device is lost|GPUDeviceLost/i.test(String(e?.message||e)))throw Error('Local AI could not stay loaded on this device. Choose the smaller model or configured Cloud AI.');
   status('AI model unloaded unexpectedly. Reloading from cache once…');
  }
 }
 throw Error('AI model load failed');
}
