// Strength check panel (RC40): pick the held face and the load face on one body, run a linear-elastic
// voxel FEA estimate in a worker (fea-worker-100.mjs) and colour the body by von Mises stress.
// Simplified estimate for comparing designs, not a certified analysis.
import {faceRegion,MATERIALS} from './fea-100.mjs';
const $=id=>document.getElementById(id);
const DIRS={down:[0,0,-1],up:[0,0,1],px:[1,0,0],nx:[-1,0,0],py:[0,1,0],ny:[0,-1,0]};
const STOPS=[[0,[44,92,255]],[1/3,[47,211,90]],[2/3,[255,224,74]],[1,[255,59,48]]];
export function stressRGB(t){t=Math.min(1,Math.max(0,Number.isFinite(t)?t:0));for(let i=1;i<STOPS.length;i++)if(t<=STOPS[i][0]){const [a,ca]=STOPS[i-1],[b,cb]=STOPS[i],u=(t-a)/(b-a);return ca.map((c,k)=>Math.round(c+(cb[k]-c)*u))}return STOPS[STOPS.length-1][1]}
const fmt=(v,d=2)=>!Number.isFinite(v)?'—':Math.abs(v)>=1000?v.toFixed(0):Math.abs(v)>=1?v.toFixed(d):v.toPrecision(3);
export function setupStress({THREE,view,message=()=>{}}){
 const canvas=view.renderer.domElement,ray=new THREE.Raycaster();
 let body=-1,mode=null,down=null,worker=null,job=0,running=false,colored=null,summary=null;const picks={fixed:null,load:null};
 const sel=$('feaMaterial');if(sel&&!sel.options.length)for(const [k,m] of Object.entries(MATERIALS)){const o=document.createElement('option');o.value=k;o.textContent=m.name+' · yield '+m.yield+' MPa';o.title='E '+m.E.toLocaleString('en-US')+' MPa, ν '+m.nu;sel.append(o)}
 const status=(t,bad=false)=>{const s=$('feaStatus');s.textContent=t;s.classList.toggle('error',bad)};
 // On a phone the panel sits far below the 3D view: bring the view up for picking and echo the pick in the main message line.
 const offscreen=el=>{const r=el.getBoundingClientRect();return r.bottom<0||r.top>innerHeight};
 // Hint shown inside the 3D view while picking (on a phone the panel's status line is far below the view).
 const host=canvas.parentElement,hint=document.createElement('div');hint.id='feaHint';hint.setAttribute('role','status');hint.hidden=true;
 hint.style.cssText='position:absolute;left:8px;right:8px;bottom:8px;padding:6px 9px;border-radius:7px;background:rgba(10,20,22,.86);color:#e8f3ee;font:12px system-ui,sans-serif;pointer-events:none;z-index:5';
 if(host){if(getComputedStyle(host).position==='static')host.style.position='relative';host.append(hint)}
 const showHint=t=>{hint.textContent=t||'';hint.hidden=!t};
 const meshOf=i=>view.parts[i]?.children[0];
 // While picking, the move/rotate gizmo is disabled so a drag that starts on the part orbits instead of moving it
 // (a move would rebuild the model and wipe the picks).
 const gizmoLock=()=>{if(view.gizmo)view.gizmo.enabled=!mode};
 const controls=()=>{gizmoLock();for(const [k,id] of [['fixed','feaPickFixed'],['load','feaPickLoad']])$(id).setAttribute('aria-pressed',String(mode===k));$('feaRun').disabled=running||!(picks.fixed&&picks.load&&meshOf(body));$('feaPickFixed').disabled=$('feaPickLoad').disabled=running};
 function dropOverlay(o){if(!o)return;o.parent?.remove(o);o.geometry.dispose();o.material.dispose()}
 function clearColors(){if(!colored)return;dropOverlay(colored.overlay);if(colored.mesh)colored.mesh.material.visible=true;colored=null;for(const p of Object.values(picks))if(p)p.overlay.visible=true;const r=$('feaResult');r.hidden=true;r.replaceChildren();$('feaLegend').hidden=true;view.invalidate()}
 function clearPick(k){if(picks[k]){dropOverlay(picks[k].overlay);picks[k]=null}}
 function stop(){if(worker){worker.terminate();worker=null}running=false;job++}
 function reset(){showHint('');stop();clearColors();clearPick('fixed');clearPick('load');body=-1;mode=null;summary=null;status('No faces picked.');controls();view.invalidate()}
 function overlay(geometry,tris,color){const P=geometry.attributes.position.array,I=geometry.index?.array,out=new Float32Array(tris.length*9);let k=0;for(const t of tris)for(let c=0;c<3;c++){const v=I?I[t*3+c]:t*3+c;out[k++]=P[v*3];out[k++]=P[v*3+1];out[k++]=P[v*3+2]}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(out,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));m.userData.stressMark=true;m.renderOrder=2;return m}
 // Area-weighted average normal of a triangle set, in the mesh's local frame. coherence = |Σn|/Σ|n|: 1 for a flat face,
 // near 0 for a closed curved face (a whole cylinder side or bore), where 'into the face' has no single direction.
 function faceNormal(geometry,tris){const P=geometry.attributes.position.array,I=geometry.index?.array,n=[0,0,0];let area=0;const v=t=>{const a=[0,1,2].map(c=>{const i=I?I[t*3+c]:t*3+c;return [P[i*3],P[i*3+1],P[i*3+2]]});return a};for(const t of tris){const [a,b,c]=v(t),u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];const x=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];n[0]+=x[0];n[1]+=x[1];n[2]+=x[2];area+=Math.hypot(...x)}const l=Math.hypot(...n);return l>0?{n:n.map(x=>x/l),coherence:area>0?l/area:0}:null}
 function choose(kind,index,seed){
  const mesh=meshOf(index);if(!mesh)return false;const geometry=mesh.geometry,P=geometry.attributes.position.array,I=geometry.index?Array.from(geometry.index.array):Array.from({length:P.length/3},(_,i)=>i);
  let tris;try{tris=faceRegion(P,I,seed,10)}catch(e){status('Face could not be read: '+e.message,true);return false}if(!tris?.length){status('No face found at that point.',true);return false}
  clearColors();if(body!==index){clearPick('fixed');clearPick('load');body=index}
  const other=picks[kind==='fixed'?'load':'fixed'];if(other){const s=new Set(other.tris);if(tris.some(t=>s.has(t))){status('The held face and the load face must be different faces.',true);return false}}
  clearPick(kind);const o=overlay(geometry,tris,kind==='fixed'?0x39d36b:0xff9a2e);view.parts[index].add(o);picks[kind]={tris,overlay:o};mode=null;summary=null;
  const txt=((picks.fixed?'Held face: '+picks.fixed.tris.length+' triangles':'Held face: not picked')+' · '+(picks.load?'Load face: '+picks.load.tris.length+' triangles':'Load face: not picked')+' · Body '+(body+1)+'.');status(txt);showHint(offscreen($('feaStatus'))?txt+' Continue in the Strength check panel.':'');if(hint.textContent)setTimeout(()=>{if(!mode&&hint.textContent.endsWith('panel.'))showHint('')},6000);controls();view.invalidate();return true}
 // Deterministic pick for the local audit: the triangle whose world normal best matches `normal`.
 function pickByNormal(kind,index,normal){const mesh=meshOf(index);if(!mesh)return false;const g=mesh.geometry,P=g.attributes.position.array,I=g.index?.array,q=view.parts[index].quaternion,want=new THREE.Vector3(...normal).normalize(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),T=I?I.length/3:P.length/9;let best=-2,bestArea=0,seed=-1;
  for(let t=0;t<T;t++){const id=k=>I?I[t*3+k]:t*3+k;a.fromArray(P,id(0)*3);b.fromArray(P,id(1)*3);c.fromArray(P,id(2)*3);const n=b.clone().sub(a).cross(c.clone().sub(a)),area=n.length();if(!(area>0))continue;const d=n.divideScalar(area).applyQuaternion(q).dot(want);if(d>best+1e-6||(d>best-1e-6&&area>bestArea)){best=Math.max(best,d);bestArea=area;seed=t}}
  return seed>=0&&choose(kind,index,seed)}
 canvas.addEventListener('pointerdown',e=>{down=mode&&e.button===0?[e.clientX,e.clientY]:null},true);
 canvas.addEventListener('pointerup',e=>{const d=down;down=null;if(!mode||!d||document.body.classList.contains('scan-mode')||Math.hypot(e.clientX-d[0],e.clientY-d[1])>5)return;
  const r=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),view.camera);const hit=ray.intersectObjects(view.parts.map(g=>g.children[0]),false)[0];
  // Consume the click so the app's own selection handler ignores it (it checks defaultPrevented). We do not stop
  // propagation: OrbitControls listens for pointerup on the same canvas and must still see it.
  e.preventDefault();if(!hit||!Number.isInteger(hit.faceIndex)){status('Click on the part surface to pick the '+(mode==='fixed'?'held':'load')+' face.');return}
  choose(mode,view.parts.indexOf(hit.object.parent),hit.faceIndex)},true);
 const toggle=k=>{if(running)return;mode=mode===k?null:k;if(mode){const t=mode==='fixed'?'Click the face where the part is held (fixed).':'Click the face where the load acts.';status(t);showHint('Strength check: '+t);if(offscreen(canvas))canvas.scrollIntoView({block:'center'})}else showHint('');controls()};
 $('feaPickFixed').onclick=()=>toggle('fixed');$('feaPickLoad').onclick=()=>toggle('load');$('feaClear').onclick=()=>{reset();message('Strength check cleared.')};
 function legend(max,yieldMPa){const c=$('feaLegend'),w=c.width=280,h=c.height=42,x=c.getContext('2d');c.hidden=false;x.clearRect(0,0,w,h);const gr=x.createLinearGradient(8,0,w-8,0);for(const [t] of STOPS.concat([[.5],[.16],[.83]]).sort((a,b)=>a[0]-b[0]))gr.addColorStop(t,'rgb('+stressRGB(t).join(',')+')');x.fillStyle=gr;x.fillRect(8,4,w-16,14);x.fillStyle='#c9d6cf';x.font='11px system-ui,sans-serif';x.textBaseline='top';x.textAlign='left';x.fillText('0',8,24);x.textAlign='right';x.fillText(fmt(max)+' MPa',w-8,24);
  if(yieldMPa>0&&yieldMPa<=max){const px=8+(w-16)*yieldMPa/max;x.strokeStyle='#ffffff';x.lineWidth=2;x.beginPath();x.moveTo(px,1);x.lineTo(px,21);x.stroke();x.textAlign=px>w*.6?'right':'center';if(px<w-70)x.fillText('yield '+fmt(yieldMPa,0),px,24)}
  c.setAttribute('aria-label','Stress colour scale from 0 (blue) to '+fmt(max)+' MPa (red)'+(yieldMPa<=max?', yield '+yieldMPa+' MPa marked':''))}
 // Nearest-element stress lookup from the solver's voxel grid (optional extra output); null when absent.
 function sampler(r){const el=r.elements,gr=r.grid,h=r.h;if(!el?.centres||!el?.vonMises||!gr?.origin||!(h>0))return null;const {origin:o,nx,ny,nz}=gr,C=el.centres,V=el.vonMises,map=new Int32Array(nx*ny*nz).fill(-1),cl=(v,n)=>Math.min(n-1,Math.max(0,v));
  for(let e=0;e<V.length;e++){const i=cl(Math.floor((C[3*e]-o[0])/h),nx),j=cl(Math.floor((C[3*e+1]-o[1])/h),ny),k=cl(Math.floor((C[3*e+2]-o[2])/h),nz);map[i+nx*(j+ny*k)]=e}
  return (x,y,z)=>{const ci=cl(Math.floor((x-o[0])/h),nx),cj=cl(Math.floor((y-o[1])/h),ny),ck=cl(Math.floor((z-o[2])/h),nz);let best=-1,bd=Infinity;
   for(let R=0;R<=3&&best<0;R++)for(let k=Math.max(0,ck-R);k<=Math.min(nz-1,ck+R);k++)for(let j=Math.max(0,cj-R);j<=Math.min(ny-1,cj+R);j++)for(let i=Math.max(0,ci-R);i<=Math.min(nx-1,ci+R);i++){const e=map[i+nx*(j+ny*k)];if(e<0)continue;const d=(C[3*e]-x)**2+(C[3*e+1]-y)**2+(C[3*e+2]-z)**2;if(d<bd){bd=d;best=e}}
   return best>=0?V[best]:0}}
 // Display copy of the mesh with large triangles split to about the voxel size, so the colour field is not
 // limited to the CAD tessellation (a box face is only 2 triangles). Positions and normals are interpolated.
 function refined(geometry,h,budget=250000){const P=geometry.attributes.position.array,N=geometry.attributes.normal?.array,I=geometry.index?.array,T=I?I.length/3:P.length/9,id=(t,c)=>I?I[t*3+c]:t*3+c;
  let area=0;for(let t=0;t<T;t++){const a=id(t,0)*3,b=id(t,1)*3,c=id(t,2)*3,u=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],w=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]];area+=Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])/2}
  const edge=Math.max(1.5*h,Math.sqrt(4*area/Math.max(1,budget-T))),pos=[],nor=[],L=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2];
  const split=(a,b,c,na,nb,nc,d)=>{const e=[L(a,b),L(b,c),L(c,a)],m=e.indexOf(Math.max(...e));if(e[m]<=edge||d>=14||pos.length/9>=budget){pos.push(...a,...b,...c);nor.push(...na,...nb,...nc);return}
   if(m===0){const x=mid(a,b),nx=mid(na,nb);split(a,x,c,na,nx,nc,d+1);split(x,b,c,nx,nb,nc,d+1)}else if(m===1){const x=mid(b,c),nx=mid(nb,nc);split(a,b,x,na,nb,nx,d+1);split(a,x,c,na,nx,nc,d+1)}else{const x=mid(c,a),nx=mid(nc,na);split(a,b,x,na,nb,nx,d+1);split(x,b,c,nx,nb,nc,d+1)}};
  for(let t=0;t<T;t++){const v=[0,1,2].map(c=>id(t,c)),p=v.map(i=>[P[i*3],P[i*3+1],P[i*3+2]]),n=v.map(i=>N?[N[i*3],N[i*3+1],N[i*3+2]]:[0,0,0]);split(...p,...n,0)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(N)g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));else g.computeVertexNormals();return g}
 function paint(mesh,r,max){const sample=sampler(r),g=sample?refined(mesh.geometry,r.h):mesh.geometry.clone(),n=g.attributes.position.count,P=g.attributes.position.array,col=new Float32Array(n*3),c=new THREE.Color();
  for(let i=0;i<n;i++){const v=sample?sample(P[i*3],P[i*3+1],P[i*3+2]):r.vertexStress[i]||0,[R,G,B]=stressRGB(max>0?v/max:0);c.setRGB(R/255,G/255,B/255,THREE.SRGBColorSpace);col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b}
  g.setAttribute('color',new THREE.BufferAttribute(col,3));const o=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:.05,roughness:.6}));o.userData.stressMark=true;
  // The stress view is a separate mesh: the body's own material (and its stored colour) is never modified.
  mesh.parent.add(o);mesh.material.visible=false;for(const p of Object.values(picks))if(p)p.overlay.visible=false;colored={overlay:o,mesh}}
 function verdict(sf){return sf<1?'will likely fail':sf<2?'low margin':'OK for this load'}
 function report(r,mat,F,ms){summary={maxVonMises:r.maxVonMises,safetyFactor:r.safetyFactor,maxDisplacement:r.maxDisplacement,voxelCount:r.voxelCount,converged:r.converged,force:F,material:mat.name};const box=$('feaResult');box.hidden=false;
  const rows=[['Max von Mises',fmt(r.maxVonMises)+' MPa'],['Safety factor',fmt(r.safetyFactor)+' — '+verdict(r.safetyFactor)],['Max deflection',fmt(r.maxDisplacement,3)+' mm'],['Voxels',r.voxelCount.toLocaleString('en-US')+' · '+fmt(r.h,2)+' mm'],['Solve time',(ms/1000).toFixed(1)+' s'+(r.converged?'':' · not fully converged')]];
  box.replaceChildren(...rows.map(([k,v])=>{const d=document.createElement('div'),b=document.createElement('b');b.textContent=k+': ';d.append(b,document.createTextNode(v));return d}));box.dataset.verdict=r.safetyFactor<1?'fail':r.safetyFactor<2?'low':'ok';
  for(const w of r.warnings||[]){const s=document.createElement('small');s.textContent='⚠ '+w;box.append(s)}const s=document.createElement('small');s.textContent='Linear-elastic voxel estimate ('+mat.name+', '+fmt(F,1)+' N). Not a certified analysis; verify before use.';box.append(s)}
 $('feaRun').onclick=()=>{const mesh=meshOf(body);if(running||!mesh||!picks.fixed||!picks.load)return;const mat=MATERIALS[sel.value]||MATERIALS.pla,val=$('feaForce').valueAsNumber,F=val*($('feaUnit').value==='kg'?9.81:1);
  if(!Number.isFinite(F)||F<=0||F>1e7){status('Enter a positive force (up to 10 000 000 N).',true);return}
  const geometry=mesh.geometry,dirKey=$('feaDir').value;let dir;if(dirKey==='into'){const fn=faceNormal(geometry,picks.load.tris);if(!fn){status('The load face has no area.',true);return}
   if(fn.coherence<.3){status('The load face curves all the way round (for example a whole cylinder side), so "Into the face" has no single direction. Choose an axis direction (Down, ±X, ±Y, Up).',true);return}dir=fn.n.map(x=>-x)}
  else dir=new THREE.Vector3(...(DIRS[dirKey]||DIRS.down)).applyQuaternion(view.parts[body].quaternion.clone().invert()).toArray();
  const vertices=new Float32Array(geometry.attributes.position.array),triangles=geometry.index?Uint32Array.from(geometry.index.array):Uint32Array.from({length:vertices.length/3},(_,i)=>i),maxVoxels=Number($('feaDetail').value)||40000;
  clearColors();stop();summary=null;const id=++job,t0=performance.now();running=true;mode=null;controls();status('Voxelizing and solving… 0 %');
  try{worker=new Worker(new URL('./fea-worker-100.mjs',import.meta.url),{type:'module'})}catch(e){running=false;controls();status('Strength worker unavailable: '+e.message,true);return}
  const fail=t=>{if(id!==job)return;stop();controls();status(t,true)};
  worker.onerror=e=>{e.preventDefault?.();fail('Strength worker crashed: '+(e.message||'unknown error'))};
  worker.onmessage=e=>{const d=e.data;if(d?.id!==id||id!==job)return;if(d.progress!==undefined&&d.ok===undefined){status('Voxelizing and solving… '+Math.round(Math.min(1,Math.max(0,d.progress))*100)+' %');return}
   if(!d.ok||!d.result?.ok){fail('Strength check failed: '+(d.error||d.result?.error||'unknown error'));return}
   const r=d.result,ms=performance.now()-t0;worker.terminate();worker=null;running=false;if(!meshOf(body)||meshOf(body)!==mesh){controls();return}
   const max=r.maxVonMises>0?r.maxVonMises:Math.max(0,...r.vertexStress);paint(mesh,r,max);legend(max,mat.yield);report(r,mat,F,ms);controls();
   status('Done: safety factor '+fmt(r.safetyFactor)+' ('+verdict(r.safetyFactor)+').');message('Strength check: max von Mises '+fmt(r.maxVonMises)+' MPa, safety factor '+fmt(r.safetyFactor)+'. Simplified estimate.');view.invalidate()};
  worker.postMessage({id,vertices,triangles,material:{name:mat.name,E:mat.E,nu:mat.nu,yield:mat.yield},fixed:picks.fixed.tris.slice(),load:{triangles:picks.load.tris.slice(),force:dir.map(x=>x*F)},maxVoxels},[vertices.buffer,triangles.buffer])};
 reset();
 return {reset,pick:(kind,index,normal)=>{if(kind!=='fixed'&&kind!=='load')throw Error('kind must be fixed or load');return pickByNormal(kind,index,normal)},
  state:()=>({fixed:picks.fixed?.tris.length||0,load:picks.load?.tris.length||0,body,running,result:summary,colored:!!colored})};
}
