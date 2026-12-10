// Photo scan: 3D reconstruction from ordinary phone photos of an object standing on a printed marker mat.
// Pipeline (all in the browser, no server): marker detection -> plane homography per photo -> focal length
// (shared by all photos) and camera pose -> object silhouette against the white paper -> voxel carving
// (visual hull) -> surface-nets mesh -> Taubin smoothing. The mat gives metric scale (mm) and the Z-up bed.
// Limits: a visual hull cannot see concavities (cup interior, blind holes); the object must contrast with white paper.

// ---------- marker mat (A4 portrait, millimetres; paper u right, v down; mat frame x right, y up, z up, origin = sheet centre) ----------
export const SHEET={w:210,h:297},MARKER=30,CELL=MARKER/6;
export const MARKERS=[[27,27],[105,27],[183,27],[183,148.5],[183,270],[105,270],[27,270],[27,148.5]].map(([u,v],id)=>({id,u,v}));
// Object area (mat frame): inside the marker ring.
export const AREA={x0:-58,x1:58,y0:-101,y1:101};
const ham=(a,b)=>{let x=a^b,n=0;while(x){n+=x&1;x>>>=1}return n};
const rot=c=>{let r=0;for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(c>>((3-j)*4+i)&1)r|=1<<(i*4+j);return r};
const rots=c=>{const a=[c];for(let k=1;k<4;k++)a.push(rot(a[k-1]));return a};
// Deterministic 4x4-bit codes, pairwise Hamming distance >= 5 including all rotations (no self-similar codes).
export const CODES=(()=>{const out=[];let s=0x2545f491;while(out.length<MARKERS.length){s=(Math.imul(s,1103515245)+12345)>>>0;const c=(s>>>8)&0xffff,R=rots(c),n=ham(c,0);if(n<6||n>10||R.slice(1).some(r=>ham(r,c)<5))continue;if(out.every(o=>rots(o).every(r=>ham(r,c)>=5)))out.push(c)}return out})();
export const matPoint=(u,v)=>[u-SHEET.w/2,SHEET.h/2-v];
export function markerCorners(m){const h=MARKER/2;return [[m.u-h,m.v-h],[m.u+h,m.v-h],[m.u+h,m.v+h],[m.u-h,m.v+h]].map(([u,v])=>matPoint(u,v))}
export function markerCell(m,row,col){if(row===0||col===0||row===5||col===5)return 1;return CODES[m.id]>>((row-1)*4+(col-1))&1}
export function matSVG(){let s='<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="#fff"/>';
 for(const m of MARKERS)for(let r=0;r<6;r++)for(let c=0;c<6;c++)if(markerCell(m,r,c))s+='<rect x="'+(m.u-15+c*CELL)+'" y="'+(m.v-15+r*CELL)+'" width="'+(CELL+.02)+'" height="'+(CELL+.02)+'"/>';
 s+='<g stroke="#888" stroke-width=".3" fill="none">'+[[47,47],[163,47],[163,250],[47,250]].map(([u,v],i)=>'<path d="M'+(u+(i%3?-6:6))+' '+v+'H'+u+'V'+(v+(i<2?6:-6))+'"/>').join('')+'</g>';
 s+='<path d="M55 236H155M55 233V239M155 233V239" stroke="#888" stroke-width=".4"/><text x="105" y="231" font-size="3.2" text-anchor="middle" fill="#888" font-family="sans-serif">Print at 100 % (actual size): this bar must measure 100 mm</text><text x="105" y="246" font-size="3.2" text-anchor="middle" fill="#888" font-family="sans-serif">AI CAD Studio · photo scan mat · place the object inside the corner marks</text></svg>';return s}

