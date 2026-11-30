import {schema,primitiveFields,validate,classifyIntent} from './spec-080.mjs';
export const TEXT_MODEL='onnx-community/Qwen2.5-0.5B-Instruct';
export const STRONG_MODEL='onnx-community/Qwen2.5-1.5B-Instruct';
export const IMAGE_MODEL='HuggingFaceTB/SmolVLM-500M-Instruct';
export function parseAI(raw){
 if(typeof raw!=='string')throw Error('AI did not return text');
 let lastError;
 for(let start=0;start<raw.length;start++){
  if(raw[start]!=='{')continue;let depth=0,quoted=false,escaped=false,end=-1;
  for(let i=start;i<raw.length;i++){const c=raw[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue}if(c==='"'){quoted=true;continue}if(c==='{')depth++;if(c==='}'&&--depth===0){end=i;break}}
  if(end<0)continue;
  try{
   const r=JSON.parse(raw.slice(start,end+1));if(typeof r.question==='string'&&r.question.trim())return {question:r.question.slice(0,2000)};
   const obj=r.spec??r;
   const alias={box:'block',ovoid:'egg',oval:'ellipsoid',truncated_cone:'frustum'};
   const type=alias[obj.type??obj.shape]??(obj.type??obj.shape);
   const p=obj.params??obj.parameters??(type==='custom'?{}:null);
   if(!p||typeof p!=='object')throw Error('Missing dimensions');
   const params=Object.fromEntries(Object.entries(p).map(([k,v])=>[k,typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v)?Number(v):v]));
   return {spec:validate({type,params,...(type==='custom'?{ops:obj.ops}: {})}),notes:typeof r.notes==='string'?r.notes.slice(0,1000):''};
  }catch(e){lastError=e;start=end}
 }
 throw Error('Could not validate AI design'+(lastError?': '+lastError.message:'. No complete JSON returned'));
}
export function designPrompt(prompt,current,imageDescription){
 const i=classifyIntent(prompt);
 const templates=Object.fromEntries(Object.entries(schema).filter(([t])=>t!=='custom').map(([t,v])=>[t,Object.keys(v.fields)]));
 return 'CAD design interpreter. Return exactly one JSON object. Use type and params, or question. Supported types and required parameters: '+JSON.stringify(templates)+'. For multiple features use type custom, params {}, ops array. Each operation has op (base first, then add/cut/intersect for connected features, or body for separate independent bodies. Do not mix body and boolean operations), shape, params, x,y,z in mm. Shapes: '+JSON.stringify(Object.fromEntries(Object.entries(primitiveFields).map(([k,v])=>[k,Object.keys(v)])))+'. All dimensions mm. Preserve requested shape and dimensions. Never substitute another object. If a necessary dimension is missing or the shape is impossible, return a question. No code. Base is centered XY, bottom at z=0 except sphere centered at origin. '+(i.type?'Required shape: '+i.type+'. ':'')+(i.edit&&current?'Edit existing model: '+JSON.stringify(current)+'. ':'Create a new model. ')+(imageDescription?'Unverified image observation: '+imageDescription+'. Ask for unknown dimensions. ':'')+'User request: '+prompt;
}
