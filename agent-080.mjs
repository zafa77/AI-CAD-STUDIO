import {programGuide,outputSchema,parseProgramOutput} from './program-080.mjs';
export const ADVANCED_MODEL='Qwen3-4B-q4f16_1-MLC';
export const COMPACT_MODEL='Qwen3-1.7B-q4f16_1-MLC';
let engine,active;
export async function planWithWebLLM({prompt,current,confirmDescription,modelChoice,repair},status){
 if(!self.navigator.gpu||!await navigator.gpu.requestAdapter())throw Error('Generative AI requires WebGPU. Enable hardware acceleration or use manual CAD plans.');
 const selected=modelChoice==='fast'?COMPACT_MODEL:ADVANCED_MODEL;
 if(!engine||active!==selected){
  if(engine)await engine.unload();
  const M=await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm');
  if(!M.prebuiltAppConfig.model_list.some(m=>m.model_id===selected))throw Error('Model not available in the pinned WebLLM release');
  engine=await M.CreateMLCEngine(selected,{initProgressCallback:p=>status(p.text||('Loading AI '+Math.round(p.progress*100)+'%'))},{context_window_size:4096});active=selected;
 }
 const context=current?'\nExisting design for edit: '+JSON.stringify(current):'';
 const image=confirmDescription?'\nUnverified image observation: '+confirmDescription:'';
 const correction=repair?'\nPrevious CAD validation failed: '+String(repair).slice(0,1200)+'\nCorrect the plan without changing the user intent.':'';
 status(repair?'Repairing CAD plan…':'Planning geometry…');
 const out=await engine.chat.completions.create({messages:[{role:'system',content:programGuide},{role:'user',content:prompt+context+image+correction}],temperature:0.1,max_tokens:1700,enable_thinking:false,response_format:{type:'json_object',schema:JSON.stringify(outputSchema)}});
 const result=parseProgramOutput(out.choices[0].message.content||'');
 return {...result,model:selected,device:'webgpu'};
}
