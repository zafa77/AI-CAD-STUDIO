// topo-worker-100.mjs — module worker for Strengthen / lighten (RC41). Runs optimizeShape off the UI thread.
// in:  {id, vertices, triangles, material, fixed, load:{triangles, force:[Fx,Fy,Fz]}, maxVoxels, volumeFraction, iterations}
// out: {id, progress:{iteration, total, compliance, volume, preview:{vertices, triangles}}} about every 4 iterations,
//      then {id, ok:true, result} (result = optimizeShape result + mesh:{vertices, triangles}, smoothed) or {id, ok:false, error}.
// To cancel, the UI terminates the worker.
import {optimizeShape,voxelMesh} from './topo-100.mjs';

// preview threshold: the density level that keeps the requested fraction of the part (grey early designs would
// otherwise show almost nothing at 0.5); never above 0.5
function isoFor(d,vf){const H=new Uint32Array(256);let n=0;for(let i=0;i<d.length;i++){const x=d[i];if(x>0){H[Math.min(255,Math.floor(x*256))]++;n++}}
  let want=Math.round(vf*n),b=255;for(;b>0;b--){want-=H[b];if(want<=0)break}return Math.max(1/512,Math.min(.5,b/256))}

self.onmessage=e=>{const {id,vertices,triangles,material,fixed,load,maxVoxels,volumeFraction,iterations}=e.data||{};const total=Number(iterations)||40,vf=Number(volumeFraction??0.5);
  try{const result=optimizeShape({vertices,triangles,material,fixed,load,maxVoxels:maxVoxels||15000,volumeFraction:vf,iterations:total,
      onIteration:(it,s)=>{if(it!==1&&it%4&&it!==total)return;const preview=voxelMesh(s.grid,s.density,{iso:isoFor(s.density,vf),smooth:0});
        self.postMessage({id,progress:{iteration:it,total,compliance:s.compliance,volume:s.volume,preview}},[preview.vertices.buffer,preview.triangles.buffer])}});
    if(!result.ok){self.postMessage({id,ok:false,error:result.error});return}
    const mesh=voxelMesh(result.grid,result.mask,{smooth:4});
    // smoothing can push corners up to ~0.3 mm past the part: clamp the mesh to the input part's bounding box
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<vertices.length;i++){const a=i%3,v=+vertices[i];if(v<lo[a])lo[a]=v;if(v>hi[a])hi[a]=v}
    const V=mesh.vertices;for(let i=0;i<V.length;i++){const a=i%3;if(V[i]<lo[a])V[i]=lo[a];else if(V[i]>hi[a])V[i]=hi[a]}
    // volume actually enclosed by the (smoothed) STL mesh, reported next to the voxel volume
    const T=mesh.triangles;let vol=0;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];
      vol+=V[a]*(V[b+1]*V[c+2]-V[b+2]*V[c+1])-V[a+1]*(V[b]*V[c+2]-V[b+2]*V[c])+V[a+2]*(V[b]*V[c+1]-V[b+1]*V[c])}
    result.meshVolumeMm3=vol/6;result.mesh=mesh;
    self.postMessage({id,ok:true,result},[mesh.vertices.buffer,mesh.triangles.buffer,result.mask.buffer,result.density.buffer])}
  catch(err){self.postMessage({id,ok:false,error:String(err&&err.message||err)})}};
