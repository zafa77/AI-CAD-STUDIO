// fea-100.mjs — Strength check (RC40): simplified linear-elastic finite-element estimate on a voxel grid.
// Pure ES module (no DOM): runs in Node (tests) and in fea-worker-100.mjs. Units: mm, N, MPa.
// Honest scope: cubic voxels approximate the part, loads are a uniform traction over the picked face, stress is
// read at element centres and exposed voxel-face centres, the material is linear-elastic and isotropic (3D-printed parts are not). It is an estimate, not a
// certified simulation.

export const MATERIALS={
  pla:{name:'PLA (printed)',E:3500,nu:0.36,yield:50,density:1.24},
  petg:{name:'PETG',E:2100,nu:0.38,yield:45,density:1.27},
  abs:{name:'ABS',E:2200,nu:0.35,yield:40,density:1.04},
  nylon:{name:'Nylon PA12',E:1700,nu:0.39,yield:48,density:1.01},
  al6061:{name:'Aluminium 6061-T6',E:69000,nu:0.33,yield:276,density:2.70},
  steel:{name:'Steel S235',E:210000,nu:0.30,yield:235,density:7.85},
  steel45:{name:'Steel C45',E:210000,nu:0.30,yield:430,density:7.85}
};

// ---------- mesh helpers ----------
function bbox(v){let a=[Infinity,Infinity,Infinity],b=[-Infinity,-Infinity,-Infinity];for(let i=0;i<v.length;i+=3)for(let k=0;k<3;k++){const x=v[i+k];if(x<a[k])a[k]=x;if(x>b[k])b[k]=x}return [a,b]}
function signedVolume(v,t){let s=0;for(let i=0;i<t.length;i+=3){const a=3*t[i],b=3*t[i+1],c=3*t[i+2];s+=v[a]*(v[b+1]*v[c+2]-v[b+2]*v[c+1])-v[a+1]*(v[b]*v[c+2]-v[b+2]*v[c])+v[a+2]*(v[b]*v[c+1]-v[b+1]*v[c])}return s/6}
function triNormal(v,t,i,out){const a=3*t[3*i],b=3*t[3*i+1],c=3*t[3*i+2];const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2],wx=v[c]-v[a],wy=v[c+1]-v[a+1],wz=v[c+2]-v[a+2];let x=uy*wz-uz*wy,y=uz*wx-ux*wz,z=ux*wy-uy*wx;const L=Math.hypot(x,y,z);if(!(L>0)){out[0]=out[1]=out[2]=0;return 0}out[0]=x/L;out[1]=y/L;out[2]=z/L;return L}

// Weld vertices by position (replicad repeats vertices per face). Returns welded index per vertex.
function weld(v){const n=v.length/3,[a,b]=bbox(v),tol=Math.max(1e-9,1e-6*Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])),grid=new Map(),map=new Int32Array(n),rep=[];let count=0;
  const key=(x,y,z)=>x+','+y+','+z;
  for(let i=0;i<n;i++){const x=v[3*i],y=v[3*i+1],z=v[3*i+2],qx=Math.floor(x/tol),qy=Math.floor(y/tol),qz=Math.floor(z/tol);let found=-1;
    const own=grid.get(key(qx,qy,qz));if(own)for(const j of own){if(Math.abs(v[3*rep[j]]-x)<=tol&&Math.abs(v[3*rep[j]+1]-y)<=tol&&Math.abs(v[3*rep[j]+2]-z)<=tol){found=j;break}}
    if(found<0)search:for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){if(!dx&&!dy&&!dz)continue;const L=grid.get(key(qx+dx,qy+dy,qz+dz));if(L)for(const j of L){if(Math.abs(v[3*rep[j]]-x)<=tol&&Math.abs(v[3*rep[j]+1]-y)<=tol&&Math.abs(v[3*rep[j]+2]-z)<=tol){found=j;break search}}}
    if(found<0){found=count++;rep.push(i);const k=key(qx,qy,qz),L=grid.get(k);L?L.push(found):grid.set(k,[found])}
    map[i]=found}
  return {map,count}}

const adjCache=new WeakMap();
function adjacency(v,t){let c=adjCache.get(t);if(c&&c.v===v)return c;const {map,count}=weld(v),nt=t.length/3,edges=new Map();
  const add=(p,q,ti)=>{if(p===q)return;const k=p<q?p*count+q:q*count+p,L=edges.get(k);L?L.push(ti):edges.set(k,[ti])};
  for(let i=0;i<nt;i++){const a=map[t[3*i]],b=map[t[3*i+1]],c2=map[t[3*i+2]];add(a,b,i);add(b,c2,i);add(c2,a,i)}
  const nbr=Array.from({length:nt},()=>[]);for(const L of edges.values())for(const i of L)for(const j of L)if(i!==j)nbr[i].push(j);
  const normals=new Float64Array(3*nt),tmp=[0,0,0];for(let i=0;i<nt;i++){triNormal(v,t,i,tmp);normals[3*i]=tmp[0];normals[3*i+1]=tmp[1];normals[3*i+2]=tmp[2]}
  let open=0;for(const L of edges.values())if(L.length!==2)open++;
  c={v,nbr,normals,open};adjCache.set(t,c);return c}

