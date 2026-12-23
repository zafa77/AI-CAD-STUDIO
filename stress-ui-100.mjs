// Strength check panel (RC40): pick the held face and the load face on one body, run a linear-elastic
// voxel FEA estimate in a worker (fea-worker-100.mjs) and colour the body by von Mises stress.
// Simplified estimate for comparing designs, not a certified analysis.
import {faceRegion,MATERIALS} from './fea-100.mjs';
import {writeSTL} from './scan-mesh-100.mjs';
const $=id=>document.getElementById(id);
const DIRS={down:[0,0,-1],up:[0,0,1],px:[1,0,0],nx:[-1,0,0],py:[0,1,0],ny:[0,-1,0]};
const STOPS=[[0,[44,92,255]],[1/3,[47,211,90]],[2/3,[255,224,74]],[1,[255,59,48]]];
export function stressRGB(t){t=Math.min(1,Math.max(0,Number.isFinite(t)?t:0));for(let i=1;i<STOPS.length;i++)if(t<=STOPS[i][0]){const [a,ca]=STOPS[i-1],[b,cb]=STOPS[i],u=(t-a)/(b-a);return ca.map((c,k)=>Math.round(c+(cb[k]-c)*u))}return STOPS[STOPS.length-1][1]}
const fmt=(v,d=2)=>!Number.isFinite(v)?'—':Math.abs(v)>=1000?v.toFixed(0):Math.abs(v)>=1?v.toFixed(d):v.toPrecision(3);
export function setupStress({THREE,view,message=()=>{}}){
 const canvas=view.renderer.domElement,ray=new THREE.Raycaster();
 let body=-1,mode=null,down=null,worker=null,job=0,running=false,colored=null,summary=null;const picks={fixed:null,load:null};
 const sel=$('feaMaterial');if(sel&&!sel.options.length)for(const [k,m] of Object.entries(MATERIALS)){const o=document.createElement('option');o.value=k;o.textContent=m.name+' · yield '+m.yield+' MPa';o.title='E '+m.E.toLocaleString('en-US')+' MPa, ν '+m.nu;sel.append(o)}
 // RC44: `note` and `changed` let another panel (the student lab) show the same state in its own words.
 let note={text:'',bad:false,code:''},progress=0,changed=null,dirVector=null,scale=0;
 const status=(t,bad=false,code='')=>{const s=$('feaStatus');s.textContent=t;s.classList.toggle('error',bad);note={text:t,bad,code};changed?.()};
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
 const controls=()=>{gizmoLock();for(const [k,id] of [['fixed','feaPickFixed'],['load','feaPickLoad']])$(id).setAttribute('aria-pressed',String(mode===k));const busy=running||topo.running,ready=!!(picks.fixed&&picks.load&&meshOf(body));$('feaRun').disabled=busy||!ready;$('feaPickFixed').disabled=$('feaPickLoad').disabled=busy;if($('topoRun'))$('topoRun').disabled=busy||!ready;changed?.()};
 function dropOverlay(o){if(!o)return;o.parent?.remove(o);o.geometry.dispose();o.material.dispose()}
 function clearColors(){if(!colored)return;dropOverlay(colored.overlay);if(colored.mesh)colored.mesh.material.visible=true;colored=null;for(const p of Object.values(picks))if(p)p.overlay.visible=true;const r=$('feaResult');r.hidden=true;r.replaceChildren();$('feaLegend').hidden=true;view.invalidate()}
 function clearPick(k){if(picks[k]){dropOverlay(picks[k].overlay);picks[k]=null}}
 function stop(){if(worker){worker.terminate();worker=null}running=false;job++}
 function reset(){showHint('');stop();clearTopo();clearColors();clearPick('fixed');clearPick('load');body=-1;mode=null;summary=null;status('No faces picked.');controls();view.invalidate()}
 function overlay(geometry,tris,color){const P=geometry.attributes.position.array,I=geometry.index?.array,out=new Float32Array(tris.length*9);let k=0;for(const t of tris)for(let c=0;c<3;c++){const v=I?I[t*3+c]:t*3+c;out[k++]=P[v*3];out[k++]=P[v*3+1];out[k++]=P[v*3+2]}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(out,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));m.userData.stressMark=true;m.renderOrder=2;return m}
 // Area-weighted average normal of a triangle set, in the mesh's local frame. coherence = |Σn|/Σ|n|: 1 for a flat face,
 // near 0 for a closed curved face (a whole cylinder side or bore), where 'into the face' has no single direction.
 function faceNormal(geometry,tris){const P=geometry.attributes.position.array,I=geometry.index?.array,n=[0,0,0];let area=0;const v=t=>{const a=[0,1,2].map(c=>{const i=I?I[t*3+c]:t*3+c;return [P[i*3],P[i*3+1],P[i*3+2]]});return a};for(const t of tris){const [a,b,c]=v(t),u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];const x=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];n[0]+=x[0];n[1]+=x[1];n[2]+=x[2];area+=Math.hypot(...x)}const l=Math.hypot(...n);return l>0?{n:n.map(x=>x/l),coherence:area>0?l/area:0}:null}
 function choose(kind,index,seed){
  const mesh=meshOf(index);if(!mesh)return false;const geometry=mesh.geometry,P=geometry.attributes.position.array,I=geometry.index?Array.from(geometry.index.array):Array.from({length:P.length/3},(_,i)=>i);
  let tris;try{tris=faceRegion(P,I,seed,10)}catch(e){status('Face could not be read: '+e.message,true,'face');return false}if(!tris?.length){status('No face found at that point.',true,'face');return false}
  clearTopo();clearColors();if(body!==index){clearPick('fixed');clearPick('load');body=index}
  const other=picks[kind==='fixed'?'load':'fixed'];if(other){const s=new Set(other.tris);if(tris.some(t=>s.has(t))){status('The held face and the load face must be different faces.',true,'same');return false}}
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
 const toggle=k=>{if(running||topo.running)return;mode=mode===k?null:k;if(mode){const t=mode==='fixed'?'Click the face where the part is held (fixed).':'Click the face where the load acts.';status(t);showHint('Strength check: '+t);if(offscreen(canvas))canvas.scrollIntoView({block:'center'})}else showHint('');controls()};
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
 // Shared by the strength check and the shape optimisation: material, force vector in the body's local frame, mesh arrays.
 function loadSetup(){const mesh=meshOf(body);if(!mesh||!picks.fixed||!picks.load)return null;const mat=MATERIALS[sel.value]||MATERIALS.pla,val=$('feaForce').valueAsNumber,F=val*($('feaUnit').value==='kg'?9.81:1);
  if(!Number.isFinite(F)||F<=0||F>1e7)return {code:'force',error:'Enter a positive force (up to 10 000 000 N).'};
  const geometry=mesh.geometry,dirKey=$('feaDir').value;let dir;if(dirVector)dir=new THREE.Vector3(...dirVector).normalize().applyQuaternion(view.parts[body].quaternion.clone().invert()).toArray();else if(dirKey==='into'){const fn=faceNormal(geometry,picks.load.tris);if(!fn)return {error:'The load face has no area.'};
   if(fn.coherence<.3)return {code:'curved',error:'The load face curves all the way round (for example a whole cylinder side), so "Into the face" has no single direction. Choose an axis direction (Down, ±X, ±Y, Up).'};dir=fn.n.map(x=>-x)}
  else dir=new THREE.Vector3(...(DIRS[dirKey]||DIRS.down)).applyQuaternion(view.parts[body].quaternion.clone().invert()).toArray();
  const vertices=new Float32Array(geometry.attributes.position.array),triangles=geometry.index?Uint32Array.from(geometry.index.array):Uint32Array.from({length:vertices.length/3},(_,i)=>i);
  return {mesh,mat,F,dir,vertices,triangles,material:{name:mat.name,E:mat.E,nu:mat.nu,yield:mat.yield,density:mat.density},fixed:picks.fixed.tris.slice(),load:{triangles:picks.load.tris.slice(),force:dir.map(x=>x*F)}}}
 $('feaRun').onclick=()=>{if(running||topo.running)return;const L=loadSetup();if(!L)return;if(L.error){status(L.error,true,L.code);return}const {mesh,mat,F,vertices,triangles}=L,maxVoxels=Number($('feaDetail').value)||40000;
  clearTopo();clearColors();stop();summary=null;const id=++job,t0=performance.now();running=true;progress=0;mode=null;controls();status('Voxelizing and solving… 0 %');
  try{worker=new Worker(new URL('./fea-worker-100.mjs',import.meta.url),{type:'module'})}catch(e){running=false;controls();status('Strength worker unavailable: '+e.message,true,'failed');return}
  const fail=(t,code='failed')=>{if(id!==job)return;stop();controls();status(t,true,code)};
  worker.onerror=e=>{e.preventDefault?.();fail('Strength worker crashed: '+(e.message||'unknown error'))};
  worker.onmessage=e=>{const d=e.data;if(d?.id!==id||id!==job)return;if(d.progress!==undefined&&d.ok===undefined){progress=Math.min(1,Math.max(0,d.progress));status('Voxelizing and solving… '+Math.round(Math.min(1,Math.max(0,d.progress))*100)+' %');return}
   if(!d.ok||!d.result?.ok){const why=d.error||d.result?.error||'unknown error';fail('Strength check failed: '+why,/not connected/.test(why)?'apart':'failed');return}
   const r=d.result,ms=performance.now()-t0;worker.terminate();worker=null;running=false;if(!meshOf(body)||meshOf(body)!==mesh){controls();return}
   const max=r.maxVonMises>0?r.maxVonMises:Math.max(0,...r.vertexStress);paint(mesh,r,scale||max);legend(scale||max,mat.yield);report(r,mat,F,ms);controls();
   status('Done: safety factor '+fmt(r.safetyFactor)+' ('+verdict(r.safetyFactor)+').');message('Strength check: max von Mises '+fmt(r.maxVonMises)+' MPa, safety factor '+fmt(r.safetyFactor)+'. Simplified estimate.');view.invalidate()};
  worker.postMessage({id,vertices,triangles,material:L.material,fixed:L.fixed,load:L.load,maxVoxels},[vertices.buffer,triangles.buffer])};

 // ---------- Strengthen / lighten (RC41): SIMP topology optimisation in topo-worker-100.mjs ----------
 // The original body becomes a faint ghost and the worker's preview mesh (body-local frame, so the part pose applies)
 // is shown as a child of the same part group. The result is a mesh for 3D printing, not an editable CAD solid.
 const GHOST=.13,SHAPE=0xe6d7b4;
 const topo={worker:null,job:0,running:false,iteration:0,total:0,mesh:null,ghost:null,result:null,summary:null,shown:null,history:[],keep:50,meshTris:0};
 const tStatus=(t,bad=false)=>{const s=$('topoStatus');if(!s)return;s.textContent=t;s.classList.toggle('error',bad)};
 function ghostOn(){const m=meshOf(body)?.material;if(!m)return;if(!topo.ghost){topo.ghost={mesh:meshOf(body),transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite}}m.transparent=true;m.opacity=GHOST;m.depthWrite=false;m.visible=true;m.needsUpdate=true;if(colored)colored.overlay.visible=false;fadePicks(.2)}
 const fadePicks=o=>{for(const p of Object.values(picks))if(p)p.overlay.material.opacity=o};
 function ghostOff(){const g=topo.ghost;if(!g)return;const m=g.mesh.material;m.transparent=g.transparent;m.opacity=g.opacity;m.depthWrite=g.depthWrite;m.needsUpdate=true;topo.ghost=null;fadePicks(.6);if(colored&&colored.mesh===g.mesh){colored.overlay.visible=true;m.visible=false}}
 function dropShape(){if(!topo.mesh)return;topo.mesh.parent?.remove(topo.mesh);topo.mesh.geometry.dispose();topo.mesh.material.dispose();topo.mesh=null;topo.meshTris=0}
 function setShape(m,final){const parent=view.parts[body];if(!parent||!m?.vertices?.length||!m?.triangles?.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(m.vertices instanceof Float32Array?m.vertices:new Float32Array(m.vertices),3));g.setIndex(new THREE.BufferAttribute(m.triangles instanceof Uint32Array?m.triangles:new Uint32Array(m.triangles),1));g.computeVertexNormals();
  dropShape();const o=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:SHAPE,metalness:.05,roughness:final?.55:.7,transparent:!final,opacity:final?1:.92}));o.userData.stressMark=true;o.userData.topoMark=true;o.visible=topo.shown!=='original';parent.add(o);topo.mesh=o;topo.meshTris=m.triangles.length/3;view.invalidate()}
 function show(which){if(!topo.mesh)return;topo.shown=which;topo.mesh.visible=which==='optimized';if(which==='optimized')ghostOn();else ghostOff();const b=$('topoView');if(b)b.textContent=which==='optimized'?'Show original':'Show optimized';view.invalidate()}
 function stopTopo(){if(topo.worker){topo.worker.terminate();topo.worker=null}topo.running=false;topo.job++}
 function clearTopo(){stopTopo();dropShape();ghostOff();topo.result=topo.summary=topo.shown=null;topo.iteration=0;topo.history=[];const r=$('topoResult');if(r){r.hidden=true;r.replaceChildren()}for(const id of ['topoView','topoSTL'])if($(id))$(id).hidden=true;const c=$('topoChart');if(c)c.hidden=true;if($('topoCancel'))$('topoCancel').hidden=true;tStatus('Pick the held and load faces above, then optimise.');view?.invalidate()}
 function chart(h){const c=$('topoChart');if(!c)return;const v=h.filter(Number.isFinite);if(v.length<2){c.hidden=true;return}c.hidden=false;const w=c.width=280,ht=c.height=44,x=c.getContext('2d');x.clearRect(0,0,w,ht);
  const lo=Math.min(...v),hi=Math.max(...v),span=hi-lo||1,px=i=>6+(w-12)*i/(v.length-1),py=y=>6+(ht-18)*(1-(y-lo)/span);x.strokeStyle='#b6ef86';x.lineWidth=1.6;x.beginPath();v.forEach((y,i)=>i?x.lineTo(px(i),py(y)):x.moveTo(px(i),py(y)));x.stroke();
  x.fillStyle='#a4b7b7';x.font='10px system-ui,sans-serif';x.textBaseline='bottom';x.textAlign='left';x.fillText('compliance per iteration (lower = stiffer)',6,ht);c.setAttribute('aria-label','Compliance history over '+v.length+' points, from '+fmt(v[0])+' to '+fmt(v[v.length-1])+' N·mm')}
 const arrow=(a,b,d=2,u='')=>fmt(a,d)+u+' → '+fmt(b,d)+u;
 const pct=(a,b)=>a>0&&Number.isFinite(b)?((b-a)/a*100>=0?'+':'')+((b-a)/a*100).toFixed(0)+' %':'';
 function topoReport(r,mat,ms){const B=r.before||{},A=r.after||{},dens=mat.density||0,massB=Number.isFinite(B.massG)?B.massG:B.volumeMm3*dens/1000,massA=Number.isFinite(A.massG)?A.massG:A.volumeMm3*dens/1000,kept=B.volumeMm3>0?A.volumeMm3/B.volumeMm3*100:NaN;
  topo.summary={keptPct:kept,deflBefore:B.maxDisplacement,deflAfter:A.maxDisplacement,sfBefore:B.safetyFactor,sfAfter:A.safetyFactor};const box=$('topoResult');box.hidden=false;
  const rows=[['Material kept',fmt(kept,1)+' % · removed '+fmt(100-kept,1)+' %'+(Number.isFinite(massB)&&Number.isFinite(massA)&&massB>0?' ('+fmt(massB-massA,1)+' g of '+fmt(massB,1)+' g, '+mat.name+')':'')],
   ['Max deflection',arrow(B.maxDisplacement,A.maxDisplacement,3,' mm')+' ('+pct(B.maxDisplacement,A.maxDisplacement)+')'],['Max von Mises',arrow(B.maxVonMises,A.maxVonMises,2,' MPa')],
   ['Safety factor',fmt(B.safetyFactor)+' ('+verdict(B.safetyFactor)+') → '+fmt(A.safetyFactor)+' ('+verdict(A.safetyFactor)+')'],['Iterations',(r.iterations??r.history?.length??'—')+' · '+(ms/1000).toFixed(1)+' s']];
  if(Number.isFinite(r.meshVolumeMm3)&&A.volumeMm3>0)rows.push(['STL mesh volume',fmt(r.meshVolumeMm3,0)+' mm³ ('+fmt(r.meshVolumeMm3/A.volumeMm3*100,1)+' % of the kept voxels; smoothing rounds thin struts)']);
  box.replaceChildren(...rows.map(([k,v])=>{const d=document.createElement('div'),b=document.createElement('b');b.textContent=k+': ';d.append(b,document.createTextNode(v));return d}));box.dataset.verdict=A.safetyFactor<1?'fail':A.safetyFactor<2?'low':'ok';
  {const s=document.createElement('small');s.textContent='Before and after are both computed on the optimiser\'s own voxel grid ('+(r.voxelCount??'—')+' voxels), so the “before” numbers can differ slightly from the Strength check above, which uses its own detail setting.';box.append(s)}
  for(const w of r.warnings||[]){const s=document.createElement('small');s.textContent='⚠ '+w;box.append(s)}
  if(!(r.warnings||[]).some(w=>/editable CAD solid/.test(w))){const s=document.createElement('small');s.textContent='Stiffness-based shape suggestion (SIMP topology optimisation on voxels). The result is a mesh for 3D printing, not an editable CAD solid; peak stress can rise where material was removed. Check it before use.';box.append(s)}}
 function runTopo(){if(running||topo.running)return;const L=loadSetup();if(!L)return;if(L.error){clearTopo();controls();tStatus(L.error,true);return}const {mesh,mat,vertices,triangles}=L,keep=Number($('topoKeep').value)||50,total=40,maxVoxels=Number($('topoDetail').value)||15000;
  clearTopo();mode=null;showHint('');const id=++topo.job,t0=performance.now();topo.running=true;topo.total=total;topo.keep=keep;topo.history=[];ghostOn();topo.shown='optimized';$('topoCancel').hidden=false;controls();tStatus('Voxelizing and starting the optimisation…');
  try{topo.worker=new Worker(new URL('./topo-worker-100.mjs',import.meta.url),{type:'module'})}catch(e){topo.running=false;ghostOff();controls();tStatus('Optimisation worker unavailable: '+e.message,true);return}
  const fail=t=>{if(id!==topo.job)return;showHint('');stopTopo();dropShape();ghostOff();topo.shown=null;$('topoCancel').hidden=true;controls();tStatus(t,true)};
  topo.worker.onerror=e=>{e.preventDefault?.();fail('Optimisation worker crashed: '+(e.message||'unknown error'))};
  topo.worker.onmessage=e=>{const d=e.data;if(d?.id!==id||id!==topo.job)return;if(meshOf(body)!==mesh){fail('The model changed; optimisation stopped.');return}
   if(d.progress&&d.ok===undefined){const p=d.progress;topo.iteration=p.iteration;if(p.total)topo.total=p.total;if(Number.isFinite(p.compliance))topo.history.push(p.compliance);
    tStatus('Iteration '+p.iteration+' / '+topo.total+' · stiffness: compliance '+fmt(p.compliance,3)+' N·mm (lower = stiffer) · material '+(Number.isFinite(p.volume)?Math.round(p.volume*(p.volume<=1.0001?100:1))+' %':'—'));chart(topo.history);showHint(offscreen($('topoStatus'))?'Strengthen: iteration '+p.iteration+' / '+topo.total+'…':'');if(p.preview)setShape(p.preview,false);return}
   if(!d.ok||!d.result?.ok||!d.result.mesh){fail('Optimisation failed: '+(d.error||d.result?.error||'no result mesh'));return}
   const r=d.result,ms=performance.now()-t0;showHint('');topo.worker.terminate();topo.worker=null;topo.running=false;topo.result=r;topo.iteration=r.iterations??topo.iteration;$('topoCancel').hidden=true;
   setShape(r.mesh,true);show('optimized');if(r.history?.length)chart(r.history);topoReport(r,mat,ms);$('topoView').hidden=$('topoSTL').hidden=false;controls();const S=topo.summary;
   tStatus('Done: '+fmt(S.keptPct,1)+' % material kept, deflection '+pct(S.deflBefore,S.deflAfter)+', safety factor '+fmt(S.sfAfter)+' ('+verdict(S.sfAfter)+').');
   message('Optimized shape: '+fmt(S.keptPct,1)+' % of the material, max deflection '+arrow(S.deflBefore,S.deflAfter,3,' mm')+'. Mesh for 3D printing, shape suggestion.');view.invalidate()};
  topo.worker.postMessage({id,vertices,triangles,material:L.material,fixed:L.fixed,load:L.load,maxVoxels,volumeFraction:keep/100,iterations:total},[vertices.buffer,triangles.buffer])}
 function topoSTL(){const m=topo.result?.mesh,g=view.parts[body];if(!m||!g)return;g.updateMatrixWorld(true);const V=m.vertices,T=m.triangles,P=new Float32Array(T.length*3),v=new THREE.Vector3();
  for(let i=0;i<T.length;i++){v.set(V[3*T[i]],V[3*T[i]+1],V[3*T[i]+2]).applyMatrix4(g.matrixWorld);P[3*i]=v.x;P[3*i+1]=v.y;P[3*i+2]=v.z}
  const url=URL.createObjectURL(new Blob([writeSTL(P,'AI CAD Studio optimized shape '+topo.keep+'pct')],{type:'model/stl'})),a=document.createElement('a');a.href=url;a.download='optimized-'+topo.keep+'pct.stl';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);message('Optimized shape exported as STL (mm, world position). Mesh only, not an editable CAD solid.')}
 if($('topoRun')){$('topoRun').onclick=runTopo;$('topoCancel').onclick=()=>{showHint('');clearTopo();controls();tStatus('Optimisation cancelled.')};$('topoView').onclick=()=>show(topo.shown==='optimized'?'original':'optimized');$('topoSTL').onclick=topoSTL}
 // ---------- Student lab (RC44): put the user's own check aside untouched, use the tool on another part, put it back ----------
 const PANEL=['feaStatus','feaResult','topoStatus','topoResult','topoView','topoSTL','topoCancel'],INPUTS=['feaMaterial','feaForce','feaUnit','feaDir','feaDetail','topoKeep','topoDetail'],CANVAS=['feaLegend','topoChart'];
 function suspend(){
  if(running){stop();status('The strength check was interrupted. Run it again.')}if(topo.running)clearTopo();mode=null;showHint('');
  const snap={body,picks:{...picks},colored,summary,note,topo:Object.fromEntries(['iteration','total','mesh','ghost','result','summary','shown','history','keep','meshTris'].map(k=>[k,topo[k]])),
   panel:PANEL.filter($).map(id=>{const e=$(id);return [id,[...e.childNodes].map(n=>n.cloneNode(true)),e.hidden,e.className,e.dataset.verdict]}),inputs:INPUTS.filter($).map(id=>[id,$(id).value]),
   canvas:CANVAS.filter($).map(id=>{const c=$(id);return [id,c.hidden,c.width,c.height,c.getAttribute('aria-label'),c.getContext('2d').getImageData(0,0,c.width,c.height)]})};
  picks.fixed=picks.load=colored=summary=null;body=-1;Object.assign(topo,{mesh:null,ghost:null,result:null,summary:null,shown:null,history:[],meshTris:0});reset();return snap}
 function resume(snap){
  reset();dirVector=null;scale=0;if(!snap)return;Object.assign(picks,snap.picks);({body,colored,summary,note}=snap);Object.assign(topo,snap.topo);
  for(const [id,nodes,hidden,cls,verdict] of snap.panel){const e=$(id);e.replaceChildren(...nodes);e.hidden=hidden;if(cls)e.className=cls;else e.removeAttribute('class');if(verdict===undefined)delete e.dataset.verdict;else e.dataset.verdict=verdict}
  for(const [id,v] of snap.inputs)$(id).value=v;
  for(const [id,hidden,w,h,label,data] of snap.canvas){const c=$(id);c.width=w;c.height=h;c.getContext('2d').putImageData(data,0,0);c.hidden=hidden;if(label)c.setAttribute('aria-label',label)}
  controls();view.invalidate()}
 /** Runs the strength check on the picked faces with given values; `scaleMax` (MPa) sets the red end of the colours, to compare two parts; `dir` is a key of the direction list or a world vector. */
 function run({material,force,dir='into',maxVoxels=15000,scaleMax=0}={}){
  if(running||topo.running||!picks.fixed||!picks.load)return false;const old=INPUTS.map(id=>$(id)?.value);if(material)sel.value=material;$('feaForce').value=String(force);$('feaUnit').value='N';
  scale=scaleMax>0?scaleMax:0;dirVector=Array.isArray(dir)?dir:null;$('feaDir').value=dirVector?'into':dir;$('feaDetail').value=String(maxVoxels);$('feaRun').onclick();dirVector=null;INPUTS.forEach((id,i)=>{if($(id))$(id).value=old[i]});return running}
 reset();
 return {reset,suspend,resume,run,startPick:k=>{if(k&&mode!==k||!k&&mode)toggle(k||mode)},onChange:fn=>{changed=fn},pick:(kind,index,normal)=>{if(kind!=='fixed'&&kind!=='load')throw Error('kind must be fixed or load');return pickByNormal(kind,index,normal)},
  state:()=>({fixed:picks.fixed?.tris.length||0,load:picks.load?.tris.length||0,body,running,result:summary,colored:!!colored,mode,progress,issue:note.bad?note.code||'failed':''}),
  topoState:()=>({running:topo.running,iteration:topo.iteration,result:topo.summary?{...topo.summary}:null,shown:topo.mesh?topo.shown:null,meshTriangles:topo.mesh?topo.meshTris:0})};
}
