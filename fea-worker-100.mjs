// fea-worker-100.mjs — module worker for the Strength check (RC40). Runs solveStress off the UI thread.
// in:  {id, vertices, triangles, material, fixed, load:{triangles, force:[Fx,Fy,Fz]}, maxVoxels}
// out: {id, progress:0..1} (throttled), then {id, ok:true, result} or {id, ok:false, error}
import {solveStress} from './fea-100.mjs';

self.onmessage=e=>{const {id,vertices,triangles,material,fixed,load,maxVoxels}=e.data||{};let last=0;
  try{const result=solveStress({vertices,triangles,material,fixed,load,maxVoxels:maxVoxels||40000,
      onProgress:p=>{const now=Date.now();if(now-last>150||p>=1){last=now;self.postMessage({id,progress:p})}}});
    if(!result.ok){self.postMessage({id,ok:false,error:result.error});return}
    const transfer=[result.vertexStress.buffer,result.elements.centres.buffer,result.elements.vonMises.buffer];
    self.postMessage({id,ok:true,result},transfer)}
  catch(err){self.postMessage({id,ok:false,error:String(err&&err.message||err)})}};
