import {fitSlot} from './profile-primitives-0912.mjs';
import {fitFullCircle} from './curve-fit-0912.mjs';
// Generic raster-to-profile vectorization. No object-specific templates, GPU, AI, or paid API.
export const area=p=>Math.abs(p.reduce((a,v,i)=>{const q=p[(i+1)%p.length];return a+v[0]*q[1]-q[0]*v[1]},0))/2;
export function bounds2(p){let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;for(const [a,b] of p){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)}return {x,y,w:X-x,h:Y-y}}
export function inside(p,[x,y]){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[d,e]=p[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c}
function dist(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)}
function edgeDist(p,loop){return Math.min(...loop.map((a,i)=>dist(p,a,loop[(i+1)%loop.length])))}
function simplifyOpen(p,e){let m=0,k=0;for(let i=1;i<p.length-1;i++){const d=dist(p[i],p[0],p.at(-1));if(d>m){m=d;k=i}}if(m<=e)return [p[0],p.at(-1)];return [...simplifyOpen(p.slice(0,k+1),e).slice(0,-1),...simplifyOpen(p.slice(k),e)]}
function simplify(p,e=1){let k=1;for(let i=2;i<p.length;i++)if(Math.hypot(p[i][0]-p[0][0],p[i][1]-p[0][1])>Math.hypot(p[k][0]-p[0][0],p[k][1]-p[0][1]))k=i;let q;do{q=[...simplifyOpen(p.slice(0,k+1),e).slice(0,-1),...simplifyOpen([...p.slice(k),p[0]],e).slice(0,-1)];e*=1.22}while(q.length>120);return q}

/* Closed polygon topology check shared by candidate generation and repair.
   Reject crossings, nonadjacent touches and repeated vertices. */
export function simpleLoop(p){
 if(!Array.isArray(p)||p.length<3||p.length>124||p.some(q=>!Array.isArray(q)||q.length!==2||!q.every(Number.isFinite))||area(p)<1e-8)return false;
 const eps=1e-7,orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(a,b,c)=>Math.abs(orient(a,b,c))<=eps&&c[0]>=Math.min(a[0],b[0])-eps&&c[0]<=Math.max(a[0],b[0])+eps&&c[1]>=Math.min(a[1],b[1])-eps&&c[1]<=Math.max(a[1],b[1])+eps;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];if(Math.hypot(a[0]-b[0],a[1]-b[1])<eps)return false;
  for(let j=i+2;j<p.length;j++){
   if(i===0&&j===p.length-1)continue;
   const c=p[j],d=p[(j+1)%p.length];
   if(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))return false;
  }
 }
 return true;
}
function safeSimplify(raw,tol){
 if(raw.length<3)return [];
 for(const scale of [1,.75,.5,1.25,1.6]){const p=simplify(raw,tol*scale);if(simpleLoop(p))return p}
 return [];
}

function components(mask,w,h){const labels=new Int32Array(w*h),queue=new Int32Array(w*h),regions=[];let id=0;for(let k=0;k<mask.length;k++){if(!mask[k]||labels[k])continue;id++;let head=0,tail=1;queue[0]=k;labels[k]=id;let x=w,y=h,X=-1,Y=-1;while(head<tail){const j=queue[head++],a=j%w,b=(j/w)|0;x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b);if(a>0&&mask[j-1]&&!labels[j-1]){labels[j-1]=id;queue[tail++]=j-1}if(a<w-1&&mask[j+1]&&!labels[j+1]){labels[j+1]=id;queue[tail++]=j+1}if(b>0&&mask[j-w]&&!labels[j-w]){labels[j-w]=id;queue[tail++]=j-w}if(b<h-1&&mask[j+w]&&!labels[j+w]){labels[j+w]=id;queue[tail++]=j+w}}regions.push({id,count:tail,x,y,X,Y,border:x===0||y===0||X===w-1||Y===h-1})}return {labels,regions}}
function morph(mask,w,h,r,dilate){let a=mask;for(const vertical of [false,true]){const b=new Uint8Array(mask.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=dilate?0:1;for(let z=-r;z<=r;z++){const X=vertical?x:x+z,Y=vertical?y+z:y;const bit=X>=0&&X<w&&Y>=0&&Y<h?a[Y*w+X]:0;v=dilate?v|bit:v&bit;if(v===(dilate?1:0))break}b[y*w+x]=v}a=b}return a}
function close(mask,w,h,r){return morph(morph(mask,w,h,r,true),w,h,r,false)}
// Trace oriented pixel-cell boundaries; use rightmost continuation at a diagonal junction.
function outline(labels,id,w,h,reg){const stride=w+1,edges=new Map(),dx=[1,0,-1,0],dy=[0,1,0,-1];const add=(x,y,d)=>{const k=y*stride+x;edges.set(k,(edges.get(k)||0)|(1<<d))};const same=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&labels[y*w+x]===id;
 for(let y=reg.y;y<=reg.Y;y++)for(let x=reg.x;x<=reg.X;x++)if(same(x,y)){if(!same(x,y-1))add(x,y,0);if(!same(x+1,y))add(x+1,y,1);if(!same(x,y+1))add(x+1,y+1,2);if(!same(x-1,y))add(x,y+1,3)}
 let best=[],max=0;while(edges.size){const start=edges.keys().next().value;let k=start,d=0,loop=[],guard=0;while(guard++<4*w*h){const flags=edges.get(k)||0;if(!flags)break;const next=[(d+1)%4,d,(d+3)%4,(d+2)%4].find(j=>flags&(1<<j));const remain=flags&~(1<<next);if(remain)edges.set(k,remain);else edges.delete(k);const x=k%stride,y=(k/stride)|0;loop.push([x,y]);k=(y+dy[next])*stride+x+dx[next];d=next;if(k===start)break}if(k===start&&loop.length>=4){const a=area(loop);if(a>max){best=loop;max=a}}}return best}