// ---------- small linear algebra ----------
function jacobiMin(A,n){const a=A.slice(),V=new Float64Array(n*n);for(let i=0;i<n;i++)V[i*n+i]=1;for(let sweep=0;sweep<60;sweep++){let off=0;for(let p=0;p<n;p++)for(let q=p+1;q<n;q++)off+=a[p*n+q]**2;if(off<1e-22)break;
 for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){const apq=a[p*n+q];if(Math.abs(apq)<1e-300)continue;const th=(a[q*n+q]-a[p*n+p])/(2*apq),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
  for(let k=0;k<n;k++){const akp=a[k*n+p],akq=a[k*n+q];a[k*n+p]=c*akp-s*akq;a[k*n+q]=s*akp+c*akq}for(let k=0;k<n;k++){const apk=a[p*n+k],aqk=a[q*n+k];a[p*n+k]=c*apk-s*aqk;a[q*n+k]=s*apk+c*aqk}for(let k=0;k<n;k++){const vkp=V[k*n+p],vkq=V[k*n+q];V[k*n+p]=c*vkp-s*vkq;V[k*n+q]=s*vkp+c*vkq}}}
 let m=0;for(let i=1;i<n;i++)if(a[i*n+i]<a[m*n+m])m=i;const v=new Float64Array(n);for(let i=0;i<n;i++)v[i]=V[i*n+m];return v}
// Normalized DLT homography: src [x,y] -> dst [x,y]; returns 3x3 row-major array (h33 = 1).
export function homography(src,dst){const norm=P=>{const n=P.length,cx=P.reduce((s,p)=>s+p[0],0)/n,cy=P.reduce((s,p)=>s+p[1],0)/n,d=P.reduce((s,p)=>s+Math.hypot(p[0]-cx,p[1]-cy),0)/n||1,k=Math.SQRT2/d;return {k,cx,cy,P:P.map(p=>[(p[0]-cx)*k,(p[1]-cy)*k])}};
 const a=norm(src),b=norm(dst),M=new Float64Array(81);for(let i=0;i<src.length;i++){const [x,y]=a.P[i],[u,v]=b.P[i];for(const r of [[-x,-y,-1,0,0,0,u*x,u*y,u],[0,0,0,-x,-y,-1,v*x,v*y,v]])for(let p=0;p<9;p++)for(let q=0;q<9;q++)M[p*9+q]+=r[p]*r[q]}
 const h=jacobiMin(M,9),Hn=[[h[0],h[1],h[2]],[h[3],h[4],h[5]],[h[6],h[7],h[8]]],Ta=[[a.k,0,-a.k*a.cx],[0,a.k,-a.k*a.cy],[0,0,1]],Tbi=[[1/b.k,0,b.cx],[0,1/b.k,b.cy],[0,0,1]],H=mul(Tbi,mul(Hn,Ta));return H.map(r=>r.map(x=>x/H[2][2]))}
const mul=(A,B)=>A.map((r,i)=>B[0].map((_,j)=>r.reduce((s,_,k)=>s+A[i][k]*B[k][j],0)));
export const applyH=(H,x,y)=>{const w=H[2][0]*x+H[2][1]*y+H[2][2];return [(H[0][0]*x+H[0][1]*y+H[0][2])/w,(H[1][0]*x+H[1][1]*y+H[1][2])/w]};

