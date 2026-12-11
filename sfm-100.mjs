// Structure from motion in the browser, from ordinary photos (no markers):
// oriented multi-scale corners + rotated binary descriptors, mutual ratio matching, essential-matrix RANSAC,
// incremental registration (relative pose + robust resection), multi-view triangulation, sparse bundle adjustment (shared focal).
// Camera convention (as photo-scan-100): x_c = R X + t; normalised image coords p = (pixel - centre) / max(w,h) = f * x_c.xy / x_c.z.

// ---------- small linear algebra ----------
export function eigSym(A){const n=A.length,a=A.map(r=>r.slice()),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));
 for(let sw=0;sw<60;sw++){let off=0;for(let p=0;p<n;p++)for(let q=p+1;q<n;q++)off+=a[p][q]*a[p][q];if(off<1e-22)break;
  for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){if(Math.abs(a[p][q])<1e-300)continue;const th=(a[q][q]-a[p][p])/(2*a[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
   for(let k=0;k<n;k++){const akp=a[k][p],akq=a[k][q];a[k][p]=c*akp-s*akq;a[k][q]=s*akp+c*akq}for(let k=0;k<n;k++){const apk=a[p][k],aqk=a[q][k];a[p][k]=c*apk-s*aqk;a[q][k]=s*apk+c*aqk}
   for(let k=0;k<n;k++){const vkp=V[k][p],vkq=V[k][q];V[k][p]=c*vkp-s*vkq;V[k][q]=s*vkp+c*vkq}}}
 const idx=[...Array(n).keys()].sort((i,j)=>a[i][i]-a[j][j]);return {values:idx.map(i=>a[i][i]),vectors:idx.map(i=>V.map(r=>r[i]))}}// ascending; vectors[k] = k-th eigenvector
const nullVec=rows=>{const n=rows[0].length,M=Array.from({length:n},()=>new Array(n).fill(0));for(const r of rows)for(let i=0;i<n;i++){if(!r[i])continue;for(let j=i;j<n;j++)M[i][j]+=r[i]*r[j]}for(let i=0;i<n;i++)for(let j=0;j<i;j++)M[i][j]=M[j][i];return eigSym(M).vectors[0]};
export const mul3=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j])),tr3=A=>[0,1,2].map(i=>[A[0][i],A[1][i],A[2][i]]),mv3=(A,v)=>A.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]);
const det3=A=>A[0][0]*(A[1][1]*A[2][2]-A[1][2]*A[2][1])-A[0][1]*(A[1][0]*A[2][2]-A[1][2]*A[2][0])+A[0][2]*(A[1][0]*A[2][1]-A[1][1]*A[2][0]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};
export function svd3(M){const {values,vectors}=eigSym(mul3(tr3(M),M));const V=[2,1,0].map(k=>vectors[k]);// columns by descending singular value
 const S=[2,1,0].map(k=>Math.sqrt(Math.max(0,values[k])));const U=[nrm(mv3(M,V[0]))];
 if(S[1]>1e-9*S[0]){let u=mv3(M,V[1]);const d=dot(u,U[0]);u=nrm(u.map((x,i)=>x-d*U[0][i]));U.push(u)}else U.push(nrm(cross(U[0],Math.abs(U[0][0])<.9?[1,0,0]:[0,1,0])));
 U.push(cross(U[0],U[1]));if(S[2]>1e-9*S[0]&&dot(mv3(M,V[2]),U[2])<0)V[2]=V[2].map(x=>-x);
 const col=C=>[0,1,2].map(i=>[C[0][i],C[1][i],C[2][i]]);return {U:col(U),S,V:col(V)}}// M = U diag(S) V^T
export function rodrigues(w){const th=Math.hypot(w[0],w[1],w[2]);if(th<1e-12)return [[1,-w[2],w[1]],[w[2],1,-w[0]],[-w[1],w[0],1]];const k=w.map(x=>x/th),c=Math.cos(th),s=Math.sin(th),C=1-c;
 return [[c+k[0]*k[0]*C,k[0]*k[1]*C-k[2]*s,k[0]*k[2]*C+k[1]*s],[k[1]*k[0]*C+k[2]*s,c+k[1]*k[1]*C,k[1]*k[2]*C-k[0]*s],[k[2]*k[0]*C-k[1]*s,k[2]*k[1]*C+k[0]*s,c+k[2]*k[2]*C]]}
function orthonormal(M){const {U,V}=svd3(M);let R=mul3(U,tr3(V));if(det3(R)<0){const U2=U.map(r=>[r[0],r[1],-r[2]]);R=mul3(U2,tr3(V))}return R}
// Cholesky solve of a dense SPD system (in place copy).
function cholSolve(A,b){const n=b.length,L=A.map(r=>Float64Array.from(r));for(let j=0;j<n;j++){let s=L[j][j];for(let k=0;k<j;k++)s-=L[j][k]*L[j][k];if(s<=0)return null;const d=Math.sqrt(s);L[j][j]=d;for(let i=j+1;i<n;i++){let t=L[i][j];for(let k=0;k<j;k++)t-=L[i][k]*L[j][k];L[i][j]=t/d}}
 const y=new Float64Array(n);for(let i=0;i<n;i++){let s=b[i];for(let k=0;k<i;k++)s-=L[i][k]*y[k];y[i]=s/L[i][i]}const x=new Float64Array(n);for(let i=n-1;i>=0;i--){let s=y[i];for(let k=i+1;k<n;k++)s-=L[k][i]*x[k];x[i]=s/L[i][i]}return x}
const inv3=A=>{const d=det3(A);if(Math.abs(d)<1e-300)return null;return [[(A[1][1]*A[2][2]-A[1][2]*A[2][1])/d,(A[0][2]*A[2][1]-A[0][1]*A[2][2])/d,(A[0][1]*A[1][2]-A[0][2]*A[1][1])/d],[(A[1][2]*A[2][0]-A[1][0]*A[2][2])/d,(A[0][0]*A[2][2]-A[0][2]*A[2][0])/d,(A[0][2]*A[1][0]-A[0][0]*A[1][2])/d],[(A[1][0]*A[2][1]-A[1][1]*A[2][0])/d,(A[0][1]*A[2][0]-A[0][0]*A[2][1])/d,(A[0][0]*A[1][1]-A[0][1]*A[1][0])/d]]};
let seed=1;const rnd=()=>{seed=(Math.imul(seed,1103515245)+12345)>>>0;return seed/4294967296};

// ---------- images ----------
export function grayImage(rgba,w,h,maxSide=1024){const k=Math.min(1,maxSide/Math.max(w,h)),W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k)),g=new Float32Array(W*H);
 for(let y=0;y<H;y++){const y0=Math.floor(y/k),y1=Math.min(h,Math.max(y0+1,Math.floor((y+1)/k)));for(let x=0;x<W;x++){const x0=Math.floor(x/k),x1=Math.min(w,Math.max(x0+1,Math.floor((x+1)/k)));let s=0,n=0;for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){const i=4*(yy*w+xx);s+=rgba[i]*.299+rgba[i+1]*.587+rgba[i+2]*.114;n++}g[y*W+x]=s/n}}
 return {g,w:W,h:H}}
export function blur(g,w,h,r){const t=new Float32Array(w*h),o=new Float32Array(w*h),n=2*r+1;for(let y=0;y<h;y++){let s=0;for(let x=-r;x<=r;x++)s+=g[y*w+Math.min(w-1,Math.max(0,x))];for(let x=0;x<w;x++){t[y*w+x]=s/n;s+=g[y*w+Math.min(w-1,x+r+1)]-g[y*w+Math.max(0,x-r)]}}
 for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[Math.min(h-1,Math.max(0,y))*w+x];for(let y=0;y<h;y++){o[y*w+x]=s/n;s+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x]}}return o}
function half(g,w,h,k){const W=Math.floor(w/k),H=Math.floor(h/k),o=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const sx=(x+.5)*k-.5,sy=(y+.5)*k-.5,x0=Math.max(0,Math.floor(sx)),y0=Math.max(0,Math.floor(sy)),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),fx=sx-x0,fy=sy-y0;
 o[y*W+x]=(g[y0*w+x0]*(1-fx)+g[y0*w+x1]*fx)*(1-fy)+(g[y1*w+x0]*(1-fx)+g[y1*w+x1]*fx)*fy}return {g:o,w:W,h:H}}