function circleFit(loop){const fit=fitFullCircle(loop,1);if(fit)return fit;const b=bounds2(loop),cx=b.x+b.w/2,cy=b.y+b.h/2,r=(b.w+b.h)/4;if(r<3||Math.abs(b.w-b.h)/Math.max(b.w,b.h)>.10)return null;const rms=Math.sqrt(loop.reduce((a,[x,y])=>a+(Math.hypot(x-cx,y-cy)-r)**2,0)/loop.length);return rms<=Math.max(.9,r*.035)&&Math.abs(area(loop)-Math.PI*r*r)/(Math.PI*r*r)<.12?{cx,cy,r}:null}
// Outline-first alternative: retain dominant material, not every annotation cell.
function semanticFill(enclosed,labels,w,h,gap){
 const core=enclosed.reduce((a,b)=>a.count>b.count?a:b),loops=new Map();
 const loop=r=>{if(!loops.has(r.id))loops.set(r.id,outline(labels,r.id,w,h,r));return loops.get(r.id)};
 const ids=new Set([core.id]),near=(a,b)=>Math.max(0,a.x-b.X,b.x-a.X)<=Math.max(4,gap*2+2)&&Math.max(0,a.y-b.Y,b.y-a.Y)<=Math.max(4,gap*2+2);
 const corePoly=simplify(loop(core),1);
 for(const r of enclosed){if(r===core||!near(r,core)||r.count<core.count*.025||r.count>core.count*.75)continue;
 const p=loop(r),c=circleFit(p),stride=Math.max(1,Math.floor(p.length/120)),s=c?null:fitSlot(p.filter((_,i)=>i%stride===0),1);
 if((!c&&!s)||inside(corePoly,c?[c.cx,c.cy]:s.center))continue;ids.add(r.id)}
 const filled=new Uint8Array(w*h);
 for(const r of enclosed){if(!ids.has(r.id))continue;const p=simplify(loop(r),.65);
 for(let y=r.y;y<=r.Y;y++){const yy=y+.5,xs=[];for(let i=0,j=p.length-1;i<p.length;j=i++){const [x0,y0]=p[j],[x1,y1]=p[i];if((y0>yy)!==(y1>yy))xs.push(x0+(yy-y0)*(x1-x0)/(y1-y0))}xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2){const a=Math.max(0,Math.ceil(xs[i]-.5)),b=Math.min(w,Math.ceil(xs[i+1]-.5));if(b>a)filled.fill(1,y*w+a,y*w+b)}}}
 return filled;
}
function circleInk(gray,w,h,c,t){let supported=0;for(let i=0;i<72;i++){const a=i*Math.PI/36;let yes=false;for(let d=-2;d<=4;d++){const x=Math.round(c.cx+(c.r+d)*Math.cos(a)),y=Math.round(c.cy+(c.r+d)*Math.sin(a));if(x>=0&&x<w&&y>=0&&y<h&&gray[y*w+x]<t){yes=true;break}}if(yes)supported++}return supported/72}
function mergeAxisFragments(candidates,labels,gray,w,h,outer,gap,threshold){
 const used=new Set(),out=[],boxes=candidates.map(q=>bounds2(q.poly)),margin=Math.max(3,Math.min(5,gap+2));
 const contains=(a,b)=>a.x<=b.x&&a.y<=b.y&&a.x+a.w>=b.x+b.w&&a.y+a.h>=b.y+b.h;
 const near=(a,b)=>Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w)<=margin&&Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h)<=margin&&!contains(a,b)&&!contains(b,a);
 let recovered=0;
 for(let i=0;i<candidates.length;i++){if(used.has(i))continue;const group=[i];
 for(let j=0;j<group.length;j++)for(let k=0;k<candidates.length;k++)if(!used.has(k)&&!group.includes(k)&&near(boxes[group[j]],boxes[k]))group.push(k);
 if(group.length>1&&group.length<=8){const ids=new Set(group.map(j=>candidates[j].id));let mask=Uint8Array.from(labels,v=>ids.has(v)?1:0);mask=close(mask,w,h,margin);const c=components(mask,w,h),r=c.regions.sort((a,b)=>b.count-a.count)[0];
 if(r){const p=outline(c.labels,r.id,w,h,r),poly=simplify(p,.85),b=bounds2(p),cx=b.x+b.w/2,cy=b.y+b.h/2,rad=(b.w+b.h)/4;
 const rms=Math.sqrt(p.reduce((a,[x,y])=>a+(Math.hypot(x-cx,y-cy)-rad)**2,0)/p.length),ratio=area(p)/(Math.PI*rad*rad);
 const circle=rad>=4&&Math.abs(b.w-b.h)/Math.max(b.w,b.h)<.13&&rms<Math.max(1.7,rad*.06)&&ratio>.82&&ratio<1.12?{cx,cy,r:rad}:null;
 if(circle&&circleInk(gray,w,h,circle,Math.min(240,threshold+35))>=.85&&poly.every(p=>inside(outer,p)&&edgeDist(p,outer)>1)){out.push({loop:p,poly,a:area(p),circle});group.forEach(j=>used.add(j));recovered++;continue}}}
 used.add(i);out.push(candidates[i]);}
 return {openings:out,recovered};
}

