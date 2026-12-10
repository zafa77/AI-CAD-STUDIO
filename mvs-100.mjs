// Multi-view stereo on the cameras recovered by sfm-100: table plane, object box, per-view depth maps (NCC plane sweep along each pixel's
// ray inside the object box), cross-view consistency, then depth-based space carving (a voxel is empty when photos see past it).
// Textured surfaces give their true depth (concavities included); textureless parts fall back to carving by the textured table around them.
import {largestComponent,manifoldFill,surfaceNets} from './photo-scan-100.mjs';
import {eigSym,mv3,tr3,staticMask} from './sfm-100.mjs';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};
const centre=c=>mv3(tr3(c.R),c.t).map(v=>-v);
let seed=99;const rnd=()=>{seed=(Math.imul(seed,1103515245)+12345)>>>0;return seed/4294967296};

// Table plane and object frame from the sparse points. Returns {T: world->object frame {R,o}, box:[x0,x1,y0,y1,z1], scale info}.
export function objectFrame(points,cams){const C=cams.filter(Boolean).map(centre),n=points.length;if(n<30)throw new Error('Too few 3D points ('+n+') to find the table. Use a patterned surface under the object.');
 const camMean=[0,1,2].map(k=>C.reduce((s,c)=>s+c[k],0)/C.length),pm=[0,1,2].map(k=>points.reduce((s,p)=>s+p[k],0)/n),ext=Math.sqrt(points.reduce((s,p)=>s+(p[0]-pm[0])**2+(p[1]-pm[1])**2+(p[2]-pm[2])**2,0)/n),thr=.006*ext;
 let best=null,bn=0;for(let it=0;it<400;it++){const a=points[(rnd()*n)|0],b=points[(rnd()*n)|0],c=points[(rnd()*n)|0];const N=cross([b[0]-a[0],b[1]-a[1],b[2]-a[2]],[c[0]-a[0],c[1]-a[1],c[2]-a[2]]);if(Math.hypot(...N)<1e-12)continue;const u=nrm(N),d=dot(u,a);let k=0;for(const p of points)if(Math.abs(dot(u,p)-d)<thr)k++;if(k>bn){bn=k;best={u,d}}}
 if(!best||bn<.25*n)throw new Error('No table plane found under the object. Put the object on a flat, patterned surface (newspaper, printed cloth).');
 // least-squares refit on inliers
 const inl=points.filter(p=>Math.abs(dot(best.u,p)-best.d)<thr),q=[0,1,2].map(k=>inl.reduce((s,p)=>s+p[k],0)/inl.length),Cv=[[0,0,0],[0,0,0],[0,0,0]];for(const p of inl){const r=[p[0]-q[0],p[1]-q[1],p[2]-q[2]];for(let i=0;i<3;i++)for(let j=0;j<3;j++)Cv[i][j]+=r[i]*r[j]}
 let up=eigSym(Cv).vectors[0];if(dot(up,camMean)-dot(up,q)<0)up=up.map(v=>-v);const h=p=>dot(up,p)-dot(up,q);
 // object centre: where the optical axes converge (least squares), projected to the plane
 const A=[[0,0,0],[0,0,0],[0,0,0]],b=[0,0,0];cams.forEach(c=>{if(!c)return;const o=centre(c),d=c.R[2];for(let i=0;i<3;i++){for(let j=0;j<3;j++){const m=(i===j?1:0)-d[i]*d[j];A[i][j]+=m;b[i]+=m*o[j]}}});
 const {values,vectors}=eigSym(A);let look=[0,0,0];for(let k=0;k<3;k++){const v=vectors[k],c=dot(v,b)/values[k];look=look.map((x,i)=>x+c*v[i])}
 const camDist=C.map(c=>Math.hypot(c[0]-look[0],c[1]-look[1],c[2]-look[2])).sort((a,b)=>a-b)[C.length>>1],hmin=.03*camDist,rad=.45*camDist;
 const hl=h(look),base=look.map((v,i)=>v-hl*up[i]);let obj=points.filter(p=>{const hp=h(p);if(hp<hmin)return false;const r=[p[0]-base[0]-hp*up[0],p[1]-base[1]-hp*up[1],p[2]-base[2]-hp*up[2]];return Math.hypot(...r)<rad});
 const few=obj.length<20;if(few)obj=[base.map((v,i)=>v+.01*camDist*up[i])];// textureless object: box from the camera geometry alone
 // horizontal axes: principal direction of the object points
 const ex0=nrm(cross(up,Math.abs(up[0])<.9?[1,0,0]:[0,1,0])),ey0=cross(up,ex0),pr=obj.map(p=>{const r=[p[0]-base[0],p[1]-base[1],p[2]-base[2]];return [dot(r,ex0),dot(r,ey0),dot(r,up)]});
 const mx=pr.reduce((s,p)=>s+p[0],0)/pr.length,my=pr.reduce((s,p)=>s+p[1],0)/pr.length;let sxx=0,sxy=0,syy=0;for(const p of pr){sxx+=(p[0]-mx)**2;sxy+=(p[0]-mx)*(p[1]-my);syy+=(p[1]-my)**2}const th=.5*Math.atan2(2*sxy,sxx-syy),ex=ex0.map((v,i)=>Math.cos(th)*v+Math.sin(th)*ey0[i]),ey=cross(up,ex);
 const o=base.map((v,i)=>v+mx*ex0[i]+my*ey0[i]),R=[ex,ey,up],toF=p=>{const r=[p[0]-o[0],p[1]-o[1],p[2]-o[2]];return [dot(r,ex),dot(r,ey),dot(r,up)]},P=obj.map(toF),pc=(arr,q)=>{const s=arr.slice().sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.max(0,Math.round(q*(s.length-1))))]};
 const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),zs=P.map(p=>p[2]);let x0=pc(xs,.01),x1=pc(xs,.99),y0=pc(ys,.01),y1=pc(ys,.99),z1=pc(zs,.995);const mg=Math.max(.04*camDist,.18*Math.max(x1-x0,y1-y0));
 const G=.3*camDist;if(few){x0=y0=-G;x1=y1=G;z1=.35*camDist}else{x0=Math.max(-G,x0-mg);x1=Math.min(G,x1+mg);y0=Math.max(-G,y0-mg);y1=Math.min(G,y1+mg);z1=Math.min(.45*camDist,z1*1.15+.02*camDist)}
 return {R,o,toF,box:[x0,x1,y0,y1,z1],camDist,tablePoints:inl.length,objectPoints:obj.length}}