// ---------- marker detection ----------
export function toGray(rgba,w,h){const g=new Uint8Array(w*h);for(let i=0;i<w*h;i++)g[i]=(rgba[4*i]*77+rgba[4*i+1]*150+rgba[4*i+2]*29)>>8;return g}
function hull(P){P.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];for(const p of P){while(lo.length>1&&cr(lo.at(-2),lo.at(-1),p)<=0)lo.pop();lo.push(p)}for(let i=P.length-1;i>=0;i--){const p=P[i];while(up.length>1&&cr(up.at(-2),up.at(-1),p)<=0)up.pop();up.push(p)}return lo.slice(0,-1).concat(up.slice(0,-1))}
const polyArea=P=>{let s=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];s+=a[0]*b[1]-b[0]*a[1]}return s/2};
function quadOf(H){const n=H.length,cx=H.reduce((s,p)=>s+p[0],0)/n,cy=H.reduce((s,p)=>s+p[1],0)/n,far=(f)=>H.reduce((b,p)=>f(p)>f(b)?p:b,H[0]),A=far(p=>Math.hypot(p[0]-cx,p[1]-cy)),C=far(p=>Math.hypot(p[0]-A[0],p[1]-A[1])),side=p=>(C[0]-A[0])*(p[1]-A[1])-(C[1]-A[1])*(p[0]-A[0]),B=far(side),D=far(p=>-side(p));return [A,B,C,D]}
// Returns [{id, corners:[[x,y]x4] in the order of markerCorners}] for every decoded marker.
export function detectMarkers(gray,w,h){const W=w+1,I=new Float64Array(W*(h+1));for(let y=0;y<h;y++){let r=0;for(let x=0;x<w;x++){r+=gray[y*w+x];I[(y+1)*W+x+1]=I[y*W+x+1]+r}}
 const R=Math.max(8,Math.round(Math.min(w,h)/16)),dark=new Uint8Array(w*h);for(let y=0;y<h;y++){const y0=Math.max(0,y-R),y1=Math.min(h,y+R+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-R),x1=Math.min(w,x+R+1),m=(I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0])/((x1-x0)*(y1-y0));dark[y*w+x]=gray[y*w+x]<m*.8?1:0}}
 const lab=new Int32Array(w*h),stack=new Int32Array(w*h),out=[],minSide=Math.max(10,Math.min(w,h)/50);let next=0;
 for(let s=0;s<w*h;s++){if(!dark[s]||lab[s])continue;next++;let top=0,n=0,bx0=w,bx1=0,by0=h,by1=0;stack[top++]=s;lab[s]=next;const rows=new Map();
  while(top){const p=stack[--top],x=p%w,y=(p-x)/w;n++;if(x<bx0)bx0=x;if(x>bx1)bx1=x;if(y<by0)by0=y;if(y>by1)by1=y;const r=rows.get(y);if(r){if(x<r[0])r[0]=x;if(x>r[1])r[1]=x}else rows.set(y,[x,x]);
   if(x>0&&dark[p-1]&&!lab[p-1]){lab[p-1]=next;stack[top++]=p-1}if(x<w-1&&dark[p+1]&&!lab[p+1]){lab[p+1]=next;stack[top++]=p+1}if(y>0&&dark[p-w]&&!lab[p-w]){lab[p-w]=next;stack[top++]=p-w}if(y<h-1&&dark[p+w]&&!lab[p+w]){lab[p+w]=next;stack[top++]=p+w}}
  const bw=bx1-bx0+1,bh=by1-by0+1;if(bw<minSide||bh<minSide||bw>w*.6||bh>h*.6||n<bw*bh*.25)continue;
  const pts=[];for(const [y,[a,b]] of rows)pts.push([a,y],[a,y+1],[b+1,y],[b+1,y+1]);const H=hull(pts),ha=Math.abs(polyArea(H));let q=quadOf(H);if(Math.abs(polyArea(q))<ha*.9)continue;
  const sides=q.map((p,i)=>Math.hypot(q[(i+1)%4][0]-p[0],q[(i+1)%4][1]-p[1]));if(Math.min(...sides)<Math.max(...sides)*.25)continue;if(polyArea(q)<0)q=[q[0],q[3],q[2],q[1]];
  const m=decode(gray,w,h,q);if(m)out.push(m)}
 // Keep the best instance per id.
 const best=new Map();for(const m of out){const o=best.get(m.id);if(!o||m.contrast>o.contrast)best.set(m.id,m)}return [...best.values()]}
