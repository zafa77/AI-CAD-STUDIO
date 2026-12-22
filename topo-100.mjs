// topo-100.mjs — Strengthen / lighten (RC41): topology optimization on the Strength-check voxel model.
// Pure ES module (no DOM): runs in Node (tests) and in topo-worker-100.mjs. Units: mm, N, MPa, g.
// Honest scope: SIMP compliance (stiffness) minimisation for one load case on cubic voxels, density filter, optimality-
// criteria update. The result is a shape SUGGESTION as a voxel/triangle mesh for 3D printing, not an editable CAD solid.
// Stress is not a constraint: the lighter part is nearly as stiff, but its peak stress can be higher (reported honestly).
import {feaModel,feaStresses,MATERIALS} from './fea-100.mjs';

const N6=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
function meshVolume(v,t){let s=0;for(let i=0;i<t.length;i+=3){const a=3*t[i],b=3*t[i+1],c=3*t[i+2];s+=v[a]*(v[b+1]*v[c+2]-v[b+2]*v[c+1])-v[a+1]*(v[b]*v[c+2]-v[b+2]*v[c])+v[a+2]*(v[b]*v[c+1]-v[b+1]*v[c])}return Math.abs(s/6)}

// ---------- multigrid-preconditioned operator ----------
// Each level is a voxel grid of hexahedra with per-element stiffness weights; K = sum_e w_e·s·Ke (s = element size
// in fine voxels, since K scales with h), assembled per node as 27 3x3 blocks (the RC40 stencil layout). Level 0 is
// the FEA model itself; coarser levels merge 2x2x2 voxels (weight = mean of the children, empty children count 0)
// and use trilinear prolongation. Nodes that are fixed or touch no stiff element are inactive (u = 0).
// The preconditioner is one V-cycle (damped block-Jacobi smoothing, PCG on the coarsest level); the outer solver is
// a flexible PCG, so the slightly inexact coarse solve does not spoil convergence.
const Q64=(()=>{const Q=new Int32Array(64);for(let a=0;a<8;a++)for(let b=0;b<8;b++)Q[8*a+b]=((b&1)-(a&1)+1)+3*(((b>>1)&1)-((a>>1)&1)+1)+9*(((b>>2)&1)-((a>>2)&1)+1);return Q})();
function makeLevel(N,nbr,eNodes,fixed,scale){return {N,nbr,eNodes,NE:eNodes.length/8,fixed,scale,w:new Float64Array(eNodes.length/8),Kn:new Float64Array(243*N),Ks:new Float32Array(243*N),pre:new Float64Array(9*N),active:new Uint8Array(N),
  t1:new Float64Array(3*N),t2:new Float64Array(3*N),t3:new Float64Array(3*N),t4:new Float64Array(3*N)}}
function assembleLevel(L,Ke){const {NE,eNodes,w,Kn,active,scale}=L;Kn.fill(0);active.fill(0);
  for(let e=0;e<NE;e++){const we=w[e]*scale;if(!(we>0))continue;const en=8*e;
    for(let a=0;a<8;a++){const na=eNodes[en+a],base=243*na;active[na]=1;
      for(let b=0;b<8;b++){const s=base+9*Q64[8*a+b];for(let r=0;r<3;r++){const kr=24*(3*a+r)+3*b;Kn[s+3*r]+=we*Ke[kr];Kn[s+3*r+1]+=we*Ke[kr+1];Kn[s+3*r+2]+=we*Ke[kr+2]}}}}
  finishLevel(L)}
// Galerkin coarse operator C.K = P^T·F.K·P over the active fine nodes (P = trilinear prolongation, zero on inactive
// fine nodes), so the coarse levels see the real stiffness contrast between solid and nearly empty voxels.
function galerkin(F,C){const Kc=C.Kn,{Pi,Pw,ijk}=C,FK=F.Kn,fa=F.active,fn=F.nbr;Kc.fill(0);C.active.fill(0);
  for(let n=0;n<F.N;n++){if(!fa[n])continue;for(let q=0;q<27;q++){const j=fn[27*n+q];if(j<0||!fa[j])continue;const B=243*n+9*q;
      for(let p1=0;p1<8;p1++){const m=Pi[8*n+p1];if(m<0)break;const w1=Pw[8*n+p1],mi=3*m;
        for(let p2=0;p2<8;p2++){const k=Pi[8*j+p2];if(k<0)break;const w=w1*Pw[8*j+p2],ki=3*k,s=243*m+9*((ijk[ki]-ijk[mi]+1)+3*(ijk[ki+1]-ijk[mi+1]+1)+9*(ijk[ki+2]-ijk[mi+2]+1));
          for(let r=0;r<9;r++)Kc[s+r]+=w*FK[B+r]}}}}
  for(let m=0;m<C.N;m++){const s=243*m+117;if(Kc[s]>0&&Kc[s+4]>0&&Kc[s+8]>0)C.active[m]=1}
  finishLevel(C)}
