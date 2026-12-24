import {compileParts,partsBounds,partBoxes} from './parts-100.mjs';
import {normalObject} from './objects-100.mjs';
// RC46 “Make a part and try it”: four simple wall parts that can be loaded and repaired. Pure logic, no DOM. Rules, not AI.
// Every part hangs on a wall whose face is the plane y = 0 and reaches out towards -Y; z is up. Sizes in mm.
//  readBrief(text) → {type, values, kg, read, limited} or null   ·  buildTry(type, values) → {parts, spec, held, load, reach, bounds}
//  zoneOf(type, values, point) → where the highest stress is   ·  judge(result, reach) → 'breaks' | 'risky' | 'bends' | 'holds'
//  formula(type, values, kg) → bending stress of the plain arm from the textbook, only when there is no rib
// The first version of a part is a usual thin one. It is NOT designed for the weight in the text: finding that out is the exercise.
const HOLE=5;
const box=(n,d,at,o)=>({n,s:'box',d,at,...o}),bore=(z,p,x=0)=>({n:'Screw hole',s:'cyl',d:[HOLE,3*p],ax:'y',at:[x,-p/2,z-HOLE/2],op:'cut'});
/** Triangular rib under the arm: `r` along the arm and down the plate, starting inside both. */
const rib=(r,p,z,w,x=0)=>({n:'Rib',s:'prism',ax:'x',h:w,pts:[[-p+1,z],[-(p+r),z],[-(p+r),z-1.5],[-p-1.5,z-r],[-p+1,z-r]],at:[x,0,0],op:'join'});
const K=(key,min,max,step,def)=>({key,min,max,step,def});
/** arm: 'round' or 'flat' (which size law holds) · thick: the knob that carries the bending · width: the knob across it
 *  make() also gives p, the thickness of the wall plate, and fine, the thinnest wall of the part: a voxel must not be larger. */
export const TRY={
 hook:{arm:'round',thick:'d',kg:5,knobs:[K('d',6,20,1,7),K('L',30,90,5,50),K('r',0,30,5,0)],
  make({d,L,r}){const p=5,z=50,e=-(p+L-d/2),w=Math.min(5,d*.8);return {p,fine:w,parts:[box('Plate',[36,p,90],[0,-p/2,0]),{n:'Arm',s:'cyl',d:[d,L-d/2+p/2],ax:'y',at:[0,(e-p/2)/2,z-d/2],op:'join'},{n:'Elbow',s:'sphere',d:[d],at:[0,e,z-d/2],op:'join'},{n:'Tip',s:'cyl',d:[d,14],at:[0,e,z],op:'join'},{n:'Tip end',s:'sphere',d:[d],at:[0,e,z+14-d/2],op:'join'},...(r?[rib(r,p,z-d/4,w)]:[]),bore(78,p),bore(10,p)],
   load:[[-d/2,e+d/2,z],[d/2,e+d/2+8,z+d/2]],reach:L,a:L-d-4,low:z-d/2}}},
 shelf:{arm:'flat',thick:'t',width:'W',kg:20,knobs:[K('t',4,20,1,5),K('D',100,300,10,200),K('W',200,800,20,400),K('r',0,100,10,0)],
  make({t,D,W,r}){const p=Math.max(5,t),H=Math.max(70,r+20),x=W/2-20;return {p,fine:t,parts:[box('Back plate',[W,p,H+t],[0,-p/2,0]),box('Board',[W,D+p-1,t],[0,-(D+p+1)/2,H],{op:'join'}),...(r?[-x,...(W>450?[0]:[]),x].map(q=>rib(r,p,H+.5,p,q)):[]),bore(H/2,p,-W/4),bore(H/2,p,W/4)],
   load:[[-W/2,-(p+D),H+t],[W/2,-p-2,H+t]],reach:D,a:D/2,low:H}}},
 bracket:{arm:'flat',thick:'t',width:'b',kg:15,knobs:[K('t',4,20,1,6),K('L',80,220,10,150),K('b',20,60,5,30),K('r',0,60,5,0)],
  make({t,L,b,r}){const p=Math.max(5,t),z=80;return {p,fine:t,parts:[box('Plate',[b,p,110],[0,-p/2,0]),box('Arm',[b,L+p-1,t],[0,-(L+p+1)/2,z],{op:'join'}),...(r?[rib(r,p,z+.5,p)]:[]),bore(80+t+(30-t)/2,p),bore(10,p)],
   load:[[-b/2,-(p+L),z+t],[b/2,-(p+L-20),z+t]],reach:L,a:L-10,low:z}}},
 pot:{arm:'flat',thick:'t',width:'b',kg:3,knobs:[K('t',4,20,1,6),K('T',80,180,10,120),K('b',12,40,2,20),K('r',0,50,5,0)],
  make({t,b,T,r}){const p=Math.max(5,t),z=80,c=-(p+15+T/2),w=Math.min(b,p);return {p,fine:Math.min(t,w),parts:[box('Plate',[50,p,115],[0,-p/2,0]),box('Arm',[b,15+T*.75+p-1,t],[0,-(1+(15+T*.75+p-1)/2),z-t],{op:'join'}),{n:'Tray',s:'cyl',d:[T,18],at:[0,c,z-1],op:'join'},{n:'Hollow',s:'cyl',d:[T-6,20],at:[0,c,z+4],op:'cut'},...(r?[rib(r,p,z-t+.5,w)]:[]),bore(104,p),bore(10,p)],
   load:[[-T*.33,c-T*.33,z+4],[T*.33,c+T*.33,z+4]],reach:15+T,a:15+T/2,low:z-t}}}};
