// Quick scan: an approximate printable solid from two plain photos (top view + side view) of a dark object on a light surface.
// No marker mat: the model comes out at a nominal length and is scaled to real size afterwards (Scan to print tools).
// The shape is the intersection of the top silhouette and the side profile; optional edge rounding is an assumption, reported as such.
import {largestComponent,manifoldFill,surfaceNets} from './photo-scan-100.mjs';

const MAXS=640;
// Downscaled gray image.
function small(rgba,w,h){const k=Math.min(1,MAXS/Math.max(w,h)),W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k)),g=new Float32Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const x0=Math.floor(x/k),x1=Math.max(x0+1,Math.floor((x+1)/k)),y0=Math.floor(y/k),y1=Math.max(y0+1,Math.floor((y+1)/k));let s=0,n=0;
  for(let yy=y0;yy<y1&&yy<h;yy++)for(let xx=x0;xx<x1&&xx<w;xx++){const i=4*(yy*w+xx);s+=rgba[i]*.299+rgba[i+1]*.587+rgba[i+2]*.114;n++}g[y*W+x]=n?s/n:255}
 return {g,w:W,h:H}}
function otsu(g){const hist=new Float64Array(256);for(const v of g)hist[Math.max(0,Math.min(255,v|0))]++;const N=g.length;let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
 let sb=0,wb=0,best=0,t=128;for(let i=0;i<256;i++){wb+=hist[i];if(!wb)continue;const wf=N-wb;if(!wf)break;sb+=i*hist[i];const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)**2;if(v>best){best=v;t=i+1}}let a=0,na=0,c=0,nc=0;for(let i=0;i<256;i++){if(i<t){a+=i*hist[i];na+=hist[i]}else{c+=i*hist[i];nc+=hist[i]}}return na&&nc?a/na+.4*(c/nc-a/na):t}
// Object mask: dark pixels, the most central sizeable blob not touching the image border, holes filled.
export function objectMask(rgba,w,h){const s=small(rgba,w,h),{g}=s,W=s.w,H=s.h,t=otsu(g),fg=new Uint8Array(W*H);for(let i=0;i<g.length;i++)fg[i]=g[i]<t?1:0;
 // light opening: drop 1-px bridges between the object and dark clutter
 const er=new Uint8Array(W*H);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;er[i]=fg[i]&&fg[i-1]&&fg[i+1]&&fg[i-W]&&fg[i+W]?1:0}
 const lab=new Int32Array(W*H),st=new Int32Array(W*H),comps=[];let id=0;
 for(let s0=0;s0<W*H;s0++){if(!er[s0]||lab[s0])continue;id++;let top=0,n=0,border=0,sx=0,sy=0;st[top++]=s0;lab[s0]=id;while(top){const p=st[--top],x=p%W,y=(p-x)/W;n++;sx+=x;sy+=y;if(x<2||y<2||x>=W-2||y>=H-2)border++;
  for(const q of [p-1,p+1,p-W,p+W])if(q>=0&&q<W*H&&er[q]&&!lab[q]&&Math.abs((q%W)-x)<=1){lab[q]=id;st[top++]=q}}comps.push({id,n,border,cx:sx/n/W-.5,cy:sy/n/H-.5})}
 const big=comps.filter(c=>c.n>=.004*W*H);if(!big.length)throw new Error('No dark object found. Put a dark or coloured object on a light, plain surface and fill most of the photo with it.');
 const free=big.filter(c=>!c.border),pool=free.length?free:big,score=c=>c.n*(1-Math.min(.9,Math.hypot(c.cx,c.cy)*1.4)),best=pool.reduce((a,b)=>score(b)>score(a)?b:a);
 // dilate back (undo opening) inside fg, then fill holes
 let m=new Uint8Array(W*H);for(let i=0;i<m.length;i++)m[i]=lab[i]===best.id?1:0;const d=m.slice();for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!m[i]&&fg[i]&&(m[i-1]||m[i+1]||m[i-W]||m[i+W]))d[i]=1}m=d;
 const out=new Uint8Array(W*H).fill(1),q=[];for(let x=0;x<W;x++)q.push(x,(H-1)*W+x);for(let y=0;y<H;y++)q.push(y*W,y*W+W-1);for(const p of q)if(!m[p]&&out[p]){out[p]=0}
 for(let k=0;k<q.length;k++){const p=q[k];if(m[p])continue;const x=p%W;for(const r of [x>0?p-1:-1,x<W-1?p+1:-1,p-W,p+W])if(r>=0&&r<W*H&&out[r]&&!m[r]){out[r]=0;q.push(r)}}
 return {mask:out,w:W,h:H,touchesBorder:!!best.border,area:best.n/(W*H)}}

