// Inspect tools (RC44): Measure, Section and place marks in the 3D view, for every model in the app.
// setupInspect({THREE,view,viewport,onUse,labels}) builds its own toolbar inside `viewport`. It never changes the CAD
// solid, the stored mesh, the export or the colours: it reads the display mesh, clips materials while a section is
// open and draws an overlay. Everything is rule-based geometry.
// The display mesh is an approximation, but its vertices lie on the real surfaces, so flat faces, straight edges and
// fitted circles, cylinders and spheres give the nominal sizes; other curved faces are read at the mesh only.
// Nothing runs per frame while no tool is open (the scene hook is installed on demand and removed again).
import {faceRegion} from './fea-100.mjs';

// ---------- small vector helpers (plain arrays) ----------
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a);return l>0?a.map(x=>x/l):[0,0,0]},dist=(a,b)=>len(sub(a,b));
const frame=d=>{const u=unit(cross(d,Math.abs(d[0])<.9?[1,0,0]:[0,1,0]));return [u,cross(d,u)]};
const footOnLine=(p,c,d)=>add(c,d,dot(sub(p,c),d));
// Eigenvectors of a symmetric 3x3 matrix [xx,yy,zz,xy,xz,yz], ascending eigenvalues (Jacobi rotations).
function eigen(m){const A=[[m[0],m[3],m[4]],[m[3],m[1],m[5]],[m[4],m[5],m[2]]],V=[[1,0,0],[0,1,0],[0,0,1]];
 for(let it=0;it<40;it++){let p=0,q=1;for(const [i,j] of [[0,2],[1,2]])if(Math.abs(A[i][j])>Math.abs(A[p][q])){p=i;q=j}if(Math.abs(A[p][q])<1e-15*(Math.abs(A[0][0])+Math.abs(A[1][1])+Math.abs(A[2][2])))break;
  const th=.5*Math.atan2(2*A[p][q],A[q][q]-A[p][p]),c=Math.cos(th),s=Math.sin(th);
  for(let k=0;k<3;k++){const a=A[k][p],b=A[k][q];A[k][p]=c*a-s*b;A[k][q]=s*a+c*b}for(let k=0;k<3;k++){const a=A[p][k],b=A[q][k];A[p][k]=c*a-s*b;A[q][k]=s*a+c*b}for(let k=0;k<3;k++){const a=V[k][p],b=V[k][q];V[k][p]=c*a-s*b;V[k][q]=s*a+c*b}}
 return [0,1,2].map(i=>({l:A[i][i],v:unit([V[0][i],V[1][i],V[2][i]])})).sort((a,b)=>a.l-b.l)}
const spread=(list,mean=[0,0,0])=>{const m=[0,0,0,0,0,0];for(const p of list){const a=p[0]-mean[0],b=p[1]-mean[1],c=p[2]-mean[2];m[0]+=a*a;m[1]+=b*b;m[2]+=c*c;m[3]+=a*b;m[4]+=a*c;m[5]+=b*c}return m};
const meanOf=list=>{const s=[0,0,0];for(const p of list)for(let k=0;k<3;k++)s[k]+=p[k];return s.map(x=>x/list.length)};
function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;if(!(Math.abs(A[p][i])>1e-14))return null;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];for(let r=i+1;r<n;r++){const f=A[r][i]/A[i][i];if(!f)continue;for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}
 for(let i=n-1;i>=0;i--){for(let c=i+1;c<n;c++)b[i]-=A[i][c]*b[c];b[i]/=A[i][i]}return b}
const leastSquares=(rows,rhs)=>{const n=rows[0].length,A=Array.from({length:n},()=>new Array(n).fill(0)),b=new Array(n).fill(0);rows.forEach((r,k)=>{for(let i=0;i<n;i++){b[i]+=r[i]*rhs[k];for(let j=0;j<n;j++)A[i][j]+=r[i]*r[j]}});return solve(A,b)};
// Angle covered by points around an axis, in degrees (360 when there is no gap wider than 30 degrees).
function coverage(angles){const a=angles.slice().sort((x,y)=>x-y);if(a.length<2)return 0;let gap=a[0]+2*Math.PI-a[a.length-1];for(let i=1;i<a.length;i++)gap=Math.max(gap,a[i]-a[i-1]);const g=gap*180/Math.PI;return g<30?360:360-g}
const anglesAround=(pts,c,d)=>{const [u,v]=frame(d);return pts.map(p=>{const q=sub(p,c);return Math.atan2(dot(q,v),dot(q,u))})};

// ---------- fits ----------
// Circle through mesh points: {c,d,R,coverage} or null when the points are not on one circle.
export function fitCircle(pts){if(pts.length<6)return null;const m=meanOf(pts),e=eigen(spread(pts,m)),d=e[0].v,[u,v]=frame(d);if(!(e[1].l>1e-12))return null;
 const q=pts.map(p=>{const s=sub(p,m);return [dot(s,u),dot(s,v),dot(s,d)]}),x=leastSquares(q.map(a=>[a[0],a[1],1]),q.map(a=>a[0]*a[0]+a[1]*a[1]));if(!x)return null;
 const cu=x[0]/2,cv=x[1]/2,R=Math.sqrt(x[2]+cu*cu+cv*cv),tol=2e-3+1e-4*R;if(!(R>0)||R>1e5||q.some(a=>Math.abs(a[2])>tol||Math.abs(Math.hypot(a[0]-cu,a[1]-cv)-R)>tol))return null;
 const c=add(add(m,u,cu),v,cv);return {c,d,R,coverage:coverage(anglesAround(pts,c,d))}}
// Surface through points with their normals: plane, cylinder, sphere or cone; {kind:'other'} when none fits.
export function fitSurface(pts,nor){const m=meanOf(pts),N=nor.filter(n=>len(n)>.5).map(unit),size=Math.sqrt(spread(pts,m).slice(0,3).reduce((a,b)=>a+b,0)/pts.length);if(pts.length<3||!N.length)return {kind:'other'};
 {const n=unit(meanOf(N));if(len(n)>.5&&N.every(x=>dot(x,n)>.99999)){const n2=eigen(spread(pts,m))[0].v,k=pts.length>3&&Math.abs(dot(n2,n))>.9999?(dot(n2,n)<0?n2.map(x=>-x):n2):n;if(pts.every(p=>Math.abs(dot(sub(p,m),k))<1e-3+2e-5*size))return {kind:'plane',c:m,n:k}}}
 if(pts.length<6)return {kind:'other'};
 // Axis candidates from the normals: perpendicular to all of them (cylinder), or at a constant angle to them (cone).
 const tryAxis=(d0,cone)=>{const [u,v]=frame(d0),rows=[],rhs=[];for(let i=0;i<pts.length;i++){const a=dot(nor[i],u),b=dot(nor[i],v),s=sub(pts[i],m);if(Math.hypot(a,b)<.05)continue;rows.push([b,-a]);rhs.push(b*dot(s,u)-a*dot(s,v))}if(rows.length<4)return null;const x=leastSquares(rows,rhs);if(!x)return null;
  let c=add(add(m,u,x[0]),v,x[1]),d=d0;const rad=p=>dist(p,footOnLine(p,c,d));
  if(!cone){let R=pts.reduce((s,p)=>s+rad(p),0)/pts.length;
   for(let it=0;it<8;it++){const [a,b]=frame(d),J=[],r=[];for(const p of pts){const s=sub(p,c),t=dot(s,d),w=sub(s,d.map(k=>k*t)),l=len(w)||1e-12,e=w.map(k=>k/l);J.push([-dot(e,a),-dot(e,b),-t*dot(e,a),-t*dot(e,b),-1]);r.push(R-l)}const s=leastSquares(J,r);if(!s)break;c=add(add(c,a,s[0]),b,s[1]);d=unit(add(add(d,a,s[2]),b,s[3]));R+=s[4];if(Math.hypot(...s)<1e-10)break}
   const tol=3e-3+1e-4*R;if(!(R>0)||R>1e5||pts.some(p=>Math.abs(rad(p)-R)>tol))return null;return {kind:'cylinder',c,d,R}}
  const T=pts.map(p=>dot(sub(p,c),d)),Rs=pts.map(rad),l=leastSquares(T.map(t=>[t,1]),Rs);if(!l||Math.abs(l[0])<1e-3||T.some((t,i)=>Math.abs(l[0]*t+l[1]-Rs[i])>5e-3+2e-4*Math.abs(Rs[i])))return null;
  return {kind:'cone',c,d,R:null,Rmin:Math.min(...Rs),Rmax:Math.max(...Rs),angle:Math.atan(Math.abs(l[0]))*360/Math.PI}};
 const finish=s=>{if(!s)return null;if(s.d.reduce((a,x)=>Math.abs(x)>Math.abs(a)?x:a,0)<0)s.d=s.d.map(x=>-x);const T=pts.map(p=>dot(sub(p,s.c),s.d)),lo=Math.min(...T),hi=Math.max(...T);s.c=add(s.c,s.d,(lo+hi)/2);s.half=(hi-lo)/2;s.angles=anglesAround(pts,s.c,s.d);s.coverage=coverage(s.angles);let k=0;pts.forEach((p,i)=>{k+=dot(nor[i],unit(sub(p,footOnLine(p,s.c,s.d))))});s.hole=k<0;return s};
 const e=eigen(spread(N)),cyl=e[0].l<1e-3*e[2].l?finish(tryAxis(e[0].v,false)):null;if(cyl)return cyl;
 {const x=leastSquares(pts.map(p=>{const s=sub(p,m);return [s[0],s[1],s[2],1]}),pts.map(p=>{const s=sub(p,m);return dot(s,s)}));if(x){const o=x.slice(0,3).map(k=>k/2),R=Math.sqrt(x[3]+dot(o,o)),c=add(m,o);if(R>0&&R<1e5&&pts.every(p=>Math.abs(dist(p,c)-R)<3e-3+1e-4*R))return {kind:'sphere',c,R,hole:dot(nor[0],sub(pts[0],c))<0}}}
 const nm=meanOf(N),ec=eigen(spread(N,nm)),cone=ec[0].l<1e-3*ec[2].l?finish(tryAxis(ec[0].v,true)):null;return cone||{kind:'other'}}