// RC21 turntable: the object turned in front of a still camera. In the object's frame the cameras lie on a circle around
// the turning axis, which is the desk normal; the base is the lowest object point. No table texture is needed.
export function turntableFrame(points,cams){const C=cams.filter(Boolean).map(centre),n=points.length;if(n<20)throw new Error('Too few 3D points ('+n+') on the object. Turntable mode needs a textured object (print, label, stickers) or a patterned surface turning with it.');if(C.length<6)throw new Error('Too few photos placed to find the turning axis.');
 const cm=[0,1,2].map(k=>C.reduce((s,c)=>s+c[k],0)/C.length),pm=[0,1,2].map(k=>points.reduce((s,p)=>s+p[k],0)/n),Cv=[[0,0,0],[0,0,0],[0,0,0]];for(const c of C){const r=[c[0]-cm[0],c[1]-cm[1],c[2]-cm[2]];for(let i=0;i<3;i++)for(let j=0;j<3;j++)Cv[i][j]+=r[i]*r[j]}
 let up=eigSym(Cv).vectors[0];if(dot(up,[cm[0]-pm[0],cm[1]-pm[1],cm[2]-pm[2]])<0)up=up.map(v=>-v);const ex0=nrm(cross(up,Math.abs(up[0])<.9?[1,0,0]:[0,1,0])),ey0=cross(up,ex0);
 // circle through the camera centres (algebraic least squares) gives the axis
 const Q=C.map(c=>{const r=[c[0]-cm[0],c[1]-cm[1],c[2]-cm[2]];return [dot(r,ex0),dot(r,ey0)]}),A=[[0,0,0],[0,0,0],[0,0,0]],b=[0,0,0];for(const [x,y] of Q){const row=[x,y,1],t=-(x*x+y*y);for(let i=0;i<3;i++){b[i]+=row[i]*t;for(let j=0;j<3;j++)A[i][j]+=row[i]*row[j]}}
 const {values,vectors}=eigSym(A);let sol=[0,0,0];for(let k=0;k<3;k++){if(Math.abs(values[k])<1e-12)continue;const v=vectors[k],c=dot(v,b)/values[k];sol=sol.map((x,i)=>x+c*v[i])}const cx=-sol[0]/2,cy=-sol[1]/2,axis=cm.map((v,i)=>v+cx*ex0[i]+cy*ey0[i]);
 const camDist=C.map(c=>Math.hypot(c[0]-axis[0],c[1]-axis[1],c[2]-axis[2])).sort((a,b)=>a-b)[C.length>>1],pc=(arr,q)=>{const s=arr.slice().sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.max(0,Math.round(q*(s.length-1))))]};
 const H=points.map(p=>dot([p[0]-axis[0],p[1]-axis[1],p[2]-axis[2]],up)),Rad=points.map((p,i)=>{const r=[p[0]-axis[0]-H[i]*up[0],p[1]-axis[1]-H[i]*up[1],p[2]-axis[2]-H[i]*up[2]];return Math.hypot(...r)});
 const base=pc(H,.01),top=pc(H,.995),rr=pc(Rad,.98),o=axis.map((v,i)=>v+base*up[i]),R=[ex0,ey0,up],mg=Math.max(.03*camDist,.25*rr),G=rr+mg,toF=p=>{const r=[p[0]-o[0],p[1]-o[1],p[2]-o[2]];return [dot(r,ex0),dot(r,ey0),dot(r,up)]};
 return {R,o,toF,box:[-G,G,-G,G,Math.min(.6*camDist,(top-base)*1.15+.02*camDist)],camDist,tablePoints:0,objectPoints:n,turntable:true}}
