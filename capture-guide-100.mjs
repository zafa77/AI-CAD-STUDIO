// Guided photogrammetry capture: decides, frame by frame, what the user should do and when a photo is taken.
// Inputs come from the phone (compass heading, camera tilt) and from the live image (sharpness, motion, change since the last photo).
export const PLAN=[{name:'Low round',lookDown:35,step:15,shots:24},{name:'High round',lookDown:60,step:30,shots:12,optional:true}];
// RC21/RC22 turntable: phone held in one hand (or on a stand), the object turned in place by hand about 15° between photos.
export const TURN_PLAN=[{name:'Turning',lookDown:null,step:15,shots:24}];
const wrap=a=>((a%360)+360)%360,ad=(a,b)=>{const d=wrap(a-b);return d>180?d-360:d};

// Variance of the Laplacian: high for a sharp image, low for a blurred one.
export function lapVar(g,w,h){let s=0,s2=0,n=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];s+=l;s2+=l*l;n++}return n?s2/n-(s/n)**2:0}
export function meanDiff(a,b){if(!a||!b||a.length!==b.length)return Infinity;let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/a.length}

// RC24 hand-held turntable shutter. a = current frame, b = frame of the last photo (gray, w x h, small preview).
// The phone shakes in the hand: first find the shift (±maxShift px) that best lines up the frame border (background),
// then count pixels that really changed (more than thr, with ±1 px tolerance) in the centre, where the object is, and in
// the border. centre = % changed in the middle (the object was turned), border = % changed outside it (a hand, or the
// phone pointed elsewhere).
export function alignedChange(a,b,w,h,{maxShift=8,thr=25,inner=.2}={}){const x0=Math.round(inner*w),x1=w-x0,y0=Math.round(inner*h),y1=h-y0,isB=(x,y)=>x<x0||x>=x1||y<y0||y>=y1,M=maxShift+1;
 // the border (background) and the centre (object, nearer: it shifts more with the hand) each get their own best shift
 const shift=want=>{let best=Infinity,sx=0,sy=0;for(let dy=-maxShift;dy<=maxShift;dy++)for(let dx=-maxShift;dx<=maxShift;dx++){let s=0,n=0;for(let y=M;y<h-M;y+=2)for(let x=M;x<w-M;x+=2){if(isB(x,y)!==want)continue;s+=Math.abs(a[y*w+x]-b[(y+dy)*w+x+dx]);n++}const m=s/Math.max(1,n);if(m<best){best=m;sx=dx;sy=dy}}return [sx,sy]};
 // only textured pixels count (plain desk or paper never changes and would dilute the measure)
 const tex=i=>Math.abs(a[i+1]-a[i])+Math.abs(a[i+w]-a[i])>12;
 const count=(want,[sx,sy])=>{let c=0,n=0;for(let y=M;y<h-M;y++)for(let x=M;x<w-M;x++){if(isB(x,y)!==want||(!want&&!tex(y*w+x)))continue;const v=a[y*w+x];let d=1e9;for(let ey=-1;ey<=1&&d>thr;ey++)for(let ex=-1;ex<=1;ex++){const q=Math.abs(v-b[(y+sy+ey)*w+x+sx+ex]);if(q<d)d=q}c+=d>thr?1:0;n++}return 100*c/Math.max(1,n)};
 const sb=shift(true),sc=shift(false);return {centre:count(false,sc),border:count(true,sb),dx:sb[0],dy:sb[1]}}