// ---------- mesh topology: CAD faces, sharp edges, corners ----------
// The CAD kernel does not share vertices between faces, so triangles connected by index are one CAD face. For a mesh
// that does share them, faces are the smooth regions of faceRegion().
export function meshTopology(P,I,N){const nv=P.length/3,nt=I.length/3,u=Int32Array.from({length:nv},(_,i)=>i),find=i=>{while(u[i]!==i)i=u[i]=u[u[i]];return i};
 const pt=i=>[P[3*i],P[3*i+1],P[3*i+2]],tn=new Float64Array(3*nt);for(let t=0;t<nt;t++){const a=pt(I[3*t]),n=unit(cross(sub(pt(I[3*t+1]),a),sub(pt(I[3*t+2]),a)));tn.set(n,3*t);const r=find(I[3*t]);u[find(I[3*t+1])]=r;u[find(I[3*t+2])]=r}
 const cosTri=(a,b)=>{const x=3*a,y=3*b;if(!(tn[x]||tn[x+1]||tn[x+2])||!(tn[y]||tn[y+1]||tn[y+2]))return 1;return tn[x]*tn[y]+tn[x+1]*tn[y+1]+tn[x+2]*tn[y+2]};
 const ids=new Map(),W=new Int32Array(nv),rep=[];for(let i=0;i<nv;i++){const k=Math.round(P[3*i]*1e4)+','+Math.round(P[3*i+1]*1e4)+','+Math.round(P[3*i+2]*1e4);let w=ids.get(k);if(w===undefined){w=rep.length;ids.set(k,w);rep.push(i)}W[i]=w}
 const edges=new Map();let shared=false;for(let t=0;t<nt;t++)for(let c=0;c<3;c++){const p=W[I[3*t+c]],q=W[I[3*t+(c+1)%3]];if(p===q)continue;const k=p<q?p*nv+q:q*nv+p,e=edges.get(k);if(e){if(!shared&&e.t.length===1&&find(I[3*e.t[0]])===find(I[3*t])&&cosTri(e.t[0],t)<.7)shared=true;e.t.push(t)}else edges.set(k,{a:p,b:q,t:[t]})}
 const face=new Int32Array(nt).fill(-1),faces=[];
 if(shared){for(let t=0;t<nt;t++)if(face[t]<0){const r=faceRegion(P,I,t,10).filter(x=>face[x]<0);for(const x of r)face[x]=faces.length;faces.push(r)}}
 else{const m=new Map();for(let t=0;t<nt;t++){const r=find(I[3*t]);let f=m.get(r);if(f===undefined){f=faces.length;m.set(r,f);faces.push([])}face[t]=f;faces[f].push(t)}}
 const groups=new Map();for(const e of edges.values()){let sharp=null;for(let i=0;i<e.t.length&&!sharp;i++)for(let j=i+1;j<e.t.length;j++){const f=face[e.t[i]],g=face[e.t[j]];if(f!==g&&cosTri(e.t[i],e.t[j])<.978){sharp=f<g?[f,g]:[g,f];break}}if(!sharp)continue;const k=sharp[0]+'/'+sharp[1];let s=groups.get(k);if(!s)groups.set(k,s={f:sharp,e:[]});s.e.push(e)}
 const chains=[],ends=new Map(),ofFace=faces.map(()=>[]);
 for(const g of groups.values()){const at=new Map();for(const e of g.e)for(const v of [e.a,e.b]){const l=at.get(v);l?l.push(e):at.set(v,[e])}const done=new Set();
  for(const s of g.e){if(done.has(s))continue;const seg=[],vs=new Set(),st=[s];done.add(s);while(st.length){const e=st.pop();seg.push(e);for(const v of [e.a,e.b]){vs.add(v);for(const o of at.get(v))if(!done.has(o)){done.add(o);st.push(o)}}}
   const pts=[...vs].map(v=>pt(rep[v])),c={id:chains.length,faces:g.f,segs:seg.map(e=>[pt(rep[e.a]),pt(rep[e.b])]),pts,kind:'curve'};let far=0;for(const p of pts){const q=dist(p,pts[0]);if(q>far){far=q;c.b=p}}far=0;for(const p of pts){const q=dist(p,c.b);if(q>far){far=q;c.a=p}}
   if(far>0){const d=unit(sub(c.b,c.a));if(pts.every(p=>dist(p,footOnLine(p,c.a,d))<1e-3+1e-5*far)){c.kind='line';c.d=d}else{const o=fitCircle(pts);if(o)Object.assign(c,o,{kind:'circle'})}}
   chains.push(c);for(const f of g.f)ofFace[f].push(c);for(const v of vs)if(at.get(v).filter(e=>seg.includes(e)).length!==1)continue;else{const l=ends.get(v);l?l.push(c):ends.set(v,[c])}}}
 // Corners: chain ends, except where two pieces of the same circle or the same straight edge meet.
 const same=(a,b)=>a.kind===b.kind&&(a.kind==='circle'?dist(a.c,b.c)<5e-3&&Math.abs(a.R-b.R)<5e-3:a.kind==='line'&&Math.abs(dot(a.d,b.d))>.99999);
 for(const [v,l] of ends){if(l.length===2&&same(l[0],l[1]))continue;for(const c of l)(c.corners??=[]).push(pt(rep[v]))}
 const surf=[];
 const surface=f=>surf[f]??=(()=>{const vs=new Set();for(const t of faces[f])for(let c=0;c<3;c++)vs.add(I[3*t+c]);const L=[...vs],nrm=N?L.map(i=>[N[3*i],N[3*i+1],N[3*i+2]]):null;
  if(nrm&&!shared)return fitSurface(L.map(pt),nrm);const p=[],n=[];for(const t of faces[f])for(let c=0;c<3;c++){p.push(pt(I[3*t+c]));n.push([tn[3*t],tn[3*t+1],tn[3*t+2]])}return fitSurface(p,n)})();
 // A hole can be stored as two half cylinders: join the smooth neighbours that lie on the same cylinder.
 const whole=new Map(),round=f=>{if(whole.has(f))return whole.get(f);const s=surface(f);let r=s,tris=faces[f];if(s.kind==='cylinder'){const near=new Set(faceRegion(P,I,faces[f][0],10).map(t=>face[t])),all=[f];for(const g of near)if(g!==f){const o=surface(g);if(o.kind==='cylinder'&&Math.abs(dot(o.d,s.d))>.99998&&Math.abs(o.R-s.R)<5e-3&&dist(o.c,footOnLine(o.c,s.c,s.d))<5e-3)all.push(g)}if(all.length>1){const pts=[];for(const g of all)for(const t of faces[g])for(let c=0;c<3;c++)pts.push(pt(I[3*t+c]));r={...s,coverage:coverage(anglesAround(pts,s.c,s.d))};tris=all.flatMap(g=>faces[g])}}const out={...r,tris};whole.set(f,out);return out};
 return {P,I,face,faces,chains,ofFace,surface,round,pt,normal:t=>[tn[3*t],tn[3*t+1],tn[3*t+2]]}}

// ---------- plane section of a mesh ----------
// Segments [u1,v1,u2,v2] where the plane axis=pos cuts the mesh; all run the same way round the material.
export function sliceMesh(P,I,axis,pos){const u=(axis+1)%3,v=(axis+2)%3,seg=[],tri=[];
 for(let t=0;t<I.length;t+=3){const a=3*I[t],b=3*I[t+1],c=3*I[t+2],s=P[a+axis]>=pos,q=P[b+axis]>=pos,r=P[c+axis]>=pos;if(s===q&&q===r)continue;let from=null,to=null;
  for(const [i,j,si,sj] of [[a,b,s,q],[b,c,q,r],[c,a,r,s]]){if(si===sj)continue;const lo=si?j:i,hi=si?i:j,k=(pos-P[lo+axis])/(P[hi+axis]-P[lo+axis]),p=[P[lo+u]+(P[hi+u]-P[lo+u])*k,P[lo+v]+(P[hi+v]-P[lo+v])*k];if(si)from=p;else to=p}
  if(from[0]===to[0]&&from[1]===to[1])continue;seg.push([from[0],from[1],to[0],to[1]]);tri.push(t/3)}
 return {seg,tri}}
export const windingAt=(seg,x,y)=>{let w=0;for(const s of seg){if((s[1]<=y)===(s[3]<=y))continue;const k=s[0]+(s[2]-s[0])*(y-s[1])/(s[3]-s[1]);if(k>x)w+=s[3]>s[1]?1:-1}return w};
// Fill of the cut as triangles [u,v,...]: horizontal bands between contour points, filled where the winding number is not
// zero, so several or overlapping solids in one mesh are filled correctly without joining the contours first.
export function fillSection(seg){const S=seg.filter(s=>s[1]!==s[3]).map(s=>s[1]<s[3]?{x0:s[0],y0:s[1],x1:s[2],y1:s[3],w:1}:{x0:s[2],y0:s[3],x1:s[0],y1:s[1],w:-1}).sort((a,b)=>a.y0-b.y0),Y=[...new Set(S.flatMap(s=>[s.y0,s.y1]))].sort((a,b)=>a-b),out=[],X=(s,y)=>y<=s.y0?s.x0:y>=s.y1?s.x1:s.x0+(s.x1-s.x0)*(y-s.y0)/(s.y1-s.y0);S.forEach((s,i)=>s.i=i);
 let next=0,act=[],open=new Map();const emit=o=>{const {l,r,a,b}=o,A=X(l,a),B=X(r,a),C=X(r,b),D=X(l,b);if(B>A)out.push(A,a,B,a,C,b);if(C>D)out.push(A,a,C,b,D,b)};
 const band=(a,b,depth)=>{const L=act.slice().sort((p,q)=>X(p,(a+b)/2)-X(q,(a+b)/2));if(depth<7){const eps=1e-9*(1+Math.abs(b));for(let i=1;i<L.length;i++)if(X(L[i],a)<X(L[i-1],a)-eps||X(L[i],b)<X(L[i-1],b)-eps){band(a,(a+b)/2,depth+1);band((a+b)/2,b,depth+1);return}}
  const now=new Map();let w=0,l=null;for(const s of L){const was=w;w+=s.w;if(!was&&w)l=s;else if(was&&!w){const k=l.i+'/'+s.i,o=open.get(k);if(o&&o.b===a){o.b=b;now.set(k,o);open.delete(k)}else now.set(k,{l,r:s,a,b})}}for(const o of open.values())emit(o);open=now};
 for(let i=0;i+1<Y.length;i++){const a=Y[i],b=Y[i+1];act=act.filter(s=>s.y1>a);while(next<S.length&&S[next].y0<=a)act.push(S[next++]);if(act.length)band(a,b,0)}for(const o of open.values())emit(o);return out}
// Shortest chord of the material through a point of the cut: [thickness, end1, end2] in section coordinates.
export function thicknessAt(seg,x,y){const chord=a=>{const dx=Math.cos(a),dy=Math.sin(a);let p=Infinity,m=-Infinity,ps=null,ms=null;for(const s of seg){const ex=s[2]-s[0],ey=s[3]-s[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-12)continue;const qx=s[0]-x,qy=s[1]-y,t=(qx*ey-qy*ex)/den,f=(qx*dy-qy*dx)/den;if(f<-1e-9||f>1+1e-9)continue;if(t>=0&&t<p){p=t;ps=s}if(t<0&&t>m){m=t;ms=s}}return Number.isFinite(p)&&Number.isFinite(m)?{t:p-m,a:[x+dx*p,y+dy*p],b:[x+dx*m,y+dy*m],ps,ms}:null};
 let best=null,at=0;for(let i=0;i<120;i++){const c=chord(i*Math.PI/120);if(c&&(!best||c.t<best.t)){best=c;at=i*Math.PI/120}}if(!best)return null;
 // Exact for two straight walls: try the directions perpendicular to the contour lines found, then refine around the best.
 const cand=[best.ps,best.ms].filter(Boolean).map(s=>Math.atan2(s[2]-s[0],-(s[3]-s[1])));for(const a of cand){const c=chord(a);if(c&&c.t<best.t+1e-9){best=c;at=a}}
 for(let h=Math.PI/120;h>1e-7;h/=2)for(const a of [at-h,at+h]){const c=chord(a);if(c&&c.t<best.t-1e-12){best=c;at=a}}return best}

