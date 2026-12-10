// Quick scan UI: one top photo + one side photo, no mat; the solid is loaded into the Scan to print viewer for scaling and STL export.
import {quickScan} from './quick-scan-100.mjs';
const $=id=>document.getElementById(id),MAX_SIDE=1600;
async function decode(file){const bmp=await createImageBitmap(file),k=Math.min(1,MAX_SIDE/Math.max(bmp.width,bmp.height)),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bmp,0,0,w,h);bmp.close?.();return {rgba:g.getImageData(0,0,w,h).data,w,h}}
export function setupQuickScan({message,loadPositions}){const ph={top:null,side:null};let running=false;
 const list=()=>{$('quickCount').textContent='Top: '+(ph.top?ph.top.name:'none')+' · Side: '+(ph.side?ph.side.name:'none');$('quickBuild').disabled=running||!ph.top||!ph.side};
 for(const [k,id] of [['top','quickTop'],['side','quickSide']])$(id).onchange=()=>{const f=$(id).files[0];if(f)ph[k]=f;$(id).value='';list()};
 $('quickBuild').onclick=async()=>{if(running)return;running=true;list();const t0=performance.now();try{const length=+$('quickLength').value||100;if(!(length>0&&length<=2000))throw new Error('Length must be between 1 and 2000 mm.');
  $('quickReport').textContent='Reading photos…';await new Promise(r=>setTimeout(r,0));const top=await decode(ph.top),side=await decode(ph.side);$('quickReport').textContent='Building the solid…';await new Promise(r=>setTimeout(r,0));
  const fv=$('quickFlip').value,r=quickScan({top,side},{length,round:+$('quickRound').value,flip:fv==='auto'?null:fv==='yes'}),R=r.report;loadPositions(r.positions,'quick-scan.stl');
  $('quickReport').textContent='Solid '+R.length+' × '+R.width+' × '+R.height+' mm (L × W × H, from the photo proportions) · side '+(R.flipped?'mirrored':'as shot')+' · voxel '+R.voxel+' mm · '+((performance.now()-t0)/1000).toFixed(1)+' s'+(R.warnings.length?' · '+R.warnings.join(' '):'');
  message('Approximate 3D solid built from 2 photos. Set the real size under REAL SIZE (or check the length you typed), then export STL.')}catch(e){$('quickReport').textContent='';message(e.message,true)}finally{running=false;list()}};
 list()}
