import {OPS,validateProgram} from './program-090.mjs';
export const compactGuide='You design CAD. Output only a JSON object {"q":"","s":[{"o":"box","a":[80,50,10],"r":[],"p":[]}],"n":""}. q=question if needed; s=ordered operations; n=short assumptions. Each operation o=name,a=numeric arguments,r=1-based earlier step numbers,p=points. Last step is final result. All fields required, unused arrays empty. Use at most 25 steps; use patterns instead of repeated operations. All dimensions mm, angles degrees. box[L,W,H],cube[S],cylinder[D,H],sphere[D],cone[D,H],frustum[D,topD,H]; extrude[H] p=[[x,y],...] closed polygon, no repeated endpoint; revolve[] p=[[radius,z],...] closed positive-radius profile; loft[] p=[[diameter,z,x,y],...] increasing z. translate[x,y,z] r=[body]; rotate[degrees,originX,originY,originZ,axisX,axisY,axisZ] r=[body]; add/cut/intersect[] r=[base,tool]; fillet/chamfer[radius] r=[body]; compound[] r=[bodies]; linearPattern[count,dx,dy,dz] r=[body]; circularPattern[count,totalAngle] r=[body] around Z. Box and cylinder centered XY bottom z=0. Sphere centered at origin. Use negative translations when needed. A wheel cylinder along Y needs 90 degree rotation about X. For holes subtract cylinder through material. Do not ignore requested features or dimensions; ask for missing essential measurements. For a simple or conceptual text request without numerical dimensions, generate a model using sensible demo sizes in mm and state assumptions in n; do not ask for dimensions merely because none were given. If a truly essential choice is missing, q must ask a specific answerable question, not restate the request. No real dimensions inferred from images. All steps must contribute to result.';
export const compactSchema={type:'object',properties:{q:{type:'string'},s:{type:'array',items:{type:'object',properties:{o:{type:'string',enum:Object.keys(OPS)},a:{type:'array',items:{type:'number'}},r:{type:'array',items:{type:'integer'}},p:{type:'array',items:{type:'array',items:{type:'number'}}}},required:['o','a','r','p'],additionalProperties:false}},n:{type:'string'}},required:['q','s','n'],additionalProperties:false};
export function decodeCompletion(choice){
 if(choice?.finish_reason==='length')throw Error('CAD_OUTPUT_LIMIT: Model reached output token limit. Return a shorter complete plan; reuse patterns.');
 const raw=choice?.message?.content;
 if(typeof raw!=='string'||!raw.trim())throw Error('CAD_OUTPUT_EMPTY: AI returned no plan.');
 let p;try{p=JSON.parse(raw)}catch{throw Error('CAD_OUTPUT_JSON: Incomplete or invalid JSON. Return a complete compact plan, no extra text.')}
 if(!p||typeof p.q!=='string'||!Array.isArray(p.s)||typeof p.n!=='string')throw Error('CAD_OUTPUT_SCHEMA: Expected q, s and n.');
 if(p.q.trim())return {question:p.q.slice(0,2000)};
 if(!p.s.length||p.s.length>25)throw Error('CAD_OUTPUT_SCHEMA: Need 1–25 compact steps.');
 const steps=p.s.map((s,i)=>{
  if(!s||!Array.isArray(s.r)||s.r.some(j=>!Number.isInteger(j)||j<1||j>i))throw Error('Step '+(i+1)+' has invalid earlier reference');
  return {id:'s'+(i+1),op:s.o,args:s.a,refs:s.r.map(j=>'s'+j),points:s.p};
 });
 return {spec:validateProgram({type:'program',params:{},steps,result:steps.at(-1).id}),notes:p.n.slice(0,1000)};
}
export function completionBudget(repair){return /CAD_OUTPUT_(?:LIMIT|JSON)/.test(repair||'')?2400:1600}