// Chord square to the contour line nearest to a point of the cut: [on that line, on the opposite line].
function acrossWall(seg,x,y){let best=null,bd=Infinity;for(const s of seg){const ex=s[2]-s[0],ey=s[3]-s[1],l=ex*ex+ey*ey,t=Math.min(1,Math.max(0,((x-s[0])*ex+(y-s[1])*ey)/l)),px=s[0]+ex*t,py=s[1]+ey*t,d=Math.hypot(px-x,py-y);if(d<bd){bd=d;best={s,px,py,n:[-ey/Math.sqrt(l),ex/Math.sqrt(l)]}}}if(!best)return null;
 let {s,px,py,n}=best;const e=1e-6*(1+Math.abs(x)+Math.abs(y));if(!windingAt(seg,px+n[0]*e*10,py+n[1]*e*10))n=[-n[0],-n[1]];let far=Infinity;for(const o of seg){if(o===s)continue;const ex=o[2]-o[0],ey=o[3]-o[1],den=n[0]*ey-n[1]*ex;if(Math.abs(den)<1e-12)continue;const qx=o[0]-px,qy=o[1]-py,t=(qx*ey-qy*ex)/den,f=(qx*n[1]-qy*n[0])/den;if(t>e&&t<far&&f>=-1e-9&&f<=1+1e-9)far=t}return Number.isFinite(far)?[[px,py],[px+n[0]*far,py+n[1]*far]]:null}

// ---------- relation between two picked features ----------
// Features: {kind:'point'|'plane'|'line'|'axis', point, n|d, c, R, hole}; result {key, value, from, to, rows:[[key,value]]}
export function relate(A,B){const rank={plane:0,axis:1,line:2,point:3},par=(a,b)=>Math.abs(dot(a,b))>.99998,perp=(a,b)=>Math.abs(dot(a,b))<.006,deg=(a,b)=>Math.acos(Math.min(1,Math.abs(dot(a,b))))*180/Math.PI;let swap=false;if(rank[A.kind]>rank[B.kind]){[A,B]=[B,A];swap=true}
 const out=(key,from,to,rows=[])=>({key,value:dist(from,to),from:swap?to:from,to:swap?from:to,rows}),pts=(rows=[])=>out('points',A.point,B.point,rows),onPlane=p=>add(p,A.n,dot(sub(A.c,p),A.n)),K=A.kind+'-'+B.kind;
 const lines=(c1,d1,c2,d2)=>{const w=sub(c1,c2),b=dot(d1,d2),d=dot(d1,w),e=dot(d2,w),den=1-b*b;return [add(c1,d1,(b*e-d)/den),add(c2,d2,(e-b*d)/den)]};
 if(K==='plane-plane'){if(!par(A.n,B.n))return pts([['angle',deg(A.n,B.n)]]);if(Math.abs(dot(sub(B.c,A.c),A.n))<.005)return pts(); // same plane
  const q=B.point,f=onPlane(q);
   // Draw the dimension from the first click, square to the other face.
   const p=add(A.point,A.n,dot(sub(B.c,A.point),A.n));return {...out('parallelFaces',A.point,p),value:Math.abs(dot(sub(B.c,A.c),A.n)),other:[p,B.point],f}}
 if(K==='plane-axis'){if(perp(A.n,B.d)){const c=footOnLine(B.point,B.c,B.d),r=out('axisFace',onPlane(c),c);if(B.R)r.rows.push([B.hole?'rimFace':'surfaceFace',Math.abs(r.value-B.R)]);r.other=[onPlane(c),A.point];return r}const c=B.rim||B.sphere?B.c:B.point;return {...out(B.rim?'centreFace':'pointFace',onPlane(c),c),other:[onPlane(c),A.point]}}
 if(K==='plane-line'){if(perp(A.n,B.d))return {...out('edgeFace',onPlane(B.point),B.point),other:[onPlane(B.point),A.point]};return pts()}
 if(K==='plane-point')return {...out('pointFace',onPlane(B.point),B.point),other:[onPlane(B.point),A.point]};
 if(K==='axis-axis'){if(par(A.d,B.d)){const a=footOnLine(A.point,A.c,A.d),b=footOnLine(a,B.c,B.d),D=dist(a,b);
   if(D<.01){if(!A.R||!B.R)return {...out('sameAxis',a,b),value:0};const along=A.rim&&B.rim?Math.abs(dot(sub(B.c,A.c),A.d)):0;if(Math.abs(A.R-B.R)<.005)return along>.005?out('alongAxis',A.c,B.c):pts();const lvl=footOnLine(A.point,A.c,A.d),e=unit(sub(A.point,lvl)),dir=len(e)>.5?e:frame(A.d)[0];const r=out('radial',add(lvl,dir,A.R),add(lvl,dir,B.R),[['diameters',[2*A.R,2*B.R]]]);if(along>.005)r.rows.push(['alongAxis',along]);r.other=[r.from,A.point];return r}
   const r=out('axisAxis',a,b);if(A.hole&&B.hole&&A.R&&B.R&&D>Math.max(A.R,B.R))r.rows.push(['between',D-A.R-B.R]);
   // A hole inside a round body: the material left between them. Two round bodies side by side: the gap.
   else if(A.R&&B.R&&A.hole!==B.hole){const [h,o]=A.hole?[A,B]:[B,A];if(o.R>D+h.R)r.rows.push(['toOutside',o.R-D-h.R])}else if(A.R&&B.R&&!A.hole&&!B.hole&&D>A.R+B.R)r.rows.push(['gap',D-A.R-B.R]);return r}
  const [a,b]=lines(A.c,A.d,B.c,B.d);return out('axisAxis',a,b,[['angleAxes',deg(A.d,B.d)]])}
 if(K==='axis-line'){let a,b;if(par(A.d,B.d)){a=footOnLine(A.point,A.c,A.d);b=footOnLine(a,B.point,B.d)}else [a,b]=lines(A.c,A.d,B.point,B.d);const r=out('axisEdge',a,b);if(A.R)r.rows.push([A.hole?'rimEdge':'surfaceEdge',Math.abs(r.value-A.R)]);r.other=[b,B.point];return r}
 if(K==='axis-point'){const a=footOnLine(B.point,A.c,A.d);return out('axisPoint',a,B.point,A.R?[[A.hole?'rimPoint':'surfacePoint',Math.abs(dist(a,B.point)-A.R)]]:[])}
 if(K==='line-line'){if(par(A.d,B.d)){const f=footOnLine(A.point,B.point,B.d);if(dist(A.point,f)<.005)return pts();return {...out('parallelEdges',A.point,f),other:[f,B.point]}}return pts([['angle',deg(A.d,B.d)]])}
 if(K==='line-point'){const f=footOnLine(B.point,A.point,A.d);return {...out('pointEdge',f,B.point),other:[f,A.point]}}
 return pts()}

// ---------- interface texts (pass `labels` with any of these keys to translate them) ----------
export const INSPECT_LABELS={decimal:'.',toolbar:'Inspect tools',measure:'Measure',section:'Section',clear:'Clear',done:'Done',cancel:'Cancel',flip:'Flip',axisGroup:'Cut plane axis',position:'Cut position (mm)',positionExact:'Exact cut position in mm',
 measureTip:'Measure distances, diameters and wall thickness on the model',sectionTip:'Cut the view with a plane to see inside; the model itself is not changed',
 first:'Click a face, an edge, a corner or a hole.',second:'Click a second place to measure to it.',miss:'Nothing there. Click on the model.',pick:'Click on the model.',meshNote:'Read on the display mesh, about 0.05 mm.',
 face:'Flat face',edge:'Straight edge',corner:'Corner',curve:'Curved edge',hole:'Hole',cylinder:'Round face',arc:'Rounded face',circle:'Round edge',sphere:'Spherical face',cone:'Conical face',other:'Curved face, not a cylinder: no diameter',thickness:'Thickness in this cut',cutPoint:'Point on the cut',
 axisAt:'axis at',centreAt:'centre at',through:'axis through',direction:'direction',roundEdges:'round edge',coneAngle:'cone angle',body:'Body',
 points:'Between the two points',parallelFaces:'Between parallel faces',axisFace:'Axis to face',centreFace:'Centre to face',pointFace:'Point to face',edgeFace:'Edge to face',axisAxis:'Axis to axis',sameAxis:'Same axis',alongAxis:'Along the axis',radial:'Same axis, between the round faces',axisEdge:'Axis to edge',axisPoint:'Axis to point',parallelEdges:'Between parallel edges',pointEdge:'Point to edge',
 angle:'angle',angleAxes:'angle between axes',rimFace:'hole surface to face',surfaceFace:'round surface to face',between:'material between the holes',toOutside:'material from the hole to the outside',gap:'gap between the round faces',rimEdge:'hole surface to edge',surfaceEdge:'round surface to edge',rimPoint:'hole surface to point',surfacePoint:'round surface to point',diameters:'diameters'};
export const INSPECT_LABELS_RO={decimal:',',toolbar:'Unelte de inspecție',measure:'Măsoară',section:'Secțiune',clear:'Șterge',done:'Gata',cancel:'Renunță',flip:'Inversează',axisGroup:'Axa planului de tăiere',position:'Poziția tăierii (mm)',positionExact:'Poziția exactă a tăierii, în mm',
 measureTip:'Măsoară distanțe, diametre și grosimi de perete pe model',sectionTip:'Taie imaginea cu un plan ca să vezi interiorul; modelul nu se schimbă',
 first:'Apasă pe o față, o muchie, un colț sau o gaură.',second:'Apasă pe al doilea loc pentru distanță.',miss:'Aici nu e nimic. Apasă pe model.',pick:'Apasă pe model.',meshNote:'Citit pe rețeaua afișată, circa 0,05 mm.',
 face:'Față plană',edge:'Muchie dreaptă',corner:'Colț',curve:'Muchie curbă',hole:'Gaură',cylinder:'Față cilindrică',arc:'Față rotunjită',circle:'Muchie rotundă',sphere:'Față sferică',cone:'Față conică',other:'Față curbă, nu e cilindru: fără diametru',thickness:'Grosimea în această secțiune',cutPoint:'Punct pe secțiune',
 axisAt:'axa la',centreAt:'centrul la',through:'axa trece prin',direction:'direcția',roundEdges:'muchie rotundă',coneAngle:'unghiul conului',body:'Corpul',
 points:'Între cele două puncte',parallelFaces:'Între fețe paralele',axisFace:'De la axă la față',centreFace:'De la centru la față',pointFace:'De la punct la față',edgeFace:'De la muchie la față',axisAxis:'De la axă la axă',sameAxis:'Aceeași axă',alongAxis:'De-a lungul axei',radial:'Aceeași axă, între fețele rotunde',axisEdge:'De la axă la muchie',axisPoint:'De la axă la punct',parallelEdges:'Între muchii paralele',pointEdge:'De la punct la muchie',
 angle:'unghi',angleAxes:'unghiul dintre axe',rimFace:'de la suprafața găurii la față',surfaceFace:'de la suprafața rotundă la față',between:'material între găuri',toOutside:'material de la gaură până la exterior',gap:'spațiu între fețele rotunde',rimEdge:'de la suprafața găurii la muchie',surfaceEdge:'de la suprafața rotundă la muchie',rimPoint:'de la suprafața găurii la punct',surfacePoint:'de la suprafața rotundă la punct',diameters:'diametre'};
