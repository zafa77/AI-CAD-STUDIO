import {traceDrawing} from './drawing-geometry-0912.mjs';
self.onmessage=({data})=>{try{const {gray,w,h,threshold,gap,auto,semantic}=data;self.postMessage({ok:true,trace:traceDrawing(gray,w,h,threshold,gap,auto,semantic)})}catch(e){self.postMessage({ok:false,error:String(e.message||e)})}};