// Triangles of the face that contains seedTriangle: flood fill across shared (welded) edges while the
// angle between neighbouring triangle normals stays below angleTolDeg.
export function faceRegion(vertices,triangles,seedTriangle,angleTolDeg=10){const nt=triangles.length/3;if(!(seedTriangle>=0&&seedTriangle<nt))return [];
  const {nbr,normals}=adjacency(vertices,triangles),cosT=Math.cos(angleTolDeg*Math.PI/180),seen=new Uint8Array(nt),out=[seedTriangle],stack=[[seedTriangle,seedTriangle]];seen[seedTriangle]=1;
  while(stack.length){const [i,ref]=stack.pop(),r=(normals[3*i]||normals[3*i+1]||normals[3*i+2])?i:ref;
    for(const j of nbr[i]){if(seen[j])continue;const degenerate=!(normals[3*j]||normals[3*j+1]||normals[3*j+2]),d=normals[3*r]*normals[3*j]+normals[3*r+1]*normals[3*j+1]+normals[3*r+2]*normals[3*j+2];
      if(degenerate||d>=cosT){seen[j]=1;out.push(j);stack.push([j,r])}}}
  return out.sort((a,b)=>a-b)}

// ---------- voxelization ----------
function fillGrid(v,t,h,origin,nx,ny,nz,flip){const solid=new Uint8Array(nx*ny*nz),cols=new Array(nx*ny),ox=origin[0],oy=origin[1],oz=origin[2],ex=h*1.3172e-7,ey=h*2.0711e-7;
  for(let i=0;i<t.length;i+=3){const A=3*t[i],B=3*t[i+1],C=3*t[i+2];let ax=v[A],ay=v[A+1],bx=v[B],by=v[B+1],cx=v[C],cy=v[C+1];
    const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(area===0)continue;let s=area<0?1:-1;if(flip)s=-s;// nz<0 -> ray (+z) enters
    let az=v[A+2],bz=v[B+2],cz=v[C+2];if(area<0){let q=bx;bx=cx;cx=q;q=by;by=cy;cy=q;q=bz;bz=cz;cz=q}
    const den=Math.abs(area),i0=Math.max(0,Math.ceil((Math.min(ax,bx,cx)-ox)/h-.5-1e-9)),i1=Math.min(nx-1,Math.floor((Math.max(ax,bx,cx)-ox)/h-.5+1e-9)),j0=Math.max(0,Math.ceil((Math.min(ay,by,cy)-oy)/h-.5-1e-9)),j1=Math.min(ny-1,Math.floor((Math.max(ay,by,cy)-oy)/h-.5+1e-9));
    const tl=(x0,y0,x1,y1)=>{const dy=y1-y0;return dy<0||(dy===0&&x1-x0<0)},tA=tl(bx,by,cx,cy),tB=tl(cx,cy,ax,ay),tC=tl(ax,ay,bx,by);
    for(let ii=i0;ii<=i1;ii++){const px=ox+(ii+.5)*h+ex;for(let jj=j0;jj<=j1;jj++){const py=oy+(jj+.5)*h+ey;
      const w0=(cx-bx)*(py-by)-(cy-by)*(px-bx),w1=(ax-cx)*(py-cy)-(ay-cy)*(px-cx),w2=(bx-ax)*(py-ay)-(by-ay)*(px-ax);
      if(w0<0||w1<0||w2<0)continue;if((w0===0&&!tA)||(w1===0&&!tB)||(w2===0&&!tC))continue;
      const z=(w0*az+w1*bz+w2*cz)/den,k=ii+nx*jj;(cols[k]||(cols[k]=[])).push(z,s)}}}
  for(let k=0;k<cols.length;k++){const L=cols[k];if(!L)continue;const idx=[];for(let q=0;q<L.length;q+=2)idx.push(q);idx.sort((a,b)=>L[a]-L[b]);let w=0,p=0;const ii=k%nx,jj=(k-ii)/nx;
    for(let kk=0;kk<nz;kk++){const zc=oz+(kk+.5)*h;while(p<idx.length&&L[idx[p]]<zc){w+=L[idx[p]+1];p++}if(w>0)solid[ii+nx*(jj+ny*kk)]=1}}
  let count=0;for(let i=0;i<solid.length;i++)count+=solid[i];return {solid,count}}