// Silhouettes against a plain desk (turntable): inside the region the object sweeps, pixels away from the desk colour.
export function deskSilhouettes(small,regions=null,fullW=0){const {w,h}=small[0],n=w*h;
 // region the object may occupy in each photo: from the sparse stage (hand-held: aligned per photo), else the still-pixel mask
 const fillReg=reg=>{const out=new Uint8Array(n),st=[];for(let x=0;x<w;x++){st.push(x,(h-1)*w+x)}for(let y=0;y<h;y++){st.push(y*w,y*w+w-1)}while(st.length){const i=st.pop();if(out[i]||reg[i])continue;out[i]=1;const x=i%w,y=i/w|0;if(x>0)st.push(i-1);if(x<w-1)st.push(i+1);if(y>0)st.push(i-w);if(y<h-1)st.push(i+w)}for(let i=0;i<n;i++)reg[i]=out[i]?0:1;return reg};
 let regs;if(regions){const W=fullW,H=regions[0].length/W;regs=regions.map(R=>{const r=new Uint8Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++)r[y*w+x]=R[Math.min(H-1,Math.floor((y+.5)*H/h))*W+Math.min(W-1,Math.floor((x+.5)*W/w))];return fillReg(r)})}else{const r=fillReg(Uint8Array.from(staticMask(small).mask));regs=small.map(()=>r)}
 const desk=[];small.forEach((im,k)=>{const reg=regs[k];for(let y=h>>1;y<h;y+=2)for(let x=0;x<w;x+=2){const i=y*w+x;if(!reg[i])desk.push(im.g[i])}});if(desk.length<50)return null;desk.sort((a,b)=>a-b);const dv=desk[desk.length>>1],mad=desk.map(v=>Math.abs(v-dv)).sort((a,b)=>a-b)[desk.length>>1],thr=Math.max(14,5*mad);
 // dark parts of the object can match the desk: close small gaps, then fill every hole not connected to the image border
 const morph=(m,r,dil)=>{const o=new Uint8Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=dil?0:1;for(let dy=-r;dy<=r&&v===(dil?0:1);dy++)for(let dx=-r;dx<=r;dx++){const X=x+dx,Y=y+dy,q=X>=0&&Y>=0&&X<w&&Y<h?m[Y*w+X]:0;if(dil?q:!q){v=dil?1:0;break}}o[y*w+x]=v}return o};
 const sils=small.map((im,k)=>{const reg=regs[k];let m=new Uint8Array(n);for(let i=0;i<n;i++)if(reg[i]&&Math.abs(im.g[i]-dv)>thr)m[i]=1;m=morph(morph(m,2,true),2,false);const out=new Uint8Array(n),st=[];for(let x=0;x<w;x++)st.push(x,(h-1)*w+x);for(let y=0;y<h;y++)st.push(y*w,y*w+w-1);
  while(st.length){const i=st.pop();if(out[i]||m[i])continue;out[i]=1;const x=i%w,y=i/w|0;if(x>0)st.push(i-1);if(x<w-1)st.push(i+1);if(y>0)st.push(i-w);if(y<h-1)st.push(i+w)}let a=0;for(let i=0;i<n;i++){m[i]=out[i]?0:1;a+=m[i]}return {m,w,h,a}});let ra=0;for(const v of regs[0])ra+=v;const mean=sils.reduce((s,x)=>s+x.a,0)/sils.length/Math.max(1,ra);
 return mean>.05&&mean<.97?{sils,desk:dv,thr,coverage:mean}:null}