const plain=v=>{const s=(Math.round(v*100)/100).toFixed(2);return s==='-0.00'?'0.00':s};

const CSS=`.insp-bar{position:absolute;z-index:4;top:8px;right:8px;left:8px;display:flex;flex-direction:row-reverse;flex-wrap:wrap;align-items:center;gap:6px;pointer-events:none}
.insp-row{display:flex;gap:6px;align-items:center;pointer-events:auto}
.insp-bar button,.insp-cut button,.insp-card button{min-height:40px;min-width:40px;padding:6px 12px;font:13px var(--sans);background:#172b2df2;border:1px solid var(--line);border-radius:7px;color:var(--ink);cursor:pointer}
.insp-bar button:hover,.insp-cut button:hover,.insp-card button:hover{background:#2b3e40}.insp-bar button[aria-pressed=true],.insp-cut button[aria-pressed=true]{background:#314b42;border-color:var(--mint);color:#d9ffb9}
.insp-bar button:focus-visible,.insp-cut button:focus-visible,.insp-cut input:focus-visible,.insp-card button:focus-visible{outline:2px solid var(--mint);outline-offset:2px}
.insp-cut{flex-wrap:wrap;justify-content:flex-end;background:#101b1ef2;border:1px solid var(--line);border-radius:9px;padding:4px;gap:4px;max-width:100%}.insp-cut button{padding:6px 9px}.insp-cut[hidden],.insp-card[hidden]{display:none}
.insp-cut input[type=range]{width:120px;height:40px;margin:0;accent-color:var(--mint)}.insp-cut input[type=number]{width:76px;height:40px;padding:4px 8px;background:#101b1e;color:var(--ink);border:1px solid var(--line);border-radius:7px;font:13px var(--mono)}
.insp-card{position:absolute;z-index:4;left:8px;right:8px;bottom:8px;margin:0 auto;width:fit-content;max-width:calc(100% - 16px);display:flex;gap:10px;align-items:center;background:#101b1ef2;border:1px solid var(--line);border-radius:9px;padding:7px 7px 7px 12px;color:var(--ink);font:13px/1.45 var(--sans)}
.insp-text{min-width:0}.insp-text b{display:block;font-size:15px;color:#d9ffb9;font-variant-numeric:tabular-nums}.insp-text span{display:block;font-variant-numeric:tabular-nums;color:var(--ink)}.insp-text span.dim{color:var(--muted)}.insp-card .insp-row{flex:none}
.insp-svg{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;overflow:hidden}
.insp-tag{position:absolute;left:0;top:0;z-index:3;pointer-events:none;padding:3px 8px;border-radius:6px;background:#0c1517f2;border:1px solid #ffd166;color:#ffe9b0;font:600 13px/1.35 var(--sans);font-variant-numeric:tabular-nums;white-space:nowrap;max-width:min(230px,70%)}
.insp-tag.part{border-color:#7fd4ff;color:#d5f0ff;font-weight:400;font-size:12px}.insp-tag.mark{white-space:normal}
.insp-dock[hidden]{display:none}.insp-dock{flex:none;background:#101b1e}.insp-dock .insp-card{position:static;margin:0;width:100%;max-width:none;min-height:80px;border-width:1px 0 0;border-radius:0}.insp-dock .insp-card.hint{min-height:50px}.insp-dock .insp-text{flex:1;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;font-size:12px;line-height:1.35}.insp-dock .insp-cut{border-width:1px 0 0;border-radius:0;flex-wrap:nowrap}.insp-dock .insp-cut input[type=range]{flex:1 1 60px;min-width:60px}.insp-dock .insp-cut input[type=number]{width:64px;padding:4px 6px}
.scan-mode .insp-dock,.scan-mode .insp-bar,.scan-mode .insp-card,.scan-mode .insp-svg,.scan-mode .insp-tag{display:none}`;
const SVG='http://www.w3.org/2000/svg';