// ---------- features ----------
const PAIRS=(()=>{seed=7;const P=new Int8Array(1024);const gs=()=>{let u=0;for(let i=0;i<6;i++)u+=rnd();return (u-3)*4.2};for(let i=0;i<1024;i++)P[i]=Math.max(-13,Math.min(13,Math.round(gs())));return P})();
// Returns {n, x, y (pixels of the given image), scale, desc Uint32Array(8n)}.
export function detectFeatures(img,{max=1500,levels=4,mask=null}={}){let L={g:blur(img.g,img.w,img.h,1),w:img.w,h:img.h},sc=1;const xs=[],ys=[],ss=[],ds=[],as=[];const quota=[.4,.3,.2,.1];
 for(let lv=0;lv<levels&&L.w>64&&L.h>64;lv++){const {g,w,h}=L,R=new Float32Array(w*h);
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){let a=0,b=0,c=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const i=(y+dy)*w+x+dx,gx=g[i+1]-g[i-1],gy=g[i+w]-g[i-w];a+=gx*gx;b+=gx*gy;c+=gy*gy}R[y*w+x]=a*c-b*b-.05*(a+c)*(a+c)}
  const B=20,cand=[];for(let y=B;y<h-B;y++)for(let x=B;x<w-B;x++){const v=R[y*w+x];if(v<=1e-3)continue;if(mask&&!mask[Math.min(img.h-1,Math.round((y+.5)*sc-.5))*img.w+Math.min(img.w-1,Math.round((x+.5)*sc-.5))])continue;let mx=true;for(let dy=-2;dy<=2&&mx;dy++)for(let dx=-2;dx<=2;dx++)if((dx||dy)&&R[(y+dy)*w+x+dx]>=v){mx=false;break}if(mx)cand.push([v,x,y])}
  cand.sort((p,q)=>q[0]-p[0]);const cell=6,gw=Math.ceil(w/cell),occ=new Uint8Array(gw*Math.ceil(h/cell)),bl=blur(g,w,h,2),want=Math.round(max*quota[lv]);let got=0;
  for(const [,x,y] of cand){if(got>=want)break;const ci=((y/cell)|0)*gw+((x/cell)|0);if(occ[ci])continue;occ[ci]=1;
   let m10=0,m01=0;for(let dy=-12;dy<=12;dy++)for(let dx=-12;dx<=12;dx++){if(dx*dx+dy*dy>144)continue;const v=bl[(y+dy)*w+x+dx];m10+=dx*v;m01+=dy*v}const an=Math.atan2(m01,m10),co=Math.cos(an),si=Math.sin(an);
   const d=new Uint32Array(8);for(let k=0;k<256;k++){const ax=PAIRS[4*k],ay=PAIRS[4*k+1],bx=PAIRS[4*k+2],by=PAIRS[4*k+3];const p=bl[(y+Math.round(ax*si+ay*co))*w+x+Math.round(ax*co-ay*si)],q=bl[(y+Math.round(bx*si+by*co))*w+x+Math.round(bx*co-by*si)];if(p<q)d[k>>5]|=1<<(k&31)}
   const r0=R[y*w+x],rl=R[y*w+x-1],rr=R[y*w+x+1],ru=R[(y-1)*w+x],rd=R[(y+1)*w+x],dxs=2*r0-rl-rr>0?Math.max(-.5,Math.min(.5,(rr-rl)/(2*(2*r0-rl-rr)))):0,dys=2*r0-ru-rd>0?Math.max(-.5,Math.min(.5,(rd-ru)/(2*(2*r0-ru-rd)))):0;
   xs.push((x+dxs+.5)*sc-.5);ys.push((y+dys+.5)*sc-.5);ss.push(sc);ds.push(d);as.push(an);got++}
  L=half(g,w,h,1.5);sc*=1.5}
 const n=xs.length,desc=new Uint32Array(8*n);ds.forEach((d,i)=>desc.set(d,8*i));return {n,x:Float32Array.from(xs),y:Float32Array.from(ys),scale:Float32Array.from(ss),angle:Float32Array.from(as),desc}}
const pop=x=>{x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return (Math.imul((x+(x>>>4))&0x0f0f0f0f,0x01010101)>>>24)};
function nearest(A,B){const out=new Int32Array(A.n).fill(-1),dist=new Uint16Array(A.n);for(let i=0;i<A.n;i++){let b1=999,b2=999,j1=-1;const o=8*i;
  for(let j=0;j<B.n;j++){const q=8*j;let d=pop(A.desc[o]^B.desc[q])+pop(A.desc[o+1]^B.desc[q+1])+pop(A.desc[o+2]^B.desc[q+2])+pop(A.desc[o+3]^B.desc[q+3]);if(d>=b2)continue;d+=pop(A.desc[o+4]^B.desc[q+4])+pop(A.desc[o+5]^B.desc[q+5])+pop(A.desc[o+6]^B.desc[q+6])+pop(A.desc[o+7]^B.desc[q+7]);if(d<b1){b2=b1;b1=d;j1=j}else if(d<b2)b2=d}
  if(j1>=0&&b1<70&&b1<.82*b2){out[i]=j1;dist[i]=b1}}return out}
// Guided matching along epipolar lines once the pair geometry is known (many more correspondences, hence longer tracks).
export function guidedMatch(A,B,PA,PB,E,thr,maxD=80){const t2=thr*thr,best=(X,Y,PX,PY,Em)=>{const out=new Int32Array(X.n).fill(-1);for(let i=0;i<X.n;i++){const a=PX[i],l=mv3(Em,[a[0],a[1],1]),ln=l[0]*l[0]+l[1]*l[1];let b1=999,b2=999,j1=-1;const o=8*i;
  for(let j=0;j<Y.n;j++){const b=PY[j],num=b[0]*l[0]+b[1]*l[1]+l[2];if(num*num>t2*ln)continue;const q=8*j;let d=0;for(let w=0;w<8;w++)d+=pop(X.desc[o+w]^Y.desc[q+w]);if(d<b1){b2=b1;b1=d;j1=j}else if(d<b2)b2=d}
  if(j1>=0&&b1<maxD&&b1<.9*b2)out[i]=j1}return out};const ab=best(A,B,PA,PB,E),ba=best(B,A,PB,PA,tr3(E)),m=[];for(let i=0;i<A.n;i++){const j=ab[i];if(j>=0&&ba[j]===i&&sampson(E,PA[i],PB[j])<t2)m.push([i,j])}return m}
export function matchFeatures(A,B){const ab=nearest(A,B),ba=nearest(B,A),m=[];for(let i=0;i<A.n;i++){const j=ab[i];if(j>=0&&ba[j]===i)m.push([i,j])}return m}

// ---------- two-view geometry (normalised rays r = p / f) ----------
function essential8(P1,P2,idx){const rows=idx.map(i=>{const [x1,y1]=P1[i],[x2,y2]=P2[i];return [x2*x1,x2*y1,x2,y2*x1,y2*y1,y2,x1,y1,1]});const e=nullVec(rows),E=[[e[0],e[1],e[2]],[e[3],e[4],e[5]],[e[6],e[7],e[8]]],{U,V}=svd3(E);
 return mul3(mul3(U,[[1,0,0],[0,1,0],[0,0,0]]),tr3(V))}