// Sub-pixel corners: locate the dark-to-light edge along each side's normal, fit a line per side, intersect neighbours.
function refineQuad(gray,w,h,q){const bil=(x,y)=>{x-=.5;y-=.5;const x0=Math.floor(x),y0=Math.floor(y);if(x0<0||y0<0||x0>=w-1||y0>=h-1)return -1;const fx=x-x0,fy=y-y0,i=y0*w+x0;return gray[i]*(1-fx)*(1-fy)+gray[i+1]*fx*(1-fy)+gray[i+w]*(1-fx)*fy+gray[i+w+1]*fx*fy};
 const cx=q.reduce((s,p)=>s+p[0],0)/4,cy=q.reduce((s,p)=>s+p[1],0)/4,lines=[];
 for(let k=0;k<4;k++){const P=q[k],Q=q[(k+1)%4],L=Math.hypot(Q[0]-P[0],Q[1]-P[1]);let nx=(Q[1]-P[1])/L,ny=-(Q[0]-P[0])/L;const mx=(P[0]+Q[0])/2,my=(P[1]+Q[1])/2;if(nx*(mx-cx)+ny*(my-cy)<0){nx=-nx;ny=-ny}const d=Math.max(2,Math.min(8,L*.06)),pts=[];
  for(let i=1;i<16;i++){const t=.12+.76*i/16,sx=P[0]+(Q[0]-P[0])*t,sy=P[1]+(Q[1]-P[1])*t,prof=[];for(let o=-d;o<=d+1e-9;o+=.25){const v=bil(sx+nx*o,sy+ny*o);if(v<0){prof.length=0;break}prof.push(v)}if(prof.length<5)continue;
   const lo=Math.min(...prof),hi=Math.max(...prof);if(hi-lo<30)continue;const th=(lo+hi)/2;for(let j=1;j<prof.length;j++)if(prof[j-1]<th&&prof[j]>=th){const o=-d+.25*(j-1+(th-prof[j-1])/(prof[j]-prof[j-1]));pts.push([sx+nx*o,sy+ny*o]);break}}
  if(pts.length<5)return q;const n=pts.length,ax=pts.reduce((s,p)=>s+p[0],0)/n,ay=pts.reduce((s,p)=>s+p[1],0)/n;let sxx=0,sxy=0,syy=0;for(const [x,y] of pts){sxx+=(x-ax)**2;sxy+=(x-ax)*(y-ay);syy+=(y-ay)**2}const th=Math.atan2(2*sxy,sxx-syy)/2;lines.push([ax,ay,Math.cos(th),Math.sin(th)])}
 const out=[];for(let k=0;k<4;k++){const [x1,y1,dx1,dy1]=lines[(k+3)%4],[x2,y2,dx2,dy2]=lines[k],den=dx1*dy2-dy1*dx2;if(Math.abs(den)<1e-6)return q;const t=((x2-x1)*dy2-(y2-y1)*dx2)/den,p=[x1+dx1*t,y1+dy1*t];if(Math.hypot(p[0]-q[k][0],p[1]-q[k][1])>4)return q;out.push(p)}return out}
function decode(gray,w,h,q){q=refineQuad(gray,w,h,q);const sample=(H,s,t)=>{let sum=0,n=0;for(const ds of [-.15,0,.15])for(const dt of [-.15,0,.15]){const [x,y]=applyH(H,s+ds/6,t+dt/6),xi=Math.round(x-.5),yi=Math.round(y-.5);if(xi<0||yi<0||xi>=w||yi>=h)return -1;sum+=gray[yi*w+xi];n++}return sum/n};
 for(let k=0;k<4;k++){const c=[0,1,2,3].map(i=>q[(i+k)%4]),H=homography([[0,0],[1,0],[1,1],[0,1]],c),v=[];for(let r=0;r<6;r++)for(let col=0;col<6;col++){const x=sample(H,(col+.5)/6,(r+.5)/6);if(x<0)return null;v.push(x)}
  const lo=Math.min(...v),hi=Math.max(...v);if(hi-lo<35)return null;const t=(lo+hi)/2;let border=true;for(let r=0;r<6;r++)for(let col=0;col<6;col++)if((r===0||col===0||r===5||col===5)&&v[r*6+col]>=t)border=false;if(!border)return null;
  let code=0;for(let r=1;r<5;r++)for(let col=1;col<5;col++)if(v[r*6+col]<t)code|=1<<((r-1)*4+(col-1));const id=CODES.findIndex(cd=>ham(cd,code)<=1);if(id>=0)return {id,corners:c,contrast:hi-lo}}
 return null}