export function setupInspect({THREE,view,viewport,onUse=()=>{},labels={}}){
 const L={...INSPECT_LABELS,...labels},canvas=view.renderer.domElement,doc=viewport.ownerDocument,scene=view.scene,ray=new THREE.Raycaster(),el=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 if(!doc.getElementById('inspectStyle')){const s=el('style');s.id='inspectStyle';s.textContent=CSS;doc.head.append(s)}
 if(getComputedStyle(viewport).position==='static')viewport.style.position='relative';
 // ---------- DOM ----------
 const btn=(cls,fn)=>{const b=el('button',cls);b.type='button';b.onclick=fn;return b};
 const bar=el('div','insp-bar'),row=el('div','insp-row'),cutBox=el('div','insp-row insp-cut'),card=el('div','insp-card'),text=el('div','insp-text'),actions=el('div','insp-row'),svg=doc.createElementNS(SVG,'svg');
 row.setAttribute('role','toolbar');text.setAttribute('role','status');text.setAttribute('aria-live','polite');svg.setAttribute('class','insp-svg');svg.setAttribute('aria-hidden','true');cutBox.setAttribute('role','group');card.hidden=cutBox.hidden=true;
 const bMeasure=btn('insp-measure',()=>setMeasure(!measure)),bSection=btn('insp-section',()=>section?setSection(null):setSection({})),axisB=['X','Y','Z'].map((n,i)=>{const b=btn('insp-axis',()=>setSection({axis:n}));b.textContent=n;b.dataset.axis=n;return b}),bFlip=btn('insp-flip',()=>section&&setSection({flip:!section.flip})),range=el('input','insp-range'),exact=el('input','insp-exact');
 range.type='range';exact.type='number';exact.step='any';range.oninput=()=>section&&moveCut(snapCut(range.valueAsNumber),'range');exact.onchange=()=>{if(section&&Number.isFinite(exact.valueAsNumber))moveCut(exact.valueAsNumber,'exact')};
 const bClear=btn('insp-clear',()=>startOver()),bDone=btn('insp-done',()=>endTool());row.append(bMeasure,bSection);cutBox.append(...axisB,bFlip,range,exact);actions.append(bClear,bDone);card.append(text,actions);bar.append(row,cutBox);viewport.append(svg,bar,card);
 const dock=el('div','insp-dock');viewport.after(dock);const narrow=matchMedia('(max-width:850px),(max-height:519px)');function seat(){if(narrow.matches){dock.append(cutBox,card)}else{bar.append(cutBox);viewport.append(card)}dock.hidden=!narrow.matches}narrow.addEventListener?.('change',()=>{seat();invalidate()});seat();
 function texts(){row.setAttribute('aria-label',L.toolbar);cutBox.setAttribute('aria-label',L.axisGroup);bMeasure.textContent=L.measure;bMeasure.title=L.measureTip;bSection.textContent=L.section;bSection.title=L.sectionTip;bFlip.textContent=L.flip;range.setAttribute('aria-label',L.position);exact.setAttribute('aria-label',L.positionExact);bClear.textContent=L.clear;axisB.forEach((b,i)=>b.setAttribute('aria-label',L.axisGroup+' '+'XYZ'[i]))}
 const num=v=>plain(v).replace('.',L.decimal),sep=()=>L.decimal===','?'; ':', ';   // “X 1,50; Y 2,00” with a decimal comma
 // ---------- state ----------
 let measure=false,click=null,section=null,first=null,second=null,result=null,hover=null,down=null,touches=new Set(),hooked=false,partsSeen=null,hoverFrame=0,uses={measure:0,section:0},group=null,shapes=[],tags=[];const marks=new Map();let markId=0;
 const tools=()=>measure||!!click,active=()=>tools()||!!section||marks.size>0,invalidate=()=>view.invalidate();
 let speech=()=>[[]];const speak=()=>{const [lines,big='']=speech();text.replaceChildren(...(big?[el('b','',big)]:[]),...lines.filter(Boolean).map((t,i)=>el('span',i>1?'dim':'',t)))},say=f=>{speech=f;speak()};
 const emit=t=>{uses[t]++;try{onUse(t)}catch(e){console.error(e)}};
 const layer=()=>{if(!group){group=new THREE.Group();group.name='inspect';scene.add(group)}return group},drop=o=>{if(!o)return;o.parent?.remove(o);o.geometry?.dispose();o.material?.dispose()};
 // ---------- mesh data (built on first use, one entry per geometry) ----------
 const topo=new WeakMap();
 function topology(body){const g=view.parts[body].children[0].geometry;let t=topo.get(g);if(!t){const P=g.attributes.position.array,I=g.index?g.index.array:Uint32Array.from({length:P.length/3},(_,i)=>i);topo.set(g,t=meshTopology(P,I,g.attributes.normal?.array))}return t}
 const toWorld=(body,p)=>new THREE.Vector3(...p).applyMatrix4(view.parts[body].matrixWorld).toArray(),turn=(body,d)=>new THREE.Vector3(...d).applyQuaternion(view.parts[body].quaternion).toArray();
 const toProgram=(body,p)=>{const g=view.parts[body];g.updateMatrixWorld(true);return g.worldToLocal(new THREE.Vector3(...p)).add(g.userData.center||new THREE.Vector3()).toArray()};
 const fromProgram=(body,p)=>{const g=view.parts[body];if(!g)return p.slice();g.updateMatrixWorld(true);return g.localToWorld(new THREE.Vector3(...p).sub(g.userData.center||new THREE.Vector3())).toArray()};
 // ---------- screen helpers ----------
 const rect=()=>canvas.getBoundingClientRect();
 const project=p=>{const v=new THREE.Vector3(...p).project(view.camera),w=viewport.clientWidth,h=viewport.clientHeight;return [(v.x+1)*w/2,(1-v.y)*h/2,v.z]};
 // Nearest point of a 3D segment to a screen point: [pixels, world point].
 function near(a,b,x,y){const p=project(a),q=project(b);if(p[2]>1||q[2]>1)return [Infinity];const dx=q[0]-p[0],dy=q[1]-p[1],l=dx*dx+dy*dy;let t=l?Math.min(1,Math.max(0,((x-p[0])*dx+(y-p[1])*dy)/l)):0;const px=Math.hypot(p[0]+dx*t-x,p[1]+dy*t-y);
  // Perspective: take the 3D point whose projection is at t (depth-correct).
  const cam=view.camera,za=-new THREE.Vector3(...a).applyMatrix4(cam.matrixWorldInverse).z,zb=-new THREE.Vector3(...b).applyMatrix4(cam.matrixWorldInverse).z;t=t*za/(t*za+(1-t)*zb)||0;return [px,add(a,sub(b,a),t)]}
 // ---------- section ----------
 const planeSide=p=>section?(p[section.k]-section.pos)*(section.flip?-1:1):1; // >= 0: visible side
 const inCut=(u,v)=>{const p=[0,0,0];p[section.k]=section.pos;p[(section.k+1)%3]=u;p[(section.k+2)%3]=v;return p},cutUV=p=>[p[(section.k+1)%3],p[(section.k+2)%3]];
 function bounds(){const b=new THREE.Box3();view.parts.forEach(g=>{g.updateMatrixWorld(true);b.expandByObject(g.children[0],true)});return b.isEmpty()?null:b}
 // Cut positions that go through a hole or round-face axis; the slider sticks to them.
 function axisStops(k){const s=[];view.parts.forEach((g,i)=>{const t=topology(i);if(t.faces.length>500)return;t.faces.forEach((_,f)=>{const q=t.surface(f);if(q.kind!=='cylinder'||q.coverage<100)return;const d=turn(i,q.d);if(Math.abs(d[k])<1e-4)s.push(toWorld(i,q.c)[k])})});return s}
 function snapCut(v){section.stops??=axisStops(section.k);const tol=(section.max-section.min)*.012;let best=v,bd=tol;for(const s of section.stops)if(Math.abs(s-v)<bd){bd=Math.abs(s-v);best=s}return best}
 // Middle of the model, or of its largest body when the middle falls in the empty space between bodies.
 function middle(k,m){let best=null;for(const g of view.parts){const b=new THREE.Box3().setFromObject(g.children[0],true),a=b.min.getComponent(k),c=b.max.getComponent(k),v=b.getSize(new THREE.Vector3()).length();if(a<m&&c>m)return m;if(!best||v>best.v)best={v,m:(a+c)/2}}return best?best.m:m}
 const cutUI=(from='')=>{cutBox.hidden=!section;bSection.setAttribute('aria-pressed',String(!!section));if(!section)return;axisB.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===section.k)));bFlip.setAttribute('aria-pressed',String(section.flip));const pad=(section.max-section.min)*.0005;range.min=section.min+pad;range.max=section.max-pad;range.step=Math.max(1e-3,(section.max-section.min)/1000);if(from!=='range')range.value=section.pos;exact.value=String(Math.round(section.pos*100)/100)};
 const refreshCut=()=>{if(section)section.key=''};
 function moveCut(v,from){section.pos=Math.min(section.max,Math.max(section.min,v));startOver();refreshCut();cutUI(from);invalidate()}
 function openAxis(k,pos,flip){const b=bounds();if(!b)return false;const lo=b.min.toArray(),hi=b.max.toArray(),old=section;dropCut();section={k,min:lo[k],max:hi[k],pos:0,flip:false,stops:null,key:'',caps:[],size:Math.max(...sub(hi,lo),1e-3),plane:new THREE.Plane(new THREE.Vector3(),0),touched:new Set(),was:old?old.was:view.renderer.localClippingEnabled};
  section.pos=Number.isFinite(pos)?Math.min(hi[k],Math.max(lo[k],pos)):snapCut(middle(k,(lo[k]+hi[k])/2));
  // Remove the half that is between the camera and the cut unless told otherwise.
  section.flip=typeof flip==='boolean'?flip:view.camera.position.getComponent(k)>section.pos;view.renderer.localClippingEnabled=true;return true}
 // setSection({axis:'X'|'Y'|'Z', pos, flip}) opens or changes the cut; setSection(null) removes it. flip=false keeps coordinates above pos.
 function setSection(o){if(!o){if(section){const was=section.was;dropCut();view.renderer.localClippingEnabled=was;section=null;startOver()}cutUI();hook();invalidate();return}
  if(!view.parts.length)return;const opened=!section,k=o.axis?'XYZ'.indexOf(String(o.axis).toUpperCase()):section?section.k:1;if(k<0)throw Error('axis must be X, Y or Z');startOver();
  if(opened||k!==section.k){if(!openAxis(k,o.pos,o.flip))return;emit('section')}else{if(Number.isFinite(o.pos))section.pos=Math.min(section.max,Math.max(section.min,o.pos));if(typeof o.flip==='boolean')section.flip=o.flip;refreshCut()}
  cutUI();hook();invalidate()}
 function dropCaps(){for(const c of section.caps){drop(c.fill);drop(c.line)}section.caps=[]}
 function dropCut(){if(!section)return;dropCaps();for(const o of section.touched){if(o.isMaterial)o.clippingPlanes=null;else delete o.raycast}section.touched.clear()}
 let hatch=null;function hatchTexture(){if(hatch)return hatch;const c=doc.createElement('canvas');c.width=32;c.height=4;const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,32,4);x.fillStyle='#6d6d6d';x.fillRect(12,0,8,4);hatch=new THREE.CanvasTexture(c);hatch.wrapS=hatch.wrapT=THREE.RepeatWrapping;hatch.anisotropy=8;return hatch}
 // Mesh to cut for a body: its own mesh, or the optimised shape while the Strengthen tool shows one.
 const shownMesh=g=>g.children.find(c=>c.userData.topoMark&&c.visible)||g.children[0];
 // Visible-side ray casting: while a section is open the hidden half cannot be selected or picked by any tool,
 // and a click on the cut face selects its body.
 function clippedRaycast(rc,list){const all=[];THREE.Mesh.prototype.raycast.call(this,rc,all);for(const h of all)if(planeSide(h.point.toArray())>=0)list.push(h);const i=view.parts.indexOf(this.parent),cut=i>=0&&cutHit(rc.ray,i);if(cut)list.push({distance:cut.t,point:new THREE.Vector3(...cut.p),object:this,inspectCut:true})}
 function cutHit(r,i){const c=section?.caps.find(c=>c.body===i);if(!c)return null;const o=r.origin.toArray(),d=r.direction.toArray(),k=section.k;if(planeSide(o)>=0||!d[k])return null;const t=(section.pos-o[k])/d[k];if(!(t>0))return null;const p=add(o,d,t);return windingAt(c.seg,...cutUV(p))?{t,p}:null}
 function updateCut(){const s=section;for(const g of view.parts){const m=g.children[0];if(m.raycast!==clippedRaycast){m.raycast=clippedRaycast;s.touched.add(m)}g.traverse(o=>{for(const q of Array.isArray(o.material)?o.material:o.material?[o.material]:[])if(!q.clippingPlanes?.includes(s.plane)){q.clippingPlanes=[s.plane];s.touched.add(q)}})}
  if(group)for(const o of group.children)if(o.userData.onModel&&!o.material.clippingPlanes)o.material.clippingPlanes=[s.plane];
  const key=[s.k,s.pos,s.flip,...view.parts.map(g=>shownMesh(g).uuid+shownMesh(g).geometry.uuid+g.matrixWorld.elements.join())].join('|');
  if(key!==s.key){s.key=key;dropCaps();const n=[0,0,0];n[s.k]=s.flip?-1:1;s.plane.normal.set(...n);s.plane.constant=-s.pos*n[s.k];const v=new THREE.Vector3(),lift=-n[s.k]*s.size*2e-4;
   view.parts.forEach((g,i)=>{const G=shownMesh(g).geometry,P=G.attributes.position.array,I=G.index?G.index.array:Uint32Array.from({length:P.length/3},(_,j)=>j),W=new Float64Array(P.length);for(let j=0;j<P.length;j+=3){v.set(P[j],P[j+1],P[j+2]).applyMatrix4(g.matrixWorld);W[j]=v.x;W[j+1]=v.y;W[j+2]=v.z}
    const cut=sliceMesh(W,I,s.k,s.pos),uv=fillSection(cut.seg),pos=new Float32Array(uv.length/2*3),tex=new Float32Array(uv.length),step=s.size/45,sg=i%2?-1:1,c={body:i,...cut,own:shownMesh(g)===g.children[0],fill:null,line:null};
    for(let j=0;j<uv.length/2;j++){pos.set(inCut(uv[2*j],uv[2*j+1]),3*j);tex[2*j]=(uv[2*j]+sg*uv[2*j+1])/Math.SQRT2/step;tex[2*j+1]=0}
    const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(pos,3));fg.setAttribute('uv',new THREE.BufferAttribute(tex,2));c.fill=new THREE.Mesh(fg,new THREE.MeshBasicMaterial({map:hatchTexture(),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-i}));
    const lp=new Float32Array(cut.seg.length*6);cut.seg.forEach((q,j)=>{const a=inCut(q[0],q[1]),b=inCut(q[2],q[3]);a[s.k]+=lift;b[s.k]+=lift;lp.set(a,6*j);lp.set(b,6*j+3)});const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(lp,3));c.line=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0x0b1416}));
    c.fill.raycast=c.line.raycast=()=>{};layer().add(c.fill,c.line);s.caps.push(c)})}
  for(const c of s.caps){const m=view.parts[c.body].children[0].material;c.fill.material.color.copy(m.color).lerp(new THREE.Color(0xffffff),.25)}}
 // ---------- picking ----------
 const cast=(x,y)=>{const w=viewport.clientWidth,h=viewport.clientHeight;ray.setFromCamera(new THREE.Vector2(x/w*2-1,1-y/h*2),view.camera);return ray.intersectObjects(view.parts.map(g=>g.children[0]),false)[0]||null};
 const roundFeature=(body,s,point,extra={})=>({kind:'axis',what:s.kind==='cone'?'cone':s.hole?'hole':'cylinder',body,point,c:toWorld(body,s.c),d:turn(body,s.d),R:s.R,half:s.half,hole:s.hole,coverage:s.coverage,Rmin:s.Rmin,Rmax:s.Rmax,cone:s.angle,...extra});
 function faceFeature(body,f,point){const t=topology(body),s=t.round(f);
  if(s.kind==='plane'){const F={kind:'plane',what:'face',body,point,c:toWorld(body,s.c),n:turn(body,s.n),tris:s.tris};const ch=t.ofFace[f];if(ch.length&&ch.length<9&&ch.every(c=>c.kind==='circle'&&dist(c.c,ch[0].c)<.01))F.rounds=[...new Set(ch.map(c=>Math.round(200*c.R)/100))];return F}
  if(s.kind==='cylinder'||s.kind==='cone'){const F=roundFeature(body,s,point,{tris:s.tris});
   // The clicked point is on a mesh facet: put it on the real cylinder.
   if(s.R){const q=footOnLine(point,F.c,F.d);F.point=add(q,unit(sub(point,q)),s.R)}return F}
  if(s.kind==='sphere')return {kind:'point',what:'sphere',body,point:toWorld(body,s.c),R:s.R,at:point,tris:s.tris};
  return {kind:'point',what:'other',body,point,tris:s.tris,mesh:true}}
 function chainFeature(body,c,point){const t=topology(body);if(c.kind==='line')return {kind:'line',what:'edge',body,point:footOnLine(point,toWorld(body,c.a),turn(body,c.d)),d:turn(body,c.d),segs:c.segs};
  if(c.kind==='circle'){const s=c.faces.map(f=>t.round(f)).find(s=>s.kind==='cylinder'&&Math.abs(dot(s.d,c.d))>.999&&Math.abs(s.R-c.R)<.01),C=toWorld(body,c.c),d=turn(body,c.d),q=sub(point,C),r=unit(sub(q,d.map(k=>k*dot(q,d))));return {kind:'axis',what:s?.hole?'hole':'circle',rim:true,body,point:add(C,r,c.R),c:C,d,R:c.R,half:0,hole:!!s?.hole,coverage:Math.max(c.coverage,s?.coverage||0),segs:c.segs}}
  return {kind:'point',what:'curve',body,point,segs:c.segs,mesh:true}}
 // Moves a contour point onto the real surfaces it belongs to (the mesh cuts slightly inside round faces).
 function onSurfaces(p,list){const k=section.k;for(let i=0;i<60;i++){let m=0;for(const F of list){let q=p;if(F.kind==='plane'){const n=F.n.map((x,j)=>j===k?0:x),l=dot(n,n);if(l>1e-6)q=add(p,n,dot(sub(F.c,p),F.n)/l)}else if(F.kind==='axis'&&F.R){const f=footOnLine(p,F.c,F.d),r=sub(p,f),e=unit(r),n=e.map((x,j)=>j===k?0:x),l=dot(n,n);if(l>1e-3)q=add(p,n,(F.R-len(r))/l)}m=Math.max(m,dist(p,q));p=q}if(m<1e-7)break}return p}
 function contourPick(x,y,tolV,tolE,limit){if(planeSide(view.camera.position.toArray())>=0)return null;let best=null;const plane=()=>{const o=ray.ray.origin.toArray(),d=ray.ray.direction.toArray(),t=(section.pos-o[section.k])/d[section.k];return t>0&&t<=limit+1e-3*section.size};if(!plane())return null;
  for(const c of section.caps){if(!c.own)continue;c.pts??=c.seg.map(q=>[inCut(q[0],q[1]),inCut(q[2],q[3])]);c.pts.forEach(([a,b],i)=>{const [px,p]=near(a,b,x,y);if(px<=tolE&&(!best||px<best.px))best={px,p,c,i}})}
  if(!best)return null;const {c,i}=best,t=topology(c.body),f=t.face[c.tri[i]],F=faceFeature(c.body,f,best.p);F.onCut=true;
  // Corner of the contour near the click: where the cut goes from one CAD face to another.
  let corner=null;const mine=c.pts[i];if(!c.ends){c.ends=new Map();c.pts.forEach((q,j)=>q.forEach(p=>{const key=p.map(z=>Math.round(z*1e4)).join();const l=c.ends.get(key);l?l.push(j):c.ends.set(key,[j])}))}
  c.pts.forEach((q,j)=>q.forEach(p=>{const s=project(p),px=Math.hypot(s[0]-x,s[1]-y);if(px>tolV||corner&&px>=corner.px)return;const l=c.ends.get(p.map(z=>Math.round(z*1e4)).join()),o=l?.find(z=>t.face[c.tri[z]]!==t.face[c.tri[j]]);if(o===undefined)return;const d1=unit(sub(c.pts[j][1],c.pts[j][0])),d2=unit(sub(c.pts[o][1],c.pts[o][0]));if(Math.abs(dot(d1,d2))>.978)return;corner={px,p,f:[t.face[c.tri[j]],t.face[c.tri[o]]]}}));
  if(corner)return {kind:'point',what:'corner',body:c.body,point:onSurfaces(corner.p,corner.f.map(g=>faceFeature(c.body,g,corner.p))),onCut:true};
  F.point=F.what==='sphere'?F.point:onSurfaces(best.p,[F]);F.line=mine;return F}
 // A click straight through a through-hole meets no surface of it: accept it when the ray passes both rims.
 function throughHole(limit){const o=ray.ray.origin.toArray(),d=ray.ray.direction.toArray();let best=null;view.parts.forEach((g,i)=>{const t=topology(i),hits=new Map();for(const c of t.chains){if(c.kind!=='circle')continue;const C=toWorld(i,c.c),n=turn(i,c.d),k=dot(d,n);if(Math.abs(k)<1e-6)continue;const s=dot(sub(C,o),n)/k;if(!(s>0)||s>=limit)continue;const p=add(o,d,s);if(dist(p,C)>=c.R||planeSide(p)<0)continue;for(const f of c.faces){const l=hits.get(f);l?l.push({s,p,c}):hits.set(f,[{s,p,c}])}}
   for(const [f,l] of hits){const s=t.surface(f);if(s.kind!=='cylinder'||!s.hole)continue;const a=Math.min(...l.map(h=>h.s)),b=Math.max(...l.map(h=>h.s));if(b-a<1e-4&&Number.isFinite(limit))continue;if(!best||a<best.a)best={a,body:i,f,p:l.find(h=>h.s===a).p}}});
  if(!best)return null;const F=faceFeature(best.body,best.f,best.p);F.seen=best.p;return F}
