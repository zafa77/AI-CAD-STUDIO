import {arcFeatures,acceptsArc} from './curve-features-0910.mjs';
import {curvePolicy} from './curve-policy-0910.mjs';
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const signedArea=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2;
function lineOkay(p,tol){const a=p[0],b=p.at(-1),len=dist(a,b);if(len<1e-9)return false;const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;let last=-tol;for(const q of p){const x=q[0]-a[0],y=q[1]-a[1],t=x*dx+y*dy;if(Math.abs(x*dy-y*dx)>tol||t<last-tol||t< -tol||t>len+tol)return false;last=t}return true}
export function fitFullCircle(p,tol=1){
 if(p.length<12)return null;let x=0,y=0;for(const q of p){x+=q[0];y+=q[1]}x/=p.length;y/=p.length;
 let xx=0,yy=0,xy=0,xz=0,yz=0;for(const q of p){const a=q[0]-x,b=q[1]-y,z=a*a+b*b;xx+=a*a;yy+=b*b;xy+=a*b;xz+=a*z;yz+=b*z}
 const det=xx*yy-xy*xy;if(det<=1e-10)return null;const cx=x+(xz*yy-yz*xy)/(2*det),cy=y+(yz*xx-xz*xy)/(2*det),r=p.reduce((s,q)=>s+dist(q,[cx,cy]),0)/p.length;if(r<3*tol)return null;
 const e=p.map(q=>dist(q,[cx,cy])-r),rms=Math.sqrt(e.reduce((s,v)=>s+v*v,0)/p.length),max=Math.max(...e.map(Math.abs)),maxChord=Math.max(...p.map((q,i)=>dist(q,p[(i+1)%p.length])));
 return rms<=Math.max(.8*tol,r*.025)&&max<=Math.max(1.7*tol,r*.06)&&maxChord<r*.8&&Math.abs(Math.abs(signedArea(p))-Math.PI*r*r)/(Math.PI*r*r)<.12?{cx,cy,r,rms}:null;
}
export function sampleCurve(path){let p=[path.start];for(const s of path.segments){if(s.kind==='arc'){const count=Math.max(4,Math.ceil(Math.abs(s.sweep)/.13));for(let j=1;j<count;j++){const a=s.startAngle+s.sweep*j/count;p.push([s.center[0]+s.radius*Math.cos(a),s.center[1]+s.radius*Math.sin(a)])}}p.push(s.end)}return p.slice(0,-1)}
function intersects(p){const o=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];for(let j=i+2;j<p.length;j++){if(i===0&&j===p.length-1)continue;const c=p[j],d=p[(j+1)%p.length];if(o(a,b,c)*o(a,b,d)<-1e-10&&o(c,d,a)*o(c,d,b)<-1e-10)return true}}return false}
export function chamferEdges(points,tol=1){
 const n=points.length,out=[];const angle=(a,b)=>Math.abs(Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1]));const edge=i=>{const a=points[(i+n)%n],b=points[(i+1+n)%n];return [b[0]-a[0],b[1]-a[1]]};
 for(let i=0;i<n;i++){const a=edge(i-1),b=edge(i),c=edge(i+1),len=v=>Math.hypot(...v);if(len(b)<tol*4||len(a)<tol*5||len(c)<tol*5)continue;const u=angle(a,b),v=angle(b,c),w=angle(a,c);const turn1=a[0]*b[1]-a[1]*b[0],turn2=b[0]*c[1]-b[1]*c[0];if(turn1*turn2>0&&u>.32&&u<1.25&&v>.32&&v<1.25&&Math.abs(w-Math.PI/2)<.22)out.push(i)}
 return out;
}
export function fitCurvePath(points,tolerance=1){
 const p=points.map(q=>[...q]),n=p.length;const raw={start:p[0],segments:p.map((_,i)=>({kind:'line',end:p[(i+1)%n]})),arcs:0,lines:n,tolerance};
 if(n<4||!Number.isFinite(tolerance)||tolerance<=0)return raw;
 // Start just after the longest chord (often a straight segment).
 let seam=0,longest=0;for(let i=0;i<n;i++){const d=dist(p[i],p[(i+1)%n]);if(d>longest){longest=d;seam=(i+1)%n}}
 const q=[...p.slice(seam),...p.slice(0,seam),p[seam]],best=Array(n+1).fill(Infinity),prev=Array(n+1),bevels=new Set(chamferEdges(q.slice(0,-1),tolerance));best[0]=0;
 for(let j=1;j<=n;j++)for(let i=0;i<j;i++){const v=q.slice(i,j+1);if(dist(v[0],v.at(-1))<1e-8)continue;
 const protectedEdge=Array.from(bevels).some(k=>k>=i&&k<j);if(protectedEdge&&j-i>1)continue;const line=lineOkay(v,tolerance*.70),a=line||protectedEdge?null:arcFeatures(v,tolerance),arc=acceptsArc(a,curvePolicy);
 if(!line&&!arc)continue;const cost=best[i]+(line?1:1.04);if(cost<best[j]){best[j]=cost;prev[j]={i,segment:line?{kind:'line',end:q[j]}:{...a,kind:'arc'}}}}
 if(!prev[n])return raw;const segments=[];for(let j=n;j>0;){const v=prev[j];if(!v)return raw;segments.unshift(v.segment);j=v.i}
 const result={start:q[0],segments,arcs:segments.filter(s=>s.kind==='arc').length,lines:segments.filter(s=>s.kind==='line').length,tolerance};
 const reconstructed=sampleCurve(result),a=Math.abs(signedArea(p)),b=Math.abs(signedArea(reconstructed));
 if(reconstructed.length<3||a<=0||Math.abs(a-b)>a*.06||intersects(reconstructed))return raw;
 return result;
}
