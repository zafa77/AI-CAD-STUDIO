// Runs the photogrammetry pipeline off the main thread so the page stays responsive.
import {photogrammetry} from './photogrammetry-100.mjs';
self.onmessage=e=>{const {images,f0,length,budget,turntable}=e.data;try{const r=photogrammetry(images,{f0,length,budget,turntable,progress:m=>self.postMessage({type:'progress',message:m})});
 self.postMessage({type:'done',positions:r.positions,report:r.report},[r.positions.buffer])}catch(err){self.postMessage({type:'error',message:err.message||String(err)})}};