// Robust analytic circle recovery: ignore limited branch-induced outliers, not arbitrary missing arcs.
function quantile(a,q){const s=[...a].sort((a,b)=>a-b);return s[Math.floor((s.length-1)*q)]}
function robustCircle(loop,gray,w,h,t){
 if(loop.length<24)return null;const b=bounds2(loop),r0=(b.w+b.h)/4;
 if(r0<5||Math.abs(b.w-b.h)/Math.max(b.w,b.h)>.16)return null;
 const stride=Math.max(1,Math.floor(loop.length/144)),p=loop.filter((_,i)=>i%stride===0),centers=[[b.x+b.w/2,b.y+b.h/2]];
 // Three well separated points propose centers; robust residual and angular coverage decide.
 for(let i=0;i<24;i++){const a=p[Math.floor(i*p.length/24)],b=p[(Math.floor(i*p.length/24)+Math.floor(p.length/3))%p.length],c=p[(Math.floor(i*p.length/24)+Math.floor(p.length*2/3))%p.length];
 const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-a[0],v=c[1]-a[1],d=2*(x*v-y*u);if(Math.abs(d)<1e-8)continue;
 const X=x*x+y*y,Y=u*u+v*v;centers.push([a[0]+(v*X-y*Y)/d,a[1]+(x*Y-u*X)/d])}
 let best=null;for(const [cx,cy] of centers){if(Math.hypot(cx-(b.x+b.w/2),cy-(b.y+b.h/2))>r0*.12+1)continue;
 const radii=p.map(([x,y])=>Math.hypot(x-cx,y-cy)),r=quantile(radii,.5);if(r<4||Math.abs(r-r0)>Math.max(1.8,r0*.10))continue;
 const err=radii.map(a=>Math.abs(a-r)),tol=Math.max(1.15,r*.035),insideCount=err.filter(x=>x<=tol).length;
 if(insideCount/p.length<.80||quantile(err,.90)>Math.max(2.8,r*.10))continue;
 const bins=new Set();for(let i=0;i<p.length;i++)if(err[i]<=tol){const a=Math.atan2(p[i][1]-cy,p[i][0]-cx);bins.add(Math.floor((a+Math.PI)/(2*Math.PI)*24)%24)}
 const ratio=area(loop)/(Math.PI*r*r);if(bins.size<21||ratio<.80||ratio>1.10)continue;
 const c={cx,cy,r};if(circleInk(gray,w,h,c,Math.min(240,t+25))<.90)continue;
 const score=insideCount/p.length-quantile(err,.5)*.05;if(!best||score>best.score)best={...c,score,recovered:true}}
 return best;
}
function chordInk(gray,w,h,a,b,t){const L=Math.hypot(b[0]-a[0],b[1]-a[1]);let good=0,n=Math.max(4,Math.ceil(L*2));for(let i=0;i<=n;i++){const x=Math.round(a[0]+(b[0]-a[0])*i/n),y=Math.round(a[1]+(b[1]-a[1])*i/n);let ok=false;for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++)if(x+u>=0&&x+u<w&&y+v>=0&&y+v<h&&gray[(y+v)*w+x+u]<t)ok=true;if(ok)good++}return good/(n+1)}
// Remove only small, source-supported detours; keep true corners, slots and larger notches.
function pruneJunctions(poly,gray,w,h,t){
 let p=poly.slice(),removed=0;
 for(let pass=0;pass<2;pass++){let changed=false;for(let i=0;i<p.length&&p.length>4;i++){let done=false;for(let k=Math.min(5,p.length-2);k>=2;k--){
 const s=Array.from({length:k+1},(_,j)=>p[(i+j)%p.length]),a=s[0],b=s.at(-1),d=Math.hypot(b[0]-a[0],b[1]-a[1]);
 if(d<2||d>10)continue;const dev=Math.max(...s.slice(1,-1).map(q=>dist(q,a,b))),length=s.slice(1).reduce((n,q,j)=>n+Math.hypot(q[0]-s[j][0],q[1]-s[j][1]),0);
 if(dev<1.1||dev>3.1||length<d*1.40||chordInk(gray,w,h,a,b,Math.min(t+15,240))<.94)continue;
 const q=[...p.slice(i),...p.slice(0,i)];q.splice(1,k-1);if(q.length<3||Math.abs(area(q)-area(p))>Math.max(5,area(p)*.003))continue;p=q;removed++;changed=true;done=true;break}
 if(done)break}if(!changed)break}
 return {poly:p,removed};
}

/* Annotation junction repair: a local line continuation must be supported
   by the source AND by both incident contour flanks. Keep unsupported notches. */
export function repairLineJunctions(poly,gray,w,h,t){
 let p=poly.slice(),removed=0;
 const limit=Math.max(7,Math.min(24,Math.max(w,h)*.025));
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
 const vector=(a,b)=>[b[0]-a[0],b[1]-a[1]];
 const unit=v=>{const n=Math.hypot(...v);return n?v.map(x=>x/n):[0,0]};
 const orient=(a,b,c)=>{const u=vector(a,b),v=vector(a,c);return u[0]*v[1]-u[1]*v[0]};
 const crosses=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<-1e-8&&orient(c,d,a)*orient(c,d,b)<-1e-8;
 for(let pass=0;pass<8;pass++){
  let best=null;
  for(let i=0;i<p.length;i++)for(let k=2;k<=Math.min(7,p.length-3);k++){
   const seq=Array.from({length:k+1},(_,j)=>p[(i+j)%p.length]),a=seq[0],b=seq.at(-1),v=vector(a,b),L=Math.hypot(...v);
   if(L<2||L>limit)continue;
   const before=p[(i+p.length-1)%p.length],after=p[(i+k+1)%p.length],u=unit(v);
   if(Math.hypot(...vector(before,a))<2||Math.hypot(...vector(b,after))<2)continue;
   if(dot(unit(vector(before,a)),u)<.95||dot(unit(vector(b,after)),u)<.95)continue;
   const err=Math.max(...seq.slice(1,-1).map(q=>dist(q,a,b)));
   if(err<1.2||err>limit*.65)continue;
   const length=seq.slice(1).reduce((s,q,j)=>s+Math.hypot(...vector(seq[j],q)),0);
   if(length<L*1.22||chordInk(gray,w,h,a,b,Math.min(t+15,240))<.96)continue;
   const rotated=[...p.slice(i),...p.slice(0,i)],candidate=[rotated[0],...rotated.slice(k)];
   if(candidate.length<3||Math.abs(area(candidate)-area(p))>Math.max(3,area(p)*.015))continue;
   if(candidate.slice(1,-1).some((c,j)=>crosses(a,b,c,candidate[j+2])))continue;
   const score=length-L;if(!best||score>best.score)best={candidate,score,k};
  }
  if(!best)break;p=best.candidate;removed+=best.k-1;
 }
 return {poly:p,removed};
}

