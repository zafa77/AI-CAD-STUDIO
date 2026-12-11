// Photogrammetry UI: phone photos (camera or gallery) -> worker -> mesh in the Scan to print viewer.
import {exifFocal35} from './photogrammetry-100.mjs';
import {setupGuidedCapture} from './capture-guide-ui-100.mjs';
const $=id=>document.getElementById(id),MAX_SIDE=900,MAX_USE=40,FLAG='aicad-pg-building';
async function decodeGray(file){const bmp=await createImageBitmap(file),k=Math.min(1,MAX_SIDE/Math.max(bmp.width,bmp.height)),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,w,h);bmp.close?.();
 const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);for(let i=0;i<w*h;i++)g[i]=d[4*i]*.299+d[4*i+1]*.587+d[4*i+2]*.114;return {g,w,h}}
export function setupPhotogrammetry({message,loadPositions}){
 // RC27: if the browser killed the page while a model was being built (out of memory), say so after the reload
 let crashed=null;try{crashed=sessionStorage.getItem(FLAG);sessionStorage.removeItem(FLAG)}catch{}
 if(crashed)setTimeout(()=>{document.getElementById('scanMode')?.click();message('The browser closed the page while building the 3D model from '+crashed+' photos (the phone ran out of memory), so the photos were lost. Scan again; the app now builds from at most '+MAX_USE+' evenly spaced photos.',true)},300);// RC22: the Scan 3D tab shows only the turn-the-object scan; ?allscans shows the other methods (kept for audits)
 const allScans=new URLSearchParams(location.search).has('allscans');if(allScans&&$('scanAll'))$('scanAll').hidden=false;
 // RC23: the simple tab always turns the object; a mode remembered by the browser (Safari restores form values) must not switch it back
 if($('pgMode'))$('pgMode').value='walk';// RC26: a visible choice, back to "turn" on every load (Safari restores old form values)
 const isTurn=()=>$('pgMode').value==='turn';let photos=[],worker=null;
 const busy=()=>!!worker,list=()=>{$('pgCount').textContent=photos.length?photos.length+' photo(s) ready'+(isTurn()?(photos.length<20?' · aim for 20–40':''):(photos.length<60?' · aim for 60–120':'')):'No photos yet.';$('pgBuild').disabled=busy()||photos.length<8;$('pgClear').disabled=busy()||!photos.length;$('pgCancel').hidden=!busy()};
 // RC25: a new guided scan replaces the earlier photos (two scans mixed by file name gave garbage), and every photo is
 // copied into memory at once: iOS drops picked files after a while ("The object can not be found here").
 const add=async(files,replace=false)=>{const keep=[...files].filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));if(replace)photos=[];let lost=0;
  for(const f of keep){try{photos.push(new File([await f.arrayBuffer()],f.name,{type:f.type||'image/jpeg',lastModified:f.lastModified}))}catch{lost++}}
  photos.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})||a.lastModified-b.lastModified);list();if(lost)message(lost+' photo(s) could not be read by the browser and were left out.',true)};
 $('pgCamera').onchange=()=>{add([...$('pgCamera').files]);$('pgCamera').value=''};$('pgPick').onchange=()=>{add([...$('pgPick').files]);$('pgPick').value=''};
 $('pgClear').onclick=()=>{photos=[];$('pgReport').textContent='';list()};
 const stop=()=>{try{sessionStorage.removeItem(FLAG)}catch{}worker?.terminate();worker=null;list()};$('pgCancel').onclick=()=>{stop();$('pgReport').textContent='Cancelled.'};
 $('pgBuild').onclick=async()=>{if(busy())return;const length=$('pgLength').value?+$('pgLength').value:null;if(length!==null&&!(length>0&&length<=5000)){message('Real length must be between 1 and 5000 mm, or empty.',true);return}
  const t0=performance.now();try{sessionStorage.setItem(FLAG,String(photos.length))}catch{}worker=new Worker(new URL('./photogrammetry-worker-100.mjs',import.meta.url),{type:'module'});list();
  try{let f35=null;const jpg=photos.find(f=>/jpe?g$/i.test(f.type)||/\.jpe?g$/i.test(f.name));if(jpg)f35=exifFocal35(await jpg.slice(0,262144).arrayBuffer());
   // RC26: an automatic walk-around scan can hold up to 150 photos; MAX_USE evenly spaced ones keep phone memory and time in check
   // (80 photos needed over 1 GB and the phone browser reloaded the page)
   const use=photos.length>MAX_USE?Array.from({length:MAX_USE},(_,k)=>photos[Math.round(k*(photos.length-1)/(MAX_USE-1))]):photos;
   const images=[];let unread=0;for(const [i,f] of use.entries()){$('pgReport').textContent='Reading photo '+(i+1)+' / '+use.length+'…';try{images.push(await decodeGray(f))}catch{unread++}}
   if(unread&&images.length<8)throw new Error(unread+' photo(s) are no longer available in the browser. Tap “Clear photos” and scan again.');
   const w=worker;if(!w)return;w.onmessage=e=>{const d=e.data;if(d.type==='progress'){$('pgReport').textContent=d.message;return}stop();
    if(d.type==='error'){$('pgReport').textContent='';message(d.message,true);return}const R=d.report;loadPositions(d.positions,'photogrammetry.stl');
    $('pgReport').textContent='Placed '+R.registered+' / '+R.photos+' photos · '+R.points+' 3D points · reprojection '+R.rmsPx+' px · lens ≈ '+R.focal35+' mm'+(f35?' (EXIF '+f35+' mm)':'')+' · depth found on '+R.depthCoverage+' % of pixels · '+((performance.now()-t0)/1000).toFixed(0)+' s'+(R.warnings.length?' · '+R.warnings.join(' '):'');
    message(R.scaled?'3D model reconstructed from your photos and scaled to the length you entered. Check it, then export STL.':'3D model reconstructed from your photos. Photos carry no absolute scale: enter the real length and build again, then export STL.')};
   w.onerror=e=>{stop();message('Photogrammetry worker failed: '+(e.message||'unknown error'),true)};
   w.postMessage({images,f0:f35?f35/36:(isTurn()?.72:.8),length,budget:+$('pgDetail').value,turntable:isTurn()},images.map(im=>im.g.buffer))}catch(e){stop();message(e.message,true)}};
 setupGuidedCapture({addPhotos:add,message,turntable:isTurn});$('pgMode').addEventListener('change',list);list()}
