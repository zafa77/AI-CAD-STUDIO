import {semanticScan} from './semantic-scanner-100.mjs';
import {removeDimensions} from './annotation-filter-100.mjs';
import {createDrawing,compileDrawing} from './drawing-model-100.mjs';
import {normalizePolarity} from './drawing-intake-100.mjs';
import {traceDrawing,refineDrawing,area,bounds2,inside,inspectInk,silhouetteTrace,sourceCheck,attachContourEvidence} from './drawing-geometry-100.mjs';
import {qualityStats,stretchContrast} from './drawing-input-0914.mjs';
function reduce(gray,w,h){const scale=Math.min(1,1000/Math.max(w,h)),W=Math.round(w*scale),H=Math.round(h*scale);if(W===w&&H===h)return {gray,w,h};const out=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let total=0,n=0;for(let j=Math.floor(y*h/H);j<Math.ceil((y+1)*h/H);j++)for(let i=Math.floor(x*w/W);i<Math.ceil((x+1)*w/W);i++){total+=gray[j*w+i];n++}out[y*W+x]=Math.round(total/n)}return {gray:out,w:W,h:H}}
function scaleTrace(q,sx,sy){const point=([x,y])=>[x*sx,y*sy],hole=h=>({...h,points:h.points.map(point),circle:h.circle?{...h.circle,cx:h.circle.cx*sx,cy:h.circle.cy*sy,r:h.circle.r*(sx+sy)/2}:null,slot:h.slot?{...h.slot,center:point(h.slot.center),length:h.slot.length*(sx+sy)/2,width:h.slot.width*(sx+sy)/2}:null});const outer=q.outer.map(point);return {...q,width:Math.round(q.width*sx),height:Math.round(q.height*sy),outer,box:bounds2(outer),holes:q.holes.map(hole),interior:(q.interior||[]).map(hole),alternatives:[],precision:'coarse'} }
function overlap(a,b){const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),X=Math.min(a.x+a.w,b.x+b.w),Y=Math.min(a.y+a.h,b.y+b.h),i=Math.max(0,X-x)*Math.max(0,Y-y);return i/(a.w*a.h+b.w*b.h-i||1)}
// RC11: drawing-sheet frame and title block. A full technical sheet has a rectangular border that
// encloses everything, so region-union took the border as the part and the real part plus the title
// block as cut-outs. If the outer profile is an axis-aligned rectangle covering most of the image,
// the border and the rectangles attached to it (title block, revision table) are blanked and the
// drawing is traced again. The original is not modified; the warning names the step.
export function sheetFrame(q,w,h){const b=q.box;if(!b||q.outer.length>8||b.w*b.h<w*h*.6)return null;const mx=w*.12,my=h*.12;if(b.x>mx||b.y>my||w-b.x-b.w>mx||h-b.y-b.h>my)return null;const o=q.outer,a=area(o)/(b.w*b.h),rect=o.every((p,i)=>{const n=o[(i+1)%o.length];return Math.min(Math.abs(n[0]-p[0]),Math.abs(n[1]-p[1]))<=1.5});return a>=.97||(rect&&a>=.8)?{...b,outer:o,notched:a<.97}:null}
export function stripSheet(gray,w,h,frame,holes,scale=1){
 const g=Uint8Array.from(gray),m=Math.max(4,Math.round(Math.min(w,h)*.012)),F={x:frame.x*scale,y:frame.y*scale,w:frame.w*scale,h:frame.h*scale},blank=(x0,y0,x1,y1)=>{for(let y=Math.max(0,Math.floor(y0));y<=Math.min(h-1,Math.ceil(y1));y++)for(let x=Math.max(0,Math.floor(x0));x<=Math.min(w-1,Math.ceil(x1));x++)g[y*w+x]=255};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<F.x+m||y<F.y+m||x>F.x+F.w-m||y>F.y+F.h-m)g[y*w+x]=255;
 let tb=null;for(const k of holes){const B0=bounds2(k.points),B={x:B0.x*scale,y:B0.y*scale,w:B0.w*scale,h:B0.h*scale},near=3*m,touch=B.x-F.x<near||B.y-F.y<near||F.x+F.w-B.x-B.w<near||F.y+F.h-B.y-B.h<near;
  if(touch&&area(k.points)*scale*scale>=B.w*B.h*.88&&B.w*B.h<F.w*F.h*.25)tb=tb?{x0:Math.min(tb.x0,B.x),y0:Math.min(tb.y0,B.y),x1:Math.max(tb.x1,B.x+B.w),y1:Math.max(tb.y1,B.y+B.h)}:{x0:B.x,y0:B.y,x1:B.x+B.w,y1:B.y+B.h}}
 if(tb)blank(tb.x0-m,tb.y0-m,tb.x1+m,tb.y1+m);
 if(frame.notched){const P=frame.outer.map(p=>[p[0]*scale,p[1]*scale]),n=P.length;for(let y=Math.ceil(F.y);y<F.y+F.h;y++)for(let x=Math.ceil(F.x);x<F.x+F.w;x++){let inside=false,d=1e9;for(let i=0,j=n-1;i<n;j=i++){const [ax,ay]=P[j],[bx,by]=P[i];if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));d=Math.min(d,Math.hypot(x-ax-t*dx,y-ay-t*dy))}if(!inside||d<m)g[y*w+x]=255}}
 return {gray:g,titleBlock:!!tb||!!frame.notched};
}
// RC19: dimensions drawn in the same line weight. Filled arrowheads with straight shafts are recognised, the
// dimension (arrows, shafts, extension lines, label) is erased and the drawing traced again. The cleaned trace is
// used only if its outline lies within the raw one and every recognised opening inside it is kept; else it is an alternative.
export function progressiveTrace(gray,w,h,options={},progress=()=>{}){
 if(options.dimsChecked||options.auto===false||options.semantic===false)return traceCore(gray,w,h,options,progress);
 const pol=normalizePolarity(gray,w,h),st=qualityStats(pol.gray,w,h),thr=Math.max(120,Math.min(235,Math.round((st.dark+st.background)/2)));let d=null;try{d=removeDimensions(pol.gray,w,h,{threshold:thr})}catch{}
 if(!d||!d.dimensions)return traceCore(gray,w,h,{...options,dimsChecked:true},progress);
 progress('Removing '+d.dimensions+' dimension(s) drawn in the part line weight…');let clean=null,raw=null,err=null;try{clean=traceCore(d.gray,w,h,{...options,dimsChecked:true},progress)}catch(e){err=e}
 try{raw=traceCore(gray,w,h,{...options,dimsChecked:true},progress)}catch(e){if(!clean)throw e}
 const note=d.dimensions+' dimension(s) recognised by their arrowheads ('+d.arrows+' arrows, '+d.text+' label marks) and removed before tracing.';
 if(!raw)return {...clean,dimensionFilter:d.dimensions,warnings:[note,...clean.warnings]};if(!clean)return raw;
 const B=raw.box,C=clean.box,inBox=C.x>=B.x-3&&C.y>=B.y-3&&C.x+C.w<=B.x+B.w+3&&C.y+C.h<=B.y+B.h+3,an=q=>q.holes.filter(k=>k.circle||k.slot),centre=k=>k.circle?[k.circle.cx,k.circle.cy]:k.slot?k.slot.center:[0,0];
 // an opening may disappear only if the filter erased its ink (a label character such as "0"), never by retracing
 const erased=k=>{const P=k.points;let white=0;for(const [x,y] of P){const X=Math.round(x),Y=Math.round(y);if(X>=0&&Y>=0&&X<w&&Y<h&&d.gray[Y*w+X]>=thr&&pol.gray[Y*w+X]<thr)white++}return white>=.6*P.length};
 const kept=an(raw).every(k=>erased(k)||an(clean).some(m=>Math.hypot(centre(k)[0]-centre(m)[0],centre(k)[1]-centre(m)[1])<4));
 const {alternatives:ra,...rawRest}=raw,{alternatives:ca,...cleanRest}=clean;
 if(inBox&&kept&&area(clean.outer)<=area(raw.outer)*1.02)return {...clean,dimensionFilter:d.dimensions,warnings:[note+' Original trace kept as an alternative.',...clean.warnings],alternatives:[rawRest,...(ca||[])].slice(0,6)};
 return {...raw,warnings:[...raw.warnings,'Possible dimensions found; the trace without them changed the part, so it is offered only as an alternative.'],alternatives:[cleanRest,...(ra||[])].slice(0,6)}}