/* Circular continuation across a narrow junction detour. The neighboring
   contour vertices propose a circle; the fourth point and raster arc verify it. */
export function repairArcJunctions(poly,gray,w,h,t){
 let p=poly.slice(),removed=0;
 const limit=Math.max(14,Math.min(28,Math.max(w,h)*.03));
 const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 const circle=(a,b,c)=>{const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-a[0],v=c[1]-a[1],d=2*(x*v-y*u);
  if(Math.abs(d)<1e-8)return null;const A=x*x+y*y,B=u*u+v*v;return [a[0]+(v*A-y*B)/d,a[1]+(x*B-u*A)/d]};
 const ink=(q)=>{const [x,y]=q.map(Math.round);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&X<w&&Y>=0&&Y<h&&gray[Y*w+X]<Math.min(t+15,240))return true}return false};
 const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const cross=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<-1e-8&&orient(c,d,a)*orient(c,d,b)<-1e-8;
 for(let pass=0;pass<4;pass++){
  let best=null;
  for(let i=0;i<p.length;i++)for(let k=2;k<=Math.min(6,p.length-3);k++){
   const seq=Array.from({length:k+1},(_,j)=>p[(i+j)%p.length]),a=seq[0],b=seq.at(-1),before=p[(i+p.length-1)%p.length],after=p[(i+k+1)%p.length];
   const chord=Math.hypot(a[0]-b[0],a[1]-b[1]);if(chord<4||chord>limit)continue;
   const C=circle(before,a,b);if(!C)continue;
   const R=Math.hypot(a[0]-C[0],a[1]-C[1]),r=q=>Math.hypot(q[0]-C[0],q[1]-C[1]),angle=q=>Math.atan2(q[1]-C[1],q[0]-C[0]);
   if(R<5||R>Math.max(w,h)*2||Math.abs(r(after)-R)>Math.max(.7,R*.008))continue;
   const A=angle(a),s=delta(A,angle(b)),s1=delta(angle(before),A),s2=delta(angle(b),angle(after));
   if(Math.abs(s)<.14||Math.abs(s)>.95||s*s1<=0||s*s2<=0||Math.abs(s1)>.9||Math.abs(s2)>.9||Math.abs(s1)<.07||Math.abs(s2)<.07)continue;
   const detour=Math.max(...seq.slice(1,-1).map(q=>Math.abs(r(q)-R)));
   if(detour<1.6||detour>limit*.65)continue;
   const len=seq.slice(1).reduce((n,q,j)=>n+Math.hypot(q[0]-seq[j][0],q[1]-seq[j][1]),0);
   if(len<R*Math.abs(s)*1.13)continue;
   const N=Math.max(8,Math.ceil(R*Math.abs(s)*2)),sample=Array.from({length:N+1},(_,j)=>[C[0]+R*Math.cos(A+s*j/N),C[1]+R*Math.sin(A+s*j/N)]);
   if(sample.filter(ink).length/sample.length<.96)continue;
   const rotated=[...p.slice(i),...p.slice(0,i)],m=Math.max(1,Math.ceil(Math.abs(s)/.22)-1);
   const bridge=Array.from({length:m},(_,j)=>[C[0]+R*Math.cos(A+s*(j+1)/(m+1)),C[1]+R*Math.sin(A+s*(j+1)/(m+1))]);
   const candidate=[a,...bridge,...rotated.slice(k)];
   if(candidate.length>120||Math.abs(area(candidate)-area(p))>Math.max(3,area(p)*.015))continue;
   const path=[a,...bridge,b],rest=rotated.slice(k);
   if(path.slice(0,-1).some((q,j)=>rest.slice(0,-1).some((v,l)=>cross(q,path[j+1],v,rest[l+1]))))continue;
   const score=len-R*Math.abs(s);if(!best||score>best.score)best={candidate,score,k};
  }
  if(!best)break;p=best.candidate;removed+=best.k-1;
 }
 return {poly:p,removed};
}
// RC8: a dimension or leader line that touches a contour leaves a slit narrower than a stroke
// (e.g. 2 px wide, 6 px deep). No manufacturable feature is narrower than the drawing's line
// weight, so excursions whose mouth is below maxW and whose depth is at least twice the mouth
// are bridged. Applied before the source-supported junction repairs.
export function removeNecks(poly,gray,w,h,t){
 const maxW=Math.max(2.6,Math.max(w,h)/350);let p=poly.slice(),removed=0;
 for(let guard=0;guard<12;guard++){const n=p.length;let cut=null;
  if(n<6)break;
  for(let i=0;i<n&&!cut;i++)for(let k=Math.min(14,n-4);k>=2&&!cut;k--){
   const a=p[i],b=p[(i+k)%n],d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d>maxW)continue;
   let len=0,far=0;for(let j=0;j<k;j++){const u=p[(i+j)%n],v=p[(i+j+1)%n];len+=Math.hypot(v[0]-u[0],v[1]-u[1]);if(j<k-1)far=Math.max(far,dist(v,a,b))}
   if(far<Math.max(3,2*d)||len>Math.max(60,maxW*24))continue;
   const q=[];for(let j=0;j<=n-k;j++)q.push(p[(i+k+j)%n]);
   const excursion=[];for(let j=0;j<=k;j++)excursion.push(p[(i+j)%n]);
   if(area(excursion)>maxW*far*1.25||!simpleLoop(q))continue;
   cut=q}
  if(!cut)break;p=cut;removed++}
 return {poly:p,removed};
}
function repairJunctions(poly,gray,w,h,t){
 if(!simpleLoop(poly))return {poly:[],removed:0};
 let result={poly,removed:0};for(const repair of [removeNecks,pruneJunctions,repairLineJunctions,repairArcJunctions]){const r=repair(result.poly,gray,w,h,t);if(simpleLoop(r.poly))result={poly:r.poly,removed:result.removed+r.removed};}return result;
}