function finishLevel(L){const {N,Kn,pre,active,fixed}=L;
  for(let n=0;n<N;n++){if(fixed[n])active[n]=0;if(!active[n])continue;const s=243*n+117,a=Kn[s],b=Kn[s+1],c=Kn[s+2],d=Kn[s+3],e=Kn[s+4],f=Kn[s+5],g=Kn[s+6],h=Kn[s+7],i=Kn[s+8];
    const A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,det=a*A+b*B+c*C;if(!(Math.abs(det)>0)){active[n]=0;continue}const o=9*n;
    pre[o]=A/det;pre[o+1]=-(b*i-c*h)/det;pre[o+2]=(b*f-c*e)/det;pre[o+3]=B/det;pre[o+4]=(a*i-c*g)/det;pre[o+5]=-(a*f-c*d)/det;pre[o+6]=C/det;pre[o+7]=-(a*h-b*g)/det;pre[o+8]=(a*e-b*d)/det}
  L.Ks.set(Kn)}
// y = K·x with the float64 matrix (outer solver) or its float32 copy (smoothing and coarse levels: half the memory traffic)
function matvecL(L,x,y){const {N,nbr,active}=L,Kn=L.Ks;for(let n=0;n<N;n++){const o=3*n;if(!active[n]){y[o]=y[o+1]=y[o+2]=0;continue}const base=243*n,nb=27*n;let y0=0,y1=0,y2=0;
    for(let q=0;q<27;q++){const j=nbr[nb+q];if(j<0)continue;const s=base+9*q,xj=3*j,a=x[xj],b=x[xj+1],c=x[xj+2];
      y0+=Kn[s]*a+Kn[s+1]*b+Kn[s+2]*c;y1+=Kn[s+3]*a+Kn[s+4]*b+Kn[s+5]*c;y2+=Kn[s+6]*a+Kn[s+7]*b+Kn[s+8]*c}
    y[o]=y0;y[o+1]=y1;y[o+2]=y2}}
function matvec64(L,x,y){const {N,nbr,active,Kn}=L;for(let n=0;n<N;n++){const o=3*n;if(!active[n]){y[o]=y[o+1]=y[o+2]=0;continue}const base=243*n,nb=27*n;let y0=0,y1=0,y2=0;
    for(let q=0;q<27;q++){const j=nbr[nb+q];if(j<0)continue;const s=base+9*q,xj=3*j,a=x[xj],b=x[xj+1],c=x[xj+2];
      y0+=Kn[s]*a+Kn[s+1]*b+Kn[s+2]*c;y1+=Kn[s+3]*a+Kn[s+4]*b+Kn[s+5]*c;y2+=Kn[s+6]*a+Kn[s+7]*b+Kn[s+8]*c}
    y[o]=y0;y[o+1]=y1;y[o+2]=y2}}
// z (+)= om·D^-1 r
function jacobiL(L,r,z,om,add){const {N,pre,active}=L;for(let n=0;n<N;n++){const o=3*n;if(!active[n]){z[o]=z[o+1]=z[o+2]=0;continue}const P=9*n,a=r[o],b=r[o+1],c=r[o+2],
    z0=om*(pre[P]*a+pre[P+1]*b+pre[P+2]*c),z1=om*(pre[P+3]*a+pre[P+4]*b+pre[P+5]*c),z2=om*(pre[P+6]*a+pre[P+7]*b+pre[P+8]*c);if(add){z[o]+=z0;z[o+1]+=z1;z[o+2]+=z2}else{z[o]=z0;z[o+1]=z1;z[o+2]=z2}}}
