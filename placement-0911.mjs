import {validate} from './spec-095.mjs';
import {compileDrawing} from './drawing-model-0911.mjs';
export const DEFAULT_COLOR='#b6cfbe';
export function partCount(s){return s.type==='custom'&&s.ops.some(o=>o.op==='body')?s.ops.length:1}
export function defaultPose(){return {offset:[0,0,0],rotation:[0,0,0,1],color:DEFAULT_COLOR}}
export function cleanPose(p){
 if(!p||!Array.isArray(p.offset)||p.offset.length!==3||!p.offset.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000)||!Array.isArray(p.rotation)||p.rotation.length!==4||!p.rotation.every(Number.isFinite)||typeof p.color!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color))throw Error('Invalid piece placement or color');
 const n=Math.hypot(...p.rotation);if(n<1e-8||Math.abs(n-1)>0.01)throw Error('Invalid rotation quaternion');
 let rotation=p.rotation.map(x=>Math.abs(x/n)<1e-12?0:x/n);if(rotation[3]<0)rotation=rotation.map(x=>-x);
 return {offset:p.offset.map(x=>Math.abs(x)<1e-9?0:x),rotation,color:p.color.toLowerCase()}
}
export function validatePlaced(s){
 const clean=s?.drawing?compileDrawing(s.drawing):validate(s);if(s.placements===undefined)return clean;
 if(!Array.isArray(s.placements)||s.placements.length!==partCount(clean))throw Error('Placement count must match selectable bodies');
 return {...clean,placements:s.placements.map(cleanPose)};
}
export function poses(s){return s.placements??Array.from({length:partCount(s)},defaultPose)}
export function axisAngle(q){const v=Math.hypot(q[0],q[1],q[2]);return v<1e-10?{angle:0,axis:[0,0,1]}:{angle:2*Math.atan2(v,q[3])*180/Math.PI,axis:q.slice(0,3).map(x=>x/v)}}
export function transformPoint(p,q,t){
 const [x,y,z,w]=q,[a,b,c]=p;const u=2*(y*c-z*b),v=2*(z*a-x*c),r=2*(x*b-y*a);
 return [a+w*u+y*r-z*v+t[0],b+w*v+z*u-x*r+t[1],c+w*r+x*v-y*u+t[2]];
}
export function samePose(a,b){return a.color===b.color&&a.offset.every((v,i)=>Math.abs(v-b.offset[i])<1e-7)&&a.rotation.every((v,i)=>Math.abs(v-b.rotation[i])<1e-7)}