// RC8: a nested contour drawn as a closed line is usually split into several white cells by
// centre lines, dimension and leader lines, so no single cell has its shape. Cells that touch
// the outer outline form the band between outer and nested contour; the remaining cells inside
// the part, joined across thin lines and with their internal gaps filled, give the nested
// contour. Offered as 'reference' by default: depth and pocket/step/through are not inferred.
function nearMask(poly,w,h,near){const R=Math.ceil(near),touch=new Uint8Array(w*h);
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.max(1,Math.ceil(L*2));
  for(let s=0;s<=steps;s++){const x=a[0]+(b[0]-a[0])*s/steps,y=a[1]+(b[1]-a[1])*s/steps;
   for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const X=Math.floor(x+dx),Y=Math.floor(y+dy);if(X>=0&&Y>=0&&X<w&&Y<h&&Math.hypot(X+.5-x,Y+.5-y)<=near)touch[Y*w+X]=1}}}
 return touch}
// Nesting levels: cells touching the outer outline are the band (material); cells touching a
// nested contour are its floor (material, not openings); only cells touching neither are openings.
function bandNested(enclosed,labels,outer,w,h,gap,t,gray,minArea){
 const A=area(outer),near=Math.max(3,gap+1.5),touch=nearMask(outer,w,h,near),ids=new Map(enclosed.map(r=>[r.id,r])),floor=new Set();
 const banded=new Set();for(let i=0;i<labels.length;i++)if(touch[i]&&ids.has(labels[i]))banded.add(labels[i]);
 const inner=enclosed.filter(r=>!banded.has(r.id)&&inside(outer,[(r.x+r.X)/2,(r.y+r.Y)/2]));
 if(inner.length<2)return {nested:[],floor};
 // Work in the bounding box of the candidate cells (plus a margin) instead of the whole raster.
 const keep=new Set(inner.map(r=>r.id)),m=Math.max(2,gap)+3,x0=Math.max(0,Math.min(...inner.map(r=>r.x))-m),y0=Math.max(0,Math.min(...inner.map(r=>r.y))-m),x1=Math.min(w-1,Math.max(...inner.map(r=>r.X))+m),y1=Math.min(h-1,Math.max(...inner.map(r=>r.Y))+m),W=x1-x0+1,H=y1-y0+1;
 const sub=new Int32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)sub[y*W+x]=labels[(y+y0)*w+x+x0];
 let mask=Uint8Array.from(sub,v=>keep.has(v)?1:0);mask=close(mask,W,H,Math.max(2,gap));
 const back=components(Uint8Array.from(mask,v=>1-v),W,H),gaps=new Set(back.regions.filter(r=>!r.border).map(r=>r.id));for(let i=0;i<mask.length;i++)if(gaps.has(back.labels[i]))mask[i]=1;
 const parts=components(mask,W,H),result=[],cellsOf=new Map();
 for(let i=0;i<mask.length;i++){const id=parts.labels[i];if(id&&keep.has(sub[i])){let c=cellsOf.get(id);if(!c)cellsOf.set(id,c=new Set());c.add(sub[i])}}
 for(const part of parts.regions){if(part.border||part.count<A*.03||part.count>A*.9)continue;
  const cells=cellsOf.get(part.id)||new Set();
  if(cells.size<2)continue;
  const loop=outline(parts.labels,part.id,W,H,part).map(([x,y])=>[x+x0,y+y0]);let poly=null;
  for(const tol of [.85,1.2,1.6,2.2,3]){const q=safeSimplify(loop,tol);if(q.length>=3&&q.length<=110){poly=q;break}}
  if(!poly)continue;
  const n=repairJunctions(poly,gray,w,h,t);
  if(!simpleLoop(n.poly)||n.poly.length>120||!n.poly.every(p=>inside(outer,p)&&edgeDist(p,outer)>1))continue;
  const rim=nearMask(n.poly,w,h,near),floorCells=new Set();for(let i=0;i<labels.length;i++)if(rim[i]&&cells.has(labels[i]))floorCells.add(labels[i]);
  if(floorCells.size===cells.size)continue;
  for(const id of floorCells)floor.add(id);
  result.push({points:n.poly,circle:null,slot:null,childCount:cells.size-floorCells.size,area:area(n.poly),threshold:t,banded:true})}
 return {nested:result,floor};
}
function nestedProfiles(profiles,outer,gray,w,h,t,gap){
 const A=area(outer),result=[];
 for(const r of profiles){if(r.a<A*.012||r.a>A*.91||r.poly.length<3||!r.poly.every(p=>inside(outer,p)&&edgeDist(p,outer)>Math.max(1,gap*.6)))continue;
 const children=profiles.filter(q=>q!==r&&q.a<r.a*.85&&q.poly.every(p=>inside(r.poly,p)));
 if(!children.length)continue;
 const n=repairJunctions(r.poly,gray,w,h,t);
 result.push({points:n.poly,circle:circleFit(r.loop)||robustCircle(r.loop,gray,w,h,t),slot:null,childCount:children.length,area:r.a,threshold:t});
 }return result.sort((a,b)=>b.area-a.area).slice(0,6);
}

