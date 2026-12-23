import {textGuide,textSchema,decodeTextPlan} from '../text-plan-096.mjs';
import {planGuide,planSchema,decodePlan} from '../plan-100.mjs';
import {programGuide,parseProgramOutput} from '../program-090.mjs';
// Optional server-side Gemini adapter. No secrets in the public frontend.
// Deploy only to a free-tier project with no paid billing enabled.
export default {async fetch(request,env){
 const origin=request.headers.get('Origin');
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
 if(origin===env.ALLOWED_ORIGIN)Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'});
 const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers});
 if(!origin||origin!==env.ALLOWED_ORIGIN)return reply({error:'Origin not allowed'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return reply({error:'POST required'},405);
 if(!env.TESTER_TOKEN||!env.GEMINI_API_KEY||!env.GEMINI_MODEL)return reply({error:'Cloud not configured'},503);
 if(request.headers.get('Authorization')!=='Bearer '+env.TESTER_TOKEN)return reply({error:'Unauthorized'},401);
 try{
  const raw=await request.text();if(raw.length>7500000)return reply({error:'Too large'},413);
  const p=JSON.parse(raw);if(typeof p.prompt!=='string'||p.prompt.length>4000)return reply({error:'Invalid prompt'},400);
  const asParts=p.format==='parts'&&!p.image; // RC43: new objects use the parts language
  const parts=[{text:p.image?'Observe geometry and transcribe clearly legible dimensions only. No guessed dimensions. Return a JSON object with observation string.':(asParts?planGuide(p.prompt):p.demo?textGuide:programGuide)+'\nBrief: '+p.prompt+'\nExisting model: '+JSON.stringify(p.current??null).slice(0,8000)+'\nImage observation: '+String(p.confirmDescription??'').slice(0,4000)+'\nCorrection: '+String(p.repair??'').slice(0,1200)}];
  if(p.image){const m=String(p.image).match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);if(!m)return reply({error:'Invalid image'},400);parts.push({inline_data:{mime_type:m[1],data:m[2]}})}
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(env.GEMINI_MODEL)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({contents:[{parts}],generationConfig:{temperature:0.1,responseMimeType:'application/json',maxOutputTokens:p.demo?3500:1800,...(p.demo&&!p.image?{responseJsonSchema:asParts?planSchema:textSchema}:{})}}),signal:AbortSignal.timeout(45000)});
  if(!r.ok)return reply({error:'Provider rejected request'},r.status===429?429:502);
  const j=await r.json();const output=j.candidates?.[0]?.content?.parts?.filter(x=>!x.thought).map(x=>x.text||'').join('')||'';
  if(p.image){const o=JSON.parse(output);if(typeof o.observation!=='string')throw Error('Invalid observation');return reply({observation:o.observation.slice(0,4000),model:env.GEMINI_MODEL})}
  if(j.candidates?.[0]?.finishReason==='MAX_TOKENS')return reply({error:'Provider output truncated'},422);return reply({...(asParts?decodePlan(output):p.demo?decodeTextPlan(output):parseProgramOutput(output)),model:env.GEMINI_MODEL});
 }catch(e){return reply({error:'Cloud request or CAD validation failed'},400)}
}};