// coarse level from a fine level: fine element cells (ci,cj,ck) on a grid nx,ny,nz; fine node coordinates nodeIJK
function coarsen(F,cellIJK,nx,ny,nz,nodeIJK){const cx=Math.ceil(nx/2),cy=Math.ceil(ny/2),cz=Math.ceil(nz/2),cOf=new Int32Array(cx*cy*cz).fill(-1),cells=[],parent=new Int32Array(F.NE);
  for(let e=0;e<F.NE;e++){const i=cellIJK[3*e]>>1,j=cellIJK[3*e+1]>>1,k=cellIJK[3*e+2]>>1,c=i+cx*(j+cy*k);if(cOf[c]<0){cOf[c]=cells.length/3;cells.push(i,j,k)}parent[e]=cOf[c]}
  const NEc=cells.length/3,VX=cx+1,VY=cy+1,VZ=cz+1,nOf=new Int32Array(VX*VY*VZ).fill(-1),nIJK=[],eN=new Int32Array(8*NEc);
  for(let e=0;e<NEc;e++)for(let l=0;l<8;l++){const I=cells[3*e]+(l&1),J=cells[3*e+1]+((l>>1)&1),K=cells[3*e+2]+((l>>2)&1),g=I+VX*(J+VY*K);if(nOf[g]<0){nOf[g]=nIJK.length/3;nIJK.push(I,J,K)}eN[8*e+l]=nOf[g]}
  const Nc=nIJK.length/3,nbr=new Int32Array(27*Nc).fill(-1);
  for(let n=0;n<Nc;n++){const I=nIJK[3*n],J=nIJK[3*n+1],K=nIJK[3*n+2];let q=0;for(let dk=-1;dk<=1;dk++)for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++,q++){const a=I+di,b=J+dj,c=K+dk;if(a>=0&&b>=0&&c>=0&&a<VX&&b<VY&&c<VZ)nbr[27*n+q]=nOf[a+VX*(b+VY*c)]}}
  // prolongation: fine node -> up to 8 coarse nodes (trilinear)
  const Pi=new Int32Array(8*F.N).fill(-1),Pw=new Float64Array(8*F.N),fixed=new Uint8Array(Nc);let anyFixed=false;
  for(let n=0;n<F.N;n++){const I=nodeIJK[3*n],J=nodeIJK[3*n+1],K=nodeIJK[3*n+2],ax=I&1?[[I>>1,.5],[(I>>1)+1,.5]]:[[I>>1,1]],ay=J&1?[[J>>1,.5],[(J>>1)+1,.5]]:[[J>>1,1]],az=K&1?[[K>>1,.5],[(K>>1)+1,.5]]:[[K>>1,1]];let p=0;
    for(const [a,wa] of ax)for(const [b,wb] of ay)for(const [c,wc] of az){if(a>=VX||b>=VY||c>=VZ)continue;const m=nOf[a+VX*(b+VY*c)];if(m<0)continue;Pi[8*n+p]=m;Pw[8*n+p]=wa*wb*wc;p++}
    if(F.fixed[n]&&!(I&1)&&!(J&1)&&!(K&1)){const m=nOf[(I>>1)+VX*((J>>1)+VY*(K>>1))];if(m>=0){fixed[m]=1;anyFixed=true}}}
  if(!anyFixed)for(let n=0;n<F.N;n++)if(F.fixed[n])for(let p=0;p<8;p++){const m=Pi[8*n+p];if(m>=0)fixed[m]=1}
  const C=makeLevel(Nc,nbr,eN,new Uint8Array(Nc),2*F.scale);C.parent=parent;C.Pi=Pi;C.Pw=Pw;C.ijk=Int32Array.from(nIJK);
  return {C,cellIJK:Int32Array.from(cells),nx:cx,ny:cy,nz:cz,nodeIJK:Int32Array.from(nIJK)}}
