import {slotPoints} from './profile-primitives-0911.mjs';
import {validateProgram,step} from './drawing-program-100.mjs';
import {bounds2,inside,simpleLoop} from './drawing-geometry-100.mjs';
const number=(n,lo,hi)=>typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(x=>number(x,-.01,1.01));
const poly=p=>Array.isArray(p)&&p.length>=3&&p.length<=124&&p.every(point);

// Strict containment in the compiled XY plane, including concave notches.
// Checking vertices alone misses a cutter edge that exits and re-enters the plate.
const EPS=1e-7;
function segmentDistance(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
 const t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;
 return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function side(a,b,p){
 const dx=b[0]-a[0],dy=b[1]-a[1],v=dx*(p[1]-a[1])-dy*(p[0]-a[0]);
 return Math.abs(v)<=EPS*Math.hypot(dx,dy)?0:Math.sign(v);
}
function segmentsTouch(a,b,c,d){
 if(segmentDistance(a,c,d)<=EPS||segmentDistance(b,c,d)<=EPS||
    segmentDistance(c,a,b)<=EPS||segmentDistance(d,a,b)<=EPS)return true;
 return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
}
export function openingContained(outer,outline,circle=null){
 const edges=outer.map((a,i)=>[a,outer[(i+1)%outer.length]]);
 if(circle){
  const {center,radius}=circle;
  return inside(outer,center)&&edges.every(([a,b])=>segmentDistance(center,a,b)>radius+EPS);
 }
 if(!outline.every(p=>inside(outer,p)))return false;
 return outline.every((a,i)=>edges.every(([c,d])=>!segmentsTouch(a,outline[(i+1)%outline.length],c,d)));
}

export function createDrawing(trace,width=100,thickness=5){
 const b=trace.box,h=width*b.h/b.w,norm=([x,y])=>[(x-b.x)/b.w,1-(y-b.y)/b.h];
 return {version:1,width,height:h,thickness,outer:trace.outer.map(norm),holes:[...trace.holes,...(trace.interior||[]).slice(0,Math.max(0,24-trace.holes.length)).map(q=>({...q,nested:true}))].map(q=>{const p=q.points.map(norm),bb=bounds2(p);return {enabled:!q.nested,mode:q.nested?'reference':'through',nested:!!q.nested,depth:thickness/2,kind:q.circle?'circle':q.slot?'slot':'profile',center:q.circle?norm([q.circle.cx,q.circle.cy]):q.slot?norm(q.slot.center):[bb.x+bb.w/2,bb.y+bb.h/2],width:q.circle?2*q.circle.r*width/b.w:q.slot?q.slot.length*width/b.w:bb.w*width,height:q.circle?2*q.circle.r*width/b.w:q.slot?q.slot.width*width/b.w:bb.h*h,angle:q.slot?-q.slot.angle*180/Math.PI:0,points:p}}),scaleVerified:false,curved:true,toleranceRatio:Math.max(.95,Math.min(1.5,Math.max(trace.width,trace.height)/750))/b.w};
}
export function compileDrawing(d){if(!d||d.version!==1||!number(d.width,.1,1000)||!number(d.height,.1,1000)||!number(d.thickness,.1,998)||!poly(d.outer)||!Array.isArray(d.holes)||d.holes.length>24)throw Error('Invalid drawing profile or dimensions');
 const clean={version:1,width:d.width,height:d.height,thickness:d.thickness,outer:d.outer.map(p=>[...p]),holes:[],scaleVerified:d.scaleVerified===true,curved:d.curved===true,toleranceRatio:number(d.toleranceRatio,.00001,.15)?d.toleranceRatio:.01};
 const xy=([x,y])=>[(x-.5)*d.width,(y-.5)*d.height],outer=clean.outer.map(xy);if(!simpleLoop(outer))throw Error('Outer profile is self-intersecting or touches itself. Select another contour variant.');const steps=[step('s1','extrude',[d.thickness],[],outer)];
 let result='s1';const append=(op,a=[],r=[],p=[])=>{const id='s'+(steps.length+1);steps.push(step(id,op,a,r,p));return id};
 for(const h of d.holes){if(!h||typeof h.enabled!=='boolean'||!['circle','slot','profile'].includes(h.kind)||!point(h.center)||!number(h.width,.05,1000)||!number(h.height,.05,1000)||!poly(h.points))throw Error('Invalid opening');
 const mode=h.mode??(h.enabled?'through':'reference');if(!['reference','through','pocket'].includes(mode))throw Error('Invalid feature operation');const depth=h.depth??d.thickness/2;if(h.enabled&&mode==='pocket'&&(!number(depth,.01,d.thickness)||depth>=d.thickness))throw Error('Pocket depth must be positive and less than plate thickness');const hole={enabled:h.enabled&&mode!=='reference',mode,nested:h.nested===true,depth:Number.isFinite(depth)?depth:d.thickness/2,kind:h.kind,center:[...h.center],width:h.width,height:h.kind==='circle'?h.width:h.height,angle:h.kind==='slot'&&number(h.angle,-360,360)?h.angle:0,points:h.points.map(p=>[...p])};if(hole.kind==='slot'&&hole.width<=hole.height)throw Error('Slot length must exceed its width.');clean.holes.push(hole);if(!hole.enabled)continue;
 const center=xy(hole.center),bb=bounds2(hole.points);if(bb.w<=0||bb.h<=0)throw Error('Zero-size opening');
 const outline=hole.kind==='circle'?Array.from({length:24},(_,i)=>[center[0]+hole.width/2*Math.cos(i*Math.PI/12),center[1]+hole.width/2*Math.sin(i*Math.PI/12)]):hole.kind==='slot'?slotPoints(center,hole.width,hole.height,hole.angle*Math.PI/180):hole.points.map(([x,y])=>[center[0]+(x-bb.x-bb.w/2)*hole.width/bb.w,center[1]+(y-bb.y-bb.h/2)*hole.height/bb.h]);
 if(!simpleLoop(outline))throw Error('Opening '+clean.holes.length+' has a self-intersecting profile. Review this opening or select another contour variant.');
 if(!openingContained(outer,outline,hole.kind==='circle'?{center,radius:hole.width/2}:null))throw Error('Opening '+clean.holes.length+' crosses or touches the outer contour. Check size or position.');
 const cutHeight=hole.mode==='pocket'?hole.depth+1:d.thickness+2,z=hole.mode==='pocket'?d.thickness-hole.depth:-1;const tool=hole.kind==='circle'?append('cylinder',[hole.width,cutHeight]):append('extrude',[cutHeight],[],outline);
 const moved=append('translate',hole.kind==='circle'?[...center,z]:[0,0,z],[tool]);result=append('cut',[],[result,moved]);
 }
 return {...validateProgram({type:'program',params:{},steps,result}),drawing:clean};
}
export function calibrationWidth(trace,p,q,length,unit='mm'){const px=Math.hypot(p[0]-q[0],p[1]-q[1]),mm=length*(unit==='in'?25.4:1);if(px<5||!number(mm,.1,10000))throw Error('Select two distinct points and a positive reference length.');return trace.box.w*mm/px}
export {dimensionCandidates as parseDimensions} from './drawing-intake-100.mjs';