function sampson(E,a,b){const Ea=mv3(E,[a[0],a[1],1]),Etb=mv3(tr3(E),[b[0],b[1],1]),num=b[0]*Ea[0]+b[1]*Ea[1]+Ea[2];return num*num/(Ea[0]**2+Ea[1]**2+Etb[0]**2+Etb[1]**2+1e-30)}
function homography4(P1,P2,idx){const rows=[];for(const i of idx){const [x,y]=P1[i],[u,v]=P2[i];rows.push([x,y,1,0,0,0,-u*x,-u*y,-u],[0,0,0,x,y,1,-v*x,-v*y,-v])}const h=nullVec(rows);return [[h[0],h[1],h[2]],[h[3],h[4],h[5]],[h[6],h[7],h[8]]]}
const herr=(H,a,b)=>{const q=mv3(H,[a[0],a[1],1]);return Math.hypot(q[0]/q[2]-b[0],q[1]/q[2]-b[1])};
export function ransacHomography(P1,P2,thr,iters=200){const n=P1.length;if(n<8)return null;let best=null,bn=0;for(let it=0;it<iters;it++){const s=new Set();while(s.size<4)s.add((rnd()*n)|0);const H=homography4(P1,P2,[...s]);let c=0;for(let i=0;i<n;i++)if(herr(H,P1[i],P2[i])<thr)c++;if(c>bn){bn=c;best=H}}
 if(!best)return null;let inl=[];for(let i=0;i<n;i++)if(herr(best,P1[i],P2[i])<thr)inl.push(i);if(inl.length>=6){const H=homography4(P1,P2,inl),in2=[];for(let i=0;i<n;i++)if(herr(H,P1[i],P2[i])<thr)in2.push(i);if(in2.length>=inl.length){best=H;inl=in2}}return {H:best,inliers:inl}}
export function ransacEssential(P1,P2,thr,iters=400){const n=P1.length;if(n<12)return null;let best=null,bestN=0;const t2=thr*thr;
 const score=E=>{if(!E.every(r=>r.every(Number.isFinite)))return;const sv=svd3(E).S;if(!(sv[1]>.5*sv[0]))return;let c=0;for(let i=0;i<n;i++)if(sampson(E,P1[i],P2[i])<t2)c++;if(c>bestN){bestN=c;best=E}};
 for(let it=0;it<iters;it++){const s=new Set();while(s.size<8)s.add((rnd()*n)|0);score(essential8(P1,P2,[...s]))}
 // Plane + parallax: scenes dominated by a textured table make 8-point samples degenerate. Fit the plane homography H,
 // then E = [e]x H with the epipole e from two off-plane matches.
 const hr=ransacHomography(P1,P2,thr,200);if(hr&&hr.inliers.length>=8){const H=hr.H,inH=new Uint8Array(n);for(const i of hr.inliers)inH[i]=1;const off=[];for(let i=0;i<n;i++)if(!inH[i])off.push(i);
  if(off.length>=2)for(let it=0;it<iters;it++){const a=off[(rnd()*off.length)|0],b=off[(rnd()*off.length)|0];if(a===b)continue;const la=cross([P2[a][0],P2[a][1],1],mv3(H,[P1[a][0],P1[a][1],1])),lb=cross([P2[b][0],P2[b][1],1],mv3(H,[P1[b][0],P1[b][1],1])),e=cross(la,lb);if(Math.hypot(...e)<1e-15)continue;
   const ex=[[0,-e[2],e[1]],[e[2],0,-e[0]],[-e[1],e[0],0]],E0=mul3(ex,H),{U,V}=svd3(E0);score(mul3(mul3(U,[[1,0,0],[0,1,0],[0,0,0]]),tr3(V)))}}
 if(!best)return null;let inl=[];for(let i=0;i<n;i++)if(sampson(best,P1[i],P2[i])<t2)inl.push(i);if(inl.length>=8){const E=essential8(P1,P2,inl),in2=[];for(let i=0;i<n;i++)if(sampson(E,P1[i],P2[i])<t2)in2.push(i);if(in2.length>=inl.length){best=E;inl=in2}}
 return {E:best,inliers:inl}}
// Linear multi-view triangulation from rays; obs = [[R,t,rx,ry],...]
export function triangulate(obs){const rows=[];for(const [R,t,x,y] of obs){const P=[[...R[0],t[0]],[...R[1],t[1]],[...R[2],t[2]]];rows.push(P[0].map((v,k)=>x*P[2][k]-v),P[1].map((v,k)=>y*P[2][k]-v))}const X=nullVec(rows);if(Math.abs(X[3])<1e-12)return null;return [X[0]/X[3],X[1]/X[3],X[2]/X[3]]}
export function poseFromE(E,P1,P2,idx){const {U,V}=svd3(E);let u=U,v=V;if(det3(u)<0)u=u.map(r=>[r[0],r[1],-r[2]]);if(det3(v)<0)v=v.map(r=>[r[0],r[1],-r[2]]);const W=[[0,-1,0],[1,0,0],[0,0,1]],R1=mul3(mul3(u,W),tr3(v)),R2=mul3(mul3(u,tr3(W)),tr3(v)),t0=[u[0][2],u[1][2],u[2][2]];
 const I=[[1,0,0],[0,1,0],[0,0,1]],Z=[0,0,0];let best=null,bn=-1;for(const R of [R1,R2])for(const t of [t0,t0.map(x=>-x)]){let c=0;for(const i of idx){const X=triangulate([[I,Z,P1[i][0],P1[i][1]],[R,t,P2[i][0],P2[i][1]]]);if(!X)continue;const z2=dot(R[2],X)+t[2];if(X[2]>0&&z2>0)c++}if(c>bn){bn=c;best={R,t}}}return best}

// ---------- projection, resection ----------
const projectR=(R,t,f,X)=>{const z=R[2][0]*X[0]+R[2][1]*X[1]+R[2][2]*X[2]+t[2];return z<=1e-9?null:[f*(R[0][0]*X[0]+R[0][1]*X[1]+R[0][2]*X[2]+t[0])/z,f*(R[1][0]*X[0]+R[1][1]*X[1]+R[1][2]*X[2]+t[1])/z]};
// Robust motion-only refinement of one camera (Huber, Gauss-Newton on a local rotation vector).
function refinePose(R,t,f,Xs,ps,delta,iters=15){for(let it=0;it<iters;it++){const H=Array.from({length:6},()=>new Array(6).fill(0)),g=new Array(6).fill(0);
  for(let k=0;k<Xs.length;k++){const X=Xs[k],r0=projectR(R,t,f,X);if(!r0)continue;const e=[r0[0]-ps[k][0],r0[1]-ps[k][1]],en=Math.hypot(e[0],e[1]),wt=en<=delta?1:delta/en,J=[];
   for(let a=0;a<6;a++){const h=1e-6,w=[0,0,0],dt=[0,0,0];if(a<3)w[a]=h;else dt[a-3]=h;const R2=mul3(rodrigues(w),R),t2=[t[0]+dt[0],t[1]+dt[1],t[2]+dt[2]],r1=projectR(R2,t2,f,X);J.push(r1?[(r1[0]-r0[0])/h,(r1[1]-r0[1])/h]:[0,0])}
   for(let a=0;a<6;a++){g[a]-=wt*(J[a][0]*e[0]+J[a][1]*e[1]);for(let b=a;b<6;b++)H[a][b]+=wt*(J[a][0]*J[b][0]+J[a][1]*J[b][1])}}
  for(let a=0;a<6;a++){for(let b=0;b<a;b++)H[a][b]=H[b][a];H[a][a]*=1.0001;H[a][a]+=1e-12}const d=cholSolve(H,g);if(!d)break;R=mul3(rodrigues([d[0],d[1],d[2]]),R);t=[t[0]+d[3],t[1]+d[4],t[2]+d[5]];if(Math.hypot(...d)<1e-9)break}return {R,t}}
// Shrinking-gate refinement: refit on the matches inside a gate that tightens from 12x to 1x the threshold (outlier-heavy 2D-3D sets).
function robustPose(R,t,f,Xs,ps,thr){for(const k of [12,6,3,1.5,1]){const g=k*thr,X2=[],p2=[];for(let i=0;i<Xs.length;i++){const r=projectR(R,t,f,Xs[i]);if(r&&Math.hypot(r[0]-ps[i][0],r[1]-ps[i][1])<g){X2.push(Xs[i]);p2.push(ps[i])}}if(X2.length<6)return {R,t};const r=refinePose(R,t,f,X2,p2,thr,10);R=r.R;t=r.t}return {R,t}}
function countInliers(R,t,f,Xs,ps,thr){let c=0,e2=0;for(let k=0;k<Xs.length;k++){const r=projectR(R,t,f,Xs[k]);if(!r)continue;const e=Math.hypot(r[0]-ps[k][0],r[1]-ps[k][1]);if(e<thr){c++;e2+=e*e}}return {c,rms:c?Math.sqrt(e2/c):Infinity}}