function makeOperator(M){const {N,nbr,eNodes,NE,Ke,isFixed,nx,ny,nz,elems,gOf,NX,NY}=M;
  const L0=makeLevel(N,nbr,eNodes,isFixed,1),levels=[L0];
  let cellIJK=new Int32Array(3*NE),nodeIJK=new Int32Array(3*N),gx=nx,gy=ny,gz=nz;
  for(let e=0;e<NE;e++){const c=elems[e],i=c%nx,j=((c-i)/nx)%ny;cellIJK[3*e]=i;cellIJK[3*e+1]=j;cellIJK[3*e+2]=(c-i-nx*j)/(nx*ny)}
  for(let n=0;n<N;n++){const g=gOf[n],I=g%NX,J=((g-I)/NX)%NY;nodeIJK[3*n]=I;nodeIJK[3*n+1]=J;nodeIJK[3*n+2]=(g-I-NX*J)/(NX*NY)}
  while(levels[levels.length-1].N>400&&levels.length<6&&Math.max(gx,gy,gz)>2){const F=levels[levels.length-1],r=coarsen(F,cellIJK,gx,gy,gz,nodeIJK);if(r.C.N>.6*F.N)break;levels.push(r.C);({cellIJK,nodeIJK,nx:gx,ny:gy,nz:gz}=r)}
  const assemble=(Ee,fresh)=>{L0.w.set(Ee);assembleLevel(L0,Ke);for(let l=1;l<levels.length;l++)galerkin(levels[l-1],levels[l]);
    if(nAsm++%10===0||fresh)for(const L of levels)L.om=1.3/lambdaMax(L)};let nAsm=0;
  // largest eigenvalue of D^-1·K by a few power iterations (from below); the smoother uses om = 1.3/lambda < 2/lambda
  const lambdaMax=L=>{const n3=3*L.N,x=L.t3,y=L.t4,z=L.t1;let s=12345,lam=1;for(let i=0;i<n3;i++){s=(s*1103515245+12345)%2147483648;x[i]=s/2147483648-.5}
    for(let it=0;it<12;it++){matvecL(L,x,y);jacobiL(L,y,z,1,false);let a=0,b=0;for(let i=0;i<n3;i++){a+=z[i]*z[i];b+=x[i]*x[i]}lam=Math.sqrt(a/(b||1));const k=1/(Math.sqrt(a)||1);for(let i=0;i<n3;i++)x[i]=z[i]*k}
    return lam>0?lam:1};
  const nu=2,last=levels.length-1;
  const coarseSolve=(L,r,z)=>{const n3=3*L.N,{t1:res,t2:zz,t3:p,t4:Ap}=L;z.fill(0);res.set(r);let rr0=0;for(let i=0;i<n3;i++)rr0+=r[i]*r[i];if(!(rr0>0))return;
    jacobiL(L,res,zz,1,false);p.set(zz);let rz=0;for(let i=0;i<n3;i++)rz+=res[i]*zz[i];
    for(let it=0;it<50;it++){matvecL(L,p,Ap);let pAp=0;for(let i=0;i<n3;i++)pAp+=p[i]*Ap[i];if(!(pAp>0))break;const al=rz/pAp;let rr=0;for(let i=0;i<n3;i++){z[i]+=al*p[i];res[i]-=al*Ap[i];rr+=res[i]*res[i]}
      if(rr<1e-2*rr0)break;jacobiL(L,res,zz,1,false);let rz2=0;for(let i=0;i<n3;i++)rz2+=res[i]*zz[i];const be=rz2/rz;rz=rz2;for(let i=0;i<n3;i++)p[i]=zz[i]+be*p[i]}};
  const rc=levels.map(L=>new Float64Array(3*L.N)),zc=levels.map(L=>new Float64Array(3*L.N));
  const vcycle=(l,r,z)=>{const L=levels[l];if(l===last){coarseSolve(L,r,z);return}const n3=3*L.N,res=L.t1,Az=L.t2,om=L.om;
    jacobiL(L,r,z,om,false);for(let s=1;s<nu;s++){matvecL(L,z,Az);for(let i=0;i<n3;i++)res[i]=r[i]-Az[i];jacobiL(L,res,z,om,true)}
    matvecL(L,z,Az);for(let i=0;i<n3;i++)res[i]=r[i]-Az[i];
    const C=levels[l+1],R=rc[l+1],Z=zc[l+1],Pi=C.Pi,Pw=C.Pw;R.fill(0);
    for(let n=0;n<L.N;n++){if(!L.active[n])continue;const a=res[3*n],b=res[3*n+1],c=res[3*n+2];for(let p=0;p<8;p++){const m=Pi[8*n+p];if(m<0)break;const w=Pw[8*n+p];R[3*m]+=w*a;R[3*m+1]+=w*b;R[3*m+2]+=w*c}}
    for(let m=0;m<C.N;m++)if(!C.active[m])R[3*m]=R[3*m+1]=R[3*m+2]=0;
    vcycle(l+1,R,Z);
    for(let n=0;n<L.N;n++){if(!L.active[n])continue;let a=0,b=0,c=0;for(let p=0;p<8;p++){const m=Pi[8*n+p];if(m<0)break;const w=Pw[8*n+p];a+=w*Z[3*m];b+=w*Z[3*m+1];c+=w*Z[3*m+2]}z[3*n]+=a;z[3*n+1]+=b;z[3*n+2]+=c}
    for(let s=0;s<nu;s++){matvecL(L,z,Az);for(let i=0;i<n3;i++)res[i]=r[i]-Az[i];jacobiL(L,res,z,om,true)}};
  return {assemble,matvec:(x,y)=>matvec64(L0,x,y),precond:(r,z)=>vcycle(0,r,z),active:L0.active,levels:levels.map(L=>L.N)}}

// Flexible preconditioned conjugate gradient, warm-started from u (updated in place). Returns {it, res}.
function pcg(op,f,u,tol,maxIter,work){const n3=f.length,{r,z,p,Ap,rOld}=work,act=op.active;
  for(let n=0;n<act.length;n++)if(!act[n])u[3*n]=u[3*n+1]=u[3*n+2]=0;
  op.matvec(u,Ap);let fn=0;for(let i=0;i<n3;i++){const fi=act[(i/3)|0]?f[i]:0;r[i]=fi-Ap[i];fn+=fi*fi}fn=Math.sqrt(fn)||1;
  op.precond(r,z);p.set(z);let rz=0,rr=0;for(let i=0;i<n3;i++){rz+=r[i]*z[i];rr+=r[i]*r[i]}let res=Math.sqrt(rr)/fn,it=0;
  for(;it<maxIter&&res>=tol;){op.matvec(p,Ap);let pAp=0;for(let i=0;i<n3;i++)pAp+=p[i]*Ap[i];if(!(pAp>0))break;
    const al=rz/pAp;rr=0;rOld.set(r);for(let i=0;i<n3;i++){u[i]+=al*p[i];r[i]-=al*Ap[i];rr+=r[i]*r[i]}res=Math.sqrt(rr)/fn;it++;if(res<tol)break;
    op.precond(r,z);let rz2=0,fz=0;for(let i=0;i<n3;i++){rz2+=r[i]*z[i];fz+=z[i]*(r[i]-rOld[i])}const be=Math.max(0,fz/rz);rz=rz2;for(let i=0;i<n3;i++)p[i]=z[i]+be*p[i]}
  return {it,res}}