// ---------- camera ----------
// Pixel coordinates are normalized: xn = (x - w/2)/s, s = max(w,h). Focal f is in the same units.
const normH=(H,w,h)=>{const s=Math.max(w,h),T=[[1/s,0,-w/2/s],[0,1/s,-h/2/s],[0,0,1]];return mul(T,H)};
export function viewHomography(markers){const src=[],dst=[];for(const m of markers){const mc=markerCorners(MARKERS[m.id]);for(let i=0;i<4;i++){src.push(mc[i]);dst.push(m.corners[i])}}return src.length>=8?homography(src,dst):null}
// Least squares over all photos of the two orthonormality constraints (square pixels, centred principal point).
export function estimateFocal(Hs){let num=0,den=0;for(const H of Hs){const [a,b]=[[H[0][0],H[1][0],H[2][0]],[H[0][1],H[1][1],H[2][1]]],eqs=[[a[0]*b[0]+a[1]*b[1],a[2]*b[2]],[a[0]**2+a[1]**2-b[0]**2-b[1]**2,a[2]**2-b[2]**2]];for(const [A,B] of eqs){const sc=1/(Math.abs(A)+1e-12);num+=A*B*sc;den+=A*A*sc}}const inv=-num/den;return inv>0?1/Math.sqrt(inv):null}
export function poseFromH(H,f){const m=[0,1,2].map(j=>[H[0][j]/f,H[1][j]/f,H[2][j]]),n=v=>Math.hypot(...v);let l=2/(n(m[0])+n(m[1]));if(m[2][2]*l<0)l=-l;
 const r1=m[0].map(x=>x*l),r2=m[1].map(x=>x*l),r3=[r1[1]*r2[2]-r1[2]*r2[1],r1[2]*r2[0]-r1[0]*r2[2],r1[0]*r2[1]-r1[1]*r2[0]];let R=[[r1[0],r2[0],r3[0]],[r1[1],r2[1],r3[1]],[r1[2],r2[2],r3[2]]];
 for(let it=0;it<20;it++){const d=R[0][0]*(R[1][1]*R[2][2]-R[1][2]*R[2][1])-R[0][1]*(R[1][0]*R[2][2]-R[1][2]*R[2][0])+R[0][2]*(R[1][0]*R[2][1]-R[1][1]*R[2][0]),C=[[R[1][1]*R[2][2]-R[1][2]*R[2][1],R[1][2]*R[2][0]-R[1][0]*R[2][2],R[1][0]*R[2][1]-R[1][1]*R[2][0]],[R[0][2]*R[2][1]-R[0][1]*R[2][2],R[0][0]*R[2][2]-R[0][2]*R[2][0],R[0][1]*R[2][0]-R[0][0]*R[2][1]],[R[0][1]*R[1][2]-R[0][2]*R[1][1],R[0][2]*R[1][0]-R[0][0]*R[1][2],R[0][0]*R[1][1]-R[0][1]*R[1][0]]];R=R.map((r,i)=>r.map((x,j)=>(x+C[i][j]/d)/2))}
 return {R,t:m[2].map(x=>x*l),f}}
export function project(cam,X,w,h){const {R,t,f}=cam,s=Math.max(w,h),xc=R[0][0]*X[0]+R[0][1]*X[1]+R[0][2]*X[2]+t[0],yc=R[1][0]*X[0]+R[1][1]*X[1]+R[1][2]*X[2]+t[1],zc=R[2][0]*X[0]+R[2][1]*X[1]+R[2][2]*X[2]+t[2];return zc>0?[f*xc/zc*s+w/2,f*yc/zc*s+h/2]:null}