// Depth map for one reference view. imgs: {g,w,h} gray at MVS resolution, cams in world, f normalised. Returns Float32 depth (0 = unknown).
export function depthMap(r,nbs,imgs,cams,f,frame,{samples=48,win=2,minNcc=.55}={}){const I=imgs[r],{w,h}=I,s=Math.max(w,h),Cr=cams[r],Rt=tr3(Cr.R),Or=centre(Cr),[x0,x1,y0,y1,z1]=frame.box,FR=frame.R,FO=frame.o;
 // ray in object frame for each pixel, and its entry/exit depths through the object box (z from 0 = table)
 const tin=new Float32Array(w*h),tout=new Float32Array(w*h),DIR=new Float32Array(3*w*h);const of=[0,1,2].map(i=>dot(FR[i],[Or[0]-FO[0],Or[1]-FO[1],Or[2]-FO[2]]));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x,u=(x+.5-w/2)/s/f,v=(y+.5-h/2)/s/f,d=mv3(Rt,[u,v,1]);DIR[3*p]=d[0];DIR[3*p+1]=d[1];DIR[3*p+2]=d[2];const df=[dot(FR[0],d),dot(FR[1],d),dot(FR[2],d)];
  let a=1e-6,b=1e18;const lo=[x0,y0,0],hi=[x1,y1,z1];for(let k=0;k<3;k++){if(Math.abs(df[k])<1e-12){if(of[k]<lo[k]||of[k]>hi[k]){a=1;b=0;break}continue}let t0=(lo[k]-of[k])/df[k],t1=(hi[k]-of[k])/df[k];if(t0>t1)[t0,t1]=[t1,t0];a=Math.max(a,t0);b=Math.min(b,t1)}if(a<b){tin[p]=a;tout[p]=b}}// depth along z_c equals t because d has z_c = 1
 const N=nbs.length,warp=nbs.map(()=>new Float32Array(w*h)),score=new Float32Array(w*h).fill(-2),bestK=new Int16Array(w*h).fill(-1),S=Array.from({length:samples},()=>null);
 // reference statistics
 const box=(a)=>{const t=new Float32Array(w*h),o=new Float32Array(w*h);for(let y=0;y<h;y++){let acc=0;for(let x=-win;x<=win;x++)acc+=a[y*w+Math.min(w-1,Math.max(0,x))];for(let x=0;x<w;x++){t[y*w+x]=acc;acc+=a[y*w+Math.min(w-1,x+win+1)]-a[y*w+Math.max(0,x-win)]}}
  for(let x=0;x<w;x++){let acc=0;for(let y=-win;y<=win;y++)acc+=t[Math.min(h-1,Math.max(0,y))*w+x];for(let y=0;y<h;y++){o[y*w+x]=acc;acc+=t[Math.min(h-1,y+win+1)*w+x]-t[Math.max(0,y-win)*w+x]}}return o};
 const nW=(2*win+1)**2,G=I.g,sI=box(G),sII=box(G.map(v=>v*v)),varI=new Float32Array(w*h);for(let p=0;p<w*h;p++)varI[p]=sII[p]-sI[p]*sI[p]/nW;
 const all=Array.from({length:samples},()=>new Float32Array(w*h));
 for(let k=0;k<samples;k++){for(let q=0;q<N;q++){const n=nbs[q],Cn=cams[n],J=imgs[n],sn=Math.max(J.w,J.h),Wp=warp[q];for(let p=0;p<w*h;p++){if(!(tout[p]>tin[p])){Wp[p]=NaN;continue}const a=1/tin[p],b=1/tout[p],d=1/(a+(b-a)*(k+.5)/samples),X=[Or[0]+d*DIR[3*p],Or[1]+d*DIR[3*p+1],Or[2]+d*DIR[3*p+2]];
    const zc=dot(Cn.R[2],X)+Cn.t[2];if(zc<=1e-9){Wp[p]=NaN;continue}const px=f*(dot(Cn.R[0],X)+Cn.t[0])/zc*sn+J.w/2-.5,py=f*(dot(Cn.R[1],X)+Cn.t[1])/zc*sn+J.h/2-.5;if(px<0||py<0||px>=J.w-1||py>=J.h-1){Wp[p]=NaN;continue}
    const ix=px|0,iy=py|0,fx=px-ix,fy=py-iy,i0=iy*J.w+ix;Wp[p]=(J.g[i0]*(1-fx)+J.g[i0+1]*fx)*(1-fy)+(J.g[i0+J.w]*(1-fx)+J.g[i0+J.w+1]*fx)*fy}}
  const nccs=warp.map(Wp=>{const valid=Wp.map(v=>Number.isNaN(v)?0:1),W0=Wp.map(v=>Number.isNaN(v)?0:v),sJ=box(W0),sJJ=box(W0.map(v=>v*v)),sIJ=box(W0.map((v,p)=>v*G[p])),cnt=box(valid),out=new Float32Array(w*h);
   for(let p=0;p<w*h;p++){if(cnt[p]<nW-.5){out[p]=-1;continue}const vj=sJJ[p]-sJ[p]*sJ[p]/nW,cv=sIJ[p]-sI[p]*sJ[p]/nW;out[p]=vj>1e-6&&varI[p]>1e-6?cv/Math.sqrt(vj*varI[p]):-1}return out});
  const A=all[k];for(let p=0;p<w*h;p++){let b1=-2,b2=-2;for(let q=0;q<N;q++){const v=nccs[q][p];if(v>b1){b2=b1;b1=v}else if(v>b2)b2=v}const sc=N>1?(b1+b2)/2:b1;A[p]=sc;if(sc>score[p]){score[p]=sc;bestK[p]=k}}}
 const depth=new Float32Array(w*h),texMin=nW*16;// local std >= 4 grey levels
 for(let p=0;p<w*h;p++){const k=bestK[p];if(k<0||score[p]<minNcc||varI[p]<texMin)continue;let kk=k+.5;if(k>0&&k<samples-1){const a=all[k-1][p],b=all[k][p],c=all[k+1][p],den=a-2*b+c;if(den<0)kk+=.5*(a-c)/den}
  const a=1/tin[p],b=1/tout[p];depth[p]=1/(a+(b-a)*kk/samples)}
 return {depth,w,h,valid:depth.reduce((s,v)=>s+(v>0),0)}}