// ---------- bundle adjustment (Levenberg-Marquardt, Schur complement on points) ----------
// cams: [{R,t}], pts: [[x,y,z]], obs: [{c,p,x,y}] (normalised coords), f shared. fixed: index of the gauge camera.
export function bundleAdjust(cams,pts,obs,f,{iters=12,delta=.004,refineF=true,fixed=0}={}){const nc=cams.length,np=pts.length,cp=c=>c===fixed?-1:(c<fixed?c:c-1)*6,NC=(nc-1)*6+(refineF?1:0),fi=NC-1;let lam=1e-3;
 const byP=Array.from({length:np},()=>[]);obs.forEach((o,k)=>byP[o.p].push(k));
 const cost=(C,P,F)=>{let s=0;for(const o of obs){const r=projectR(C[o.c].R,C[o.c].t,F,P[o.p]);const e=r?Math.hypot(r[0]-o.x,r[1]-o.y):10*delta;s+=e<=delta?e*e:2*delta*e-delta*delta}return s};
 let cur=cost(cams,pts,f);const cost0=cur;
 for(let it=0;it<iters;it++){const U=Array.from({length:NC},()=>new Float64Array(NC)),gc=new Float64Array(NC),Vp=Array.from({length:np},()=>[[0,0,0],[0,0,0],[0,0,0]]),gp=Array.from({length:np},()=>[0,0,0]),Wk=new Array(obs.length);
  for(let k=0;k<obs.length;k++){const o=obs[k],C=cams[o.c],X=pts[o.p],r0=projectR(C.R,C.t,f,X);if(!r0){Wk[k]=null;continue}const e=[r0[0]-o.x,r0[1]-o.y],en=Math.hypot(e[0],e[1]),wt=en<=delta?1:delta/en,h=1e-6;
   const Jc=[],Jp=[];const base=cp(o.c);if(base>=0)for(let a=0;a<6;a++){const w=[0,0,0],dt=[0,0,0];if(a<3)w[a]=h;else dt[a-3]=h;const r1=projectR(mul3(rodrigues(w),C.R),[C.t[0]+dt[0],C.t[1]+dt[1],C.t[2]+dt[2]],f,X);Jc.push(r1?[(r1[0]-r0[0])/h,(r1[1]-r0[1])/h]:[0,0])}
   const Jf=refineF?[r0[0]/f,r0[1]/f]:null;for(let a=0;a<3;a++){const X2=X.slice();X2[a]+=h*Math.max(1,Math.abs(X[a]));const r1=projectR(C.R,C.t,f,X2),hh=h*Math.max(1,Math.abs(X[a]));Jp.push(r1?[(r1[0]-r0[0])/hh,(r1[1]-r0[1])/hh]:[0,0])}
   const ids=[],J=[];if(base>=0)for(let a=0;a<6;a++){ids.push(base+a);J.push(Jc[a])}if(refineF){ids.push(fi);J.push(Jf)}
   for(let a=0;a<ids.length;a++){gc[ids[a]]-=wt*(J[a][0]*e[0]+J[a][1]*e[1]);for(let b=0;b<ids.length;b++)U[ids[a]][ids[b]]+=wt*(J[a][0]*J[b][0]+J[a][1]*J[b][1])}
   const V=Vp[o.p];for(let a=0;a<3;a++){gp[o.p][a]-=wt*(Jp[a][0]*e[0]+Jp[a][1]*e[1]);for(let b=0;b<3;b++)V[a][b]+=wt*(Jp[a][0]*Jp[b][0]+Jp[a][1]*Jp[b][1])}
   Wk[k]={ids,W:J.map(ja=>Jp.map(jb=>wt*(ja[0]*jb[0]+ja[1]*jb[1])))}}
  let accepted=false;for(let tries=0;tries<6&&!accepted;tries++){const S=U.map(r=>Float64Array.from(r)),b=Float64Array.from(gc);for(let i=0;i<NC;i++)S[i][i]+=lam*(U[i][i]+1e-9);const Vi=new Array(np);
   for(let p=0;p<np;p++){const V=Vp[p].map(r=>r.slice());for(let a=0;a<3;a++)V[a][a]+=lam*V[a][a]+1e-12;Vi[p]=inv3(V);if(!Vi[p])continue;const ks=byP[p].filter(k=>Wk[k]);
    const WV=ks.map(k=>Wk[k].W.map(row=>[0,1,2].map(j=>row[0]*Vi[p][0][j]+row[1]*Vi[p][1][j]+row[2]*Vi[p][2][j])));
    for(let x=0;x<ks.length;x++){const A=Wk[ks[x]],WVa=WV[x];for(let a=0;a<A.ids.length;a++){b[A.ids[a]]-=WVa[a][0]*gp[p][0]+WVa[a][1]*gp[p][1]+WVa[a][2]*gp[p][2];
      for(let y=0;y<ks.length;y++){const B=Wk[ks[y]];for(let c=0;c<B.ids.length;c++)S[A.ids[a]][B.ids[c]]-=WVa[a][0]*B.W[c][0]+WVa[a][1]*B.W[c][1]+WVa[a][2]*B.W[c][2]}}}}
   const dc=NC?cholSolve(S,b):new Float64Array(0);if(!dc){lam*=10;continue}
   const C2=cams.map((C,c)=>{const base=cp(c);if(base<0)return C;return {R:mul3(rodrigues([dc[base],dc[base+1],dc[base+2]]),C.R),t:[C.t[0]+dc[base+3],C.t[1]+dc[base+4],C.t[2]+dc[base+5]]}}),f2=refineF?f+dc[fi]:f;
   const P2=pts.map((X,p)=>{if(!Vi[p])return X;const r=gp[p].slice();for(const k of byP[p]){const A=Wk[k];if(!A)continue;for(let a=0;a<A.ids.length;a++)for(let j=0;j<3;j++)r[j]-=A.W[a][j]*dc[A.ids[a]]}const d=mv3(Vi[p],r);return [X[0]+d[0],X[1]+d[1],X[2]+d[2]]});
   const nw=f2>.1&&f2<5?cost(C2,P2,f2):Infinity;if(nw<cur){const done=(cur-nw)/cur<1e-7;cams=C2;pts=P2;f=f2;cur=nw;lam=Math.max(1e-7,lam/5);accepted=true;if(done)it=iters}else lam*=10}
  if(!accepted)break}
 return {cams,pts,f,cost:cur}}

// ---------- sequential KLT tracking (long, sub-pixel tracks through photos taken in order) ----------
const bil=(g,w,x,y)=>{const ix=x|0,iy=y|0,fx=x-ix,fy=y-iy,i=iy*w+ix;return (g[i]*(1-fx)+g[i+1]*fx)*(1-fy)+(g[i+w]*(1-fx)+g[i+w+1]*fx)*fy};
// Affine Lucas-Kanade with a brightness offset: template around p in image A, warp q + M (u,v) into image B.
export function lkAffine(A,B,GB,p,q,M,win){const {w}=A,T=[],U=[];for(let v=-win;v<=win;v++)for(let u=-win;u<=win;u++){T.push(bil(A.g,w,p[0]+u,p[1]+v));U.push([u,v])}let x=q[0],y=q[1],a=M[0][0],b=M[0][1],c=M[1][0],d=M[1][1],off=0,gain=1;const n=T.length,lim=win*1.5+2;
 // translation (+offset) first, then the full affine warp: an affine fit from a rough start diverges on small patches
 for(let it=0;it<30;it++){const aff=true,H=Array.from({length:8},()=>new Array(8).fill(0)),g=new Array(8).fill(0);for(let k=0;k<n;k++){const [u,v]=U[k],X=x+a*u+b*v,Y=y+c*u+d*v;if(X<1||Y<1||X>=B.w-2||Y>=B.h-2)return null;
   // photometric gain and offset: a face turned towards or away from the light changes brightness (turntable)
   const e=bil(B.g,B.w,X,Y)-gain*T[k]-off,gx=bil(GB.gx,B.w,X,Y),gy=bil(GB.gy,B.w,X,Y),J=[gx,gy,gx*u,gx*v,gy*u,gy*v,-1,-T[k]];for(let i=0;i<8;i++){g[i]-=J[i]*e;for(let j=i;j<8;j++)H[i][j]+=J[i]*J[j]}}
  for(let i=0;i<8;i++){for(let j=0;j<i;j++)H[i][j]=H[j][i];H[i][i]*=1.0001;H[i][i]+=1e-9}const s=cholSolve(H,g);if(!s)return null;{const L=Math.hypot(s[0],s[1]),k1=L>1?1/L:1,k2=Math.min(1,.05/Math.max(1e-12,Math.abs(s[2]),Math.abs(s[3]),Math.abs(s[4]),Math.abs(s[5])));x+=k1*s[0];y+=k1*s[1];a+=k2*s[2];b+=k2*s[3];c+=k2*s[4];d+=k2*s[5];off+=s[6];gain=Math.max(.5,Math.min(2,gain+s[7]))}if(Math.hypot(x-q[0],y-q[1])>lim*4)return null;if(aff&&Math.abs(s[0])+Math.abs(s[1])<.005)break}
 const det=a*d-b*c;if(det<.4||det>2.5){return null}let st=0,sw=0,stt=0,sww=0,stw=0;for(let k=0;k<n;k++){const [u,v]=U[k],val=bil(B.g,B.w,x+a*u+b*v,y+c*u+d*v),t=T[k];st+=t;sw+=val;stt+=t*t;sww+=val*val;stw+=t*val}
 const vt=stt-st*st/n,vw=sww-sw*sw/n,ncc=(stw-st*sw/n)/Math.sqrt(vt*vw+1e-9);return ncc>.75?{x,y,M:[[a,b],[c,d]],ncc}:null}