export const VOXEL_LIMITS={min:1000,max:120000};
const clampVoxels=m=>{const n=Math.floor(Number(m));return Number.isFinite(n)?Math.min(VOXEL_LIMITS.max,Math.max(VOXEL_LIMITS.min,n)):NaN};
export function voxelize(vertices,triangles,{maxVoxels=40000,maxCells=3e7,cell=0,align=null}={}){maxVoxels=clampVoxels(maxVoxels);if(!(maxVoxels>0))throw new Error('maxVoxels must be a number.');const v=vertices,t=triangles,[a,b]=bbox(v),ext=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];
  if(!(ext.every(Number.isFinite))||t.length<3)return {h:0,origin:a,nx:0,ny:0,nz:0,solid:new Uint8Array(0)};
  let V=signedVolume(v,t);const flip=V<0;V=Math.abs(V);const bv=Math.max(1e-12,ext[0]*ext[1]*ext[2]);if(!(V>0))V=bv;
  const minDim=Math.min(...ext.filter(e=>e>0)),snap=h=>{const n=Math.floor(minDim/h+1e-9);return n>=1?minDim/n:h};
  let h=snap(Math.cbrt(V/maxVoxels));
  // RC46: a given voxel size (a whole part of the wall thickness) keeps thin plates exactly 1, 2, … voxels thick, as long as it stays within the limits.
  // align: [x|null,y|null,z|null], coordinates that must lie on a grid plane, so that a plate face never runs through voxel centres.
  if(cell>0){const back=[0,1,2].map(k=>{const q=align?.[k];if(!Number.isFinite(q))return 0;const m=(q-a[k])/cell,f=m-Math.floor(m+1e-6);return f<1e-6?0:(1-f)*cell}),lo=a.map((x,k)=>x-back[k]),n=ext.map((e,k)=>Math.max(1,Math.ceil((e+back[k])/cell-1e-6)));if((n[0]+1)*(n[1]+1)*(n[2]+1)<=maxCells){const g=fillGrid(v,t,cell,lo,...n,flip);if(g.count&&g.count<=VOXEL_LIMITS.max)return {h:cell,origin:lo,nx:n[0],ny:n[1],nz:n[2],...g}}}
  for(let it=0;it<12;it++){while((Math.floor(ext[0]/h)+1)*(Math.floor(ext[1]/h)+1)*(Math.floor(ext[2]/h)+1)>maxCells)h=snap(h*1.25)*1.0000001;
    const nx=Math.max(1,Math.ceil(ext[0]/h-1e-9)),ny=Math.max(1,Math.ceil(ext[1]/h-1e-9)),nz=Math.max(1,Math.ceil(ext[2]/h-1e-9)),{solid,count}=fillGrid(v,t,h,a,nx,ny,nz,flip);
    if(count<=maxVoxels||it===11)return {h,origin:[a[0],a[1],a[2]],nx,ny,nz,solid,count};
    const nh=h*Math.cbrt(count/maxVoxels)*1.01,sn=snap(nh);h=sn>h*1.000001?sn:nh}
}

// ---------- element: 8-node hexahedron with incompatible modes (Wilson/Taylor), unit cube, E=1 ----------
function isoD(nu){const f=1/((1+nu)*(1-2*nu)),l=nu*f,m=.5/(1+nu),d=(1-nu)*f;return [[d,l,l,0,0,0],[l,d,l,0,0,0],[l,l,d,0,0,0],[0,0,0,m,0,0],[0,0,0,0,m,0],[0,0,0,0,0,m]]}
function invert(M){const n=M.length,A=M.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>+(i===j))]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];const d=A[c][c];for(let j=0;j<2*n;j++)A[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const f=A[r][c];if(f)for(let j=0;j<2*n;j++)A[r][j]-=f*A[c][j]}}return A.map(r=>r.slice(n))}
const CORNER=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,(i>>2)&1]);
function bRows(dx,cols){// dx: array of [d/dx,d/dy,d/dz] per "node" (3 dofs each); returns 6 x 3*len
  const n=dx.length,B=Array.from({length:6},()=>new Float64Array(3*n));for(let i=0;i<n;i++){const [x,y,z]=dx[i];B[0][3*i]=x;B[1][3*i+1]=y;B[2][3*i+2]=z;B[3][3*i]=y;B[3][3*i+1]=x;B[4][3*i+1]=z;B[4][3*i+2]=y;B[5][3*i]=z;B[5][3*i+2]=x}return B}
function elementStiffness(nu){const D=isoD(nu),g=1/Math.sqrt(3),Kuu=Array.from({length:24},()=>new Float64Array(24)),Kua=Array.from({length:24},()=>new Float64Array(9)),Kaa=Array.from({length:9},()=>new Float64Array(9)),w=1/8;
  for(const xi of [-g,g])for(const et of [-g,g])for(const ze of [-g,g]){
    const du=CORNER.map(([a,b,c])=>{const s=2*a-1,t=2*b-1,r=2*c-1;return [2*s*(1+et*t)*(1+ze*r)/8,2*t*(1+xi*s)*(1+ze*r)/8,2*r*(1+xi*s)*(1+et*t)/8]}),
      da=[[-4*xi,0,0],[0,-4*et,0],[0,0,-4*ze]],Bu=bRows(du),Ba=bRows(da),DBu=D.map(r=>{const o=new Float64Array(24);for(let k=0;k<6;k++)if(r[k])for(let j=0;j<24;j++)o[j]+=r[k]*Bu[k][j];return o}),DBa=D.map(r=>{const o=new Float64Array(9);for(let k=0;k<6;k++)if(r[k])for(let j=0;j<9;j++)o[j]+=r[k]*Ba[k][j];return o});
    for(let i=0;i<24;i++)for(let k=0;k<6;k++){const bi=Bu[k][i];if(!bi)continue;for(let j=0;j<24;j++)Kuu[i][j]+=w*bi*DBu[k][j];for(let j=0;j<9;j++)Kua[i][j]+=w*bi*DBa[k][j]}
    for(let i=0;i<9;i++)for(let k=0;k<6;k++){const bi=Ba[k][i];if(!bi)continue;for(let j=0;j<9;j++)Kaa[i][j]+=w*bi*DBa[k][j]}}
  const Ki=invert(Kaa.map(r=>[...r])),K=new Float64Array(576);
  for(let i=0;i<24;i++)for(let j=0;j<24;j++){let s=Kuu[i][j];for(let p=0;p<9;p++){const a=Kua[i][p];if(!a)continue;for(let q=0;q<9;q++)s-=a*Ki[p][q]*Kua[j][q]}K[24*i+j]=s}
  for(let i=0;i<24;i++)for(let j=0;j<i;j++){const m=(K[24*i+j]+K[24*j+i])/2;K[24*i+j]=K[24*j+i]=m}
  // static condensation of the incompatible modes: alpha = R·u_e (9x24), so stresses can be recovered anywhere
  const R=Array.from({length:9},()=>new Float64Array(24));for(let p=0;p<9;p++)for(let j=0;j<24;j++){let x=0;for(let q=0;q<9;q++)x-=Ki[p][q]*Kua[j][q];R[p][j]=x}
  return {K,D,R}}