// Keep depths confirmed by at least one neighbour depth map.
export function consistency(maps,nbsOf,cams,f,tol=.012){const out=maps.map(m=>m&&{...m,depth:new Float32Array(m.depth)});maps.forEach((m,r)=>{if(!m)return;const {w,h}=m,s=Math.max(w,h),Rt=tr3(cams[r].R),O=centre(cams[r]);let kept=0;
  for(let p=0;p<w*h;p++){const d=m.depth[p];if(!(d>0))continue;const x=p%w,y=(p-x)/w,u=(x+.5-w/2)/s/f,v=(y+.5-h/2)/s/f,dir=mv3(Rt,[u,v,1]),X=[O[0]+d*dir[0],O[1]+d*dir[1],O[2]+d*dir[2]];let ok=false;
   for(const n of nbsOf[r]){const M=maps[n];if(!M)continue;const C=cams[n],zc=dot(C.R[2],X)+C.t[2];if(zc<=0)continue;const sn=Math.max(M.w,M.h),px=Math.round(f*(dot(C.R[0],X)+C.t[0])/zc*sn+M.w/2-.5),py=Math.round(f*(dot(C.R[1],X)+C.t[1])/zc*sn+M.h/2-.5);if(px<0||py<0||px>=M.w||py>=M.h)continue;const dn=M.depth[py*M.w+px];if(dn>0&&Math.abs(dn-zc)<tol*zc){ok=true;break}}
   if(ok)kept++;else out[r].depth[p]=0}out[r].valid=kept});return out}