// ---------- touch: a finger is wider than a small feature, so what is under it wins over the corners round it ----------
// Narrowest width of a CAD face on the screen in pixels, from its boundary (Infinity without one).
function faceWidth(body,f){const t=topology(body),q=[];for(const c of t.ofFace[f])for(const [a] of c.segs)q.push(project(toWorld(body,a)));if(q.length<2)return Infinity;let w=Infinity;for(let i=0;i<6;i++){const c=Math.cos(i*Math.PI/6),s=Math.sin(i*Math.PI/6);let lo=Infinity,hi=-Infinity;for(const p of q){const v=p[0]*c+p[1]*s;if(v<lo)lo=v;if(v>hi)hi=v}w=Math.min(w,hi-lo)}return w}
// The round hole the ray looks into: it passes near the axis, between the ends of the hole, before it meets any material.
function holeUnder(limit){const o=ray.ray.origin.toArray(),d=ray.ray.direction.toArray();let best=null;view.parts.forEach((g,i)=>{const t=topology(i);if(t.faces.length>500)return;t.faces.forEach((_,f)=>{const s=t.surface(f);if(s.kind!=='cylinder'||!s.hole||s.coverage<300)return;const C=toWorld(i,s.c),n=turn(i,s.d),w=sub(o,C),b=dot(d,n),e=1-b*b;let k;if(e>1e-6)k=(b*dot(w,n)-dot(w,d))/e;else return;
  const p=add(o,d,k),h=dot(sub(p,C),n),off=dist(p,footOnLine(p,C,n));if(!(k>0)||k>limit+s.R*.2||off>s.R*.8||Math.abs(h)>s.half||planeSide(p)<-1e-6*Math.max(1,s.R))return;const r=off/s.R;if(!best||r<best.r)best={r,body:i,f,p,C,n,R:s.R}})});
 if(!best)return null;const u=new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld,0).toArray(),a=project(best.C),q=project(add(best.C,u,best.R)),F=faceFeature(best.body,best.f,best.p);F.seen=best.p;return {F,px:Math.hypot(q[0]-a[0],q[1]-a[1])}}