// Strain-displacement matrix (6x24, unit cube) at natural point (xi,et,ze) in [-1,1]^3, incompatible modes condensed.
function strainAt(xi,et,ze,R){const du=CORNER.map(([a,b,c])=>{const s=2*a-1,t=2*b-1,r=2*c-1;return [2*s*(1+et*t)*(1+ze*r)/8,2*t*(1+xi*s)*(1+ze*r)/8,2*r*(1+xi*s)*(1+et*t)/8]}),
    Bu=bRows(du),Ba=bRows([[-4*xi,0,0],[0,-4*et,0],[0,0,-4*ze]]),B=new Float64Array(144);
  for(let k=0;k<6;k++)for(let j=0;j<24;j++){let x=Bu[k][j];for(let p=0;p<9;p++)x+=Ba[k][p]*R[p][j];B[24*k+j]=x}return B}

// ---------- geometry: point-triangle distance ----------
function ptTriDist2(px,py,pz,v,A,B,C){const ax=v[A],ay=v[A+1],az=v[A+2],abx=v[B]-ax,aby=v[B+1]-ay,abz=v[B+2]-az,acx=v[C]-ax,acy=v[C+1]-ay,acz=v[C+2]-az,apx=px-ax,apy=py-ay,apz=pz-az;
  const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz;let cx,cy,cz;
  const at=(s,t)=>{cx=ax+s*abx+t*acx;cy=ay+s*aby+t*acy;cz=az+s*abz+t*acz};
  if(d1<=0&&d2<=0)at(0,0);else{const bpx=px-v[B],bpy=py-v[B+1],bpz=pz-v[B+2],d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz;
    if(d3>=0&&d4<=d3)at(1,0);else{const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)at(d1/(d1-d3),0);else{const cpx=px-v[C],cpy=py-v[C+1],cpz=pz-v[C+2],d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz;
      if(d6>=0&&d5<=d6)at(0,1);else{const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)at(0,d2/(d2-d6));else{const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));at(1-w,w)}else{const den=1/(va+vb+vc);at(vb*den,vc*den)}}}}}}
  return (px-cx)**2+(py-cy)**2+(pz-cz)**2}

// ---------- solver ----------
// Von Mises per solid element: max of the element centre and the centres of its exposed voxel faces (RC40).
// solid (optional, RC41): a sub-set of the model voxels (topology result); other voxels count as empty.
export function feaStresses(M,u,solid=M.solid){const {E,h,origin,nx,ny,nz,elems,NE,eNodes,D,R}=M,cell=(i,j,k)=>i+nx*(j+ny*k),NB=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
  // stresses: at the element centre and at the centre of every exposed (surface) voxel face. Bending stress peaks at
  // the surface; centre-only sampling sat h/2 inside it and under-read the outer fibre by about h/t (unconservative).
  // The incompatible-mode hex reproduces linear bending exactly, so the face-centre value is the surface value.
  const SP=[[0,0,0],[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]].map(([a,b,c])=>strainAt(a,b,c,R)),ue=new Float64Array(24),eps=new Float64Array(6);
  const vmAt=B=>{for(let k=0;k<6;k++){let x=0;for(let j=0;j<24;j++)x+=B[24*k+j]*ue[j];eps[k]=x}
    const s=D.map(row=>E*(row[0]*eps[0]+row[1]*eps[1]+row[2]*eps[2]+row[3]*eps[3]+row[4]*eps[4]+row[5]*eps[5])/h);
    return Math.sqrt(.5*((s[0]-s[1])**2+(s[1]-s[2])**2+(s[2]-s[0])**2)+3*(s[3]**2+s[4]**2+s[5]**2))};
  const vm=new Float32Array(NE),cen=new Float32Array(3*NE);let maxVM=0,maxE=-1;
  for(let e=0;e<NE;e++){for(let l=0;l<8;l++){const o=3*eNodes[8*e+l];ue[3*l]=u[o];ue[3*l+1]=u[o+1];ue[3*l+2]=u[o+2]}
    const c0=elems[e],i=c0%nx,j=((c0-i)/nx)%ny,k=(c0-i-nx*j)/(nx*ny);cen[3*e]=origin[0]+(i+.5)*h;cen[3*e+1]=origin[1]+(j+.5)*h;cen[3*e+2]=origin[2]+(k+.5)*h;if(!solid[c0])continue;let q=vmAt(SP[0]);
    for(let fi=0;fi<6;fi++){const [di,dj,dk]=NB[fi],a=i+di,b=j+dj,d=k+dk;if(a>=0&&b>=0&&d>=0&&a<nx&&b<ny&&d<nz&&solid[cell(a,b,d)])continue;const w=vmAt(SP[fi+1]);if(w>q)q=w}
    vm[e]=q;if(q>maxVM){maxVM=q;maxE=e}}
  return {vm,cen,maxVM,maxE}}