// element strain energy ue'·Ke·ue for the unit-cube, E=1 element
function elementEnergy(M,u,out){const {NE,eNodes,Ke}=M,ue=new Float64Array(24);
  for(let e=0;e<NE;e++){for(let l=0;l<8;l++){const o=3*eNodes[8*e+l];ue[3*l]=u[o];ue[3*l+1]=u[o+1];ue[3*l+2]=u[o+2]}
    let s=0;for(let i=0;i<24;i++){const ui=ue[i];if(!ui)continue;let k=0;const r=24*i;for(let j=0;j<24;j++)k+=Ke[r+j]*ue[j];s+=ui*k}out[e]=s}return out}

// density filter: weights max(0, rmin - centre distance) between design voxels (in voxel units)
function makeFilter(M,rmin){const {nx,ny,nz,elems,eOf,NE}=M,R=Math.max(0,Math.ceil(rmin)-1),start=new Int32Array(NE+1),idx=[],wt=[],Hs=new Float64Array(NE);
  for(let e=0;e<NE;e++){const c=elems[e],i=c%nx,j=((c-i)/nx)%ny,k=(c-i-nx*j)/(nx*ny);start[e]=idx.length;
    for(let dk=-R;dk<=R;dk++)for(let dj=-R;dj<=R;dj++)for(let di=-R;di<=R;di++){const a=i+di,b=j+dj,d=k+dk;if(a<0||b<0||d<0||a>=nx||b>=ny||d>=nz)continue;const q=eOf[a+nx*(b+ny*d)];if(q<0)continue;
      const w=rmin-Math.hypot(di,dj,dk);if(w>0){idx.push(q);wt.push(w);Hs[e]+=w}}}
  start[NE]=idx.length;const I=Int32Array.from(idx),W=Float64Array.from(wt);
  const apply=(x,out)=>{for(let e=0;e<NE;e++){let s=0;for(let p=start[e];p<start[e+1];p++)s+=W[p]*x[I[p]];out[e]=s/Hs[e]}return out};
  // transpose (chain rule): out_j = sum_e H_ej g_e / Hs_e  (H symmetric)
  const applyT=(g,out)=>{for(let e=0;e<NE;e++){let s=0;for(let p=start[e];p<start[e+1];p++){const q=I[p];s+=W[p]*g[q]/Hs[q]}out[e]=s}return out};
  return {apply,applyT}}

function analyse(M,op,u,Ee,tol,maxIter,work,fresh){op.assemble(Ee,fresh);const s=pcg(op,M.f,u,tol,maxIter,work);let c=0;for(let i=0;i<u.length;i++)c+=M.f[i]*u[i];return {compliance:c*M.E*M.h,...s}}

function summary(M,op,u,solid,count,volumeMm3,density){const {maxVM}=feaStresses(M,u,solid);let c=0,maxD=0;for(let i=0;i<u.length;i++)c+=M.f[i]*u[i];
  for(let n=0;n<M.N;n++)if(op.active[n]){const d=Math.hypot(u[3*n],u[3*n+1],u[3*n+2]);if(d>maxD)maxD=d}
  return {compliance:c*M.E*M.h,maxVonMises:maxVM,safetyFactor:maxVM>0?M.Y/maxVM:Infinity,maxDisplacement:maxD,volumeMm3,massG:density>0?volumeMm3*density/1000:NaN,voxels:count}}