function traceCore(gray,w,h,options={},progress=()=>{}){
 const start=performance.now(),polarity=normalizePolarity(gray,w,h),stats=qualityStats(polarity.gray,w,h),processed=options.enhance?stretchContrast(polarity.gray,stats):polarity.gray,coarse=reduce(processed,w,h);
 progress('Searching contrast on '+coarse.w+' × '+coarse.h+' px…');
 const threshold=options.auto===false?(options.threshold??120):Math.max(120,Math.min(235,Math.round((stats.dark+stats.background)/2)));let q=silhouetteTrace(coarse.gray,coarse.w,coarse.h,threshold);
 if(!q)q=traceDrawing(coarse.gray,coarse.w,coarse.h,options.threshold??120,options.gap??2,options.auto!==false,options.semantic!==false);
 const frame=!options.sheetRemoved&&sheetFrame(q,coarse.w,coarse.h);
 if(frame){progress('Removing drawing-sheet frame and title block…');try{const st=stripSheet(polarity.gray,w,h,frame,q.holes,w/coarse.w),r=traceCore(st.gray,w,h,{...options,sheetRemoved:true},progress);r.warnings=['Drawing-sheet frame'+(st.titleBlock?' and title block':'')+' removed before tracing; the part was traced inside the frame.',...(r.warnings||[])];return r}catch(e){q.warnings=[...(q.warnings||[]),'Outer profile looks like a drawing-sheet frame; tracing inside it failed ('+e.message+'). Crop the drawing to the part.']}}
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