function corners(B,G,exist,{max,minDist,margin,mask=null}){const {w,h}=B,R=new Float32Array(w*h);for(let y=margin;y<h-margin;y++)for(let x=margin;x<w-margin;x++){if(mask&&!mask[y*w+x])continue;let sa=0,sb=0,sc=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const i=(y+dy)*w+x+dx,gx=G.gx[i],gy=G.gy[i];sa+=gx*gx;sb+=gx*gy;sc+=gy*gy}R[y*w+x]=(sa+sc)/2-Math.sqrt(((sa-sc)/2)**2+sb*sb)}
 const cand=[];for(let y=margin;y<h-margin;y++)for(let x=margin;x<w-margin;x++){const v=R[y*w+x];if(v<3)continue;if(v<R[y*w+x-1]||v<R[y*w+x+1]||v<R[(y-1)*w+x]||v<R[(y+1)*w+x])continue;cand.push([v,x,y])}cand.sort((a,b)=>b[0]-a[0]);
 const cs=minDist,gw=Math.ceil(w/cs),occ=new Uint8Array(gw*Math.ceil(h/cs)),mark=(x,y)=>{const cx=(x/cs)|0,cy=(y/cs)|0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=cx+i,Y=cy+j;if(X>=0&&Y>=0&&X<gw&&Y<occ.length/gw)occ[Y*gw+X]=1}};for(const p of exist)mark(p.x,p.y);const out=[];
 for(const [,x,y] of cand){if(out.length>=max)break;const ci=((y/cs)|0)*gw+((x/cs)|0);if(occ[ci])continue;mark(x,y);out.push([x,y])}return out}
// images: gray {g,w,h}; F: descriptor features; M: verified descriptor matches per pair "i,j" (used to predict where each point moves).
export function trackSequence(images,F,M,{maxPts=1200,minDist=7,win=6,progress=()=>{},mask=null}={}){const n=images.length,B=images.map(im=>({g:blur(im.g,im.w,im.h,1),w:im.w,h:im.h})),G=B.map(({g,w,h})=>{const gx=new Float32Array(w*h),gy=new Float32Array(w*h);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;gx[i]=(g[i+1]-g[i-1])/2;gy[i]=(g[i+w]-g[i-w])/2}return {gx,gy}});
 const pts=Array.from({length:n},()=>({x:[],y:[]})),tracks=[],margin=win+3;let active=[];const add=(i,x,y,tid)=>{const k=pts[i].x.length;pts[i].x.push(x);pts[i].y.push(y);tracks[tid].push([i,k]);return k};
 for(const [x,y] of corners(B[0],G[0],[],{max:maxPts,minDist,margin,mask:mask?.[0]})){const tid=tracks.length;tracks.push([]);add(0,x,y,tid);active.push({tid,x,y,M:[[1,0],[0,1]]})}
 for(let i=0;i<n;i++){const j=(i+1)%n;if(j===0&&n<4)break;progress('Tracking points '+(i+1)+' / '+n+'…');const P=M.get(Math.min(i,j)+','+Math.max(i,j));let next=[];
  if(P){const ab=P.i===i,mm=P.m.map(([a,b])=>{const [u,v]=ab?[a,b]:[b,a];return [F[i].x[u],F[i].y[u],F[j].x[v],F[j].y[v],F[j].angle[v]-F[i].angle[u],F[j].scale[v]/F[i].scale[u]]}),cs=48,grid=new Map();mm.forEach((m,k)=>{const key=((m[0]/cs)|0)+','+((m[1]/cs)|0);let c=grid.get(key);if(!c)grid.set(key,c=[]);c.push(k)});
   for(const p of active){const near=[];const cx=(p.x/cs)|0,cy=(p.y/cs)|0;for(let r=1;r<=3&&near.length<8;r++){near.length=0;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const c=grid.get((cx+dx)+','+(cy+dy));if(c)for(const k of c)near.push(k)}}if(!near.length){continue}
    near.sort((a,b)=>Math.hypot(mm[a][0]-p.x,mm[a][1]-p.y)-Math.hypot(mm[b][0]-p.x,mm[b][1]-p.y));const K=near.slice(0,10),hyp=[];
    if(K.length>=6){const rows=K.map(k=>[mm[k][0]-p.x,mm[k][1]-p.y,1]),fit=col=>{const AtA=[[0,0,0],[0,0,0],[0,0,0]],Atb=[0,0,0];rows.forEach((r,t)=>{const bv=mm[K[t]][col];for(let a=0;a<3;a++){Atb[a]+=r[a]*bv;for(let c=0;c<3;c++)AtA[a][c]+=r[a]*r[c]}});const I=inv3(AtA);return I?mv3(I,Atb):null},fx=fit(2),fy=fit(3);
     if(fx&&fy){const Mx=[[fx[0],fx[1]],[fy[0],fy[1]]],dt=Mx[0][0]*Mx[1][1]-Mx[0][1]*Mx[1][0];if(dt>.4&&dt<2.5)hyp.push([[fx[2],fy[2]],Mx])}}
    {// similarity from the matched descriptors' orientation and scale change, translation from the nearest match
     const k0=K[0],cs2=K.map(k=>Math.cos(mm[k][4])).reduce((s,v)=>s+v,0),sn2=K.map(k=>Math.sin(mm[k][4])).reduce((s,v)=>s+v,0),th=Math.atan2(sn2,cs2),sc2=K.map(k=>mm[k][5]).sort((a,b)=>a-b)[K.length>>1],co=Math.cos(th)*sc2,si=Math.sin(th)*sc2,Mx=[[co,-si],[si,co]],dx=p.x-mm[k0][0],dy=p.y-mm[k0][1];
     hyp.push([[mm[k0][2]+co*dx-si*dy,mm[k0][3]+si*dx+co*dy],Mx])}
    let r=null,Mx=null;for(const [q,M0] of hyp){r=lkAffine(B[i],B[j],G[j],[p.x,p.y],q,M0,win);if(r){Mx=M0;break}}
    if(!r||r.x<margin||r.y<margin||r.x>=B[j].w-margin||r.y>=B[j].h-margin)continue;
    // backward check
    const iM=(()=>{const [[a,b],[c,d]]=r.M,dt=a*d-b*c;return [[d/dt,-b/dt],[-c/dt,a/dt]]})(),bk=lkAffine(B[j],B[i],G[i],[r.x,r.y],[p.x,p.y],iM,win);if(!bk||Math.hypot(bk.x-p.x,bk.y-p.y)>1){continue}next.push({tid:p.tid,x:r.x,y:r.y})}}
  if(j===0){// close the loop: tracks arriving back in the first photo join the tracks that started there
   const own=new Map();tracks.forEach((t,tid)=>{for(const [im,k] of t)if(im===0)own.set(k,tid)});
   for(const p of next){let best=-1,bd=1.2;for(let k=0;k<pts[0].x.length;k++){const d=Math.hypot(pts[0].x[k]-p.x,pts[0].y[k]-p.y);if(d<bd){bd=d;best=k}}const t=tracks[p.tid];if(t.some(([im])=>im===0))continue;
    if(best>=0){const o=own.get(best);if(o!==undefined&&o!==p.tid){const imgs=new Set(tracks[o].map(([im])=>im));if(t.every(([im])=>!imgs.has(im))){for(const ob of t)tracks[o].push(ob);tracks[p.tid]=[]}continue}}add(0,p.x,p.y,p.tid)}
   break}
  for(const p of next)add(j,p.x,p.y,p.tid);active=next;
  if(active.length<maxPts*.85)for(const [x,y] of corners(B[j],G[j],active,{max:maxPts-active.length,minDist,margin,mask:mask?.[j]})){const tid=tracks.length;tracks.push([]);add(j,x,y,tid);active.push({tid,x,y})}}
 return {pts,tracks:tracks.filter(t=>t.length>=2)}}