// ---------- silhouette ----------
// Paper colour from white spots between the markers; a pixel is "paper" when bright and of the same chromaticity.
const PAPER_SPOTS=[[66,27],[144,27],[66,270],[144,270],[27,88],[27,209],[183,88],[183,209]].map(([u,v])=>matPoint(u,v));
export function paperMask(rgba,w,h,cam){const ref=[];for(const P of PAPER_SPOTS){const p=project(cam,[P[0],P[1],0],w,h);if(!p)continue;const x=Math.round(p[0]),y=Math.round(p[1]);if(x<2||y<2||x>=w-2||y>=h-2)continue;let r=0,g=0,b=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const i=4*((y+dy)*w+x+dx);r+=rgba[i];g+=rgba[i+1];b+=rgba[i+2]}ref.push([r/25,g/25,b/25])}
 if(ref.length<3)return null;const med=k=>ref.map(c=>c[k]).sort((a,b)=>a-b)[ref.length>>1],pr=med(0),pg=med(1),pb=med(2),L=(pr+pg+pb)/3||1,mask=new Uint8Array(w*h);
 for(let i=0;i<w*h;i++){const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2],l=(r+g+b)/3;if(l<.6*L)continue;mask[i]=Math.abs(r/l-pr/L)+Math.abs(g/l-pg/L)+Math.abs(b/l-pb/L)<.14?1:0}return mask}

// ---------- carving and meshing ----------
export function carve(views,{height=80,budget=1.2e6}={}){const X0=AREA.x0,Y0=AREA.y0,ex=AREA.x1-AREA.x0,ey=AREA.y1-AREA.y0,v=Math.max(.6,Math.cbrt(ex*ey*height/budget)),nx=Math.ceil(ex/v),ny=Math.ceil(ey/v),nz=Math.ceil(height/v),N=nx*ny*nz,bg=new Uint16Array(N),seen=new Uint16Array(N);
 for(const vw of views){const {cam,mask,w,h}=vw,{R,t,f}=cam,s=Math.max(w,h);let idx=0;for(let k=0;k<nz;k++){const z=(k+.5)*v;for(let j=0;j<ny;j++){const y=Y0+(j+.5)*v;for(let i=0;i<nx;i++,idx++){const x=X0+(i+.5)*v,zc=R[2][0]*x+R[2][1]*y+R[2][2]*z+t[2];if(zc<=0)continue;
  const u=f*(R[0][0]*x+R[0][1]*y+R[0][2]*z+t[0])/zc*s+w/2,q=f*(R[1][0]*x+R[1][1]*y+R[1][2]*z+t[1])/zc*s+h/2;if(u<0||q<0||u>=w||q>=h)continue;seen[idx]++;if(mask[(q|0)*w+(u|0)])bg[idx]++}}}}
 const occ=new Uint8Array(N);let filled=0;for(let i=0;i<N;i++)if(seen[i]>=3&&bg[i]<Math.max(2,Math.ceil(.1*seen[i]))){occ[i]=1;filled++}
 return {occ,nx,ny,nz,v,x0:X0,y0:Y0,filled,volume:filled*v**3}}
// Keeps only the largest 6-connected solid so stray specks (shadows, crumbs) are not printed.
export function largestComponent(g){const {occ,nx,ny,nz}=g,lab=new Int32Array(occ.length),st=new Int32Array(occ.length);let best=0,bestN=0,id=0;
 for(let s=0;s<occ.length;s++){if(!occ[s]||lab[s])continue;id++;let top=0,n=0;st[top++]=s;lab[s]=id;while(top){const p=st[--top];n++;const i=p%nx,j=((p-i)/nx)%ny,k=(p-i-j*nx)/(nx*ny);for(const [d,ok] of [[1,i<nx-1],[-1,i>0],[nx,j<ny-1],[-nx,j>0],[nx*ny,k<nz-1],[-nx*ny,k>0]]){const q=p+d;if(ok&&occ[q]&&!lab[q]){lab[q]=id;st[top++]=q}}}if(n>bestN){bestN=n;best=id}}
 const occ2=new Uint8Array(occ.length);for(let i=0;i<occ.length;i++)occ2[i]=lab[i]===best?1:0;return {...g,occ:occ2,filled:bestN,volume:bestN*g.v**3}}