// heading: degrees (compass, any reference) or null without a sensor; lookDown: degrees the camera points below the horizon or null.
// sharp: lapVar of the frame; motion: meanDiff to the previous frame; change: meanDiff to the frame of the last photo; now: ms.
export function createGuide({plan,tol=12,minChange=10,stillMax=6,gapMs=600,turntable=false,bgMax=40}={}){plan=plan||(turntable?TURN_PLAN:PLAN);
 let ring=0,h0=null,dir=0,lastAt=-1e9,sharpRef=0,total=0;const cov=plan.map(r=>new Array(Math.round(360/r.step)).fill(false)),cnt=plan.map(()=>0);
 const state=(extra)=>({ring,ringName:plan[ring]?.name,count:total,ringCount:cnt[Math.min(ring,plan.length-1)],ringShots:plan[Math.min(ring,plan.length-1)].shots,covered:cov[Math.min(ring,plan.length-1)],done:ring>=plan.length,minDone:ring>=1,...extra});
 const advance=()=>{const r=plan[ring],full=h0===null?cnt[ring]>=r.shots:cov[ring].every(Boolean);if(full){ring++}};
 return {plan,state:()=>state({}),
  update({heading=null,lookDown=null,sharp=0,motion=0,change=Infinity,now=0,bgShift=0,need=minChange}){if(turntable){heading=null;lookDown=null}
   if(ring>=plan.length)return state({msg:'All rounds done. Tap “Use photos”.',arrow:null,ready:false});
   const r=plan[ring];sharpRef=Math.max(sharp,sharpRef*.97);
   if(lookDown!==null&&Math.abs(lookDown-r.lookDown)>tol)return state({msg:lookDown<r.lookDown?'Raise the phone and tilt it down to look at the object from about '+r.lookDown+'° above':'Lower the phone and tilt it up, about '+r.lookDown+'° above the table',arrow:lookDown<r.lookDown?'up':'down',ready:false});
   if(turntable&&total>0&&bgShift>bgMax)return state({msg:'Take your hand out of the picture and keep the object inside the dashed circle (phone pointed at it, about where you started).',arrow:null,ready:false});
   if(motion>stillMax)return state({msg:turntable?'Let go of the object and take your hand out of the picture…':'Hold still…',arrow:null,ready:false});
   if(sharp<Math.max(4,.55*sharpRef))return state({msg:'Image blurry: hold steady, keep the object in focus',arrow:null,ready:false});
   if(now-lastAt<gapMs)return state({msg:'Photo taken',arrow:null,ready:false});
   let slot=-1;
   if(heading!==null){const ref=h0??heading,off=ad(heading,ref),n=cov[ring].length;slot=wrap(Math.round(off/r.step))%n;const centre=Math.round(off/r.step)*r.step;
    if(cov[ring][slot]){const side=dir>0?'right':dir<0?'left':null;return state({msg:cov[ring][slot]?(side?'Walk slowly to your '+side+' around the object':'Walk slowly around the object, keep it in the circle'):'A little further…',arrow:side,ready:false})}}
   if(heading!==null&&!turntable&&total>0&&change<need)return state({msg:'Step a little further around the object',arrow:null,ready:false});
   if(heading===null&&total>0&&change<need)return state({msg:turntable?'Turn the object about 15° in place, then let go':'Step about 15° further around the object',arrow:null,ready:false});
   // take the photo
   if(heading!==null){if(h0===null)h0=heading;else if(!dir&&cnt[ring]>=1){const d=ad(heading,h0);if(Math.abs(d)>=r.step/2)dir=Math.sign(d)}cov[ring][slot]=true}
   if(heading===null)cov[ring][cnt[ring]%cov[ring].length]=true;cnt[ring]++;total++;lastAt=now;const was=ring;advance();
   return state({msg:ring>was?(ring<plan.length?r.name+' done. Now the '+plan[ring].name.toLowerCase()+': look down from about '+plan[ring].lookDown+'° (optional, helps the top)':'All rounds done. Tap “Use photos”.'):'Photo '+total,arrow:null,ready:true})}}}
// RC26 walk-around auto shutter (like commercial scanning apps): no angles to hit. While the user walks slowly around the
// object a photo is taken whenever the view is sharp and has changed enough since the last photo, at most one per gapMs.
// The ring shows coverage from the compass when there is one (24 slots of 15°), otherwise from the photo count.
export function createAutoShutter({minChange=6,gapMs=450,maxShots=150,stillMax=14,slots=24,target=72}={}){let n=0,last=-1e9,sharpRef=0,h0=null;const cov=new Array(slots).fill(0);
 const covered=()=>cov.map(c=>c>0),full=()=>cov.every(c=>c>0);
 return {update({sharp=0,motion=0,change=Infinity,heading=null,now=0}){sharpRef=sharpRef?Math.max(sharp,.97*sharpRef):sharp;
   const st=(msg,ready=false)=>({ready,msg,count:n+(ready?1:0),covered:covered(),done:n>=maxShots,full:full()});
   if(n>=maxShots)return st('Enough photos — tap “Use photos”');
   if(motion>stillMax)return st('Slower — keep walking slowly');
   if(sharp<.45*sharpRef)return st('Hold the phone steadier');
   if(now-last<gapMs)return st('Walk slowly around the object');
   if(change<minChange)return st(n?'Keep walking around the object':'Point at the object, then walk slowly around it');
   n++;last=now;if(heading!==null){if(h0===null)h0=heading;cov[Math.floor((((heading-h0)%360+360)%360)/(360/slots))%slots]++}else cov[Math.min(slots-1,Math.floor((n-1)*slots/target))]++;
   return st(full()?'Full circle done — go round once more a bit higher, or tap “Use photos”':'Walk slowly around the object',true)},
  state:()=>({count:n,covered:covered(),full:full()})}}