function tracePass(gray,w,h,threshold=120,gap=2,repair=0,semantic=false){if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w*h>16000000||gray.length!==w*h)throw Error('Unsupported raster size. Crop a single clear drawing.');
 if(!Number.isFinite(threshold)||threshold<25||threshold>240||!Number.isInteger(gap)||gap<0||gap>8)throw Error('Invalid tracing controls');
 let white=Uint8Array.from(gray,v=>v>=threshold?1:0);if(repair){const ink=Uint8Array.from(white,v=>1-v);white=Uint8Array.from(close(ink,w,h,repair),v=>1-v);}const {labels,regions}=components(white,w,h);const min=Math.max(16,Math.min(100,w*h*.00012)); // line drawings: reject annotation micro-cells; filled silhouettes retain smaller resolved openings
 const enclosed=regions.filter(r=>!r.border&&r.count>=min&&r.X-r.x>=2&&r.Y-r.y>=2);if(enclosed.length>512)throw Error('Too many enclosed regions. Crop the drawing or reduce contrast.');if(!enclosed.length)throw Error('No enclosed profiles found. Adjust threshold or use a clean, closed front view.');
 const ids=new Set(enclosed.map(r=>r.id));let filled=semantic?semanticFill(enclosed,labels,w,h,gap):Uint8Array.from(labels,v=>ids.has(v)?1:0);if(gap)filled=close(filled,w,h,gap);
 const parts=components(filled,w,h),main=parts.regions.sort((a,b)=>b.count-a.count)[0];if(!main||main.count<Math.max(300,w*h*.008))throw Error('No sufficiently large closed part. Crop the drawing or adjust threshold.');
 const rawOuter=outline(parts.labels,main.id,w,h,main),pruned=repairJunctions(safeSimplify(rawOuter,Math.max(.8,Math.min(1.5,Math.max(w,h)/650))),gray,w,h,threshold),outer=pruned.poly,box=bounds2(outer);if(!simpleLoop(outer)||box.w<10||box.h<10)throw Error('Outer contour could not be reconstructed as a simple closed profile');
 const profiles=enclosed.filter(r=>r.X>=box.x&&r.x<=box.x+box.w&&r.Y>=box.y&&r.y<=box.y+box.h).map(r=>{const loop=outline(labels,r.id,w,h,r);return {id:r.id,loop,poly:safeSimplify(loop,.85),a:area(loop),pixels:r.count}}).filter(r=>r.poly.length>=3&&r.a>=min);
 const candidates=profiles.filter(r=>r.a<area(outer)*.94&&r.poly.every(p=>inside(outer,p)&&edgeDist(p,outer)>Math.max(2,gap))&&!profiles.some(q=>q!==r&&q.a<r.a*.95&&inside(r.poly,q.poly[0])));
 const band=bandNested(enclosed,labels,outer,w,h,gap,threshold,gray,min),open=candidates.filter(r=>!band.floor.has(r.id)),merged=semantic?mergeAxisFragments(open,labels,gray,w,h,outer,gap,threshold):{openings:open,recovered:0};const holes=merged.openings.sort((a,b)=>b.a-a.a).slice(0,24).map(r=>{const circle=r.circle||circleFit(r.loop)||robustCircle(r.loop,gray,w,h,threshold);const stride=Math.max(1,Math.floor(r.loop.length/120));const p=repairJunctions(r.poly,gray,w,h,threshold);return {points:p.poly,circle,sample:circle?null:r.loop.filter((_,i)=>i%stride===0),junctionRepairs:p.removed}});if(holes.some(h=>!simpleLoop(h.points)))throw Error('An opening could not be reconstructed as a simple closed profile');const interior=nestedProfiles(profiles,outer,gray,w,h,threshold,gap);for(const q of band.nested)if(!interior.some(p=>similarHole(p,q))&&!holes.some(p=>similarHole(p,q)))interior.push(q);interior.sort((a,b)=>b.area-a.area);
 const warnings=[];if(pruned.removed+holes.reduce((n,h)=>n+h.junctionRepairs,0)>0)warnings.push('Source-supported junction repairs applied; compare the overlay with the drawing.');if(parts.regions.slice(1).some(r=>r.count>main.count*.08))warnings.push('Multiple disconnected profiles: only the largest is traced. Crop individual parts.');
 if(merged.openings.length>24)warnings.push('More than 24 candidate openings; only the largest 24 are shown.');
 return {width:w,height:h,outer,box,holes,interior,threshold,gap,warnings,repair,strategy:semantic?'outline-first':'region-union',recovered:merged.recovered,junctionRepairs:pruned.removed+holes.reduce((n,h)=>n+h.junctionRepairs,0)};
}

 // Compare multiple line thresholds and bounded gap repairs. Favor repeatable silhouettes and compact, supported openings.
