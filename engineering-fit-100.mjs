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
// RC9 runs test: a model that is systematically wrong (e.g. one flat arc replacing a side and
// both of its fillets) leaves a run of consecutive same-sign residuals above ~t, while pixel
// noise alternates. Reject such candidates even when max/RMS bounds pass.
function structured(signed,t){const need=Math.max(3,Math.ceil(signed.length*.05));let run=0,side=0;
 for(const e of signed){const sd=Math.abs(e)>.6*t?Math.sign(e):0;if(sd&&sd===side)run++;else{run=sd?1:0;side=sd}if(run>=need)return true}return false}
function residual(err,t,signed=null){
 if(signed&&structured(signed,t))return null;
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
 const r=residual(p.map(q=>segmentDist(q,a,b)),t,p.map(q=>(q[0]-a[0])*u[1]-(q[1]-a[1])*u[0]));return r?{kind:'line',end:b,...r}:null;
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
  const fit=residual(p.map(q=>Math.abs(dist(q,c)-r)),t,p.map(q=>dist(q,c)-r));if(!fit)continue;
  const seg={kind:'arc',center:c,radius:r,startAngle:angles[0],sweep,mid:[c[0]+r*Math.cos(angles[0]+sweep/2),c[1]+r*Math.sin(angles[0]+sweep/2)],end:b,...fit};
  if(!best||fit.rms<best.rms)best=seg;
 }return best;
}

// RC9: tangent continuity. Arcs were fitted between polygon vertices independently of their
// neighbours, so a fillet met its lines with a 5-20 degree kink (visible faceting/steps). Where a
// junction is already nearly tangent (< TANGENT_MAX) the arc is rebuilt with the classic CAD
// fillet construction: centre on both offset lines (line-arc-line) or tangent to one line through
// the fixed far end (line-arc). Every change must keep the loop simple and the bidirectional
// deviation from the source within the RC5 bound; otherwise it is discarded.
export const TANGENT_MAX=.35;
const unit=(a,b)=>{const L=dist(a,b);return [(b[0]-a[0])/L,(b[1]-a[1])/L]};
const sub2=(a,b)=>[a[0]-b[0],a[1]-b[1]],dot2=(a,b)=>a[0]*b[0]+a[1]*b[1];
const leftOf=(u,sign)=>sign>0?[-u[1],u[0]]:[u[1],-u[0]];
function arcFrom(s,start,end,c,r,sign){const a0=Math.atan2(start[1]-c[1],start[0]-c[0]),a1=Math.atan2(end[1]-c[1],end[0]-c[0]);let sw=a1-a0;
 if(sign>0){while(sw<=1e-9)sw+=2*Math.PI}else{while(sw>=-1e-9)sw-=2*Math.PI}
 return {...s,center:c,radius:r,startAngle:a0,sweep:sw,mid:[c[0]+r*Math.cos(a0+sw/2),c[1]+r*Math.sin(a0+sw/2)],end,tangent:true}}
function headings(path,i){const segs=path.segments,n=segs.length,start=i?segs[i-1].end:path.start,s=segs[i];
 if(s.kind==='line'){const u=Math.atan2(s.end[1]-start[1],s.end[0]-start[0]);return [u,u]}
 return [s.startAngle+Math.sign(s.sweep)*Math.PI/2,s.startAngle+s.sweep+Math.sign(s.sweep)*Math.PI/2]}
export function junctionKinks(path){const segs=path.segments||[],n=segs.length,out=[];
 for(let i=0;i<n;i++){const j=(i+1)%n;if(segs[i].kind==='line'&&segs[j].kind==='line')continue;const d=headings(path,j)[0]-headings(path,i)[1];out.push(Math.abs(Math.atan2(Math.sin(d),Math.cos(d))))}
 return out}
function lineLineFillet(A,J1,J2,B,r,sign){const u1=unit(A,J1),u2=unit(J2,B),n1=leftOf(u1,sign),n2=leftOf(u2,sign),P=[A[0]+r*n1[0],A[1]+r*n1[1]],Q=[J2[0]+r*n2[0],J2[1]+r*n2[1]];
 const den=u1[0]*u2[1]-u1[1]*u2[0];if(Math.abs(den)<1e-6)return null;const d=sub2(Q,P),k=(d[0]*u2[1]-d[1]*u2[0])/den,c=[P[0]+k*u1[0],P[1]+k*u1[1]];
 const T1=[c[0]-r*n1[0],c[1]-r*n1[1]],T2=[c[0]-r*n2[0],c[1]-r*n2[1]];
 if(dot2(sub2(T1,A),u1)<1e-6||dot2(sub2(B,T2),u2)<1e-6)return null;return {c,T1,T2}}