// ---------- incremental reconstruction ----------
// images: [{g,w,h}] gray; opts.f0: focal guess (normalised to max side). Returns cameras (null if unregistered), sparse points, focal, report.
// RC21 turntable: with a fixed camera the desk, walls and everything else that does not turn stay at the same pixels.
// Pixels whose brightness hardly changes over the whole sequence are background; only the turning object is used.
export function staticMask(images,{tol=2,thr=14}={}){const n=images.length,{w,h}=images[0];if(images.some(im=>im.w!==w||im.h!==h))throw new Error('Turntable photos must all have the same size (same camera, no zoom).');
 // a pixel is still when, in most photos, it matches the first photo within a shift of ±tol px (hand-held photos never line up exactly)
 const ref=images[0].g,cnt=new Uint16Array(w*h);for(let k=1;k<n;k++){const g=images[k].g;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=g[y*w+x];let best=1e9;for(let dy=-tol;dy<=tol&&best>thr;dy++){const Y=y+dy;if(Y<0||Y>=h)continue;for(let dx=-tol;dx<=tol;dx++){const X=x+dx;if(X<0||X>=w)continue;const d=Math.abs(v-ref[Y*w+X]);if(d<best)best=d}}
   // and the first photo matches photo k the same way (the object may have left this pixel in photo k)
   if(best>thr)cnt[y*w+x]++;else{const r=ref[y*w+x];let b2=1e9;for(let dy=-tol;dy<=tol&&b2>thr;dy++){const Y=y+dy;if(Y<0||Y>=h)continue;for(let dx=-tol;dx<=tol;dx++){const X=x+dx;if(X<0||X>=w)continue;const d=Math.abs(r-g[Y*w+X]);if(d<b2)b2=d}}if(b2>thr)cnt[y*w+x]++}}}
 const m0=new Uint8Array(w*h),need=Math.max(1,Math.ceil(.15*(n-1)));for(let i=0;i<w*h;i++)m0[i]=cnt[i]>=need?1:0;
 // thin bands (parallax along the edge between desk and wall) are not the object: open by 3 px before growing
 {const e=new Uint8Array(w*h),E=3;for(let y=E;y<h-E;y++)for(let x=E;x<w-E;x++){let ok=1;for(let dy=-E;dy<=E&&ok;dy++)for(let dx=-E;dx<=E;dx++)if(!m0[(y+dy)*w+x+dx]){ok=0;break}e[y*w+x]=ok}m0.set(e)}
 const mask=new Uint8Array(w*h),R=7;for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(!m0[y*w+x])continue;for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h)mask[Y*w+X]=1}}
 let mv=0;for(const v of mask)mv+=v;return {mask,w,h,moving:mv/(w*h),thr}}
// RC22 hand-held turntable: the phone is held by hand, so the still background shifts a little between photos.
// Each photo is aligned to the first one by a similarity fitted (RANSAC) to features near the frame border, where the
// background is; then the still parts line up again and staticMask can find them. A plain background has no features and
// needs no alignment (it gives no false features either), so such photos are left as they are.
// homography from >= 4 point pairs (normalised DLT, least squares through the 8x8 normal equations, h33 = 1)
function homography(P){const n=P.length;let mx=0,my=0,mu=0,mv=0;for(const p of P){mx+=p[0];my+=p[1];mu+=p[2];mv+=p[3]}mx/=n;my/=n;mu/=n;mv/=n;let sx=0,su=0;for(const p of P){sx+=Math.hypot(p[0]-mx,p[1]-my);su+=Math.hypot(p[2]-mu,p[3]-mv)}const ka=Math.SQRT2*n/(sx||1),kb=Math.SQRT2*n/(su||1);
 const A=Array.from({length:8},()=>new Array(8).fill(0)),b=new Array(8).fill(0);for(const p of P){const x=(p[0]-mx)*ka,y=(p[1]-my)*ka,u=(p[2]-mu)*kb,v=(p[3]-mv)*kb;for(const [r,t] of [[[x,y,1,0,0,0,-u*x,-u*y],u],[[0,0,0,x,y,1,-v*x,-v*y],v]])for(let i=0;i<8;i++){b[i]+=r[i]*t;for(let j=0;j<8;j++)A[i][j]+=r[i]*r[j]}}
 for(let i=0;i<8;i++)A[i][i]+=1e-12;const hh=cholSolve(A,b);if(!hh)return null;const H=[[hh[0],hh[1],hh[2]],[hh[3],hh[4],hh[5]],[hh[6],hh[7],1]];
 // undo the normalisation: H = Tb^-1 * Hn * Ta
 const Ta=[[ka,0,-ka*mx],[0,ka,-ka*my],[0,0,1]],Tbi=[[1/kb,0,mu],[0,1/kb,mv],[0,0,1]],mul=(X,Y)=>X.map(r=>[0,1,2].map(j=>r[0]*Y[0][j]+r[1]*Y[1][j]+r[2]*Y[2][j]));return mul(mul(Tbi,H),Ta)}
const happly=(H,x,y)=>{const z=H[2][0]*x+H[2][1]*y+H[2][2];return [(H[0][0]*x+H[0][1]*y+H[0][2])/z,(H[1][0]*x+H[1][1]*y+H[1][2])/z]};
function hinv(M){const [a,b,c]=M[0],[d,e,f]=M[1],[g,h,i]=M[2],A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,D=a*A+b*B+c*C;return [[A/D,-(b*i-c*h)/D,(b*f-c*e)/D],[B/D,(a*i-c*g)/D,-(a*f-c*d)/D],[C/D,-(a*h-b*g)/D,(a*e-b*d)/D]]}
// RC22 hand-held turntable: the phone is held by hand, so the still background shifts a little between photos.
// Each photo is aligned to the first one by a homography fitted (RANSAC) to features near the frame border, where the
// background is (a wall, the desk: planes, which a homography maps exactly); then the still parts line up again and
// staticMask can find them. A plain background has no features and needs no alignment (it gives no false features either).
export function stabilize(images){const ref=images[0],{w,h}=ref,band=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)band[y*w+x]=x<.2*w||x>.8*w||y<.2*h||y>.8*h?1:0;
 const F0=detectFeatures(ref,{max:900,mask:band});let aligned=0,shift=0;const out=[ref],Hs=[null];
 for(let i=1;i<images.length;i++){const im=images[i];if(F0.n<12){out.push(im);Hs.push(null);continue}const Fi=detectFeatures(im,{max:900,mask:band}),m=matchFeatures(Fi,F0).map(([p,q])=>[Fi.x[p],Fi.y[p],F0.x[q],F0.y[q]]);let best=null,bn=0;
  const inl=H=>m.filter(p=>{const q=happly(H,p[0],p[1]);return Math.hypot(q[0]-p[2],q[1]-p[3])<1.5});
  if(m.length>=12)for(let it=0;it<500;it++){const S=[0,1,2,3].map(()=>m[(rnd()*m.length)|0]);const H=homography(S);if(!H)continue;const c=happly(H,w/2,h/2);if(!isFinite(c[0])||Math.hypot(c[0]-w/2,c[1]-h/2)>.25*w)continue;const k=inl(H).length;if(k>bn){bn=k;best=H}}
  if(!best||bn<12){out.push(im);Hs.push(null);continue}for(let r=0;r<2;r++){const H=homography(inl(best));if(H)best=H}
  // resample photo i in the frame of the first photo (outside: the first photo's pixels)
  const Hi=hinv(best),g=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const [sx,sy]=happly(Hi,x,y);if(!(sx>=0&&sy>=0&&sx<=w-2&&sy<=h-2)){g[y*w+x]=ref.g[y*w+x];continue}const ix=sx|0,iy=sy|0,fx=sx-ix,fy=sy-iy,j=iy*w+ix;g[y*w+x]=(im.g[j]*(1-fx)+im.g[j+1]*fx)*(1-fy)+(im.g[j+w]*(1-fx)+im.g[j+w+1]*fx)*fy}
  const c=happly(best,w/2,h/2);shift=Math.max(shift,Math.hypot(c[0]-w/2,c[1]-h/2));out.push({g,w,h});Hs.push(best);aligned++}
 return {images:out,Hs,aligned,shift}}
