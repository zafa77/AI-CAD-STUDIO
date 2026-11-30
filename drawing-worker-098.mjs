import {traceDrawing} from './drawing-geometry-098.mjs';
self.onmessage=({data})=>{try{const {gray,w,h,threshold,gap}=data;self.postMessage({ok:true,trace:traceDrawing(gray,w,h,threshold,gap)})}catch(e){self.postMessage({ok:false,error:String(e.message||e)})}};