/** Voxel size: a whole part of the arm thickness, as fine as about `budget` voxels allow, never coarser than the thinnest wall. cm3 = volume of the part. */
export function cellOf(type,values,cm3,budget=9000){const v=tidy(type,values),h=v[TRY[type].thick],{fine}=TRY[type].make(v),most=TRY[type].arm==='round'?7:4;let c=0;for(let n=1;n<=most;n++){const q=h/n;if(q>fine+1e-9)continue;if(c&&cm3*1000/q**3>budget)break;c=q}return c||fine}
export const TRY_TYPES=Object.keys(TRY);
export const defaults=type=>Object.fromEntries(TRY[type].knobs.map(k=>[k.key,k.def]));
/** Values snapped to the knobs' range and step. */
export function tidy(type,values){return Object.fromEntries(TRY[type].knobs.map(k=>{const v=Number(values?.[k.key]);return [k.key,Number.isFinite(v)?Math.min(k.max,Math.max(k.min,k.min+Math.round((v-k.min)/k.step)*k.step)):k.def]}))}
export function buildTry(type,values){const v=tidy(type,values),m=TRY[type].make(v),b=partsBounds(m.parts);return {...m,values:v,spec:compileParts(m.parts),bounds:b,held:[[b.min[0],0,b.min[2]],[b.max[0],0,b.max[2]]],align:[null,0,m.low]}}

const NAMES=[['pot',/ghiveci|floare|flori|planta|plante|flower|plant|\bpot\b/],['hook',/carlig|cuier|agat|hook|hanger|\bpeg\b/],['bracket',/consol|suport (?:de |pentru |la )?(?:un |o )?(?:raft|polita|perete)|bracket|coltar|brat|\barm\b|cantilever/],['shelf',/raft|polita|etajer|shelf|shelv/],['bracket',/suport|support|holder|stand/]];
const LABELS={hook:{L:'lungime|lung|brat|length|long|arm',d:'grosime|gros|diametru|thickness|thick|diameter'},shelf:{W:'latime|lat|lungime|lung|width|wide|length|long',D:'adancime|adanc|depth|deep',t:'grosime|gros|thickness|thick'},bracket:{L:'lungime|lung|brat|length|long|arm',b:'latime|lat|width|wide',t:'grosime|gros|thickness|thick'},pot:{T:'diametru|diameter',t:'grosime|gros|thickness|thick',b:'latime|lat|width|wide'}};
/** `read`: the values taken from the text; `limited`: those outside the range of the exercise, which were moved to its edge. null = none of the four parts. */
export function readBrief(text){
 const t=normalObject(text),type=NAMES.find(([,r])=>r.test(t))?.[0];if(!type)return null;
 const w=t.match(/(\d+(?:\.\d+)?)\s*(kg|kilogram\w*|kile|kilos?|n|newton\w*|g|grame|grams?)(?![a-z])/),raw=w?+w[1]*(/^n/.test(w[2])?1/9.81:/^g/.test(w[2])?.001:1):null,kg=raw===null?TRY[type].kg:Math.min(200,Math.max(.1,Math.round(raw*100)/100));
 const wish={},rest=w?t.replace(w[0],' '):t,put=(k,v)=>{if(!(k in wish)&&v>0)wish[k]=v};
 const pair=rest.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/);if(pair&&type==='shelf'){put('W',+pair[1]);put('D',+pair[2])}
 // Words and numbers in the order written. If a size word comes first (“grosime 10 lungime 180”) each word takes the number after it,
 // otherwise (“40 cm wide 25 cm deep”) the one before it; a word left without a number takes a free one on its other side.
 const all=Object.entries(LABELS[type]),list=[...(pair?rest.replace(pair[0],' '):rest).matchAll(new RegExp('(?<![a-z\\d.])(?:(\\d+(?:\\.\\d+)?)|('+all.map(([,l])=>l).join('|')+')[a-z]*)','g'))].map(m=>m[1]?{v:+m[1]}:{k:all.find(([,l])=>l.split('|').includes(m[2]))[0]});
 const first=list[0]?.k?1:-1;for(const side of [first,-first])list.forEach((x,i)=>{const y=list[i+side];if(x.k&&!(x.k in wish)&&y?.v&&!y.used){y.used=true;put(x.k,y.v)}});
 // one number without a word is the size people name first
 if(!Object.keys(wish).length){const m=rest.match(/(?<![\dx.])(\d+(?:\.\d+)?)\s*mm\b/);if(m)put({hook:'L',shelf:'W',bracket:'L',pot:'T'}[type],+m[1])}
 const values=tidy(type,wish),read=Object.keys(wish),limited=read.filter(k=>{const q=TRY[type].knobs.find(q=>q.key===k);return wish[k]<q.min||wish[k]>q.max});
 return {type,values,kg,kgRead:raw!==null,read,limited}}