export function optimizeShape({vertices,triangles,material,fixed,load,maxVoxels=15000,volumeFraction=0.5,iterations=40,penal=3,filterRadius=1.5,onIteration}={}){
  const T0=Date.now(),vf=Number(volumeFraction);
  if(!(vf>=0.1&&vf<=0.9))return {ok:false,error:'Material to keep (volumeFraction) must be between 0.1 and 0.9 (10 %–90 %).'};
  const nIt=Math.floor(Number(iterations));if(!(nIt>=1&&nIt<=300))return {ok:false,error:'Iterations must be a number between 1 and 300.'};
  const p=Number(penal),rmin=Number(filterRadius);if(!(p>=1&&p<=6))return {ok:false,error:'Penalty (penal) must be between 1 and 6.'};if(!(rmin>=1&&rmin<=4))return {ok:false,error:'Filter radius must be between 1 and 4 voxels.'};
  const capV=40000,pre=[];if(Number(maxVoxels)>capV){pre.push(`Detail limited to ${capV} voxels for shape optimisation (memory and time).`);maxVoxels=capV}
  const M=feaModel({vertices,triangles,material,fixed,load,maxVoxels});if(!M.ok)return M;
  const mat=material||MATERIALS.pla,density=Number(mat.density),warnings=[...pre,...M.warnings],{NE,N,nx,ny,nz,elems,eOf,eNodes,isFixed}=M,n3=3*N;
  if(!(density>0))warnings.push('The material has no density; mass is not reported.');
  if(NE<200)return {ok:false,error:`The part is only ${NE} voxels at this detail; increase the detail to optimise its shape.`};
  // passive solid: voxels touching the held face or the load face
  const isLoad=new Uint8Array(N);for(const n of M.loadNodes)isLoad[n]=1;const held=new Uint8Array(NE),passive=new Uint8Array(NE);let nPas=0;
  for(let e=0;e<NE;e++){for(let l=0;l<8;l++){const n=eNodes[8*e+l];if(isFixed[n])held[e]=1;if(isFixed[n]||isLoad[n])passive[e]=1}nPas+=passive[e]}
  const target=Math.round(vf*NE);if(nPas>=target)return {ok:false,error:`The held and loaded faces alone use ${Math.round(nPas/NE*100)} % of the part; keep more material (volumeFraction) or pick smaller faces.`};
  const meshVol=meshVolume(vertices,triangles),voxVol=NE*M.h**3,V0=M.warnings.some(w=>/not closed/.test(w))||!(meshVol>0)?voxVol:meshVol;
  const op=makeOperator(M),flt=makeFilter(M,rmin),work={r:new Float64Array(n3),z:new Float64Array(n3),p:new Float64Array(n3),Ap:new Float64Array(n3),rOld:new Float64Array(n3)};
  // before: full solid, full accuracy
  const ones=new Float64Array(NE).fill(1),u0=new Float64Array(n3),b=analyse(M,op,u0,ones,1e-6,8000,work);
  if(b.res>=1e-4)warnings.push(`The solver for the original part stopped at relative residual ${b.res.toExponential(1)}; numbers are approximate.`);
  const before=summary(M,op,u0,M.solid,NE,V0,density);
  // SIMP loop
  const Emin=1e-9,x=new Float64Array(NE),xP=new Float64Array(NE),xn=new Float64Array(NE),Ee=new Float64Array(NE),ce=new Float64Array(NE),dc=new Float64Array(NE),dcx=new Float64Array(NE),dv=new Float64Array(NE),ones2=new Float64Array(NE).fill(1);
  const x0=(target-nPas)/(NE-nPas);for(let e=0;e<NE;e++)x[e]=passive[e]?1:x0;flt.applyT(ones2,dv);
  const phys=(xs,out)=>{flt.apply(xs,out);for(let e=0;e<NE;e++)if(passive[e])out[e]=1;return out};phys(x,xP);
  const grid={origin:[...M.origin],h:M.h,nx,ny,nz},dens=new Float32Array(nx*ny*nz),u=Float64Array.from(u0),history=[];let change=1,it=0,pcgIts=0,lastVol=vf;
  for(;it<nIt;it++){for(let e=0;e<NE;e++)Ee[e]=Emin+Math.pow(xP[e],p)*(1-Emin);
    const s=analyse(M,op,u,Ee,1e-3,3000,work);pcgIts+=s.it;history.push(s.compliance);elementEnergy(M,u,ce);
    const sc=M.E*M.h;for(let e=0;e<NE;e++)dc[e]=passive[e]?0:-p*Math.pow(xP[e],p-1)*(1-Emin)*ce[e]*sc;flt.applyT(dc,dcx);
    // optimality criteria with bisection on the volume multiplier, move limit 0.2
    // bracket scaled to the sensitivities (compliance grows with F², so a fixed bracket fails for large forces):
    // at lm = l2 every be <= 1e-3, i.e. all design voxels shrink by the move limit
    let rMax=0;for(let e=0;e<NE;e++)if(!passive[e]){const q=Math.max(0,-dcx[e])/dv[e];if(q>rMax)rMax=q}
    let l1=0,l2=(rMax>0&&Number.isFinite(rMax)?rMax:1)*1e6;const move=.2;
    for(let k=0;k<200&&(l2-l1)/(l1+l2)>1e-4;k++){const lm=.5*(l1+l2);
      for(let e=0;e<NE;e++){if(passive[e]){xn[e]=1;continue}const xe=x[e],be=Math.sqrt(Math.max(0,-dcx[e])/(dv[e]*lm));xn[e]=Math.max(0,Math.max(xe-move,Math.min(1,Math.min(xe+move,xe*be))))}
      phys(xn,xP);let vol=0;for(let e=0;e<NE;e++)vol+=xP[e];if(vol>target)l1=lm;else l2=lm}
    change=0;for(let e=0;e<NE;e++){const d=Math.abs(xn[e]-x[e]);if(d>change)change=d;x[e]=xn[e]}phys(x,xP);
    lastVol=0;for(let e=0;e<NE;e++)lastVol+=xP[e];lastVol/=NE;
    if(onIteration){dens.fill(0);let vol=0;for(let e=0;e<NE;e++){dens[elems[e]]=xP[e];vol+=xP[e]}onIteration(it+1,{compliance:s.compliance,volume:vol/NE,change,density:dens,grid})}}
  // final binary design: grow from the held voxels, always taking the densest neighbouring voxel (6-connected), until
  // the target count is reached — the same set as a density threshold, minus floating islands — then add any missing
  // passive voxel (load face) by continuing the growth.
  const keep=new Uint8Array(NE),inHeap=new Uint8Array(NE),heap=[],key=e=>xP[e];
  const push=e=>{inHeap[e]=1;heap.push(e);let i=heap.length-1;while(i>0){const q=(i-1)>>1;if(key(heap[q])>=key(heap[i]))break;[heap[q],heap[i]]=[heap[i],heap[q]];i=q}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&key(heap[l])>key(heap[m]))m=l;if(r<heap.length&&key(heap[r])>key(heap[m]))m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return top};
  let kept=0,pasLeft=nPas;const take=e=>{keep[e]=1;kept++;if(passive[e])pasLeft--;const c=elems[e],i=c%nx,j=((c-i)/nx)%ny,k=(c-i-nx*j)/(nx*ny);
    for(const [di,dj,dk] of N6){const a=i+di,bb=j+dj,d=k+dk;if(a<0||bb<0||d<0||a>=nx||bb>=ny||d>=nz)continue;const q=eOf[a+nx*(bb+ny*d)];if(q>=0&&!inHeap[q])push(q)}};
  for(let e=0;e<NE;e++)if(held[e]){inHeap[e]=1}for(let e=0;e<NE;e++)if(held[e])take(e);
  while(heap.length&&(kept<target||pasLeft>0)){const e=pop();if(!keep[e])take(e)}
  if(pasLeft>0)warnings.push(`${pasLeft} voxels of the load face could not be connected to the held face.`);
  if(kept>target*1.02)warnings.push(`Connecting the load face needed ${kept-target} extra voxels (${(kept/NE*100).toFixed(1)} % kept instead of ${(vf*100).toFixed(0)} %).`);
  const mask=new Uint8Array(nx*ny*nz);for(let e=0;e<NE;e++)if(keep[e])mask[elems[e]]=1;
  const Eb=new Float64Array(NE);for(let e=0;e<NE;e++)Eb[e]=keep[e];const ub=new Float64Array(n3);for(let e=0;e<NE;e++)if(keep[e])for(let l=0;l<8;l++){const o=3*eNodes[8*e+l];ub[o]=u[o];ub[o+1]=u[o+1];ub[o+2]=u[o+2]}
  const a=analyse(M,op,ub,Eb,1e-6,8000,work,true);if(a.res>=1e-4)warnings.push(`The solver for the optimised part stopped at relative residual ${a.res.toExponential(1)}; numbers are approximate.`);
  const after=summary(M,op,ub,mask,kept,V0*kept/NE,density);
  if(after.maxVonMises>before.maxVonMises*1.05)warnings.push(`Peak stress rises from ${before.maxVonMises.toFixed(1)} to ${after.maxVonMises.toFixed(1)} MPa: the optimisation maximises stiffness, not strength; check the safety factor (voxel corners also raise local stress).`);
  if(it<10||Math.abs(lastVol/vf-1)>.05)warnings.push(`The optimisation had not settled after ${it} iterations (grey material ${(lastVol*100).toFixed(1)} % of ${(vf*100).toFixed(0)} %); the shape is rough — use more iterations (about 40).`);
  const cGrey=history.at(-1);if(cGrey>0&&after.compliance>3*cGrey)warnings.push(`The final solid/empty design is ${(after.compliance/cGrey).toFixed(1)}x less stiff than the last grey design: the load path breaks up when the grey design is made solid/empty; keep more material or use more iterations.`);
  warnings.push('Shape suggestion from SIMP stiffness optimisation on voxels: the result is a mesh for 3D printing, not an editable CAD solid.');
  const dens2=new Float32Array(nx*ny*nz);for(let e=0;e<NE;e++)dens2[elems[e]]=xP[e];
  return {ok:true,grid,density:dens2,mask,before,after,history,iterations:it,pcgIterations:pcgIts,lastChange:change,voxelCount:NE,passiveVoxels:nPas,ms:Date.now()-T0,warnings}}