function keepMasked(F,mask,w){const keep=[];for(let k=0;k<F.n;k++)if(mask[Math.round(F.y[k])*w+Math.round(F.x[k])])keep.push(k);const desc=new Uint32Array(8*keep.length);keep.forEach((k,i)=>desc.set(F.desc.subarray(8*k,8*k+8),8*i));
 return {n:keep.length,x:Float32Array.from(keep,k=>F.x[k]),y:Float32Array.from(keep,k=>F.y[k]),scale:Float32Array.from(keep,k=>F.scale[k]),angle:Float32Array.from(keep,k=>F.angle[k]),desc}}
export function reconstructSparse(images,{f0=.8,progress=()=>{},maxFeatures=1500,window=3,turntable=false}={}){seed=12345;const n=images.length,S=images.map(im=>Math.max(im.w,im.h));
 let SM=null,ST=null;if(turntable){progress('Lining up the photos on the background…');if(images.some(im=>im.w!==images[0].w||im.h!==images[0].h))throw new Error('Turntable photos must all have the same size (same camera, no zoom).');ST=stabilize(images);seed=12345;progress('Separating the turning object from the still background…');SM=staticMask(ST.images);
  // the mask was found on the aligned photos; carry it back to each original photo (the photos themselves stay untouched)
  SM.masks=images.map((im,i)=>{const H=ST.Hs[i];if(!H)return SM.mask;const {w,h}=im,m=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const [u,v]=happly(H,x,y),X=Math.round(u),Y=Math.round(v);m[y*w+x]=X>=0&&Y>=0&&X<w&&Y<h?SM.mask[Y*w+X]:0}return m});if(SM.moving<.01)throw new Error('Nothing moved between the photos: turn the object a little (10–15°) between shots, without moving the phone.');if(SM.moving>.85)throw new Error('Almost the whole picture changes between photos: keep the phone in the same place and pointed at the object, and turn only the object.')}
 // RC25 turntable: a point that sits at the same background position in two photos did not turn with the object (paper edge,
 // shadow, blinking lights near the object inside the mask margin). Such matches make the geometry degenerate: drop them.
 const toRef=(i,x,y)=>ST&&ST.Hs[i]?happly(ST.Hs[i],x,y):[x,y],still=(i,xi,yi,j,xj,yj)=>{const a=toRef(i,xi,yi),b=toRef(j,xj,yj);return Math.hypot(a[0]-b[0],a[1]-b[1])<2.5};
 progress('Finding features…');let F=images.map((im,i)=>detectFeatures(im,{max:maxFeatures,mask:SM?.masks[i]}));if(SM)F=F.map((x,i)=>keepMasked(x,SM.masks[i],SM.w));const norm=(i,k)=>[(F[i].x[k]-images[i].w/2+.5)/S[i],(F[i].y[k]-images[i].h/2+.5)/S[i]];
 // pair selection: neighbours in capture order (wrapping), plus every 3rd image against all others for loop closure
 const pairs=new Set();for(let i=0;i<n;i++)for(let d=1;d<=Math.min(window,n-1);d++){const j=(i+d)%n;pairs.add(Math.min(i,j)+','+Math.max(i,j))}if(n<=16)for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)pairs.add(i+','+j);
 const M=new Map();let pk=0;for(const key of pairs){progress('Matching photos ('+(++pk)+' / '+pairs.size+')…');const [i,j]=key.split(',').map(Number),m=SM?matchFeatures(F[i],F[j]).filter(([a,b])=>!still(i,F[i].x[a],F[i].y[a],j,F[j].x[b],F[j].y[b])):matchFeatures(F[i],F[j]);if(m.length<20)continue;
  const P1=m.map(([a])=>norm(i,a).map(v=>v/f0)),P2=m.map(([,b])=>norm(j,b).map(v=>v/f0)),thr=2.5/Math.max(S[i],S[j])/f0,r=ransacEssential(P1,P2,thr,300);if(!r||r.inliers.length<20)continue;
  const PA=Array.from({length:F[i].n},(_,k)=>norm(i,k).map(v=>v/f0)),PB=Array.from({length:F[j].n},(_,k)=>norm(j,k).map(v=>v/f0)),g=guidedMatch(F[i],F[j],PA,PB,r.E,thr);M.set(key,{i,j,m:g.length>r.inliers.length?g:r.inliers.map(k=>m[k]),E:r.E})}
 if(!M.size)throw new Error(turntable?'No photo pair could be matched. In turntable mode the object itself needs visible texture (print, labels, stickers or marked tape), and only small turns (10–15°) between photos.':'No photo pair could be matched. Use a textured object or put it on a patterned surface (newspaper, printed cloth), and keep a large overlap between consecutive photos.');
 const TR=trackSequence(images,F,M,{progress,mask:SM?.masks});
 // RC25 turntable: real photos turn the object more between shots than point tracking follows; also chain the verified
 // pairwise matches into tracks (union-find), as classic structure from motion does
 if(SM){const off=TR.pts.map((p,i)=>{const o=p.x.length;for(let k=0;k<F[i].n;k++){p.x.push(F[i].x[k]);p.y.push(F[i].y[k])}return o}),id=(i,k)=>i*1e6+k,par=new Map(),find=x=>{while(par.has(x)&&par.get(x)!==x){const g=par.get(par.get(x))??par.get(x);par.set(x,g);x=g}return x};
  for(const P of M.values())for(const [a,b] of P.m){const u=id(P.i,a),v=id(P.j,b);if(!par.has(u))par.set(u,u);if(!par.has(v))par.set(v,v);const ru=find(u),rv=find(v);if(ru!==rv)par.set(ru,rv)}
  const comp=new Map();for(const x of par.keys()){const r=find(x);if(!comp.has(r))comp.set(r,[]);comp.get(r).push(x)}
  for(const c of comp.values()){if(c.length<2)continue;const ims=c.map(x=>Math.floor(x/1e6));if(new Set(ims).size!==ims.length)continue;TR.tracks.push(c.map(x=>{const i=Math.floor(x/1e6);return [i,off[i]+x%1e6]}).sort((p,q)=>p[0]-q[0]))}}
 const TP=TR.pts,tracks=SM?TR.tracks.filter(tk=>tk.some(([i,k],q)=>q>0&&!still(tk[0][0],TR.pts[tk[0][0]].x[tk[0][1]],TR.pts[tk[0][0]].y[tk[0][1]],i,TR.pts[i].x[k],TR.pts[i].y[k]))):TR.tracks,normT=(i,k)=>[(TP[i].x[k]-images[i].w/2+.5)/S[i],(TP[i].y[k]-images[i].h/2+.5)/S[i]];
 const trackOf=Array.from({length:n},()=>new Map());tracks.forEach((tk,ti)=>{for(const [i,k] of tk)trackOf[i].set(k,ti)});
 // initial pair: many inliers and enough parallax
 let init=null,bestScore=0;for(const P of M.values()){const P1=P.m.map(([a])=>norm(P.i,a)),P2=P.m.map(([,b])=>norm(P.j,b));let par=0;const ds=P1.map((p,k)=>Math.hypot(p[0]-P2[k][0],p[1]-P2[k][1])).sort((a,b)=>a-b);par=ds[ds.length>>1];const score=P.m.length*Math.min(1,par/.05);if(score>bestScore){bestScore=score;init=P}}
 const cams=new Array(n).fill(null);let f=f0;const X=new Array(tracks.length).fill(null);
 {const {i,j,m}=init,P1=m.map(([a])=>norm(i,a).map(v=>v/f)),P2=m.map(([,b])=>norm(j,b).map(v=>v/f)),pose=poseFromE(init.E,P1,P2,[...m.keys()]);cams[i]={R:[[1,0,0],[0,1,0],[0,0,1]],t:[0,0,0]};cams[j]={R:pose.R,t:pose.t}}
 const gauge=init.i;
 const triangulateNew=(gatePx=4)=>{let added=0;tracks.forEach((tk,ti)=>{if(X[ti])return;const vis=tk.filter(([i])=>cams[i]);if(vis.length<2)return;const ob=vis.map(([i,k])=>{const p=normT(i,k);return [cams[i].R,cams[i].t,p[0]/f,p[1]/f]}),P=triangulate(ob);if(!P)return;
   let ok=true,maxAng=0;const C=vis.map(([i])=>{const R=cams[i].R,t=cams[i].t;return mv3(tr3(R),t).map(v=>-v)});for(const [i,k] of vis){const r=projectR(cams[i].R,cams[i].t,f,P),p=normT(i,k);if(!r||Math.hypot(r[0]-p[0],r[1]-p[1])>gatePx/S[i]){ok=false;break}}
   if(!ok)return;for(let a=0;a<C.length;a++)for(let b=a+1;b<C.length;b++){const u=nrm([P[0]-C[a][0],P[1]-C[a][1],P[2]-C[a][2]]),v=nrm([P[0]-C[b][0],P[1]-C[b][1],P[2]-C[b][2]]);maxAng=Math.max(maxAng,Math.acos(Math.min(1,dot(u,v))))}if(maxAng<1.5*Math.PI/180)return;X[ti]=P;added++});return added};
 const ba=(iters=8,refineF=false,gatePx=4)=>{const idx=[],pts=[],obs=[];X.forEach((P,ti)=>{if(!P)return;const vis=tracks[ti].filter(([i])=>cams[i]);if(vis.length<2)return;const p=pts.length;pts.push(P);idx.push(ti);for(const [i,k] of vis){const q=normT(i,k);obs.push({c:i,p,x:q[0],y:q[1]})}});
   const reg=[];cams.forEach((c,i)=>{if(c)reg.push(i)});const map=new Map(reg.map((i,k)=>[i,k]));const r=bundleAdjust(reg.map(i=>cams[i]),pts,obs.map(o=>({...o,c:map.get(o.c)})),f,{iters,refineF,fixed:map.get(gauge),delta:2/Math.max(...S)});
   reg.forEach((i,k)=>cams[i]=r.cams[k]);idx.forEach((ti,k)=>X[ti]=r.pts[k]);f=r.f;
   // drop outlier observations' points
   let removed=0;X.forEach((P,ti)=>{if(!P)return;for(const [i,k] of tracks[ti]){if(!cams[i])continue;const q=normT(i,k),pr=projectR(cams[i].R,cams[i].t,f,P);if(!pr||Math.hypot(pr[0]-q[0],pr[1]-q[1])>gatePx/S[i]){X[ti]=null;removed++;break}}});return removed};
 triangulateNew();ba(10);progress('Registered 2 / '+n+' photos…');
 // register remaining images
 const failedAt=new Array(n).fill(-1);for(let round=0;round<3*n;round++){const nreg=cams.filter(Boolean).length;let best=-1,bc=0;for(let i=0;i<n;i++){if(cams[i]||failedAt[i]===nreg)continue;let c=0;for(const ti of trackOf[i].values())if(X[ti])c++;if(c>bc){bc=c;best=i}}if(best<0||bc<12)break;
  const i=best,Xs=[],ps=[];for(const [k,ti] of trackOf[i]){if(!X[ti])continue;Xs.push(X[ti]);ps.push(normT(i,k))}const thr=4/S[i];let cand=[];
  // candidates: relative pose from each registered neighbour's essential matrix (scale from known points), and the neighbours' own poses
  for(const P of M.values()){const other=P.i===i?P.j:P.j===i?P.i:-1;if(other<0||!cams[other])continue;cand.push({R:cams[other].R,t:cams[other].t});
   const ab=P.i===other,Pa=P.m.map(([a,b])=>norm(other,ab?a:b).map(v=>v/f)),Pb=P.m.map(([a,b])=>norm(i,ab?b:a).map(v=>v/f)),E=ab?P.E:tr3(P.E),rel=poseFromE(E,Pa,Pb,[...P.m.keys()]);if(!rel)continue;
   const Rn=mul3(rel.R,cams[other].R);const sk=[];for(let k=0;k<Xs.length;k++){const q=mv3(rel.R,mv3(cams[other].R,Xs[k]).map((v,a)=>v+cams[other].t[a])),r=[ps[k][0]/f,ps[k][1]/f,1],a=cross(r,q),b=cross(r,rel.t),bb=dot(b,b);if(bb>1e-12)sk.push(-dot(a,b)/bb)}sk.sort((x,y)=>x-y);const s=sk.length?sk[sk.length>>1]:1;
   cand.push({R:Rn,t:mv3(rel.R,cams[other].t).map((v,a)=>v+s*rel.t[a])})}
  let bestPose=null,bestIn={c:0};for(const c0 of cand){const r=robustPose(c0.R,c0.t,f,Xs,ps,thr);const ci=countInliers(r.R,r.t,f,Xs,ps,thr);if(ci.c>bestIn.c){bestIn=ci;bestPose=r}}
  if(!bestPose||bestIn.c<Math.max(12,.2*Xs.length)){failedAt[i]=nreg;continue}
  cams[i]=bestPose;triangulateNew();ba(8,nreg>=8);triangulateNew();const reg=cams.filter(Boolean).length;progress('Registered '+reg+' / '+n+' photos…')}
 triangulateNew();ba(10,true);
 // final rounds: re-triangulate every track with a shrinking gate and bundle-adjust (the KLT tracks close the loop around the object)
 for(const gate of [20,8,3]){progress('Refining cameras (gate '+gate+' px)…');X.fill(null);triangulateNew(gate);ba(15,true,gate)}
 const reg=cams.map((c,i)=>c?i:-1).filter(i=>i>=0);let e2=0,no=0;X.forEach((P,ti)=>{if(!P)return;for(const [i,k] of tracks[ti]){if(!cams[i])continue;const q=normT(i,k),pr=projectR(cams[i].R,cams[i].t,f,P);if(pr){e2+=((pr[0]-q[0])**2+(pr[1]-q[1])**2)*S[i]*S[i];no++}}});
 // keep well-conditioned points only: >= 3 views, wide triangulation angle, small reprojection error
 const points=[],pointViews=[];X.forEach((P,ti)=>{if(!P)return;const vis=tracks[ti].filter(([i])=>cams[i]);if(vis.length<3)return;let ok=true,maxAng=0;const Cs=vis.map(([i])=>mv3(tr3(cams[i].R),cams[i].t).map(v=>-v));
  for(const [i,k] of vis){const q=normT(i,k),pr=projectR(cams[i].R,cams[i].t,f,P);if(!pr||Math.hypot(pr[0]-q[0],pr[1]-q[1])>2/S[i]){ok=false;break}}if(!ok)return;
  for(let a=0;a<Cs.length;a++)for(let b=a+1;b<Cs.length;b++){const u=nrm([P[0]-Cs[a][0],P[1]-Cs[a][1],P[2]-Cs[a][2]]),v=nrm([P[0]-Cs[b][0],P[1]-Cs[b][1],P[2]-Cs[b][2]]);maxAng=Math.max(maxAng,Math.acos(Math.min(1,dot(u,v))))}if(maxAng<5*Math.PI/180)return;
  points.push(P);pointViews.push(vis.map(([i])=>i))});
 return {cams,f,points,pointViews,regions:SM?.masks,report:{aligned:ST?ST.aligned:undefined,photos:n,registered:reg.length,points:points.length,rmsPx:no?+Math.sqrt(e2/no).toFixed(2):null,pairs:M.size,tracks:tracks.length,longTracks:tracks.filter(t=>t.length>=4).length,features:Math.round(F.reduce((s,x)=>s+x.n,0)/n)}}}
