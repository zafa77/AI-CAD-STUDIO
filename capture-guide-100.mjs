// Guided photogrammetry capture: decides, frame by frame, what the user should do and when a photo is taken.
// Inputs come from the phone (compass heading, camera tilt) and from the live image (sharpness, motion, change since the last photo).
export const PLAN=[{name:'Low round',lookDown:35,step:15,shots:24},{name:'High round',lookDown:60,step:30,shots:12,optional:true}];
// RC21/RC22 turntable: phone held in one hand (or on a stand), the object turned in place by hand about 15° between photos.
export const TURN_PLAN=[{name:'Turning',lookDown:null,step:15,shots:24}];
const wrap=a=>((a%360)+360)%360,ad=(a,b)=>{const d=wrap(a-b);return d>180?d-360:d};

// Variance of the Laplacian: high for a sharp image, low for a blurred one.
export function lapVar(g,w,h){let s=0,s2=0,n=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];s+=l;s2+=l*l;n++}return n?s2/n-(s/n)**2:0}
export function meanDiff(a,b){if(!a||!b||a.length!==b.length)return Infinity;let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/a.length}

// heading: degrees (compass, any reference) or null without a sensor; lookDown: degrees the camera points below the horizon or null.
// sharp: lapVar of the frame; motion: meanDiff to the previous frame; change: meanDiff to the frame of the last photo; now: ms.
export function createGuide({plan,tol=8,minChange=10,stillMax=6,gapMs=600,turntable=false,bgMax=40}={}){plan=plan||(turntable?TURN_PLAN:PLAN);
 let ring=0,h0=null,dir=0,lastAt=-1e9,sharpRef=0,total=0;const cov=plan.map(r=>new Array(Math.round(360/r.step)).fill(false)),cnt=plan.map(()=>0);
 const state=(extra)=>({ring,ringName:plan[ring]?.name,count:total,ringCount:cnt[Math.min(ring,plan.length-1)],ringShots:plan[Math.min(ring,plan.length-1)].shots,covered:cov[Math.min(ring,plan.length-1)],done:ring>=plan.length,minDone:ring>=1,...extra});
 const advance=()=>{const r=plan[ring],full=h0===null?cnt[ring]>=r.shots:cov[ring].every(Boolean);if(full){ring++}};
 return {plan,state:()=>state({}),
  update({heading=null,lookDown=null,sharp=0,motion=0,change=Infinity,now=0,bgShift=0}){if(turntable){heading=null;lookDown=null}
   if(ring>=plan.length)return state({msg:'All rounds done. Tap “Use photos”.',arrow:null,ready:false});
   const r=plan[ring];sharpRef=Math.max(sharp,sharpRef*.97);
   if(lookDown!==null&&Math.abs(lookDown-r.lookDown)>tol)return state({msg:lookDown<r.lookDown?'Raise the phone and tilt it down to look at the object from about '+r.lookDown+'° above':'Lower the phone and tilt it up, about '+r.lookDown+'° above the table',arrow:lookDown<r.lookDown?'up':'down',ready:false});
   if(turntable&&total>0&&bgShift>bgMax)return state({msg:'The phone moved too much: point it at the object again, from about where you started. Only the object should turn.',arrow:null,ready:false});
   if(motion>stillMax)return state({msg:turntable?'Let go of the object and take your hand out of the picture…':'Hold still…',arrow:null,ready:false});
   if(sharp<Math.max(4,.55*sharpRef))return state({msg:'Image blurry: hold steady, keep the object in focus',arrow:null,ready:false});
   if(now-lastAt<gapMs)return state({msg:'Photo taken',arrow:null,ready:false});
   let slot=-1;
   if(heading!==null){const ref=h0??heading,off=ad(heading,ref),n=cov[ring].length;slot=wrap(Math.round(off/r.step))%n;const centre=Math.round(off/r.step)*r.step;
    if(cov[ring][slot]||Math.abs(off-centre)>r.step/3){const side=dir>0?'right':dir<0?'left':null;return state({msg:cov[ring][slot]?(side?'Walk slowly to your '+side+' around the object':'Walk slowly around the object, keep it in the circle'):'A little further…',arrow:side,ready:false})}}
   else if(total>0&&change<minChange)return state({msg:turntable?'Turn the object about 15° in place, then let go':'Step about 15° further around the object',arrow:null,ready:false});
   // take the photo
   if(heading!==null){if(h0===null)h0=heading;else if(!dir&&cnt[ring]>=1){const d=ad(heading,h0);if(Math.abs(d)>=r.step/2)dir=Math.sign(d)}cov[ring][slot]=true}
   if(heading===null)cov[ring][cnt[ring]%cov[ring].length]=true;cnt[ring]++;total++;lastAt=now;const was=ring;advance();
   return state({msg:ring>was?(ring<plan.length?r.name+' done. Now the '+plan[ring].name.toLowerCase()+': look down from about '+plan[ring].lookDown+'° (optional, helps the top)':'All rounds done. Tap “Use photos”.'):'Photo '+total,arrow:null,ready:true})}}}