// ---------- voxel field -> closed triangle mesh ----------
// Voxels with field >= iso are solid. The solid set is first made well-composed (no two voxels touching only along an
// edge or at a corner: voxels are added to bridge such contacts), so the boundary of the voxels (two triangles per
// exposed voxel face) is a closed 2-manifold, outward-oriented, in the input frame. Optional Taubin smoothing
// (lambda 0.5 / mu -0.53 per pass) rounds the steps without shrinking the volume.
export function voxelMesh(grid,field,{iso=0.5,smooth=2}={}){const {origin,h,nx,ny,nz}=grid,PX=nx+2,PY=ny+2,PZ=nz+2,P=new Uint8Array(PX*PY*PZ),val=new Float32Array(PX*PY*PZ),id=(i,j,k)=>i+PX*(j+PY*k);
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const f=+field[i+nx*(j+ny*k)],q=id(i+1,j+1,k+1);val[q]=f;if(f>=iso)P[q]=1}
  const fillBest=L=>{let b=-1;for(const q of L)if(!P[q]&&(b<0||val[q]>val[b]))b=q;if(b>=0){P[b]=1;return 1}return 0};
  for(let pass=0;pass<50;pass++){let changed=0;
    for(let k=0;k<PZ-1;k++)for(let j=0;j<PY-1;j++)for(let i=0;i<PX-1;i++){const c=[0,1,2,3,4,5,6,7].map(l=>id(i+(l&1),j+((l>>1)&1),k+((l>>2)&1))),s=c.map(q=>P[q]);
      // edge-critical 2x2 squares on the three faces through corner 0 (the others are visited by neighbouring blocks)
      for(const [a,b2,cc,d] of [[0,1,3,2],[0,1,5,4],[0,2,6,4]]){if(s[a]===s[cc]&&s[b2]===s[d]&&s[a]!==s[b2]){changed+=fillBest(s[a]?[c[b2],c[d]]:[c[a],c[cc]]);for(let l=0;l<8;l++)s[l]=P[c[l]]}}
      let n=0;for(let l=0;l<8;l++)n+=s[l];
      if(n===2||n===6){const want=n===2?1:0;for(let l=0;l<4;l++)if(s[l]===want&&s[7-l]===want){changed+=fillBest(n===2?c.filter((q,m)=>m!==l&&m!==7-l):[c[l]]);break}}}
    if(!changed)break}
  const VX=PX+1,VY=PY+1,vid=new Int32Array(VX*VY*(PZ+1)).fill(-1),pos=[],tri=[];
  const vert=(I,J,K)=>{const g=I+VX*(J+VY*K);if(vid[g]<0){vid[g]=pos.length/3;pos.push(origin[0]+(I-1)*h,origin[1]+(J-1)*h,origin[2]+(K-1)*h)}return vid[g]};
  for(let k=1;k<PZ-1;k++)for(let j=1;j<PY-1;j++)for(let i=1;i<PX-1;i++){if(!P[id(i,j,k)])continue;const C=[i,j,k];
    for(let d=0;d<3;d++)for(const s of [1,-1]){const nb=[i,j,k];nb[d]+=s;if(P[id(nb[0],nb[1],nb[2])])continue;const u=(d+1)%3,w=(d+2)%3,base=[...C];if(s>0)base[d]++;
      const corner=(du,dw)=>{const q=[...base];q[u]+=du;q[w]+=dw;return vert(q[0],q[1],q[2])},A=corner(0,0),B=corner(1,0),Cc=corner(1,1),D=corner(0,1);
      if(s>0)tri.push(A,B,Cc,A,Cc,D);else tri.push(A,Cc,B,A,D,Cc)}}
  const vertices=Float32Array.from(pos),triangles=Uint32Array.from(tri);
  if(smooth>0&&triangles.length){const nv=vertices.length/3,deg=new Int32Array(nv+1),edges=new Set();
    for(let t=0;t<triangles.length;t+=3)for(let e=0;e<3;e++){const a=triangles[t+e],b=triangles[t+(e+1)%3];if(a<b)edges.add(a*nv+b)}
    const E=[...edges];for(const k of E){deg[Math.floor(k/nv)]++;deg[k%nv]++}const start=new Int32Array(nv+1);for(let i=0;i<nv;i++)start[i+1]=start[i]+deg[i];const fillp=start.slice(0,nv),adj=new Int32Array(start[nv]);
    for(const k of E){const a=Math.floor(k/nv),b=k%nv;adj[fillp[a]++]=b;adj[fillp[b]++]=a}
    const tmp=new Float64Array(3*nv),step=lam=>{for(let i=0;i<nv;i++){const n=start[i+1]-start[i];if(!n){tmp[3*i]=tmp[3*i+1]=tmp[3*i+2]=0;continue}let x=0,y=0,z=0;for(let q=start[i];q<start[i+1];q++){const o=3*adj[q];x+=vertices[o];y+=vertices[o+1];z+=vertices[o+2]}
        tmp[3*i]=lam*(x/n-vertices[3*i]);tmp[3*i+1]=lam*(y/n-vertices[3*i+1]);tmp[3*i+2]=lam*(z/n-vertices[3*i+2])}for(let i=0;i<3*nv;i++)vertices[i]+=tmp[i]};
    for(let s=0;s<smooth;s++){step(.5);step(-.53)}}
  return {vertices,triangles}}