function lineArcTangent(A,J,far,c0,sign,lineFirst){const u=lineFirst?unit(A,J):unit(J,A),n=leftOf(u,sign),T=[A[0]+dot2(sub2(c0,A),u)*u[0],A[1]+dot2(sub2(c0,A),u)*u[1]],d=sub2(T,far),den=2*dot2(n,d);
 if(Math.abs(den)<1e-9)return null;const r=-dot2(d,d)/den;if(!(r>0))return null;return {c:[T[0]+r*n[0],T[1]+r*n[1]],r,T}}
export function tangentize(path,points,t){
 if(!path?.segments||path.segments.length<3)return path;
 const check=q=>{const pts=sampleCurve(q);if(!simple(pts)||Math.abs(area(points)-area(pts))>area(points)*.035)return Infinity;return Math.max(...points.map(v=>boundaryDist(v,pts)),...pts.map(v=>boundaryDist(v,points)))};
 let cur={...path,segments:path.segments.map(s=>({...s}))},base=check(cur),fixed=0;const limit=Math.max(2.8*t,base);
 if(!Number.isFinite(base))return path;
 const n=cur.segments.length,startOf=(q,i)=>i?q.segments[i-1].end:q.start,setStart=(q,i,pt)=>{if(i){q.segments[i-1]={...q.segments[i-1],end:pt}}else{q.start=pt;q.segments[n-1]={...q.segments[n-1],end:pt}}};
 for(let i=0;i<n;i++){const s=cur.segments[i];if(s.kind!=='arc')continue;
  const pi=(i+n-1)%n,ni=(i+1)%n,prev=cur.segments[pi],next=cur.segments[ni];
  const hd=(a,b)=>{const d=headings(cur,b)[0]-headings(cur,a)[1];return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))};
  const inK=hd(pi,i),outK=hd(i,ni),sign=Math.sign(s.sweep),J1=startOf(cur,i),J2=s.end;
  const tryCand=build=>{let best=null;for(const f of [1,.9,1.1,.8,1.2]){const q=build(f);if(!q)continue;const e=check(q);if(e<=limit&&(!best||e<best.e))best={q,e}}return best};
  let cand=null;
  if(prev.kind==='line'&&next.kind==='line'&&inK<TANGENT_MAX&&outK<TANGENT_MAX&&(inK>.004||outK>.004)){
   const A=startOf(cur,pi),B=next.end;
   cand=tryCand(f=>{const r=s.radius*f,F=lineLineFillet(A,J1,J2,B,r,sign);if(!F)return null;const q={...cur,segments:cur.segments.slice()};setStart(q,i,F.T1);q.segments[i]=arcFrom(s,F.T1,F.T2,F.c,r,sign);if(Math.abs(q.segments[i].sweep-s.sweep)>.6)return null;return q});
  }else if(prev.kind==='line'&&inK<TANGENT_MAX&&inK>.004){
   const A=startOf(cur,pi);cand=tryCand(f=>{if(f!==1)return null;const L=lineArcTangent(A,J1,J2,s.center,sign,true);if(!L)return null;const q={...cur,segments:cur.segments.slice()};setStart(q,i,L.T);q.segments[i]=arcFrom(s,L.T,J2,L.c,L.r,sign);if(Math.abs(q.segments[i].sweep-s.sweep)>.6||L.r>s.radius*3)return null;return q});
  }else if(next.kind==='line'&&outK<TANGENT_MAX&&outK>.004){
   const B=next.end;cand=tryCand(f=>{if(f!==1)return null;const L=lineArcTangent(B,J2,J1,s.center,sign,false);if(!L)return null;const q={...cur,segments:cur.segments.slice()};q.segments[i]=arcFrom(s,J1,L.T,L.c,L.r,sign);if(Math.abs(q.segments[i].sweep-s.sweep)>.6||L.r>s.radius*3)return null;return q});
  }
  if(cand){cur=cand.q;fixed++}}
 if(!fixed)return path;
 const max=check(cur);return {...cur,tangentFixes:fixed,maxDeviation:Math.max(max,path.maxDeviation||0)};
}
function fitEngineeringProfile0(points,tol=1){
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

export function fitEngineeringProfile(points,tol=1){
 const r=fitEngineeringProfile0(points,tol);if(r.kind!=='general'||!r.segments||!Number.isFinite(tol)||tol<=0)return r;
 const B=bounds(points),t=r.tolerance||Math.min(tol*1.65,Math.max(B[2]-B[0],B[3]-B[1])*.025);return tangentize(r,points,t);
}