// Top silhouette rotated so its long axis is X. Returns sampler inside(u,v) in units of its length (u in [0,1]), and width in the same units.
export function topShape(M){const {mask,w}=M,P=[];for(let i=0;i<mask.length;i++)if(mask[i])P.push(i%w,(i/w)|0);const n=P.length/2;let mx=0,my=0;for(let i=0;i<n;i++){mx+=P[2*i];my+=P[2*i+1]}mx/=n;my/=n;
 let a=0,b=0,c=0;for(let i=0;i<n;i++){const x=P[2*i]-mx,y=P[2*i+1]-my;a+=x*x;b+=x*y;c+=y*y}const th=.5*Math.atan2(2*b,a-c),ux=Math.cos(th),uy=Math.sin(th);
 let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(let i=0;i<n;i++){const x=P[2*i]-mx,y=P[2*i+1]-my,u=x*ux+y*uy,v=-x*uy+y*ux;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}
 const L=u1-u0+1,inside=(u,v)=>{const U=u0+u*L,V=v0+v*L,x=Math.round(mx+U*ux-V*uy),y=Math.round(my+U*uy+V*ux);return x>=0&&y>=0&&x<w&&y<M.h&&mask[y*w+x]===1};
 return {inside,width:(v1-v0+1)/L,widthAt:u=>{let lo=1e9,hi=-1e9;for(let v=0;v<=(v1-v0+1)/L;v+=1/L)if(inside(u,v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}return hi>lo?hi-lo:0}}}
// Side profile: per column along the length, top height (the object is assumed to rest flat on the table) in units of the length (camera at table level, object horizontal).
export function sideShape(M){const {mask,w,h}=M;let x0=w,x1=-1,yb=-1;const top=new Float32Array(w).fill(-1),bot=new Float32Array(w).fill(-1);
 for(let x=0;x<w;x++)for(let y=0;y<h;y++)if(mask[y*w+x]){if(top[x]<0)top[x]=y;bot[x]=y;x0=Math.min(x0,x);x1=Math.max(x1,x);yb=Math.max(yb,y)}
 const L=x1-x0+1,at=(u,flip)=>{const x=Math.round(x0+(flip?1-u:u)*(L-1));if(x<x0||x>x1||top[x]<0)return null;return {lo:0,hi:(yb-top[x]+1)/L}};
 let H=0;for(let x=x0;x<=x1;x++)if(top[x]>=0)H=Math.max(H,yb-top[x]+1);return {at,height:H/L}}

// Front (or back) profile: per column across the width, top height relative to the tallest column (0..1). Its absolute height comes from the side view.
export function frontShape(M){const {mask,w,h}=M;let x0=w,x1=-1,yb=-1;const top=new Float32Array(w).fill(-1);
 for(let x=0;x<w;x++)for(let y=0;y<h;y++)if(mask[y*w+x]){if(top[x]<0)top[x]=y;x0=Math.min(x0,x);x1=Math.max(x1,x);yb=Math.max(yb,y)}
 let H=0;for(let x=x0;x<=x1;x++)if(top[x]>=0)H=Math.max(H,yb-top[x]+1);const L=x1-x0+1;
 return {at:t=>{const x=Math.round(x0+t*(L-1));return x<x0||x>x1||top[x]<0?0:(yb-top[x]+1)/H},aspect:H/L}}

// Builds the solid. length = nominal length in mm (scale it later). round = edge-rounding radius as a fraction of local height (0 = sharp extrusion intersection).
export function quickSolid(top,side,{front=null,length=100,flip=null,round=null,res=150}={}){if(round===null)round=front?0:.3;
 if(flip===null){// pick the side orientation whose height profile best follows the top width profile
  const S=20;let a=0,b=0;for(let i=0;i<S;i++){const u=(i+.5)/S,wd=top.widthAt(u),p=side.at(u,false),q=side.at(u,true);a+=wd*(p?p.hi:0);b+=wd*(q?q.hi:0)}flip=b>a}
 const v=length/res,W=top.width*length,Hm=side.height*length,nx=res+2,ny=Math.ceil(W/v)+2,nz=Math.ceil(Hm/v)+2,x0=-length/2-v,y0=-W/2-v,occ=new Uint8Array(nx*ny*nz);
 // 2-D top mask on the grid + distance to its edge (chamfer), for rounding
 const T=new Uint8Array(nx*ny),D=new Float32Array(nx*ny);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const u=(x0+(i+.5)*v)/length+.5,vv=(y0+(j+.5)*v+W/2)/length;T[i+nx*j]=u>=0&&u<=1&&vv>=0&&vv<=top.width&&top.inside(u,vv)?1:0;D[i+nx*j]=T[i+nx*j]?1e9:0}
 for(let pass=0;pass<2;pass++)for(let jj=0;jj<ny;jj++)for(let ii=0;ii<nx;ii++){const i=pass?nx-1-ii:ii,j=pass?ny-1-jj:jj,p=i+nx*j;if(!D[p])continue;const s=pass?1:-1;for(const [di,dj,c] of [[s,0,1],[0,s,1],[s,s,1.414],[-s,s,1.414]]){const a=i+di,b=j+dj;if(a<0||b<0||a>=nx||b>=ny)continue;D[p]=Math.min(D[p],D[a+nx*b]+c)}}
 let filled=0;for(let i=0;i<nx;i++){const u=(x0+(i+.5)*v)/length+.5,pr=u>=0&&u<=1?side.at(u,flip):null;if(!pr)continue;const lo=pr.lo*length,hi=pr.hi*length,r=round*(hi-lo);
  for(let j=0;j<ny;j++){const p=i+nx*j;if(!T[p])continue;let top2=hi;if(front){const y=(y0+(j+.5)*v+W/2)/length/top.width;top2=Math.min(top2,lo+(hi-lo)*front.at(Math.max(0,Math.min(1,y))))}if(r>0){const d=Math.min(1,D[p]*v/r);top2=Math.min(top2,lo+(hi-lo)*Math.sqrt(1-(1-d)**2))}
   for(let k=0;k<nz;k++){const z=(k+.5)*v;if(z>=lo&&z<=top2){occ[p+nx*ny*k]=1;filled++}}}}
 if(!filled)throw new Error('The top view and the side view do not overlap: check that the side photo is a true side view of the same object.');
 const g=manifoldFill(largestComponent({occ,nx,ny,nz,v,x0,y0,filled,volume:filled*v**3}));
 return {positions:surfaceNets(g,20),report:{length,width:+W.toFixed(1),height:+Hm.toFixed(1),voxel:+v.toFixed(2),volume:g.volume,flipped:flip,front:!!front,rounding:round}}}

// photos: {top, side, front?: {rgba,w,h}}
export function quickScan({top,side,front},opt={}){const mt=objectMask(top.rgba,top.w,top.h),ms=objectMask(side.rgba,side.w,side.h),mf=front?objectMask(front.rgba,front.w,front.h):null,warnings=[];if(mf?.touchesBorder)warnings.push('The object touches the edge of the front photo.');
 if(mt.touchesBorder)warnings.push('The object touches the edge of the top photo: step back so it is fully visible.');if(ms.touchesBorder)warnings.push('The object touches the edge of the side photo.');
 const T=topShape(mt),S=sideShape(ms),F=mf?frontShape(mf):null;if(F){const exp=S.height/T.width;if(Math.abs(F.aspect/exp-1)>.35)warnings.push('Front photo height/width ('+F.aspect.toFixed(2)+') differs from top + side ('+exp.toFixed(2)+'): retake the side or front photo with the phone at table level.')}
 const r=quickSolid(T,S,{...opt,front:F});r.report.warnings=warnings;r.masks={top:mt,side:ms,front:mf};return r}
