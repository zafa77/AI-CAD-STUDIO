// RC5: bounded robust line/arc segmentation for raster engineering sketches.
import {fitProfile} from './profile-primitives-0912.mjs';
import {arcFeatures} from './curve-features-0910.mjs';
import {sampleCurve} from './curve-fit-0912.mjs';

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;
const segmentDist=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return dist(p,[a[0]+t*dx,a[1]+t*dy])};
const boundaryDist=(p,loop)=>Math.min(...loop.map((a,i)=>segmentDist(p,a,loop[(i+1)%loop.length])));
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const bounds=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
function simple(p){
 const o=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if(dist(a,b)<1e-8)return false;for(let j=i+2;j<p.length;j++){if(i===0&&j===p.length-1)continue;const c=p[j],d=p[(j+1)%p.length];if(o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0||segmentDist(a,c,d)<1e-8||segmentDist(c,a,b)<1e-8||segmentDist(b,c,d)<1e-8||segmentDist(d,a,b)<1e-8)return false}}
 return area(p)>1e-8;
}
function residual(err,t){
 const max=Math.max(...err),rms=Math.sqrt(err.reduce((a,b)=>a+b*b,0)/err.length);
 // Bounded error. Only isolated outliers may exceed the normal fitting tolerance.
 if(max>2.6*t||rms>1.15*t||err.filter(e=>e>1.15*t).length>Math.floor(err.length*.25))return null;
 return {max,rms};
}
function lineCandidate(p,t){
 const a=p[0],b=p.at(-1),L=dist(a,b);if(L<1e-8)return null;
 if(p.length===2)return {kind:'line',end:b,rms:0};
 if(L<4*t)return null;
 const u=[(b[0]-a[0])/L,(b[1]-a[1])/L];let last=0;
 for(const q of p){const s=(q[0]-a[0])*u[0]+(q[1]-a[1])*u[1];if(s<last-2*t||s< -t||s>L+t)return null;last=Math.max(last,s)}
 const r=residual(p.map(q=>segmentDist(q,a,b)),t);return r?{kind:'line',end:b,...r}:null;
}
function arcCandidate(p,t){
 if(p.length<4)return null;
 const a=p[0],b=p.at(-1),L=dist(a,b);if(L<4*t)return null;
 const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],n=[-(b[1]-a[1])/L,(b[0]-a[0])/L],centers=[];
 const ls=arcFeatures(p,t);if(ls)centers.push(ls.center);
 // Three-point hypotheses anchored at the endpoints. Choose a consensus center,
 // rather than allowing every raster spur to dominate a least-squares radius.
 for(const fraction of [.2,.33,.5,.67,.8]){
  const q=p[Math.max(1,Math.min(p.length-2,Math.round((p.length-1)*fraction)))],u=q[0]-mid[0],v=q[1]-mid[1],den=2*(u*n[0]+v*n[1]);
  if(Math.abs(den)>1e-8){const k=(u*u+v*v-L*L/4)/den;centers.push([mid[0]+k*n[0],mid[1]+k*n[1]])}
 }
 let best=null;for(const c of centers){
  const r=dist(a,c);if(!Number.isFinite(r)||r<2*t||r>25*L)continue;
  const angles=p.map(q=>Math.atan2(q[1]-c[1],q[0]-c[0])),ds=angles.slice(1).map((v,i)=>turn(angles[i],v)),sweep=ds.reduce((s,v)=>s+v,0),sign=Math.sign(sweep);
  if(!sign||Math.abs(sweep)<.19||Math.abs(sweep)>Math.PI+.35||ds.some(v=>Math.abs(v)>1.05||sign*v< -Math.min(.18,2*t/r)))continue;
  if(r*(1-Math.cos(Math.abs(sweep)/2))<1.6*t)continue;
  const fit=residual(p.map(q=>Math.abs(dist(q,c)-r)),t);if(!fit)continue;
  const seg={kind:'arc',center:c,radius:r,startAngle:angles[0],sweep,mid:[c[0]+r*Math.cos(angles[0]+sweep/2),c[1]+r*Math.sin(angles[0]+sweep/2)],end:b,...fit};
  if(!best||fit.rms<best.rms)best=seg;
 }return best;
}
export function fitEngineeringProfile(points,tol=1){
 const original=fitProfile(points,tol);
 if(original.kind!=='general'||points.length<5||!Number.isFinite(tol)||tol<=0)return original;
 const p=points.map(q=>[...q]),n=p.length,B=bounds(p),span=Math.max(B[2]-B[0],B[3]-B[1]);
 // Never let regularization tolerance grow disproportionately on a small feature.
 const t=Math.min(tol*1.65,span*.025);
 if(t<=0)return original;
 let seam=0,longest=0;for(let i=0;i<n;i++){const d=dist(p[i],p[(i+1)%n]);if(d>longest){longest=d;seam=(i+1)%n}}
 const q=[...p.slice(seam),...p.slice(0,seam),p[seam]],best=Array(n+1).fill(Infinity),prev=Array(n+1);best[0]=0;
 for(let j=1;j<=n;j++)for(let i=0;i<j;i++){
  if(!Number.isFinite(best[i])||dist(q[i],q[j])<1e-8)continue;
  const v=q.slice(i,j+1),line=lineCandidate(v,t),arc=line?null:arcCandidate(v,t),s=line||arc;
  if(!s)continue;const cost=best[i]+1+(s.kind==='arc'?.08:0)+.12*s.rms/t;
  if(cost<best[j]){best[j]=cost;prev[j]={i,s}}
 }
 if(!prev[n])return original;
 const segments=[];for(let j=n;j>0;){const v=prev[j];if(!v)return original;segments.unshift(v.s);j=v.i}
 const result={start:q[0],segments,arcs:segments.filter(s=>s.kind==='arc').length,lines:segments.filter(s=>s.kind==='line').length,kind:'general',regularized:true};
 if(segments.length>=original.segments.length)return original;
 const reconstructed=sampleCurve(result),A=area(p),D=bounds(reconstructed);
 if(!simple(reconstructed)||Math.abs(A-area(reconstructed))>A*.035||D.some((x,i)=>Math.abs(x-B[i])>2*t))return original;
 // Bidirectional geometric error bound: no shortcut across a substantial notch.
 const max=Math.max(...p.map(v=>boundaryDist(v,reconstructed)),...reconstructed.map(v=>boundaryDist(v,p)));
 if(max>2.8*t)return original;
 return {...result,maxDeviation:max,tolerance:t,originalSegments:original.segments.length};
}
