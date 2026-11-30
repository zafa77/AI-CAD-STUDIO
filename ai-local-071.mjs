import {schema,primitiveFields,validate} from './spec-071.mjs';
export const TEXT_MODEL='onnx-community/Qwen2.5-0.5B-Instruct';
export const IMAGE_MODEL='HuggingFaceTB/SmolVLM-500M-Instruct';
export function parseAI(raw){
 if(typeof raw!=='string')throw Error('AI did not return text');
 const start=raw.indexOf('{'),end=raw.lastIndexOf('}');
 if(start<0||end<=start)throw Error('AI did not return a usable JSON design. Try describing fewer features.');
 let r;try{r=JSON.parse(raw.slice(start,end+1))}catch{throw Error('AI returned incomplete JSON. Try a simpler prompt.')}
 if(typeof r.question==='string'&&r.question.trim())return {question:r.question.slice(0,2000)};
 return {spec:validate(r.spec??r),notes:typeof r.notes==='string'?r.notes.slice(0,1000):''};
}
export function designPrompt(prompt,current,imageDescription){
 const templates=Object.fromEntries(Object.entries(schema).filter(([t])=>t!=='custom').map(([t,v])=>[t,Object.keys(v.fields)]));
 return 'Return JSON only. You are a mechanical CAD assistant. Units mm, angles degrees. Use {"type":"cone","params":{"diameter":50,"height":60}} or {"question":"missing dimension?"}. Supported templates and required keys: '+JSON.stringify(templates)+'. For other parts combine primitive features: {"type":"custom","params":{},"ops":[{"op":"base","shape":"box","params":{"length":80,"width":50,"height":10},"x":0,"y":0,"z":0},{"op":"cut","shape":"cylinder","params":{"diameter":10,"height":12},"x":0,"y":0,"z":-1}]}. Primitive keys: '+JSON.stringify(Object.fromEntries(Object.entries(primitiveFields).map(([k,v])=>[k,Object.keys(v)])))+'. Operations base, add, cut, intersect. Box XY centered, bottom at z=0. Cylinder and cone centered XY, bottom at z=0. Sphere centered at origin. Only translations, no rotations. For a new part do not copy previous dimensions. For edits retain unaffected features. Never invent hidden geometry. Ask for unknown required dimensions; if request is a simple shape with no dimensions use example dimensions, explicitly label as assumptions. If impossible with supported operations, ask a question. Gear module is pitch diameter / teeth; outside diameter = module*(teeth+2). A plate template has four equal holes or hole=0. No executable code. Prior model: '+JSON.stringify(current)+'\nUser brief: '+prompt+(imageDescription?'\nUnverified image observation (not a measurement): '+imageDescription+'\nDo not treat inferred image dimensions as accurate.':'');
}