// Fills diagonal-only voxel contacts (two solids sharing just an edge), which would give non-manifold mesh edges.
export function manifoldFill(g){const {occ,nx,ny,nz}=g,S=[1,nx,nx*ny],n=[nx,ny,nz];let added=0;for(let pass=0;pass<6;pass++){let ch=0;for(const [a,b] of [[0,1],[1,2],[0,2]])for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const e=[i,j,k];if(e[a]>=n[a]-1||e[b]>=n[b]-1)continue;const p=i+nx*(j+ny*k),q=p+S[a],r=p+S[b],t=p+S[a]+S[b];
 if(occ[p]&&occ[t]&&!occ[q]&&!occ[r]){occ[q]=1;ch++}else if(occ[q]&&occ[r]&&!occ[p]&&!occ[t]){occ[p]=1;ch++}}added+=ch;if(!ch)break}return {...g,filled:g.filled+added,volume:(g.filled+added)*g.v**3}}
// Naive surface nets on the binary grid: closed, consistently oriented quads, split into triangles.
export function surfaceNets(g,smooth=12){const {occ,nx,ny,nz,v,x0,y0}=g,o=(i,j,k)=>i>=0&&j>=0&&k>=0&&i<nx&&j<ny&&k<nz?occ[i+nx*(j+ny*k)]:0,CX=nx+1,CY=ny+1,vid=new Int32Array(CX*CY*(nz+1)).fill(-1),V=[];
 for(let k=-1;k<nz;k++)for(let j=-1;j<ny;j++)for(let i=-1;i<nx;i++){let sx=0,sy=0,sz=0,n=0;const c=[];for(let d=0;d<8;d++)c.push(o(i+(d&1),j+(d>>1&1),k+(d>>2&1)));if(c.every(x=>x===c[0]))continue;
  for(const [a,b] of [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]])if(c[a]!==c[b]){sx+=(a&1)+(b&1);sy+=(a>>1&1)+(b>>1&1);sz+=(a>>2&1)+(b>>2&1);n+=2}
  vid[(i+1)+CX*((j+1)+CY*(k+1))]=V.length/3;V.push(x0+(i+.5+sx/n)*v,y0+(j+.5+sy/n)*v,(k+.5+sz/n)*v)}
 const F=[],cube=(i,j,k)=>vid[(i+1)+CX*((j+1)+CY*(k+1))];
 for(let k=0;k<=nz;k++)for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const here=o(i,j,k);for(let a=0;a<3;a++){const e=[i,j,k],p=[...e];p[a]--;if(p[a]<-1)continue;const there=o(...p);if(here===there)continue;const b=(a+1)%3,c=(a+2)%3,q=[];
  for(const [db,dc] of [[-1,-1],[0,-1],[0,0],[-1,0]]){const x=[...p];x[b]+=db;x[c]+=dc;q.push(cube(...x))}if(q.some(x=>x<0))continue;F.push(there?q:q.slice().reverse())}}
 if(smooth){const nb=Array.from({length:V.length/3},()=>new Set());for(const q of F)for(let r=0;r<4;r++){nb[q[r]].add(q[(r+1)%4]);nb[q[(r+1)%4]].add(q[r])}const base=V.map((x,i)=>i%3===2&&Math.abs(x)<1e-9);
  for(let it=0;it<smooth*2;it++){const lam=it%2?-.53:.5,T=V.slice();for(let p=0;p<nb.length;p++){if(!nb[p].size)continue;for(let d=0;d<3;d++){let m=0;for(const q of nb[p])m+=V[3*q+d];m/=nb[p].size;T[3*p+d]=V[3*p+d]+lam*(m-V[3*p+d])}}for(let i=0;i<V.length;i++)V[i]=T[i]}
  for(let i=2;i<V.length;i+=3)if(base[i]||V[i]<0)V[i]=0}
 const out=new Float32Array(F.length*18);let n=0;for(const q of F)for(const t of [q[0],q[1],q[2],q[0],q[2],q[3]]){out[n++]=V[3*t];out[n++]=V[3*t+1];out[n++]=V[3*t+2]}return out}

