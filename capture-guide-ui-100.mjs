// Live camera overlay for guided photogrammetry capture: arrows, tilt and coverage ring, automatic shutter.
import {createGuide,lapVar,meanDiff,alignedChange} from './capture-guide-100.mjs';
// mean change of the outer frame border (background) since the first photo: the phone should not move in turntable mode
const borderDiff=(a,b)=>{let s=0,n=0;for(let y=0;y<120;y++)for(let x=0;x<160;x++){if(x>=16&&x<144&&y>=12&&y<108)continue;s+=Math.abs(a[y*160+x]-b[y*160+x]);n++}return s/n};
const ARROW={up:'↑',down:'↓',left:'←',right:'→'};
export function setupGuidedCapture({addPhotos,message,turntable=()=>false}){const btn=document.getElementById('pgGuide');if(!btn)return;
 btn.onclick=async()=>{
  // iOS asks for motion-sensor permission, and only inside the tap itself
  const tt=turntable();let sensor='none';if(!tt)try{if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission)sensor=(await DeviceOrientationEvent.requestPermission())==='granted'?'ok':'denied';else if(typeof DeviceOrientationEvent!=='undefined')sensor='ok'}catch{sensor='denied'}
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}},audio:false})}catch(e){message('Camera not available ('+(e.name||e.message)+'). Use “Take photo” or the gallery instead.',true);return}
  const ov=document.createElement('div');ov.id='pgOverlay';ov.style.cssText='position:fixed;inset:0;z-index:9999;background:#000;display:flex;flex-direction:column;color:#fff;font:15px system-ui,sans-serif';
  ov.innerHTML='<div style="position:relative;flex:1;overflow:hidden"><video playsinline muted autoplay style="width:100%;height:100%;object-fit:contain"></video><canvas style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas><div id="pgFlash" style="position:absolute;inset:0;background:#fff;opacity:0;transition:opacity .25s;pointer-events:none"></div></div><div style="padding:10px 14px;background:#111"><div id="pgGuideMsg" role="status" aria-live="polite" style="font-size:18px;font-weight:600;min-height:2.6em"></div><div id="pgGuideInfo" style="opacity:.75;font-size:13px;margin:4px 0 8px"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="pgShutter" type="button">Take photo now</button><button id="pgGuideDone" type="button" class="primary">Use photos</button><button id="pgGuideCancel" type="button" class="subtle">Cancel</button></div></div>';
  document.body.appendChild(ov);const video=ov.querySelector('video'),cv=ov.querySelector('canvas'),msg=ov.querySelector('#pgGuideMsg'),info=ov.querySelector('#pgGuideInfo');video.srcObject=stream;await video.play().catch(()=>{});
  const guide=createGuide(tt?{turntable:true,minChange:6.5,bgMax:2.5}:{}),shots=[];let noise=0,shotAt=0,heading=null,lookDown=null,prev=null,lastShot=null,first=null,busy=false,manual=false,timer=0;
  const onOri=e=>{const land=Math.abs(screen.orientation?.angle??window.orientation??0)===90;if(e.webkitCompassHeading!=null)heading=360-e.webkitCompassHeading;else if(e.alpha!=null)heading=e.alpha;if(e.beta!=null)lookDown=land?90-Math.abs(e.gamma??90):90-e.beta};
  const evName='ondeviceorientationabsolute' in window?'deviceorientationabsolute':'deviceorientation';if(sensor==='ok')addEventListener(evName,onOri);
  const small=document.createElement('canvas');small.width=160;small.height=120;const sx=small.getContext('2d',{willReadFrequently:true});
  const grab=()=>{sx.drawImage(video,0,0,160,120);const d=sx.getImageData(0,0,160,120).data,g=new Float32Array(160*120);for(let i=0;i<g.length;i++)g[i]=d[4*i]*.299+d[4*i+1]*.587+d[4*i+2]*.114;return g};
  const close=()=>{clearInterval(timer);removeEventListener(evName,onOri);stream.getTracks().forEach(t=>t.stop());ov.remove()};
  const snap=async()=>{if(busy)return;busy=true;const w=video.videoWidth,h=video.videoHeight,k=Math.min(1,1600/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(video,0,0,c.width,c.height);
   const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));if(blob)shots.push(new File([blob],'guided-'+String(shots.length+1).padStart(4,'0')+'.jpg',{type:'image/jpeg',lastModified:Date.now()}));
   const fl=ov.querySelector('#pgFlash');fl.style.opacity='.6';setTimeout(()=>fl.style.opacity='0',120);navigator.vibrate?.(40);busy=false};
  const draw=st=>{const W=cv.clientWidth,H=cv.clientHeight;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}const x=cv.getContext('2d');x.clearRect(0,0,W,H);const R=Math.min(W,H)*.32,cx=W/2,cy=H/2;
   x.lineWidth=2;x.strokeStyle='rgba(255,255,255,.7)';x.setLineDash([6,6]);x.beginPath();x.arc(cx,cy,R*.75,0,7);x.stroke();x.setLineDash([]);
   const n=st.covered.length;for(let i=0;i<n;i++){x.strokeStyle=st.covered[i]?'#b8f25c':'rgba(255,255,255,.25)';x.lineWidth=10;const a0=-Math.PI/2+i*2*Math.PI/n,a1=a0+2*Math.PI/n-.06;x.beginPath();x.arc(cx,cy,R*1.12,a0,a1);x.stroke()}
   if(st.arrow){x.fillStyle='#b8f25c';x.font='bold '+Math.round(R*.55)+'px system-ui';x.textAlign='center';x.textBaseline='middle';const off={up:[0,-R*1.5],down:[0,R*1.5],left:[-R*1.5,0],right:[R*1.5,0]}[st.arrow];x.fillText(ARROW[st.arrow],cx+off[0],cy+off[1])}};
  ov.querySelector('#pgShutter').onclick=()=>{manual=true};ov.querySelector('#pgGuideCancel').onclick=close;
  ov.querySelector('#pgGuideDone').onclick=()=>{close();if(shots.length){addPhotos(shots);message(shots.length+' guided photo(s) added. Tap “Reconstruct 3D (photogrammetry)”.')}};
  timer=setInterval(()=>{if(!video.videoWidth||busy)return;const g=grab(),motion=prev?meanDiff(g,prev):0,ac=tt&&lastShot?alignedChange(g,lastShot,160,120):null,change=lastShot?(ac?ac.centre:meanDiff(g,lastShot)):Infinity,bgShift=ac?ac.border:first?borderDiff(g,first):0;prev=g;
   const st=guide.update({heading,lookDown,sharp:lapVar(g,160,120),motion,change,now:performance.now(),bgShift,...(tt?{need:Math.max(6.5,1.6*noise+1)}:{})});
   // hand-held noise: what the centre measure reads while nothing is turned yet (the second after a photo, phone and hand still)
   if(ac&&performance.now()-shotAt<1000&&motion<4&&ac.border<2.5)noise=Math.max(noise*.98,ac.centre);
   if(st.ready||manual){manual=false;lastShot=g;shotAt=performance.now();if(!first)first=g;snap()}msg.textContent=(st.arrow?ARROW[st.arrow]+' ':'')+st.msg;
   info.textContent=(st.done?'':st.ringName+': '+st.ringCount+' / '+st.ringShots+' · ')+'total '+shots.length+' photo(s)'+(tt?' · turn the object ~15° each time, phone about where it was':heading===null?' · no compass on this device: step about 15° between photos':'')+(lookDown!==null?' · tilt '+Math.round(lookDown)+'°':'')+(shots.length>=20?' · enough for a model — the high round improves the top':'');draw(st)},150)}}
