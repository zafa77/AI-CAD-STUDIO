// RC6: line-weight semantic candidate, local CPU only.
// Visible-outline strokes are often wider than dimension/extension lines.
// Morphological opening separates candidates without modifying the original.
import {area,bounds2,inside,traceDrawing,inspectInk,sourceCheck,attachContourEvidence} from './drawing-geometry-100.mjs';
function disk(radius){const a=[];for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++)if(x*x+y*y<=radius*radius)a.push([x,y]);return a}
export function lineWeightLayer(gray,w,h,threshold=120,radius=1){
 if(![w,h,radius].every(Number.isInteger)||w<32||h<32||gray.length!==w*h||w*h>16000000||radius<1||radius>3)throw Error('Invalid line-weight input');
 const mask=Uint8Array.from(gray,v=>v<threshold?1:0),core=new Uint8Array(mask.length),opened=new Uint8Array(mask.length),offsets=disk(radius);
 let ink=0,retained=0;for(const v of mask)ink+=v;
 for(let y=radius;y<h-radius;y++)for(let x=radius;x<w-radius;x++){
  if(!mask[y*w+x])continue;let ok=true;for(const [dx,dy] of offsets)if(!mask[(y+dy)*w+x+dx]){ok=false;break}
  if(ok)core[y*w+x]=1;
 }
 for(let y=radius;y<h-radius;y++)for(let x=radius;x<w-radius;x++)if(core[y*w+x])for(const [dx,dy] of offsets)opened[(y+dy)*w+x+dx]=1;
 // A radius-1 disk is a plus: two crossing 1 px annotation lines contain it and survive the opening
 // as isolated specks (e.g. axis crossings at hole centres). Drop small isolated 8-connected residues;
 // residues touching a genuine thick stroke belong to that stroke's component and are kept.
 const minArea=3*(2*radius+1)**2,stack=new Int32Array(mask.length),seen=new Uint8Array(mask.length);let specks=0;
 for(let s=0;s<opened.length;s++){if(!opened[s]||seen[s])continue;let top=0,n=0;const members=[];stack[top++]=s;seen[s]=1;
  while(top){const i=stack[--top],x=i%w,y=(i-x)/w;n++;if(members.length<minArea)members.push(i);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy,j=Y*w+X;if(X>=0&&Y>=0&&X<w&&Y<h&&opened[j]&&!seen[j]){seen[j]=1;stack[top++]=j}}}
  if(n<minArea){for(const i of members)opened[i]=0;specks++}}
 for(const v of opened)retained+=v;
 return {gray:Uint8Array.from(opened,v=>v?0:255),retained:retained/(ink||1),removed:ink-retained,radius,specks};
}
const intersection=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
function extentIoU(a,b){const i=intersection(a,b);return i/(a.w*a.h+b.w*b.h-i||1)}
const analytic=q=>q.holes.filter(h=>h.circle||h.slot);
function match(a,b){
 const A=bounds2(a.points),B=bounds2(b.points),i=intersection(A,B);
 return i/(A.w*A.h+B.w*B.h-i||1)>.55;
}
export function materialIoU(a,b,grid=64){
 const A=bounds2(a.outer),B=bounds2(b.outer),x=Math.min(A.x,B.x),y=Math.min(A.y,B.y),w=Math.max(A.x+A.w,B.x+B.w)-x,h=Math.max(A.y+A.h,B.y+B.h)-y;
 let both=0,either=0;
 const contains=(q,p)=>inside(q.outer,p)&&!q.holes.some(k=>inside(k.points,p));
 for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){const p=[x+w*(i+.5)/grid,y+h*(j+.5)/grid],u=contains(a,p),v=contains(b,p);if(u||v)either++;if(u&&v)both++}
 return both/(either||1);
}
export function chooseSemanticCandidate(raw,candidate,layer){
 const ratio=area(candidate.outer)/area(raw.outer),extent=extentIoU(raw.box,candidate.box);
 if(extent<.85||ratio<.87||ratio>1.13)return {accept:false,reason:'different outer extent'};
 if(!analytic(raw).every(h=>analytic(candidate).some(k=>match(h,k))))return {accept:false,reason:'recognized opening lost'};
 const agree=materialIoU(raw,candidate,48);
 if(agree<.90)return {accept:false,reason:'material interpretation differs',agree};
 const newAnalytic=analytic(candidate).filter(h=>!analytic(raw).some(k=>match(h,k))).length;
 const lostUnknown=raw.holes.filter(h=>!h.circle&&!h.slot&&!candidate.holes.some(k=>match(h,k))).length;
 const complexity=q=>q.outer.length+q.holes.reduce((n,h)=>n+(h.circle||h.slot?0:h.points.length),0);
 const reduced=complexity(candidate)<complexity(raw)*.88;
 // Strong layer separation + preserved analytic openings + geometric agreement.
 // A disappeared arbitrary opening remains review-only unless all holes match.
 const accept=layer.removed>=20&&layer.retained>=.40&&layer.retained<=.92&&lostUnknown===0&&(newAnalytic>0||reduced);
 return {accept,reason:accept?'consistent lower-complexity stroke layer':'ambiguous or no measured gain',agree,newAnalytic,lostUnknown};
}
export function semanticScan(raw,gray,w,h,threshold=120,gap=2){
 if(raw.strategy==='filled-silhouette'||w*h>1000000||Math.min(w,h)<64)return raw;
 const variants=[],diagnostics=[];
 for(const radius of [1,2]){
  const layer=lineWeightLayer(gray,w,h,threshold,radius);
  if(layer.retained<.40||layer.retained>.92||layer.removed<20)continue;
  try{
   const q=traceDrawing(layer.gray,w,h,120,gap,false,true);
   const check=sourceCheck(q,inspectInk(gray,w,h,threshold));
   if(check.status==='rejected')continue;
   q.sourceCheck=check;q.threshold=threshold;q.strategy='line-weight';q.inverted=raw.inverted;q.alternatives=[];
   const decision=chooseSemanticCandidate(raw,q,layer);q.semanticLayer={radius,retained:layer.retained,removed:layer.removed,...decision};
   q.warnings=[...q.warnings,'Stroke-weight interpretation: thin annotations suppressed; verify every opening. Original trace remains available.'];
   attachContourEvidence(q,gray,w,h);
   diagnostics.push(q.semanticLayer);variants.push(q);
  }catch{}
 }
 if(!variants.length)return raw;
 const best=variants.find(q=>q.semanticLayer.accept&&q.contourEvidence?.outer.coverage>=.90);
 if(best){const {alternatives,...original}=raw;return {...best,alternatives:[original,...variants.filter(q=>q!==best),...(alternatives||[])].slice(0,6),semanticDiagnostics:diagnostics};}
 return {...raw,alternatives:[...variants,...(raw.alternatives||[])].slice(0,6),semanticDiagnostics:diagnostics};
}