/** A part drawn by an AI: held by its rear surface, the weight at its front end. Nothing about it is assumed to be right. */
export function tryPlan(parts,spec){const b=partsBounds(parts),deep=b.size[1];return {parts,spec,bounds:b,held:[[b.min[0],b.max[1],b.min[2]],[b.max[0],b.max[1],b.max[2]]],load:[[b.min[0],b.min[1],b.min[2]],[b.max[0],b.min[1]+Math.max(6,deep*.12),b.max[2]]],reach:deep}}
export const aiWish=(brief,kg,material)=>String(brief).trim()+'. The part is fixed to a wall: its back is flat and lies in the plane y = 0, and it reaches out from the wall towards -Y. A weight of '+kg+' kg hangs at its front end. Material: '+material+'.';
/** Name of the drawn part closest to a point, for a part without knobs. */
export function partAt(parts,p){let best=null,bd=Infinity;for(const q of parts){if(q.op==='cut')continue;for(const [a,b] of partBoxes(q)){const d=Math.hypot(...p.map((v,k)=>Math.max(a[k]-v,0,v-b[k]))),size=b.reduce((n,v,k)=>n*(v-a[k]),1);if(d<bd-1e-6||d<bd+1e-6&&size<best.size){bd=d;best={n:q.n,size}}}}return best?.n??null}

/** 'root' = the arm at the plate, 'ribEnd' = the arm where the rib stops, 'rib', 'plate', 'arm' */
export function zoneOf(type,values,p){
 const v=tidy(type,values),{low,p:plate}=TRY[type].make(v),out=-p[1]-plate,thick=v[TRY[type].thick];
 if(out<-.6)return p[2]>low-2-v.r*.3?'root':'plate';
 if(v.r&&p[2]<low-1)return out>v.r*.8?'ribEnd':'rib';
 if(v.r)return Math.abs(out-v.r)<=Math.max(6,thick)?'ribEnd':out<v.r?'root':'arm';
 return out<=Math.max(5,thick)?'root':'arm'}
/** Breaks: over the yield limit. Risky: less than twice the needed strength. Bends: sags more than 1/50 of its reach. The limits are ours, usual rules of thumb. */
export const SAG=50,SAFE=2;
export const judge=(r,reach)=>r.safetyFactor<1?'breaks':r.safetyFactor<SAFE?'risky':r.maxDisplacement>reach/SAG?'bends':'holds';
export function formula(type,values,kg){const v=tidy(type,values);if(v.r)return null;const {a}=TRY[type].make(v),F=kg*9.81,q=TRY[type],h=v[q.thick],W=q.arm==='round'?Math.PI*h**3/32:v[q.width]*h*h/6;return {F,a,M:F*a,W,stress:F*a/W,round:q.arm==='round',h,b:v[q.width]??null}}
/** Volume of a closed mesh in cm³, for the mass. */
export function volume(v,t){let s=0;for(let i=0;i<t.length;i+=3){const [a,b,c]=[t[i]*3,t[i+1]*3,t[i+2]*3];s+=v[a]*(v[b+1]*v[c+2]-v[b+2]*v[c+1])-v[a+1]*(v[b]*v[c+2]-v[b+2]*v[c])+v[a+2]*(v[b]*v[c+1]-v[b+1]*v[c])}return Math.abs(s)/6000}
