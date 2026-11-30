import {traceDrawing} from './drawing-geometry-0910.mjs';
self.onmessage=({data})=>{try{const {gray,w,h,threshold,gap,auto}=data;self.postMessage({ok:true,trace:traceDrawing(gray,w,h,threshold,gap,auto)})}catch(e){self.postMessage({ok:false,error:String(e.message||e)})}};
