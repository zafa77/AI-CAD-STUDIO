import {semanticScan} from './semantic-scanner-100.mjs';
import {createDrawing,compileDrawing} from './drawing-model-100.mjs';
import {normalizePolarity} from './drawing-intake-100.mjs';
import {traceDrawing,refineDrawing,area,bounds2,inside,inspectInk,silhouetteTrace,sourceCheck,attachContourEvidence} from './drawing-geometry-100.mjs';
import {qualityStats,stretchContrast} from './drawing-input-0914.mjs';
function reduce(gray,w,h){const scale=Math.min(1,1000/Math.max(w,h)),W=Math.round(w*scale),H=Math.round(h*scale);if(W===w&&H===h)return {gray,w,h};const out=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let total=0,n=0;for(let j=Math.floor(y*h/H);j<Math.ceil((y+1)*h/H);j++)for(let i=Math.floor(x*w/W);i<Math.ceil((x+1)*w/W);i++){total+=gray[j*w+i];n++}out[y*W+x]=Math.round(total/n)}return {gray:out,w:W,h:H}}
function scaleTrace(q,sx,sy){const point=([x,y])=>[x*sx,y*sy],hole=h=>({...h,points:h.points.map(point),circle:h.circle?{...h.circle,cx:h.circle.cx*sx,cy:h.circle.cy*sy,r:h.circle.r*(sx+sy)/2}:null,slot:h.slot?{...h.slot,center:point(h.slot.center),length:h.slot.length*(sx+sy)/2,width:h.slot.width*(sx+sy)/2}:null});const outer=q.outer.map(point);return {...q,width:Math.round(q.width*sx),height:Math.round(q.height*sy),outer,box:bounds2(outer),holes:q.holes.map(hole),interior:(q.interior||[]).map(hole),alternatives:[],precision:'coarse'} }
function overlap(a,b){const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),X=Math.min(a.x+a.w,b.x+b.w),Y=Math.min(a.y+a.h,b.y+b.h),i=Math.max(0,X-x)*Math.max(0,Y-y);return i/(a.w*a.h+b.w*b.h-i||1)}
export function progressiveTrace(gray,w,h,options={},progress=()=>{}){
 const start=performance.now(),polarity=normalizePolarity(gray,w,h),stats=qualityStats(polarity.gray,w,h),processed=options.enhance?stretchContrast(polarity.gray,stats):polarity.gray,coarse=reduce(processed,w,h);
 progress('Searching contrast on '+coarse.w+' × '+coarse.h+' px…');
 const threshold=options.auto===false?(options.threshold??120):Math.max(120,Math.min(235,Math.round((stats.dark+stats.background)/2)));let q=silhouetteTrace(coarse.gray,coarse.w,coarse.h,threshold);
 if(!q)q=traceDrawing(coarse.gray,coarse.w,coarse.h,options.threshold??120,options.gap??2,options.auto!==false,options.semantic!==false);
 if(options.auto!==false&&options.semantic!==false&&q.strategy!=='filled-silhouette'&&w===coarse.w&&h===coarse.h){progress('Separating visible outlines from thin annotations…');q=semanticScan(q,coarse.gray,coarse.w,coarse.h,q.threshold,options.gap??2);}
 const check=sourceCheck(q,inspectInk(coarse.gray,coarse.w,coarse.h,q.threshold));if(check.status==='rejected')throw Error(check.reason);
 q.sourceCheck=check;q.inverted=polarity.inverted;if(polarity.inverted)q.warnings.push('Dark background normalized automatically.');
 const inkByThreshold=new Map();q.alternatives=(q.alternatives||[]).filter(a=>{if(!inkByThreshold.has(a.threshold)){const ink=inspectInk(coarse.gray,coarse.w,coarse.h,a.threshold);inkByThreshold.set(a.threshold,{main:ink.main})}return sourceCheck(a,inkByThreshold.get(a.threshold)).status!=='rejected'});
 if(w===coarse.w&&h===coarse.h){attachContourEvidence(q,processed,w,h);for(const a of q.alternatives||[])attachContourEvidence(a,processed,w,h);return {...preflightCandidates(q),precision:'native',qualityStats:stats,processedWidth:w,processedHeight:h,elapsedMs:Math.round(performance.now()-start)};}
 const sx=w/coarse.w,sy=h/coarse.h,base=scaleTrace(q,sx,sy),candidates=[q,...(q.alternatives||[])],alternatives=(q.alternatives||[]).map(a=>scaleTrace({...a,width:coarse.w,height:coarse.h},sx,sy)).slice(0,4);
 let refined=null,reason='';progress('Refining the original '+w+' × '+h+' px…');
 // One full-resolution pass; search at reduced resolution avoids dozens of huge allocations.
 try{const r=q.strategy==='filled-silhouette'?silhouetteTrace(processed,w,h,q.threshold):refineDrawing(processed,w,h,{threshold:q.threshold,gap:Math.min(8,Math.round(q.gap*Math.max(sx,sy))),repair:q.repair,strategy:q.strategy});if(!r)throw Error('No native silhouette');r.sourceCheck=sourceCheck(r,inspectInk(processed,w,h,r.threshold));if(r.sourceCheck.status==='rejected')throw Error(r.sourceCheck.reason);r.inverted=polarity.inverted;
 const areaRatio=area(r.outer)/area(base.outer),similar=overlap(r.box,base.box)>.87&&areaRatio>.85&&areaRatio<1.15;
 const preserved=base.holes.every(h=>r.holes.some(k=>overlap(bounds2(h.points),bounds2(k.points))>.45));
 if(similar&&preserved){refined={...r,precision:'native'};}else{reason='Full-resolution trace changed the silhouette or lost openings; coarse result retained for review.';alternatives.unshift({...r,precision:'native'})}
 }catch(e){reason='Full-resolution refinement failed: '+e.message+'; coarse result retained.'}
 const best=refined||base;best.alternatives=[...(refined?[base]:[]),...alternatives].slice(0,6);best.warnings=[...best.warnings,...(polarity.inverted&&!best.warnings.some(w=>w.includes('Dark background'))?['Dark background normalized automatically.']:[]),...(reason?[reason]:[])];attachContourEvidence(best,processed,w,h);for(const a of best.alternatives||[])attachContourEvidence(a,processed,w,h);return {...preflightCandidates(best),qualityStats:stats,processedWidth:refined?w:coarse.w,processedHeight:refined?h:coarse.h,elapsedMs:Math.round(performance.now()-start)};
}

export function preflightCandidates(q){
 const variants=[q,...(q.alternatives||[])],passed=[],rejected=[];
 for(const a of variants){const {alternatives,...rest}=a;const candidate={...rest,width:a.width??q.width,height:a.height??q.height};try{compileDrawing(createDrawing(candidate));passed.push(candidate)}catch(e){rejected.push(String(e.message||e))}}
 if(!passed.length)throw Error('No buildable contour variant. '+(rejected[0]||'Review the drawing.')+' Try a lower threshold or crop the original drawing.');
 const best=passed[0];return {...best,alternatives:passed.slice(1,7),warnings:[...(best.warnings||[]),...(rejected.length?[rejected.length+' non-buildable contour variant(s) rejected before 3D generation.']:[])]};
}