// Shared set-up (RC41): voxelization, nodes, fixed/load node selection, held check, unit-cube element, load vector.
// Used by solveStress and by topo-100.mjs (topology optimization). Returns {ok:false,error} or the model.
export function feaModel({vertices,triangles,material,fixed,load,maxVoxels=40000,cell:size=0,align=null}={}){
  const warnings=[],v=vertices,t=triangles;
  const mv=clampVoxels(maxVoxels);if(!(mv>0))return {ok:false,error:'Detail (maxVoxels) must be a number between '+VOXEL_LIMITS.min+' and '+VOXEL_LIMITS.max+'.'};
  if(mv!==Number(maxVoxels))warnings.push('Detail limited to '+mv+' voxels (allowed range '+VOXEL_LIMITS.min+'–'+VOXEL_LIMITS.max+').');maxVoxels=mv;
  if(!v||!t||t.length<3)return {ok:false,error:'No mesh to analyse.'};
  const mat=material||MATERIALS.pla,E=+mat.E,nu=+mat.nu,Y=+mat.yield;if(!(E>0)||!(nu>-1&&nu<.5)||!(Y>0))return {ok:false,error:'Invalid material (E, nu, yield).'};
  // RC46: instead of triangles, a place can be given as a box, {within:[[x,y,z],[x,y,z]]}: all surface nodes inside it
  if(!fixed||!fixed.length&&!fixed.within)return {ok:false,error:'No fixed face selected: pick the face where the part is held.'};
  if(!load||!load.within&&(!load.triangles||!load.triangles.length))return {ok:false,error:'No load face selected: pick the face where the force acts.'};
  const F=(load.force||[]).map(Number);if(F.length!==3||!F.every(Number.isFinite)||!Math.hypot(...F))return {ok:false,error:'Force must be a non-zero vector [Fx,Fy,Fz] in N.'};
  if(!t.every(i=>Number.isInteger(+i)&&i>=0&&3*i+2<v.length))return {ok:false,error:'Mesh triangle indices are out of range.'};
  try{const {open}=adjacency(v,t);if(open)warnings.push(`The mesh is not closed (${open} edges not shared by exactly 2 triangles); the voxel shape may differ from the part.`)}catch{}
  const vox=voxelize(v,t,{maxVoxels,cell:size,align}),{h,origin,nx,ny,nz,solid}=vox;
  if(!vox.count)return {ok:false,error:'Empty voxelization: the mesh is not a closed solid or is too thin.'};
  const NX=nx+1,NY=ny+1,NZ=nz+1,cell=(i,j,k)=>i+nx*(j+ny*k),nid=(I,J,K)=>I+NX*(J+NY*K);
  // nodes used by solid voxels; mask bit (a+2b+4c) = voxel (I-1+a,J-1+b,K-1+c) is solid
  const gmask=new Uint8Array(NX*NY*NZ),used=new Uint8Array(NX*NY*NZ);
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(solid[cell(i,j,k)])for(let c=0;c<8;c++){const a=c&1,b=(c>>1)&1,d=(c>>2)&1,g=nid(i+1-a,j+1-b,k+1-d);gmask[g]|=1<<c;used[g]=1}
  const gidx=new Int32Array(NX*NY*NZ).fill(-1);let N=0;for(let g=0;g<gidx.length;g++)if(used[g])gidx[g]=N++;
  const gOf=new Int32Array(N),mask=new Uint8Array(N);for(let g=0;g<gidx.length;g++)if(gidx[g]>=0){gOf[gidx[g]]=g;mask[gidx[g]]=gmask[g]}
  const nbr=new Int32Array(27*N).fill(-1);for(let n=0;n<N;n++){const g=gOf[n],I=g%NX,J=((g-I)/NX)%NY,K=(g-I-NX*J)/(NX*NY);let q=0;
    for(let dk=-1;dk<=1;dk++)for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++,q++){const a=I+di,b=J+dj,c=K+dk;if(a>=0&&b>=0&&c>=0&&a<NX&&b<NY&&c<NZ)nbr[27*n+q]=gidx[nid(a,b,c)]}}
  // node selection near picked triangles
  const pick=(tris,label)=>{const L=[...new Set(tris)].filter(i=>i>=0&&3*i+2<t.length);for(const f of [.55,.9,1.5]){const r2=(f*h)**2,sel=new Set();
      for(const ti of L){const A=3*t[3*ti],B=3*t[3*ti+1],C=3*t[3*ti+2],lo=[0,0,0],hi=[0,0,0];for(let d=0;d<3;d++){const m=Math.min(v[A+d],v[B+d],v[C+d])-f*h,M=Math.max(v[A+d],v[B+d],v[C+d])+f*h,n=[NX,NY,NZ][d];lo[d]=Math.max(0,Math.ceil((m-origin[d])/h));hi[d]=Math.min(n-1,Math.floor((M-origin[d])/h))}
        for(let K=lo[2];K<=hi[2];K++)for(let J=lo[1];J<=hi[1];J++)for(let I=lo[0];I<=hi[0];I++){const g=nid(I,J,K);if(!used[g]||gmask[g]===255)continue;const n=gidx[g];if(sel.has(n))continue;
          if(ptTriDist2(origin[0]+I*h,origin[1]+J*h,origin[2]+K*h,v,A,B,C)<=r2)sel.add(n)}}
      if(sel.size>=4||f===1.5){if(sel.size&&sel.size<4)warnings.push(`The ${label} face touches only ${sel.size} grid nodes; the result near it is coarse.`);if(f>.55&&sel.size)warnings.push(`The ${label} face is not aligned with the voxel grid; nodes up to ${f.toFixed(2)}·h away were used.`);return [...sel]}}return []};
  const inBox=([lo,hi])=>{const L=[],s=.55*h;for(let n=0;n<N;n++){if(mask[n]===255)continue;const g=gOf[n],I=g%NX,J=((g-I)/NX)%NY,K=(g-I-NX*J)/(NX*NY),p=[origin[0]+I*h,origin[1]+J*h,origin[2]+K*h];if(p.every((c,k)=>c>=lo[k]-s&&c<=hi[k]+s))L.push(n)}return L};
  const fixedNodes=fixed.within?inBox(fixed.within):pick(fixed,'fixed');if(fixedNodes.length<3)return {ok:false,error:'The fixed face touches too few voxel nodes to hold the part; pick a larger face.'};
  const isFixed=new Uint8Array(N);for(const n of fixedNodes)isFixed[n]=1;
  let loadNodes=load.within?inBox(load.within):pick(load.triangles,'load');const lost=loadNodes.filter(n=>isFixed[n]).length;loadNodes=loadNodes.filter(n=>!isFixed[n]);
  if(!loadNodes.length)return {ok:false,error:'No load nodes: the load face is empty on the voxel grid or coincides with the fixed face.'};
  if(lost)warnings.push(`${lost} load nodes lie on the fixed face and were ignored.`);
  // held check: voxels connected by shared faces to a voxel that touches a fixed node
  const elems=[];const eOf=new Int32Array(nx*ny*nz).fill(-1);for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const c=cell(i,j,k);if(solid[c]){eOf[c]=elems.length;elems.push(c)}}
  const NE=elems.length,eNodes=new Int32Array(8*NE);for(let e=0;e<NE;e++){const c=elems[e],i=c%nx,j=((c-i)/nx)%ny,k=(c-i-nx*j)/(nx*ny);for(let l=0;l<8;l++){const [a,b,d]=CORNER[l];eNodes[8*e+l]=gidx[nid(i+a,j+b,k+d)]}}
  const reach=new Uint8Array(NE),queue=[];for(let e=0;e<NE;e++){for(let l=0;l<8;l++)if(isFixed[eNodes[8*e+l]]){reach[e]=1;queue.push(e);break}}
  for(let q=0;q<queue.length;q++){const c=elems[queue[q]],i=c%nx,j=((c-i)/nx)%ny,k=(c-i-nx*j)/(nx*ny);for(const [di,dj,dk] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const a=i+di,b=j+dj,d=k+dk;if(a<0||b<0||d<0||a>=nx||b>=ny||d>=nz)continue;const e=eOf[cell(a,b,d)];if(e>=0&&!reach[e]){reach[e]=1;queue.push(e)}}}
  if(queue.length<NE)return {ok:false,error:`Part not held: ${NE-queue.length} of ${NE} voxels are not connected (through solid faces) to the fixed face. Every body must be held or joined to a held body.`};
  // stencils per node mask (unit cube, E=1)
  const {K:Ke,D,R}=elementStiffness(nu),stencil=new Float64Array(256*243),pre=new Float64Array(256*9),nzList=[],done=new Uint8Array(256);
  const build=m=>{const S=stencil.subarray(243*m,243*m+243);for(let bit=0;bit<8;bit++){if(!(m>>bit&1))continue;const la=1-(bit&1),lb=1-((bit>>1)&1),lc=1-((bit>>2)&1),ln=la+2*lb+4*lc;
      for(let dk=-1;dk<=1;dk++)for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const a=la+di,b=lb+dj,c=lc+dk;if(a<0||b<0||c<0||a>1||b>1||c>1)continue;const lm=a+2*b+4*c,q=(di+1)+3*(dj+1)+9*(dk+1);
        for(let r=0;r<3;r++)for(let s=0;s<3;s++)S[9*q+3*r+s]+=Ke[24*(3*ln+r)+3*lm+s]}}
    const L=[];for(let q=0;q<27;q++){let z=0;for(let r=0;r<9;r++)z+=Math.abs(S[9*q+r]);if(z>1e-14)L.push(q)}nzList[m]=Int32Array.from(L);
    const inv=invert([[S[117],S[118],S[119]],[S[120],S[121],S[122]],[S[123],S[124],S[125]]]);for(let r=0;r<3;r++)for(let s=0;s<3;s++)pre[9*m+3*r+s]=inv[r][s];done[m]=1};
  for(let n=0;n<N;n++)if(!done[mask[n]])build(mask[n]);
  const matvec=(x,y)=>{for(let n=0;n<N;n++){const o=3*n;if(isFixed[n]){y[o]=y[o+1]=y[o+2]=0;continue}const m=mask[n],L=nzList[m],base=243*m,nb=27*n;let y0=0,y1=0,y2=0;
      for(let p=0;p<L.length;p++){const q=L[p],j=nbr[nb+q];if(j<0)continue;const s=base+9*q,xj=3*j,a=x[xj],b=x[xj+1],c=x[xj+2];
        y0+=stencil[s]*a+stencil[s+1]*b+stencil[s+2]*c;y1+=stencil[s+3]*a+stencil[s+4]*b+stencil[s+5]*c;y2+=stencil[s+6]*a+stencil[s+7]*b+stencil[s+8]*c}
      y[o]=y0;y[o+1]=y1;y[o+2]=y2}};
  const precond=(r,z)=>{for(let n=0;n<N;n++){const o=3*n;if(isFixed[n]){z[o]=z[o+1]=z[o+2]=0;continue}const P=9*mask[n],a=r[o],b=r[o+1],c=r[o+2];z[o]=pre[P]*a+pre[P+1]*b+pre[P+2]*c;z[o+1]=pre[P+3]*a+pre[P+4]*b+pre[P+5]*c;z[o+2]=pre[P+6]*a+pre[P+7]*b+pre[P+8]*c}};
  // right-hand side: K = E*h*K1, so solve K1 u = f/(E h)
  // load = uniform traction over the picked face: each exposed voxel face whose 4 corners are load nodes
  // gives 1/4 of its weight to each corner (consistent nodal load); equal split if no such voxel face exists
  const isLoad=new Uint8Array(N);for(const n of loadNodes)isLoad[n]=1;const wt=new Float64Array(N);let wsum=0;
  const QF=[[0,[0,2,6,4]],[1,[1,3,7,5]],[2,[0,1,5,4]],[3,[2,3,7,6]],[4,[0,1,3,2]],[5,[4,5,7,6]]],NB=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
  for(let e=0;e<NE;e++){const c=elems[e],i=c%nx,j=((c-i)/nx)%ny,k=(c-i-nx*j)/(nx*ny);for(const [fi,ls] of QF){const [di,dj,dk]=NB[fi],a=i+di,b=j+dj,d=k+dk;if(a>=0&&b>=0&&d>=0&&a<nx&&b<ny&&d<nz&&solid[cell(a,b,d)])continue;
      if(ls.every(l=>isLoad[eNodes[8*e+l]])){for(const l of ls)wt[eNodes[8*e+l]]+=.25;wsum+=1}}}
  if(!(wsum>0)){for(const n of loadNodes)wt[n]=1;wsum=loadNodes.length}
  const n3=3*N,f=new Float64Array(n3),sc=1/(E*h);for(const n of loadNodes)for(let d=0;d<3;d++)f[3*n+d]=F[d]*wt[n]/wsum*sc;
  return {ok:true,warnings,v,t,E,nu,Y,F,h,origin,nx,ny,nz,solid,N,NX,NY,NZ,gidx,gOf,mask,nbr,isFixed,fixedNodes,loadNodes,elems,eOf,NE,eNodes,Ke,D,R,stencil,pre,nzList,matvec,precond,n3,f}}