// ---------- full pipeline ----------
// photos: [{name, rgba, w, h}] or [{name, load: async () => ({rgba, w, h})}] (decoded twice, so 30 phone photos never sit in memory together). Returns positions in mm (mat frame, Z up) and a report.
export async function reconstruct(photos,{height=80,budget=1.2e6,progress=()=>{},tick=()=>Promise.resolve()}={}){
 const get=async p=>p.rgba?p:{name:p.name,...await p.load()},det=[];for(const [n,p0] of photos.entries()){progress('Finding markers in photo '+(n+1)+' / '+photos.length+'…');await tick();const img=await get(p0),p={name:p0.name,w:img.w,h:img.h,src:p0};let ms=detectMarkers(toGray(img.rgba,img.w,img.h),img.w,img.h),H=ms.length>=2?viewHomography(ms):null;
  // Drop the worst-fitting marker (partly hidden or misread) while it is clearly inconsistent with the others.
  while(H&&ms.length>2){const err=ms.map(m=>{const mc=markerCorners(MARKERS[m.id]);return mc.reduce((s,c,i)=>{const q=applyH(H,c[0],c[1]);return s+Math.hypot(q[0]-m.corners[i][0],q[1]-m.corners[i][1])},0)/4}),k=err.indexOf(Math.max(...err)),rest=err.filter((_,i)=>i!==k),med=rest.sort((a,b)=>a-b)[rest.length>>1];if(err[k]<Math.max(1.5,3*med))break;ms=ms.filter((_,i)=>i!==k);H=viewHomography(ms)}
  det.push({p,ms,H:H&&normH(H,p.w,p.h)})}
 const ok=det.filter(d=>d.H);if(ok.length<4)throw new Error('Markers found in only '+ok.length+' photo(s); at least 4 are needed. Keep at least 2 markers of the mat fully visible and sharp in every photo.');
 let f=estimateFocal(ok.map(d=>d.H));if(!f||f<.3||f>4)f=.75;const views=[],rejected=[];
 for(const d of ok){const cam=poseFromH(d.H,f);let e=0,n=0;for(const m of d.ms){const mc=markerCorners(MARKERS[m.id]);for(let i=0;i<4;i++){const pr=project(cam,[mc[i][0],mc[i][1],0],d.p.w,d.p.h);if(!pr){e=Infinity;break}e+=(pr[0]-m.corners[i][0])**2+(pr[1]-m.corners[i][1])**2;n++}}const rms=Math.sqrt(e/n),lim=Math.max(2.5,Math.max(d.p.w,d.p.h)/400);
  if(!(rms<=lim)){rejected.push(d.p.name+' (marker fit '+(Number.isFinite(rms)?rms.toFixed(1):'∞')+' px)');continue}progress('Separating object from paper ('+(views.length+1)+')…');await tick();const img=await get(d.p.src),mask=img.w===d.p.w&&img.h===d.p.h?paperMask(img.rgba,img.w,img.h,cam):null;if(!mask){rejected.push(d.p.name+' (paper not visible)');continue}views.push({cam,mask,w:d.p.w,h:d.p.h,rms,name:d.p.name})}
 for(const d of det)if(!d.H)rejected.push(d.p.name+' (fewer than 2 markers)');
 if(views.length<4)throw new Error('Only '+views.length+' usable photo(s); at least 4 are needed. '+rejected.join('; '));
 progress('Carving the object from '+views.length+' photos…');await tick();const g=manifoldFill(largestComponent(carve(views,{height,budget})));if(!g.filled)throw new Error('Nothing left after carving. The object may be white like the paper, or outside the corner marks.');
 const top=(()=>{for(let k=g.nz-1;k>=0;k--)for(let i=0;i<g.nx*g.ny;i++)if(g.occ[k*g.nx*g.ny+i])return k;return -1})(),touches=top>=g.nz-1;
 progress('Building the mesh…');await tick();const positions=surfaceNets(g);
 const warnings=[];if(touches)warnings.push('The model reaches the height limit ('+height+' mm): increase "Object height" and reconstruct again.');if(views.length<12)warnings.push('Only '+views.length+' photos used; 20–30 photos all around give a tighter shape.');
 return {positions,report:{photos:photos.length,used:views.length,rejected,focal35:+(f*36).toFixed(1),rms:+(views.reduce((s,x)=>s+x.rms,0)/views.length).toFixed(2),voxel:+g.v.toFixed(2),volume:g.volume,warnings}}}