function agreement(a,b){const x=Math.max(a.box.x,b.box.x),y=Math.max(a.box.y,b.box.y),X=Math.min(a.box.x+a.box.w,b.box.x+b.box.w),Y=Math.min(a.box.y+a.box.h,b.box.y+b.box.h);return Math.max(0,X-x)*Math.max(0,Y-y)/(a.box.w*a.box.h+b.box.w*b.box.h-Math.max(0,X-x)*Math.max(0,Y-y))}
function similarHole(a,b){const A=bounds2(a.points),B=bounds2(b.points);return Math.hypot(A.x+A.w/2-B.x-B.w/2,A.y+A.h/2-B.y-B.h/2)<Math.max(2,Math.min(A.w,A.h,B.w,B.h)*.22)&&Math.abs(area(a.points)-area(b.points))/Math.max(area(a.points),area(b.points))<.32}
function recognizeOpenings(q){q.holes=q.holes.map(({sample,...h})=>({...h,slot:h.circle||!sample?null:fitSlot(sample,1)}));return q}
function traceStrategy(gray,w,h,threshold=120,gap=2,auto=true,semantic=false){
 if(!auto)return recognizeOpenings(tracePass(gray,w,h,threshold,gap,0,semantic));
 const thresholds=[...new Set([threshold,85,120,150,180,200,210,220])];const results=[];
 for(const t of thresholds)for(const repair of [0,1]){try{const q=tracePass(gray,w,h,t,gap,repair,semantic);results.push(q)}catch{}}
 if(!results.length)throw Error('No closed profile found. Crop to a single view, adjust line darkness or use manual mode.');
 const peersOf=q=>results.filter(p=>agreement(q,p)>.85&&Math.abs(area(q.outer)-area(p.outer))/Math.max(area(q.outer),area(p.outer))<.15);
 for(const q of results){const peers=peersOf(q);q.support=new Set(peers.map(p=>p.threshold)).size;q.stableHoles=q.holes.filter(h=>new Set(peers.filter(p=>p.holes.some(k=>similarHole(h,k))).map(p=>p.threshold)).size>=2).length;}
 const stable=results.filter(q=>q.support>=2),pool=stable.length?stable:results;
 const largest=Math.max(...pool.map(q=>area(q.outer))),full=pool.filter(q=>area(q.outer)>=largest*.88);
 const useful=full.filter(q=>q.stableHoles>0&&q.stableHoles>=Math.ceil(q.holes.length*.75));
 const preferred=useful.length?useful:full;
 preferred.sort((a,b)=>a.threshold-b.threshold||a.repair-b.repair||b.stableHoles-a.stableHoles||area(b.outer)-area(a.outer));
 const best=preferred[0];const poolInterior=results.filter(q=>agreement(q,best)>.85).flatMap(q=>q.interior||[]).filter(q=>q.points.every(p=>inside(best.outer,p)&&edgeDist(p,best.outer)>1));const stableInterior=[];for(const q of poolInterior.sort((a,b)=>a.threshold-b.threshold)){if(stableInterior.some(p=>similarHole(p,q))||best.holes.some(k=>similarHole(k,q)))continue;const support=new Set([...poolInterior.filter(p=>similarHole(p,q)).map(p=>p.threshold),...results.filter(r=>agreement(r,best)>.85&&r.holes.some(k=>similarHole(k,q))).map(r=>r.threshold)]).size;if(support>=2)stableInterior.push({...q,support})}// RC8: a closed contour seen as an opening at another threshold still counts as evidence that
// it exists; only its classification differs (common when dimension lines split cells).
best.interior=stableInterior.slice(0,Math.max(0,24-best.holes.length));results.sort((a,b)=>b.support-a.support||a.threshold-b.threshold||a.repair-b.repair);
 best.warnings=[...best.warnings];if(preferred.some(p=>p.stableHoles!==best.stableHoles||p.holes.length!==best.holes.length))best.warnings.push('Candidate opening counts differ across thresholds; inspect all small or faint features against the source.');if(best.support<2)best.warnings.push('Contour has limited agreement across thresholds. Inspect before building.');if(!best.holes.length)best.warnings.push('No openings detected: verify or adjust the trace.');
 best.alternatives=results.filter(q=>q!==best).filter((q,i,a)=>a.findIndex(p=>agreement(q,p)>.96&&q.holes.length===p.holes.length)===i).slice(0,5).map(({outer,box,holes,interior,threshold,gap,repair,warnings,support,stableHoles,strategy,recovered,junctionRepairs})=>({outer,box,holes,interior,threshold,gap,repair,warnings,support,stableHoles,strategy,recovered,junctionRepairs}));
 best.alternatives.forEach(recognizeOpenings);return recognizeOpenings(best);
}

function evidence(q){return q.holes.reduce((n,h)=>n+(h.circle?3:h.slot?2:0),0)}
export function traceDrawing(gray,w,h,threshold=120,gap=2,auto=true,semantic=true){
 if(!semantic)return traceStrategy(gray,w,h,threshold,gap,auto,false);
 let legacy=null,clean=null,error;try{legacy=traceStrategy(gray,w,h,threshold,gap,auto,false)}catch(e){error=e}
 try{clean=traceStrategy(gray,w,h,threshold,gap,auto,true)}catch(e){error=e}
 if(!legacy&&!clean)throw error||Error('No valid trace');
 if(!legacy||!clean)return legacy||clean;
 const delta=evidence(clean)-evidence(legacy),small=area(clean.outer)<area(legacy.outer)*.95,matched=legacy.holes.length===clean.holes.length&&legacy.holes.every(h=>clean.holes.some(k=>similarHole(h,k)));
 const nestedAsOuter=(legacy.interior||[]).some(h=>similarHole(h,{points:clean.outer}))||(agreement(legacy,clean)<.65&&clean.outer.every(p=>inside(legacy.outer,p))&&area(clean.outer)<area(legacy.outer)*.75);const chooseClean=!nestedAsOuter&&(delta>.3||(delta>=-.01&&small&&matched));
 const best=chooseClean?clean:legacy,other=chooseClean?legacy:clean;
 const alt={...other};delete alt.alternatives;
 best.alternatives=[alt,...(best.alternatives||[])].slice(0,6);
 best.warnings=[...best.warnings];if(best.strategy==='outline-first'&&best.recovered)best.warnings.push('Merged '+best.recovered+' axis-split circular openings. Inspect the result.');
 best.diagnostics={nestedContours:best.interior?.length||0,junctionRepairs:best.junctionRepairs||0,robustCircles:best.holes.filter(h=>h.circle?.recovered).length,selected:best.strategy,regionUnion:{openings:legacy.holes.length,evidence:evidence(legacy),area:area(legacy.outer)},outlineFirst:{openings:clean.holes.length,evidence:evidence(clean),area:area(clean.outer)},recovered:best.recovered||0};
 return best;
}

