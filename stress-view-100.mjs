// Drawing of a strength result, shared by the Strength check panel (stress-ui-100.mjs) and “Make a part and try it” (try-ui-100.mjs):
// colour scale, stress at a point, a finer display mesh, and (RC46) the displacement at a point.
export const STOPS=[[0,[44,92,255]],[1/3,[47,211,90]],[2/3,[255,224,74]],[1,[255,59,48]]];
export function stressRGB(t){t=Math.min(1,Math.max(0,Number.isFinite(t)?t:0));for(let i=1;i<STOPS.length;i++)if(t<=STOPS[i][0]){const [a,ca]=STOPS[i-1],[b,cb]=STOPS[i],u=(t-a)/(b-a);return ca.map((c,k)=>Math.round(c+(cb[k]-c)*u))}return STOPS[STOPS.length-1][1]}
// Nearest-element stress lookup from the solver's voxel grid (optional extra output); null when absent.
export function sampler(r){const el=r.elements,gr=r.grid,h=r.h;if(!el?.centres||!el?.vonMises||!gr?.origin||!(h>0))return null;const {origin:o,nx,ny,nz}=gr,C=el.centres,V=el.vonMises,map=new Int32Array(nx*ny*nz).fill(-1),cl=(v,n)=>Math.min(n-1,Math.max(0,v));
 for(let e=0;e<V.length;e++){const i=cl(Math.floor((C[3*e]-o[0])/h),nx),j=cl(Math.floor((C[3*e+1]-o[1])/h),ny),k=cl(Math.floor((C[3*e+2]-o[2])/h),nz);map[i+nx*(j+ny*k)]=e}
 return (x,y,z)=>{const ci=cl(Math.floor((x-o[0])/h),nx),cj=cl(Math.floor((y-o[1])/h),ny),ck=cl(Math.floor((z-o[2])/h),nz);let best=-1,bd=Infinity;
  for(let R=0;R<=3&&best<0;R++)for(let k=Math.max(0,ck-R);k<=Math.min(nz-1,ck+R);k++)for(let j=Math.max(0,cj-R);j<=Math.min(ny-1,cj+R);j++)for(let i=Math.max(0,ci-R);i<=Math.min(nx-1,ci+R);i++){const e=map[i+nx*(j+ny*k)];if(e<0)continue;const d=(C[3*e]-x)**2+(C[3*e+1]-y)**2+(C[3*e+2]-z)**2;if(d<bd){bd=d;best=e}}
  return best>=0?V[best]:0}}
// Display copy of the mesh with large triangles split to about the voxel size, so the colour field is not
// limited to the CAD tessellation (a box face is only 2 triangles). Positions and normals are interpolated.
export function refined(THREE,geometry,h,budget=250000){const P=geometry.attributes.position.array,N=geometry.attributes.normal?.array,I=geometry.index?.array,T=I?I.length/3:P.length/9,id=(t,c)=>I?I[t*3+c]:t*3+c;
 let area=0;for(let t=0;t<T;t++){const a=id(t,0)*3,b=id(t,1)*3,c=id(t,2)*3,u=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],w=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]];area+=Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])/2}
 const edge=Math.max(1.5*h,Math.sqrt(4*area/Math.max(1,budget-T))),pos=[],nor=[],L=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2];
 const split=(a,b,c,na,nb,nc,d)=>{const e=[L(a,b),L(b,c),L(c,a)],m=e.indexOf(Math.max(...e));if(e[m]<=edge||d>=14||pos.length/9>=budget){pos.push(...a,...b,...c);nor.push(...na,...nb,...nc);return}
  if(m===0){const x=mid(a,b),nx=mid(na,nb);split(a,x,c,na,nx,nc,d+1);split(x,b,c,nx,nb,nc,d+1)}else if(m===1){const x=mid(b,c),nx=mid(nb,nc);split(a,b,x,na,nb,nx,d+1);split(a,x,c,na,nx,nc,d+1)}else{const x=mid(c,a),nx=mid(nc,na);split(a,b,x,na,nb,nx,d+1);split(x,b,c,nx,nb,nc,d+1)}};
 for(let t=0;t<T;t++){const v=[0,1,2].map(c=>id(t,c)),p=v.map(i=>[P[i*3],P[i*3+1],P[i*3+2]]),n=v.map(i=>N?[N[i*3],N[i*3+1],N[i*3+2]]:[0,0,0]);split(...p,...n,0)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(N)g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));else g.computeVertexNormals();return g}
/** Displacement [dx,dy,dz] in mm at a point of the part, from the nodes of the voxel around it (nearest solid voxel, trilinear between its corners). */
export function bender(r){const {origin:o,nx,ny,nz}=r.grid,h=r.h,NX=nx+1,NY=ny+1,at=new Map(),D=r.nodes.disp;r.nodes.index.forEach((g,n)=>at.set(g,n));const node=(i,j,k)=>at.get(i+NX*(j+NY*k)),cl=(v,n)=>Math.min(n-1,Math.max(0,v));
 return (x,y,z,out=[0,0,0])=>{const f=[(x-o[0])/h,(y-o[1])/h,(z-o[2])/h],c=[cl(Math.floor(f[0]),nx),cl(Math.floor(f[1]),ny),cl(Math.floor(f[2]),nz)];let best=null,bd=Infinity;
  for(let R=0;R<=3&&!best;R++)for(let k=Math.max(0,c[2]-R);k<=Math.min(nz-1,c[2]+R);k++)for(let j=Math.max(0,c[1]-R);j<=Math.min(ny-1,c[1]+R);j++)for(let i=Math.max(0,c[0]-R);i<=Math.min(nx-1,c[0]+R);i++){
   const d=(i+.5-f[0])**2+(j+.5-f[1])**2+(k+.5-f[2])**2;if(d>=bd)continue;const q=[];for(let b=0;b<8;b++){const n=node(i+(b&1),j+(b>>1&1),k+(b>>2));if(n===undefined)break;q.push(n)}if(q.length===8){bd=d;best=[i,j,k,q]}}
  out[0]=out[1]=out[2]=0;if(!best)return out;const u=Math.min(1,Math.max(0,f[0]-best[0])),v=Math.min(1,Math.max(0,f[1]-best[1])),w=Math.min(1,Math.max(0,f[2]-best[2]));
  for(let b=0;b<8;b++){const k=(b&1?u:1-u)*(b>>1&1?v:1-v)*(b>>2?w:1-w);if(!k)continue;const n=3*best[3][b];out[0]+=k*D[n];out[1]+=k*D[n+1];out[2]+=k*D[n+2]}return out}}