// Thickness on the screen of the cut wall under a hit on the cut face.
function wallPx(body,hit){const cap=section.caps.find(q=>q.body===body),w=cap&&acrossWall(cap.seg,...cutUV(hit.point.toArray()));if(!w)return Infinity;const p=project(inCut(...w[0])),q=project(inCut(...w[1]));return Math.hypot(p[0]-q[0],p[1]-q[1])}
// Snapped feature under the screen point (corner, then edge, then face), or null.
 function pickAt(x,y,touch){if(!view.parts.length)return null;let tolV=touch?18:11,tolE=touch?14:7;for(const g of view.parts)g.updateMatrixWorld(true);if(section)updateCut();let hit=cast(x,y);const limit=hit?hit.distance:Infinity;
  let hole=null;if(touch){const f=hit&&Number.isInteger(hit.faceIndex)?view.parts.indexOf(hit.object.parent):-1,w=f<0?Infinity:faceWidth(f,topology(f).face[hit.faceIndex]);hole=holeUnder(limit);const small=Math.min(w,hole?2*hole.px:Infinity);tolV=Math.min(tolV,Math.max(4,small*.25));tolE=Math.min(tolE,Math.max(4,small*.25));if(hole&&hole.px>40)hole=null}
  if(section){let c=contourPick(x,y,tolV,tolE,limit);let inside=hit?.inspectCut?view.parts.indexOf(hit.object.parent):-1;
   // A wall that is only a few pixels thick: a tap just beside it means the wall.
   if(touch&&inside<0)for(const r of [3,6]){for(let a=0;a<8&&inside<0;a++){const q=cast(x+r*Math.cos(a*Math.PI/4),y+r*Math.sin(a*Math.PI/4)),b=q?.inspectCut?view.parts.indexOf(q.object.parent):-1;if(b<0)continue;const s=wallPx(b,q);if(s<9){inside=b;hit=q}}if(inside>=0)break}
   if(touch&&inside>=0){const s=wallPx(inside,hit);if(c?.what==='corner'&&s<2*tolV){const p=project(c.point);if(Math.hypot(p[0]-x,p[1]-y)>Math.max(3,s*.25))c=contourPick(x,y,0,tolE,limit)}}
   if(inside>=0){const cap=section.caps.find(q=>q.body===inside),uv=cutUV(hit.point.toArray()),px=(p,q)=>{p=project(p);q=project(q);return Math.hypot(p[0]-q[0],p[1]-q[1])},wall=c&&c.what!=='corner'&&acrossWall(cap.seg,...uv);
    // Near a contour line the line wins, unless the wall behind it is so thin on screen that both lines are within reach.
    const thin=wall&&px(inCut(...wall[0]),inCut(...wall[1]))<2*tolE+8,h=!c?thicknessAt(cap.seg,...uv):thin?thicknessAt(cap.seg,(wall[0][0]+wall[1][0])/2,(wall[0][1]+wall[1][1])/2):null;if(h){const a=inCut(...h.a),b=inCut(...h.b);{const T=cap.own?topology(inside):null,end=(p,s)=>{const j=cap.seg.indexOf(s);if(!T||j<0)return [p,null];const F=faceFeature(inside,T.face[cap.tri[j]],p);return [F.what==='sphere'?p:onSurfaces(p,[F]),F]};const [A,FA]=end(a,h.ps),[B,FB]=end(b,h.ms);let ends=[A,B];if(dist(A,a)>.2||dist(B,b)>.2)ends=[a,b];return {kind:'point',what:'thickness',body:inside,point:hit.point.toArray(),ends,near:px(a,hit.point.toArray())<px(b,hit.point.toArray())?FA:FB,onCut:true}}}
    return c||{kind:'point',what:'cutPoint',body:inside,point:hit.point.toArray(),onCut:true}}
   if(c)return c}
  if(hole)return hole.F;
  let off=false;if(!hit){const h=throughHole(Infinity);
   // Just outside the silhouette: look around the click for the nearest surface, then snap to its edge.
   for(const r of [tolE*.5,tolE])for(let a=0;a<8&&!hit;a++){const q=cast(x+r*Math.cos(a*Math.PI/4),y+r*Math.sin(a*Math.PI/4));if(q&&Number.isInteger(q.faceIndex)){hit=q;off=true}}cast(x,y);if(!hit)return h;if(h&&off){const s=edgeSnap(hit,x,y,tolV,tolE);return s||h}}
  if(!hit)return null;const s=edgeSnap(hit,x,y,tolV,tolE);if(s)return s;if(off)return null;const h=throughHole(limit);if(h)return h;if(!Number.isInteger(hit.faceIndex))return null;const body=view.parts.indexOf(hit.object.parent);return faceFeature(body,topology(body).face[hit.faceIndex],hit.point.toArray())}
 function edgeSnap(hit,x,y,tolV,tolE){if(!Number.isInteger(hit.faceIndex))return null;const body=view.parts.indexOf(hit.object.parent),t=topology(body),f=t.face[hit.faceIndex];let v=null,e=null;for(const c of t.ofFace[f]){for(const q of c.corners||[]){const w=toWorld(body,q);if(planeSide(w)<-1e-6)continue;const p=project(w),px=Math.hypot(p[0]-x,p[1]-y);if(px<=tolV&&(!v||px<v.px))v={px,w}}for(const [a,b] of c.segs){const [px,p]=near(toWorld(body,a),toWorld(body,b),x,y);if(px<=tolE&&(!e||px<e.px)&&planeSide(p)>=-1e-6)e={px,p,c}}}
  if(v)return {kind:'point',what:'corner',body,point:v.w};return e?chainFeature(body,e.c,e.p):null}
 // ---------- texts of a feature ----------
 const xyz=p=>'X '+num(p[0])+sep()+'Y '+num(p[1])+sep()+'Z '+num(p[2]);
 function axisText(F){const k=F.d.findIndex(x=>Math.abs(x)>.99999);if(k<0)return L.through+' '+xyz(F.c)+'; '+L.direction+' '+F.d.map(num).join(' / ');return L.axisAt+' '+['X','Y','Z'].map((n,i)=>i===k?'':n+' '+num(F.c[i])).filter(Boolean).join(sep())}
 const sizeText=F=>!F.R?'':F.kind==='axis'&&F.coverage<200?'R '+num(F.R)+' (Ø '+num(2*F.R)+')':'Ø '+num(2*F.R);
 function describe(F){const b=view.parts.length>1?' · '+L.body+' '+(F.body+1):'';
  if(F.what==='thickness')return [num(dist(...F.ends))+' mm',L.thickness+b];if(F.what==='sphere')return [sizeText(F)+' mm',L.sphere+b+' · '+L.centreAt+' '+xyz(F.point)];
  if(F.what==='cone')return ['Ø '+num(2*F.Rmin)+' … '+num(2*F.Rmax)+' mm',L.cone+b+' · '+axisText(F),L.coneAngle+' '+num(F.cone)+'°'];
  if(F.kind==='axis')return [sizeText(F)+' mm',(F.what==='hole'?L.hole:F.what==='circle'?L.circle:F.coverage<200?L.arc:L.cylinder)+b+' · '+axisText(F)];
  return ['',L[F.what]+b+(F.what==='corner'||F.what==='cutPoint'?' · '+xyz(F.point):'')+(F.rounds?' · '+L.roundEdges+' '+F.rounds.map(r=>'Ø '+num(r)).join(sep()):''),F.mesh&&F.what!=='other'?L.meshNote:'']}
 const asOperand=F=>F.what==='thickness'&&F.near?F.near:F;
 function choose(F){if(!F){const more=first&&!second;say(()=>[[L.miss,more?L.second:'']]);return false}if(!first||second){clearMeasure();first=F;say(()=>{const [big,...rest]=describe(F);return [[...rest,L.second],big]});if(describe(F)[0])emit('measure')}
  else{second=F;const a=asOperand(first),b=asOperand(second),r=relate(a,b);result={...r,first:a,second:b};const d=sub(r.to,r.from).map(Math.abs),u=k=>k.startsWith('angle')?'°':' mm';
   const mesh=a.mesh||b.mesh;say(()=>[['dX '+num(d[0])+'   dY '+num(d[1])+'   dZ '+num(d[2]),L[r.key]+(r.rows.length?' · ':'')+r.rows.map(([k,v])=>L[k]+' '+(Array.isArray(v)?v.map(x=>'Ø '+num(x)).join(' / '):num(v)+u(k))).join(' · '),mesh?L.meshNote:''],num(r.value)+' mm']);emit('measure')}
  highlight();draw();invalidate();return true}
 function clearMeasure(){first=second=result=hover=null;highlight();draw();invalidate()}
 function startOver(){clearMeasure();if(measure)say(()=>[[L.first]])}
 // Face highlight: a thin transparent copy of the picked triangles in world coordinates (never part of the model).
 let lit=[];function highlight(){lit.forEach(drop);lit=[];for(const [F,color] of [[first,0xffd166],[second,0x7fd4ff]]){if(!F?.tris||!view.parts[F.body])continue;const t=topology(F.body),out=new Float32Array(F.tris.length*9);let k=0;for(const i of F.tris)for(let c=0;c<3;c++){out.set(t.pt(t.I[3*i+c]),k);k+=3}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(out,3));g.applyMatrix4(view.parts[F.body].matrixWorld);
   const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.42,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,clippingPlanes:section?[section.plane]:null}));m.raycast=()=>{};m.renderOrder=3;m.userData.onModel=true;layer().add(m);lit.push(m)}}
 // ---------- overlay: lines (SVG) and labels (HTML), placed again at every render while in use ----------
 const line=(pts,color,o={})=>shapes.push({pts,color,...o}),tag=(at,textValue,cls,o={})=>{const e=el('div','insp-tag '+cls,textValue);viewport.append(e);tags.push({at,e,...o})};
 const circlePts=(c,d,R,n=48)=>{const [u,v]=frame(d);return Array.from({length:n+1},(_,i)=>{const a=i/n*2*Math.PI;return add(add(c,u,R*Math.cos(a)),v,R*Math.sin(a))})};
 function drawFeature(F,color,labelled){if(F.segs)for(const [a,b] of F.segs)line([toWorld(F.body,a),toWorld(F.body,b)],color,{w:3});if(F.line&&F.kind==='plane')line(F.line,color,{w:4});
  if(F.kind==='axis'){const h=Math.max(F.half*1.15,(F.R||F.Rmax)*.35);line([add(F.c,F.d,-h),add(F.c,F.d,h)],color,{dash:'9 4 2 4',w:1.5});if(F.R&&!F.segs&&F.coverage>=200){const q=F.seen?footOnLine(F.seen,F.c,F.d):footOnLine(F.point,F.c,F.d);line(circlePts(q,F.d,F.R),color,{w:2})}}
  if(F.what==='thickness'){line(F.ends,color,{w:2.5,ticks:true});if(labelled)tag(F.ends[0],num(dist(...F.ends))+' mm','main',{from:F.ends[0],to:F.ends[1]});return}
  shapes.push({dot:F.seen||F.point,color});if(labelled&&(F.R||F.Rmax))tag(F.seen||F.point,F.R?sizeText(F):'Ø '+num(2*F.Rmin)+' … '+num(2*F.Rmax),'part',{off:[14,-26]})}
 // A pick belongs to a body that is on screen; when the model was taken away the pick goes with it.
 const gone=F=>!!F&&!view.parts[F.body];
 function draw(){if(gone(first)||gone(second))first=second=result=null;if(gone(hover))hover=null;shapes=[];tags.forEach(t=>t.e.remove());tags=[];svg.replaceChildren();
  for(const m of marks.values()){shapes.push({ring:m.at,r:m.r,color:m.color});if(m.label)tag(m.at,m.label,'mark',{color:m.color,off:[16,-30]})}
  if(hover&&!(first&&!second&&hover===first)){const c='#ffffff';if(hover.segs)for(const [a,b] of hover.segs)line([toWorld(hover.body,a),toWorld(hover.body,b)],c,{w:2});if(hover.kind==='axis'&&hover.R&&!hover.segs)line(circlePts(footOnLine(hover.seen||hover.point,hover.c,hover.d),hover.d,hover.R),c,{w:1.5});if(hover.what==='thickness')line(hover.ends,c,{w:1.5});shapes.push({dot:hover.what==='sphere'?hover.at:hover.seen||hover.point,color:c,small:true})}
  if(first)drawFeature(second?asOperand(first):first,'#ffd166',!second||first.kind==='axis');if(second)drawFeature(asOperand(second),'#7fd4ff',second.kind==='axis'||second.what==='sphere');
  if(result){line([result.from,result.to],'#ffffff',{w:2,ticks:true});if(result.other&&dist(...result.other)>.01)line(result.other,'#ffffff',{w:1,dash:'3 4'});tag(result.from,num(result.value)+' mm','main',{from:result.from,to:result.to})}
  for(const s of shapes){s.el=doc.createElementNS(SVG,s.pts?'path':'circle');if(s.pts){s.el.setAttribute('fill','none');s.el.setAttribute('stroke',s.color);s.el.setAttribute('stroke-width',s.w||2);s.el.setAttribute('stroke-linecap','round');if(s.dash)s.el.setAttribute('stroke-dasharray',s.dash)}else if(s.dot){s.el.setAttribute('r',s.small?4:5);s.el.setAttribute('fill',s.small?'none':s.color);s.el.setAttribute('stroke',s.small?s.color:'#0b1416');s.el.setAttribute('stroke-width',2)}else{s.el.setAttribute('fill',s.color);s.el.setAttribute('fill-opacity','.18');s.el.setAttribute('stroke',s.color);s.el.setAttribute('stroke-width',3)}svg.append(s.el)}
  for(const t of tags)if(t.color)t.e.style.borderColor=t.color;place()}
 function place(){if(!shapes.length&&!tags.length)return;const w=viewport.clientWidth,h=viewport.clientHeight,ok=p=>p[2]<1&&p[2]>-1,f=x=>x.toFixed(1);
  for(const s of shapes){if(s.pts){const q=s.pts.map(project);if(!q.every(ok)){s.el.setAttribute('d','');continue}let d='M'+q.map(p=>f(p[0])+' '+f(p[1])).join('L');if(s.ticks){const a=q[0],b=q[q.length-1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);const nx=l>1?-(b[1]-a[1])/l*6:6,ny=l>1?(b[0]-a[0])/l*6:0;for(const p of [a,b])d+='M'+f(p[0]-nx)+' '+f(p[1]-ny)+'L'+f(p[0]+nx)+' '+f(p[1]+ny)}s.el.setAttribute('d',d)}
   else{const p=project(s.dot||s.ring);s.el.setAttribute('visibility',ok(p)?'visible':'hidden');s.el.setAttribute('cx',f(p[0]));s.el.setAttribute('cy',f(p[1]));if(s.ring){const right=new THREE.Vector3().setFromMatrixColumn(view.camera.matrixWorld,0).toArray(),q=project(add(s.ring,right,s.r));s.el.setAttribute('r',f(Math.max(10,Math.hypot(q[0]-p[0],q[1]-p[1]))))}}}
  // Labels stay upright and inside the view, below the toolbar and above the card, and do not cover each other.
  const top=bar.offsetTop+bar.offsetHeight+4,bottom=(card.hidden||card.parentNode===dock?h:card.offsetTop)-4,used=[];
  for(const t of tags.slice().sort((a,b)=>(b.from?1:0)-(a.from?1:0))){let x,y,on;const a=project(t.from||t.at);const W=t.e.offsetWidth,H=t.e.offsetHeight;if(t.from){const b=project(t.to),l=Math.hypot(b[0]-a[0],b[1]-a[1]);on=ok(a)&&ok(b);let nx=l>1?-(b[1]-a[1])/l:0,ny=l>1?(b[0]-a[0])/l:-1;if(ny>0||ny===0&&nx<0){nx=-nx;ny=-ny}const off=10+Math.abs(nx)*W/2+Math.abs(ny)*H/2;x=(a[0]+b[0])/2+nx*off-W/2;y=(a[1]+b[1])/2+ny*off-H/2}else{on=ok(a);x=a[0]+t.off[0];y=a[1]+t.off[1]}
   x=Math.min(w-W-6,Math.max(6,x));y=Math.min(bottom-H,Math.max(top,y));for(let i=0;i<8;i++){const c=used.find(u=>x<u[2]+3&&x+W>u[0]-3&&y<u[3]+3&&y+H>u[1]-3);if(!c)break;y=c[3]+4;if(y>bottom-H){y=c[1]-H-4;if(y<top){y=top;break}}}used.push([x,y,x+W,y+H]);t.e.style.visibility=on?'visible':'hidden';t.e.style.transform='translate('+f(x)+'px,'+f(y)+'px)'}}
 // ---------- scene hook: only installed while a tool, a section or a mark is in use ----------
 function onRender(){if(partsSeen!==view.parts){modelReplaced();return}if(section)updateCut();if(tools())lockGizmo();place()}
 function hook(){const on=active();if(on===hooked)return;hooked=on;if(on){partsSeen=view.parts;scene.onBeforeRender=onRender}else{delete scene.onBeforeRender;if(group&&!group.children.length){scene.remove(group);group=null}}}
 // The app replaced its model: old picks and marks no longer apply. An open section is kept and fitted to the new model.
 function modelReplaced(){partsSeen=view.parts;first=second=result=hover=null;clearMarks();startOver();if(section){const o={k:section.k,pos:section.pos,flip:section.flip};if(!view.parts.length)setSection(null);else{const b=bounds(),v=b.min.getComponent(o.k),w=b.max.getComponent(o.k);openAxis(o.k,o.pos>v&&o.pos<w?o.pos:undefined,o.flip);cutUI();updateCut()}}if(!active())hook()}
 function refresh(){if(hooked&&partsSeen!==view.parts){modelReplaced();invalidate()}}
 // ---------- one click tool at a time ----------
 let locked=false;function lockGizmo(){const g=view.gizmo;if(!g)return;locked=true;g.enabled=false;g.axis=null;const h=g.getHelper?.();if(h)h.visible=false}
 function freeGizmo(){const g=view.gizmo;if(!g||!locked)return;locked=false;const ready=!doc.getElementById('moveTool')?.disabled;g.enabled=ready;const h=g.getHelper?.();if(h)h.visible=ready&&!!g.object}
 const stressIds=['feaPickFixed','feaPickLoad'];
 function claim(){for(const id of stressIds){const b=doc.getElementById(id);if(b?.getAttribute('aria-pressed')==='true')b.click()}const h=doc.getElementById('feaHint');if(h)h.hidden=true;if(canvas.getBoundingClientRect().bottom<0||canvas.getBoundingClientRect().top>innerHeight)canvas.scrollIntoView({block:'center'})}
 function toolUI(){const on=tools();bMeasure.setAttribute('aria-pressed',String(measure));card.hidden=!on;card.classList.toggle('hint',!!click);bClear.hidden=!measure;bDone.textContent=click?L.cancel:L.done;canvas.style.cursor=on?'crosshair':'';if(on)lockGizmo();else freeGizmo();hook();invalidate()}
 function setMeasure(on){if(on&&!measure){cancelClick();claim()}measure=on;clearMeasure();if(on)say(()=>[[L.first]]);toolUI()}
 function cancelClick(){if(!click)return;const c=click;click=null;hover=null;draw();toolUI();try{c.onCancel?.()}catch(e){console.error(e)}}
 function endTool(){if(click)cancelClick();else if(measure)setMeasure(false);else if(section)setSection(null);else return false;return true}
 // One-shot: the next click on the model calls cb({body,point,world,normal}); point is in program coordinates (the
 // coordinates of the CAD program of that body), world is where it is shown. Returns a function that cancels it.
 function clickPoint(cb,{hint='',onCancel}={}){if(typeof cb!=='function')throw Error('clickPoint needs a callback');cancelClick();if(measure)setMeasure(false);claim();const mine=click={cb,onCancel};say(()=>[[hint||L.pick]]);toolUI();return ()=>{if(click===mine)cancelClick()}}
 function rawPoint(x,y,touch){for(const g of view.parts)g.updateMatrixWorld(true);if(section)updateCut();const hit=cast(x,y),h=throughHole(hit?hit.distance:Infinity);if(h)return {body:h.body,world:h.seen,normal:null};let q=hit;if(!q)for(const r of touch?[7,14]:[4])for(let a=0;a<8&&!q;a++)q=cast(x+r*Math.cos(a*Math.PI/4),y+r*Math.sin(a*Math.PI/4));if(!q)return null;const body=view.parts.indexOf(q.object.parent);return {body,world:q.point.toArray(),normal:Number.isInteger(q.faceIndex)?turn(body,topology(body).normal(q.faceIndex)):null}}
 // ---------- pointer and keyboard ----------
 const scan=()=>doc.body.classList.contains('scan-mode'),local=e=>{const r=rect();return [e.clientX-r.left,e.clientY-r.top]};
 canvas.addEventListener('pointerdown',e=>{if(!tools()||scan())return;touches.add(e.pointerId);down=e.button===0&&touches.size===1?[e.clientX,e.clientY]:null;lockGizmo();if(hover){hover=null;draw()}},true);
 canvas.addEventListener('pointercancel',e=>{touches.delete(e.pointerId);down=null},true);
 canvas.addEventListener('pointerup',e=>{touches.delete(e.pointerId);const d=down;down=null;if(!tools()||scan())return;const touch=e.pointerType!=='mouse';e.preventDefault(); // the app's selection and the stress picking ignore a consumed click; orbit still sees it
  if(!d||Math.hypot(e.clientX-d[0],e.clientY-d[1])>(touch?10:5))return;if(partsSeen!==view.parts)modelReplaced();const [x,y]=local(e);
  if(click){const p=rawPoint(x,y,touch);if(!p){say(()=>[[L.miss]]);return}const c=click;click=null;toolUI();c.cb({body:p.body,point:toProgram(p.body,p.world),world:p.world,normal:p.normal})}else choose(pickAt(x,y,touch))},true);
 canvas.addEventListener('pointermove',e=>{if(!measure||e.pointerType!=='mouse'||e.buttons||scan()||hoverFrame)return;const [x,y]=local(e);hoverFrame=requestAnimationFrame(()=>{hoverFrame=0;if(!measure||down)return;if(partsSeen!==view.parts)modelReplaced();hover=pickAt(x,y,false);draw()})});
 canvas.addEventListener('pointerleave',()=>{if(hover){hover=null;draw()}});
 addEventListener('keydown',e=>{if(e.key!=='Escape'||!active()||doc.querySelector('dialog[open]')||scan()||e.isComposing)return;if(endTool()){e.preventDefault();e.stopImmediatePropagation()}},true);
 // Starting a strength-check pick ends Measure and a waiting place click.
 doc.addEventListener('click',e=>{const b=e.target.closest?.('#feaPickFixed,#feaPickLoad');if(!b||!tools())return;cancelClick();if(measure)setMeasure(false)},true);
 // ---------- marks ----------
 function clearMarks(){marks.clear();draw();hook();invalidate()}
 const markApi={add(p,{color='#ff6b5e',r=3,label='',body}={}){if(!Array.isArray(p)||p.length<3||!p.every(Number.isFinite))throw Error('mark needs [x,y,z]');if(typeof color==='number')color='#'+color.toString(16).padStart(6,'0');const id=++markId;hook();partsSeen=view.parts;marks.set(id,{at:Number.isInteger(body)?fromProgram(body,p):p.slice(0,3),r:Math.max(0,Number(r)||0),color,label:String(label||'')});hook();draw();invalidate();return id},remove(id){marks.delete(id);draw();hook();invalidate()},clear:clearMarks,count:()=>marks.size};
 // setMode('measure') keeps an open section; setMode('section') opens the section and ends Measure; null closes both.
 function setMode(m){if(m==='measure')setMeasure(true);else if(m==='section'){cancelClick();if(measure)setMeasure(false);if(!section)setSection({})}else if(m===null||m===undefined){cancelClick();if(measure)setMeasure(false);if(section)setSection(null)}else throw Error("mode must be 'measure', 'section' or null")}
 function reset(){const c=click;click=null;measure=false;first=second=result=hover=null;if(section)setSection(null);clearMeasure();clearMarks();say(()=>[[]]);toolUI();cutUI();partsSeen=null;touches.clear();if(c)try{c.onCancel?.()}catch(e){console.error(e)}}
 const publicFeature=F=>F&&{what:F.what,kind:F.kind,body:F.body,point:F.point.slice(),diameter:F.R?2*F.R:null,axis:F.kind==='axis'?{point:F.c.slice(),direction:F.d.slice()}:null,thickness:F.what==='thickness'?dist(...F.ends):null};
 const state=()=>({mode:measure?'measure':section?'section':null,clicking:!!click,section:section?{axis:'XYZ'[section.k],pos:section.pos,flip:section.flip,min:section.min,max:section.max}:null,first:publicFeature(first),second:publicFeature(second),result:result?{type:result.key,value:result.value,delta:sub(result.to,result.from),from:result.from.slice(),to:result.to.slice(),details:Object.fromEntries(result.rows)}:null,text:card.hidden?'':[...text.children].map(e=>e.textContent).join('\n'),marks:marks.size,uses:{...uses},running:hooked});
 texts();toolUI();cutUI();
 return {reset,refresh,setMode,setSection,state,clickPoint,marks:markApi,setLabels(o){Object.assign(L,o);texts();toolUI();speak();draw()}}}