export function refineDrawing(gray,w,h,{threshold,gap,repair,strategy}){return recognizeOpenings(tracePass(gray,w,h,threshold,gap,repair,strategy==='outline-first'));}

export function inspectInk(gray,w,h,threshold){
 const mask=Uint8Array.from(gray,v=>v<threshold?1:0),c=components(mask,w,h);const reg=c.regions.filter(r=>!r.border&&r.count>=16).sort((a,b)=>b.count-a.count),main=reg[0];
 return {mask,labels:c.labels,regions:reg,main,density:main?main.count/((main.X-main.x+1)*(main.Y-main.y+1)):0};
}
export function silhouetteTrace(gray,w,h,threshold=120){
 const ink=inspectInk(gray,w,h,threshold),m=ink.main;if(!m||ink.density<.45||m.count<Math.max(300,w*h*.008))return null;
 const outer=safeSimplify(outline(ink.labels,m.id,w,h,m),.85);if(!simpleLoop(outer))return null;const box=bounds2(outer),white=components(Uint8Array.from(ink.mask,v=>1-v),w,h),holes=[];
 for(const r of white.regions){if(r.border||r.count<9||r.X-r.x<2||r.Y-r.y<2||r.x<box.x||r.X>box.x+box.w||r.y<box.y||r.Y>box.y+box.h)continue;const loop=outline(white.labels,r.id,w,h,r),p=safeSimplify(loop,.65);if(p.length<3||!p.every(q=>inside(outer,q)&&edgeDist(q,outer)>1))continue;const circle=circleFit(loop),stride=Math.max(1,Math.floor(loop.length/120));holes.push({points:p,circle,slot:circle?null:fitSlot(loop.filter((_,i)=>i%stride===0),1)})}
 holes.sort((a,b)=>area(b.points)-area(a.points));const warnings=[];if(holes.length>24)warnings.push('More than 24 openings; review omitted openings.');
 if(ink.regions.slice(1).some(r=>r.count>m.count*.03&&(r.X-r.x+1)*(r.Y-r.y+1)>300))warnings.push('Multiple substantial foreground components. Only the largest body is traced.');
 return {width:w,height:h,outer,box,holes:holes.slice(0,24),interior:[],threshold,gap:0,repair:0,strategy:'filled-silhouette',warnings,alternatives:[],precision:'native'};
}
export function sourceCheck(q,ink){
 const m=ink.main;if(!m)return {status:'review',ratio:null,reason:'No dominant ink component; inspect the drawing.'};
 const w=m.X-m.x+1,h=m.Y-m.y+1,ratio=q.box.w*q.box.h/(w*h);
 // Only reject a grossly smaller candidate: a surviving hole must not silently become the whole piece.
 if(ratio<.30&&q.box.w<w*.75&&q.box.h<h*.75&&w>=24&&h>=24)return {status:'rejected',ratio,reason:'The selected closed region is much smaller than the dominant source outline. Likely an opening or an incomplete drawing. Repair/crop the outline before building.'};
 return {status:'review',ratio,reason:'Source extent check passed; this does not certify geometric fidelity.'};
}

/* Independent local raster evidence check. This measures correspondence,
   not dimensions, completeness, semantic correctness or hidden geometry. */
export function contourEvidence(points,gray,w,h,threshold,radius=2){
 if(points.length<3||gray.length!==w*h)return {coverage:0,weakEdges:points.length,totalEdges:points.length};
 let samples=0,supported=0,weakEdges=0;
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],n=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])));let hit=0;
  for(let j=0;j<n;j++){const x=Math.round(a[0]+(b[0]-a[0])*j/n),y=Math.round(a[1]+(b[1]-a[1])*j/n);let ok=false;
   for(let dy=-radius;dy<=radius&&!ok;dy++)for(let dx=-radius;dx<=radius;dx++){if(dx*dx+dy*dy>radius*radius)continue;const X=x+dx,Y=y+dy;if(X>=0&&X<w&&Y>=0&&Y<h&&gray[Y*w+X]<threshold){ok=true;break}}
   if(ok)hit++;
  }samples+=n;supported+=hit;if(hit/n<.75)weakEdges++;
 }
 return {coverage:supported/(samples||1),weakEdges,totalEdges:points.length};
}
export function attachContourEvidence(q,gray,w,h){
 if(!q||q.strategy==='filled-silhouette'||q.strategy==='native-svg')return q;
 const t=Math.min(240,q.threshold+15),outer=contourEvidence(q.outer,gray,w,h,t),holes=q.holes.map(h=>contourEvidence(h.points,gray,w,h,t));
 q.contourEvidence={outer,holes};
 if(outer.coverage<.90||holes.some(h=>h.coverage<.90))q.warnings=[...(q.warnings||[]),'Weak raster support along some contour segments; inspect the source before building.'];
 return q;
}