// Depth-based space carving in the object frame.
export function carveDepth(maps,cams,f,frame,{budget=1.2e6,sils=null}={}){const [x0,x1,y0,y1,z1]=frame.box,ex=x1-x0,ey=y1-y0,v=Math.cbrt(ex*ey*z1/budget),nx=Math.ceil(ex/v),ny=Math.ceil(ey/v),nz=Math.ceil(z1/v),N=nx*ny*nz,free=new Uint16Array(N),seen=new Uint16Array(N),FR=frame.R,FO=frame.o;
 maps.forEach((m,r)=>{if(!m)return;const C=cams[r],s=Math.max(m.w,m.h),R=C.R,t=C.t;// compose object frame -> camera
  const A=[0,1,2].map(i=>[0,1,2].map(j=>R[i][0]*FR[j][0]+R[i][1]*FR[j][1]+R[i][2]*FR[j][2])),b=[0,1,2].map(i=>dot(R[i],FO)+t[i]),marg=1.5*v;let idx=0;
  for(let k=0;k<nz;k++){const z=(k+.5)*v;for(let j=0;j<ny;j++){const y=y0+(j+.5)*v;for(let i=0;i<nx;i++,idx++){const x=x0+(i+.5)*v,zc=A[2][0]*x+A[2][1]*y+A[2][2]*z+b[2];if(zc<=0)continue;
   const px=(f*(A[0][0]*x+A[0][1]*y+A[0][2]*z+b[0])/zc*s+m.w/2)|0,py=(f*(A[1][0]*x+A[1][1]*y+A[1][2]*z+b[1])/zc*s+m.h/2)|0;if(px<0||py<0||px>=m.w||py>=m.h)continue;const d=m.depth[py*m.w+px];if(!(d>0))continue;seen[idx]++;if(zc<d-marg)free[idx]++}}}});
 // silhouettes: a voxel that projects onto the desk in two or more photos is empty
 const out=new Uint16Array(sils?N:0);if(sils)cams.forEach((C,r)=>{const S=sils[r];if(!C||!S)return;const s=Math.max(S.w,S.h),R=C.R,t=C.t,A=[0,1,2].map(i=>[0,1,2].map(j=>R[i][0]*FR[j][0]+R[i][1]*FR[j][1]+R[i][2]*FR[j][2])),b=[0,1,2].map(i=>dot(R[i],FO)+t[i]);let idx=0;
  for(let k=0;k<nz;k++){const z=(k+.5)*v;for(let j=0;j<ny;j++){const y=y0+(j+.5)*v;for(let i=0;i<nx;i++,idx++){const x=x0+(i+.5)*v,zc=A[2][0]*x+A[2][1]*y+A[2][2]*z+b[2];if(zc<=0)continue;const px=(f*(A[0][0]*x+A[0][1]*y+A[0][2]*z+b[0])/zc*s+S.w/2)|0,py=(f*(A[1][0]*x+A[1][1]*y+A[1][2]*z+b[1])/zc*s+S.h/2)|0;if(px<0||py<0||px>=S.w||py>=S.h||!S.m[py*S.w+px])out[idx]++}}}});
 const occ=new Uint8Array(N);let filled=0;for(let i=0;i<N;i++)if(!(free[i]>=Math.max(2,Math.ceil(.15*seen[i])))&&!(sils&&out[i]>=Math.max(2,Math.ceil(.2*seen[i])))){occ[i]=1;filled++}
 // the object rests on the table: the lowest layers take the footprint of the layer just above them (table depth noise)
 const kb=Math.min(nz-1,Math.max(2,Math.round(.03*z1/v))),L=nx*ny;for(let k=0;k<kb;k++)for(let q=0;q<L;q++){const a=occ[k*L+q],b2=occ[kb*L+q];if(a!==b2){occ[k*L+q]=b2;filled+=b2-a}}
 // the box border is outside the object by construction
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(i===0||j===0||i===nx-1||j===ny-1||k===nz-1){const q=i+nx*(j+ny*k);if(occ[q]){occ[q]=0;filled--}}
 return {occ,nx,ny,nz,v,x0,y0,filled,volume:filled*v**3}}

