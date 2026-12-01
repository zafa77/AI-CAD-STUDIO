import {progressiveTrace} from './drawing-progressive-0914.mjs';
self.onmessage=({data})=>{try{const {gray,w,h,...options}=data;const trace=progressiveTrace(gray,w,h,options,status=>self.postMessage({progress:status}));self.postMessage({ok:true,trace})}catch(e){self.postMessage({ok:false,error:String(e.message||e)})}};