export function solveStress({vertices,triangles,material,fixed,load,maxVoxels=40000,cell:size=0,align=null,tol=1e-6,maxIter=8000,onProgress}={}){
  const T0=Date.now(),M=feaModel({vertices,triangles,material,fixed,load,maxVoxels,cell:size,align});if(!M.ok)return M;
  const {warnings,v,E,nu,Y,h,origin,nx,ny,nz,solid,N,elems,eOf,NE,fixedNodes,loadNodes,matvec,precond,n3,f}=M,cell=(i,j,k)=>i+nx*(j+ny*k);
  const u=new Float64Array(n3),r=Float64Array.from(f),z=new Float64Array(n3),p=new Float64Array(n3),Ap=new Float64Array(n3);
  let fn=0;for(let i=0;i<n3;i++)fn+=f[i]*f[i];fn=Math.sqrt(fn);precond(r,z);p.set(z);let rz=0;for(let i=0;i<n3;i++)rz+=r[i]*z[i];
  let it=0,res=1,converged=false;const lt=Math.log(tol);
  for(;it<maxIter;it++){matvec(p,Ap);let pAp=0;for(let i=0;i<n3;i++)pAp+=p[i]*Ap[i];if(!(pAp>0)){warnings.push('The stiffness matrix is not positive definite (a loose part or a hinge); results are unreliable.');break}
    const al=rz/pAp;let rr=0;for(let i=0;i<n3;i++){u[i]+=al*p[i];r[i]-=al*Ap[i];rr+=r[i]*r[i]}res=Math.sqrt(rr)/fn;
    if(res<tol){converged=true;it++;break}precond(r,z);let rz2=0;for(let i=0;i<n3;i++)rz2+=r[i]*z[i];const be=rz2/rz;rz=rz2;for(let i=0;i<n3;i++)p[i]=z[i]+be*p[i];
    if(onProgress&&it%25===0)onProgress(Math.min(.98,Math.max(0,Math.log(res)/lt)))}
  if(!converged)warnings.push(res<1e-4?`The solver stopped after ${it} iterations at relative residual ${res.toExponential(1)} (target ${tol}); the results are likely close but not fully converged.`:`The solver stopped after ${it} iterations at relative residual ${res.toExponential(1)} (target ${tol}); the numbers are approximate.`);
  const {vm,cen,maxVM,maxE}=feaStresses(M,u);
  let maxD=0;const disp=new Float32Array(n3);for(let n=0;n<N;n++){const o=3*n;disp[o]=u[o];disp[o+1]=u[o+1];disp[o+2]=u[o+2];const d=Math.hypot(u[o],u[o+1],u[o+2]);if(d>maxD)maxD=d}
  // per input vertex: stress of the nearest solid voxel
  const nv=v.length/3,vertexStress=new Float32Array(nv);for(let a=0;a<nv;a++){const x=v[3*a],y=v[3*a+1],zz=v[3*a+2],ci=Math.min(nx-1,Math.max(0,Math.floor((x-origin[0])/h))),cj=Math.min(ny-1,Math.max(0,Math.floor((y-origin[1])/h))),ck=Math.min(nz-1,Math.max(0,Math.floor((zz-origin[2])/h)));
    let best=-1,bd=Infinity;for(let R=0;R<=3&&best<0;R++)for(let k=Math.max(0,ck-R);k<=Math.min(nz-1,ck+R);k++)for(let j=Math.max(0,cj-R);j<=Math.min(ny-1,cj+R);j++)for(let i=Math.max(0,ci-R);i<=Math.min(nx-1,ci+R);i++){const e=eOf[cell(i,j,k)];if(e<0)continue;const d=(cen[3*e]-x)**2+(cen[3*e+1]-y)**2+(cen[3*e+2]-zz)**2;if(d<bd){bd=d;best=e}}
    vertexStress[a]=best>=0?vm[best]:0}
  // resolution hint: local wall thickness (shortest solid run through the voxel along x, y or z) at the hot spot
  // (max over a 5x5x5 neighbourhood, so a voxel on the rounded rim of a thick part is not mistaken for a thin wall)
  const run=(i,j,k)=>{let best=Infinity;
    for(const [di,dj,dk] of [[1,0,0],[0,1,0],[0,0,1]]){let n=1;for(const sg of [1,-1]){let a=i+sg*di,b=j+sg*dj,d=k+sg*dk;while(a>=0&&b>=0&&d>=0&&a<nx&&b<ny&&d<nz&&solid[cell(a,b,d)]){n++;a+=sg*di;b+=sg*dj;d+=sg*dk}}if(n<best)best=n}return best};
  let hot=Infinity;if(maxE>=0){const c=elems[maxE],i=c%nx,j=((c-i)/nx)%ny,k=(c-i-nx*j)/(nx*ny);hot=0;
    for(let dk=-2;dk<=2;dk++)for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){const a=i+di,b=j+dj,d=k+dk;if(a>=0&&b>=0&&d>=0&&a<nx&&b<ny&&d<nz&&solid[cell(a,b,d)])hot=Math.max(hot,run(a,b,d))}}
  if(hot<6)warnings.push(`The most stressed region is only ${hot} voxel${hot>1?'s':''} thick (${(hot*h).toFixed(2)} mm); stress there is only coarsely resolved. Use a finer detail setting or keep extra margin on the safety factor.`);
  if(onProgress)onProgress(1);
  return {ok:true,maxVonMises:maxVM,safetyFactor:maxVM>0?Y/maxVM:Infinity,maxDisplacement:maxD,voxelCount:NE,h,iterations:it,converged,vertexStress,warnings,
    material:{E,nu,yield:Y},fixedNodes:fixedNodes.length,loadNodes:loadNodes.length,elapsedMs:Date.now()-T0,
    elements:{centres:cen,vonMises:vm},nodes:{index:Int32Array.from(M.gOf),disp},hottest:maxE<0?null:[cen[3*maxE],cen[3*maxE+1],cen[3*maxE+2]],grid:{origin,nx,ny,nz}}}