// Full dense stage. images: gray {g,w,h} (any size; downscaled here), sparse: result of reconstructSparse.
export function reconstructDense(images,sparse,{maxSide=360,budget=1.2e6,length=null,turntable=false,regions=null,progress=()=>{}}={}){const {cams,f,points}=sparse,frame=turntable?turntableFrame(points,cams):objectFrame(points,cams);
 const small=images.map(im=>{const k=Math.min(1,maxSide/Math.max(im.w,im.h));if(k===1)return im;const W=Math.round(im.w*k),H=Math.round(im.h*k),g=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,n=0;for(let yy=Math.floor(y/k);yy<Math.min(im.h,Math.floor((y+1)/k));yy++)for(let xx=Math.floor(x/k);xx<Math.min(im.w,Math.floor((x+1)/k));xx++){s+=im.g[yy*im.w+xx];n++}g[y*W+x]=n?s/n:0}return {g,w:W,h:H}});
 const reg=cams.map((c,i)=>c?i:-1).filter(i=>i>=0),C=reg.map(i=>centre(cams[i])),look=frame.o;
 const nbsOf=[];for(const r of reg){const cr=centre(cams[r]),dr=nrm([look[0]-cr[0],look[1]-cr[1],look[2]-cr[2]]),cand=[];for(const n of reg){if(n===r)continue;const cn=centre(cams[n]),dn=nrm([look[0]-cn[0],look[1]-cn[1],look[2]-cn[2]]),ang=Math.acos(Math.min(1,dot(dr,dn)))*180/Math.PI;if(ang>=4&&ang<=40)cand.push([Math.abs(ang-15),n])}cand.sort((a,b)=>a[0]-b[0]);nbsOf[r]=cand.slice(0,3).map(c=>c[1])}
 const maps=[];let done=0;for(const r of reg){progress('Depth map '+(++done)+' / '+reg.length+'…');maps[r]=nbsOf[r].length?depthMap(r,nbsOf[r],small,cams,f,frame):null}
 progress('Checking depth consistency…');const good=consistency(maps,nbsOf,cams,f);let S=null;if(turntable){progress('Cutting the outline against the desk…');try{S=deskSilhouettes(small,regions,images[0].w)}catch{}}
 progress('Carving the volume…');const g=manifoldFill(largestComponent(carveDepth(good,cams,f,frame,{budget,sils:S?.sils})));
 if(!g.filled)throw new Error('Nothing left after carving: the depth maps did not separate the object from the table.');progress('Building the mesh…');const P=surfaceNets(g,10);
 // scale: the photos have no absolute scale; normalise the longest horizontal side to `length` (or keep reconstruction units)
 // turn the footprint to its smallest bounding rectangle, so X / Y are the object's length and width
 {let bestA=Infinity,bestT=0;for(let d=0;d<90;d+=1){const t=d*Math.PI/180,c=Math.cos(t),sn=Math.sin(t);let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;for(let i=0;i<P.length;i+=30){const u=c*P[i]+sn*P[i+1],v=-sn*P[i]+c*P[i+1];a0=Math.min(a0,u);a1=Math.max(a1,u);b0=Math.min(b0,v);b1=Math.max(b1,v)}const A=(a1-a0)*(b1-b0);if(A<bestA){bestA=A;bestT=(b1-b0)>(a1-a0)?t+Math.PI/2:t}}
  const c=Math.cos(bestT),sn=Math.sin(bestT);for(let i=0;i<P.length;i+=3){const u=c*P[i]+sn*P[i+1],v=-sn*P[i]+c*P[i+1];P[i]=u;P[i+1]=v}}
 let mnx=Infinity,mxx=-Infinity,mny=Infinity,mxy=-Infinity;for(let i=0;i<P.length;i+=3){mnx=Math.min(mnx,P[i]);mxx=Math.max(mxx,P[i]);mny=Math.min(mny,P[i+1]);mxy=Math.max(mxy,P[i+1])}const k=length?length/Math.max(mxx-mnx,mxy-mny):1;if(k!==1)for(let i=0;i<P.length;i++)P[i]*=k;
 const cov=reg.map(r=>good[r]?good[r].valid/(good[r].w*good[r].h):0);
 return {positions:P,report:{voxel:+(g.v*k).toFixed(3),depthCoverage:+(100*cov.reduce((s,x)=>s+x,0)/Math.max(1,cov.length)).toFixed(1),tablePoints:frame.tablePoints,objectPoints:frame.objectPoints,scaleFactor:k,silhouettes:S?+(100*S.coverage).toFixed(0):null},frame,maps:good}}
