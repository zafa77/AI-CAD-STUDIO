import {TEXT_MODEL,STRONG_MODEL,IMAGE_MODEL,parseAI,designPrompt} from './ai-local-073.mjs';
let lib,pipe,vision,processor,device,activeModel;
const status=(message)=>self.postMessage({kind:'status',message});
let lastProgress=0;
const progress=x=>{if(x.status==='progress'&&Number.isFinite(x.progress)&&Date.now()-lastProgress>250){lastProgress=Date.now();status('Downloading '+(x.file||'model')+' · '+Math.round(x.progress)+'%')}else if(x.status==='initiate')status('Loading '+(x.file||'model'))};
async function library(){if(!lib){lib=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js');lib.env.allowLocalModels=false;lib.env.useBrowserCache=true;if(lib.env.backends?.onnx?.wasm)lib.env.backends.onnx.wasm.numThreads=1;}return lib}
async function textModel(choice){const selected=choice==='strong'?STRONG_MODEL:TEXT_MODEL;if(pipe&&activeModel===selected)return pipe;if(pipe){await pipe.dispose();pipe=null}activeModel=selected;const L=await library();device='wasm';if(self.navigator.gpu){try{if(await navigator.gpu.requestAdapter())device='webgpu'}catch{}}
 if(choice==='strong'&&device!=='webgpu')throw Error('Advanced model requires WebGPU to avoid excessive CPU lag.');
 try{pipe=await L.pipeline('text-generation',selected,{device,dtype:'q4',progress_callback:progress})}catch(e){if(device==='wasm'||choice==='strong')throw e;status('GPU unavailable; trying CPU (slower)');device='wasm';pipe=await L.pipeline('text-generation',selected,{device,dtype:'q4',progress_callback:progress})}return pipe}
async function describe(image){
 const L=await library();
 if(!self.navigator.gpu||!await navigator.gpu.requestAdapter())throw Error('Image AI requires WebGPU. Use a recent Chrome/Edge with hardware acceleration, or describe the image manually.');
 if(!processor)processor=await L.AutoProcessor.from_pretrained(IMAGE_MODEL,{progress_callback:progress});
 if(!vision)vision=await L.AutoModelForVision2Seq.from_pretrained(IMAGE_MODEL,{device:'webgpu',dtype:{embed_tokens:'fp16',vision_encoder:'q4',decoder_model_merged:'q4'},progress_callback:progress});
 const raw=await L.RawImage.read(image);
 const messages=[{role:'user',content:[{type:'image'},{type:'text',text:'Describe the mechanical part and visible geometric features. Transcribe only clearly readable dimension labels and units. Do not estimate size from a photo or guess hidden geometry.'}]}];
 const prompt=processor.apply_chat_template(messages,{add_generation_prompt:true});
 const inputs=await processor(prompt,[raw],{do_image_splitting:false});
 const ids=await vision.generate({...inputs,max_new_tokens:160,do_sample:false});
 return processor.batch_decode(ids.slice(null,[inputs.input_ids.dims.at(-1),null]),{skip_special_tokens:true})[0].trim();
}
self.onmessage=async({data})=>{try{
 const {id,prompt,current,image,confirmDescription,modelChoice}=data;
 if(image&&!confirmDescription){status('Reading reference locally…');const observation=await describe(image);self.postMessage({id,ok:true,result:{observation,model:IMAGE_MODEL}});return}
 status('Preparing local language model…');const generator=await textModel(modelChoice);status('Local AI is interpreting your design…');
 const input=designPrompt(prompt,current,confirmDescription);
 const messages=[{role:'user',content:input}];
 const out=await generator(messages,{max_new_tokens:280,do_sample:false,return_full_text:false});
 let raw=out[0].generated_text;if(Array.isArray(raw))raw=raw.at(-1)?.content;
 let result;try{result=parseAI(raw)}catch(e){status('AI output invalid; attempting one correction…');const corrected=await generator([{role:'user',content:input+'\nYour previous answer was invalid: '+String(raw).slice(0,800)+'\nCorrect it. Return exactly one JSON object with type and params, or question. Error: '+e.message}],{max_new_tokens:280,do_sample:false,return_full_text:false});let repaired=corrected[0].generated_text;if(Array.isArray(repaired))repaired=repaired.at(-1)?.content;result=parseAI(repaired)}self.postMessage({id,ok:true,result:{...result,model:activeModel,device}});
 }catch(e){self.postMessage({id:data.id,ok:false,error:String(e?.message||e)})}};
