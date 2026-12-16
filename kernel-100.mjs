import {fitEngineeringProfile} from './engineering-fit-100.mjs';
import {verifyCutVolume,featureBox,overlapBox} from './drawing-cut-audit-100.mjs';
import {fitProfile,capsulePath} from './profile-primitives-0912.mjs';
import {validate,gearPoints,ovoidProfile} from './spec-095.mjs';
import {validatePlaced,poses,axisAngle,partCount,transformPoint} from './placement-100.mjs';
import {RELEASE} from './version-100.mjs';
let R,OC,shape,mesh,revision=0,drawingCutChecks=[],kernelWarnings=[];
async function init(){
 if(R)return;
 const root='https://cdn.jsdelivr.net/npm/replicad-opencascadejs@1.2.1/';
 let last;
 for(const dir of ['dist/','src/']){
  try{const [r,oc]=await Promise.all([import('https://esm.sh/replicad@1.2.1?bundle'),import(root+dir+'replicad_single.js')]);
  const instance=await oc.default({locateFile:f=>root+dir+f});r.setOC(instance);OC=instance;R=r;return;}catch(e){last=e}
 }
 throw new Error('CAD kernel failed to initialize: '+String(last));
}
function cone(d,h,top=0){
 const pts=[[0,0],[d/2,0],[top/2,h]];if(top>0)pts.push([0,h]);
 let pen=R.draw(pts[0]);for(const pt of pts.slice(1))pen=pen.lineTo(pt);
 return pen.close().sketchOnPlane("XZ").revolve([0,0,1]);
}
function ovoid(p){
 const profile=ovoidProfile(p);let pen=R.draw(profile.start);
 for(const seg of profile.segments)pen=pen.cubicBezierCurveTo(seg.end,seg.c1,seg.c2);
 return pen.close().sketchOnPlane("XZ").revolve([0,0,1]);
}
function primitive(kind,p){
 if(kind==="egg"||kind==="ellipsoid")return ovoid(p);
 if(kind==="cube")return R.drawRectangle(p.side,p.side).sketchOnPlane().extrude(p.side);
 if(kind==="box")return R.drawRectangle(p.length,p.width).sketchOnPlane().extrude(p.height);
 if(kind==="cylinder")return R.drawCircle(p.diameter/2).sketchOnPlane().extrude(p.height);
 if(kind==="cone"||kind==="frustum")return cone(p.diameter,p.height,p.top||0);
 if(kind==="sphere")return R.makeSphere(p.diameter/2);
 throw Error("Unsupported primitive");
}
function features(ops){
 if(ops.some(o=>o.op==="body")){
  const pieces=[];
  try{
   for(const o of ops)pieces.push(primitive(o.shape,o.params).translate([o.x,o.y,o.z]));
   if(typeof R.compoundShapes!=="function")throw Error("CAD library does not support independent body compounds.");
   return R.compoundShapes(pieces);
  }finally{for(const p of pieces)p.delete?.()}
 }
 let solid;
 for(const o of ops){
  const piece=primitive(o.shape,o.params).translate([o.x,o.y,o.z]);
  if(o.op==="base"){solid=piece;continue}
  try{const next=o.op==="add"?solid.fuse(piece):o.op==="cut"?solid.cut(piece):solid.intersect(piece);solid.delete?.();solid=next;}finally{piece.delete?.()}
 }
 return solid;
}
function volumeOf(s){
 if(typeof R.measureVolume!=='function')return null;
 const v=R.measureVolume(s);if(typeof v!=='number'||!Number.isFinite(v)||v<=1e-8)throw Error('Solid volume is zero or invalid');return v;
}
function topology(s){
 let checker;let status='unavailable';
 try{if(OC?.BRepCheck_Analyzer_2){checker=new OC.BRepCheck_Analyzer_2(s.wrapped,true,false);const fn=checker.IsValid_2??checker.IsValid;if(typeof fn==='function'){const valid=fn.call(checker);if(typeof valid==='boolean')status=valid?'passed':'failed'}}}catch{}finally{checker?.delete?.()}
 if(status==='failed')throw Error('OpenCascade topology check failed');return status;
}
/** 60° helical thread ridge: root radius D/2 − 0.6134·p, crest at D/2. */
function threadSolid(D,p,len){const depth=.6134*p+.05,half=.45*p;return R.sketchHelix(p,len,D/2-depth).sweepSketch((plane,origin)=>R.draw([0,-half]).lineTo([depth,0]).lineTo([0,half]).close().sketchOnPlane(plane,origin),{frenet:true})}
function buildProgram(spec){
 const byId=new Map(spec.steps.map(x=>[x.id,x]));
 const table=new Map(),drawingFeatures=spec.drawing?.holes.filter(h=>h.enabled)||[],priorBoxes=[];let cutIndex=0;
 const release=s=>{try{s?.delete?.()}catch{}};
 const get=id=>table.get(id);
 const copy=id=>get(id).clone();
 const slotTools=new Map();if(spec.drawing?.curved){let id=2;const d=spec.drawing;for(const h of d.holes){if(!h.enabled)continue;if(h.kind==='slot')slotTools.set('s'+id,capsulePath([(h.center[0]-.5)*d.width,(h.center[1]-.5)*d.height],h.width,h.height,h.angle*Math.PI/180));id+=3}}
 const poly=(points,curved=false,exact=null)=>{if(curved){const path=exact||fitEngineeringProfile(points,spec.drawing.width*spec.drawing.toleranceRatio);let pen=R.draw(path.start);for(const s of path.segments){if(s.kind==='arc')pen=pen.threePointsArcTo(s.end,s.mid);else pen=pen.lineTo(s.end)}return pen.close()}let pen=R.draw(points[0]);for(const pt of points.slice(1))pen=pen.lineTo(pt);return pen.close()};
 let result;
 try{
  for(const s of spec.steps){const a=s.args,r=s.refs;let next;
   try{
    if(s.op==='box')next=primitive('box',{length:a[0],width:a[1],height:a[2]});
    else if(s.op==='cube')next=primitive('cube',{side:a[0]});
    else if(['cylinder','cone'].includes(s.op))next=primitive(s.op,{diameter:a[0],height:a[1]});
    else if(s.op==='frustum')next=primitive('frustum',{diameter:a[0],top:a[1],height:a[2]});
    else if(s.op==='sphere')next=primitive('sphere',{diameter:a[0]});
    else if(s.op==='spring')next=R.sketchHelix(a[2],a[3],a[0]/2).sweepSketch((plane,origin)=>R.sketchCircle(a[1]/2,{plane,origin}),{frenet:true});
    else if(s.op==='thread')next=threadSolid(a[0],a[1],a[2]);
    else if(s.op==='extrude')next=poly(s.points,spec.drawing?.curved===true,slotTools.get(s.id)).sketchOnPlane('XY').extrude(a[0]);
    else if(s.op==='twist'){const cfg={};if(a[1])cfg.twistAngle=a[1];else if(a[2]!==1)cfg.twistAngle=0.01; // RC39: a pure taper (no twist) gives a broken solid in OpenCascade for some profiles; a 0.01° twist builds it correctly
     if(a[2]!==1)cfg.extrusionProfile={profile:'linear',endFactor:a[2]};next=poly(s.points).sketchOnPlane('XY').extrude(a[0],cfg)}
    else if(s.op==='revolve')next=poly(s.points).sketchOnPlane('XZ').revolve([0,0,1]);
    else if(s.op==='loft'){const profiles=s.points.map(([d,z,x,y])=>R.drawCircle(d/2).sketchOnPlane('XY',z).translate([x,y,0]));next=profiles[0].loftWith(profiles.slice(1),{ruled:false})}
    else if(s.op==='translate')next=copy(r[0]).translate(a);
    else if(s.op==='scale')next=copy(r[0]).scale(a[0],[0,0,0]);
    else if(s.op==='rotate')next=copy(r[0]).rotate(a[0],a.slice(1,4),a.slice(4,7));
    else if(['add','cut','intersect'].includes(s.op)){
     const left=get(r[0]),right=get(r[1]),before=volumeOf(left);next=s.op==='add'?left.fuse(right):s.op==='cut'?left.cut(right):left.intersect(right);
     let after=volumeOf(next);const removed=v=>before!==null&&v!==null&&before-v>Math.max(1e-7,before*1e-8);
     if(before!==null&&after!==null&&s.op==='cut'&&!removed(after)){
      // RC36: the OpenCascade boolean sometimes ignores a helical thread tool at certain lengths. Retry the thread a fraction of a pitch shorter; if it still fails, keep the plain (tap-drill) hole and say so instead of failing the whole part.
      const chain=[];let src=byId.get(r[1]);while(src&&(src.op==='translate'||src.op==='rotate')&&src.refs.length===1){chain.unshift(src);src=byId.get(src.refs[0])}
      if(!src||src.op!=='thread')throw Error('Cut did not remove material; check tool position');
      let fixed=false;for(const k of [.37,.71,1.13]){const len=src.args[2]-k*src.args[1];if(len<src.args[1])break;let tool=threadSolid(src.args[0],src.args[1],len);for(const c of chain)tool=c.op==='translate'?tool.translate(c.args):tool.rotate(c.args[0],c.args.slice(1,4),c.args.slice(4,7));let trial;try{trial=left.cut(tool)}finally{release(tool)}const v=volumeOf(trial);if(removed(v)){release(next);next=trial;after=v;fixed=true;break}release(trial)}
      if(!fixed){release(next);next=left.clone();kernelWarnings.push((s.name||s.id)+': the CAD engine could not cut this internal thread, so the hole stays at its drill size.')}
     }
     if(s.op==='cut'&&spec.drawing){const h=drawingFeatures[cutIndex++],d=spec.drawing,b=featureBox(h,d),depth=h.mode==='pocket'?h.depth:d.thickness,toolHeight=h.mode==='pocket'?depth+1:d.thickness+2;drawingCutChecks.push(verifyCutVolume(before,after,volumeOf(right),toolHeight,depth,!priorBoxes.some(q=>overlapBox(q,b))));priorBoxes.push(b);}
    }
    else if(s.op==='fillet'||s.op==='chamfer')next=get(r[0])[s.op](a[0]);
    else if(s.op==='compound')next=R.compoundShapes(r.map(get));
    else if(s.op==='helixPattern'){const pieces=[];try{for(let i=0;i<a[0];i++){let piece=copy(r[0]);if(i)piece=piece.rotate(a[1]*i,[0,0,0],[0,0,1]).translate([0,0,a[2]*i]);pieces.push(piece)}next=R.compoundShapes(pieces)}finally{pieces.forEach(release)}}
    else if(s.op==='linearPattern'||s.op==='circularPattern'){const pieces=[];try{for(let i=0;i<a[0];i++){let piece=copy(r[0]);if(i)piece=s.op==='linearPattern'?piece.translate(a.slice(1).map(x=>x*i)):piece.rotate(a[1]*i/a[0],[0,0,0],[0,0,1]);pieces.push(piece)}next=R.compoundShapes(pieces)}finally{pieces.forEach(release)}}
    if(!next||typeof next.mesh!=='function')throw Error('No CAD solid returned');
    volumeOf(next);table.set(s.id,next);
   }catch(e){if(next&&!Array.from(table.values()).includes(next))release(next);throw Error(s.id+' '+s.op+': '+String(e?.message||e))}
  }
  result=get(spec.result);return result;
 }finally{for(const value of new Set(table.values()))if(value!==result)release(value)}
}
function make(spec){
 const clean=spec.drawing?validatePlaced(spec):validate(spec);const {type,params:p,ops}=clean;
 if(type==='program')return buildProgram(clean);
 if(type==='custom')return features(ops);
 if(['cone','frustum','sphere','egg','ellipsoid','cube'].includes(type))return primitive(type,p);
 const circle=(d,h)=>R.drawCircle(d/2).sketchOnPlane().extrude(h);
 const box=(l,w,h)=>R.drawRectangle(l,w).sketchOnPlane().extrude(h);
 const cut=(s,d,x=0,y=0)=>{if(!d)return s;const tool=circle(d,p.height+2).translate([x,y,-1]);const out=s.cut(tool);s.delete?.();tool.delete?.();return out};
 let s;
 if(type==='gear'){const points=gearPoints(p);let pen=R.draw(points[0]);for(const pt of points.slice(1))pen=pen.lineTo(pt);s=pen.close().sketchOnPlane().extrude(p.height);s=cut(s,p.bore)}
 if(type==='block'||type==='plate'){s=box(p.length,p.width,p.height);if(type==='plate'&&p.hole)for(const x of [-1,1])for(const y of [-1,1])s=cut(s,p.hole,x*(p.length/2-p.margin),y*(p.width/2-p.margin))}
 if(['cylinder','washer','flange'].includes(type)){s=circle(p.diameter,p.height);s=cut(s,p.bore);if(type==='flange')for(let i=0;i<p.holes;i++){const a=i*2*Math.PI/p.holes;s=cut(s,p.hole,p.pcd/2*Math.cos(a),p.pcd/2*Math.sin(a))}}
 if(!s)throw Error('CAD '+RELEASE+': unsupported shape '+type);return s;
}
function obj(m){const v=m.vertices,t=m.triangles;let out='# AI CAD Studio / units mm\n';for(let i=0;i<v.length;i+=3)out+='v '+v[i]+' '+v[i+1]+' '+v[i+2]+'\n';for(let i=0;i<t.length;i+=3)out+='f '+(t[i]+1)+' '+(t[i+1]+1)+' '+(t[i+2]+1)+'\n';return new Blob([out],{type:'text/plain'})}
function expectedBounds(spec){const p=spec.params;switch(spec.type){case 'cube':return [p.side,p.side,p.side];case 'block':case 'plate':return [p.length,p.width,p.height];case 'cylinder':case 'cone':case 'washer':case 'flange':case 'egg':case 'ellipsoid':return [p.diameter,p.diameter,p.height];case 'frustum':return [Math.max(p.diameter,p.top),Math.max(p.diameter,p.top),p.height];case 'sphere':return [p.diameter,p.diameter,p.diameter];default:return null}}
function bounds(m){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<m.vertices.length;i++){const j=i%3;min[j]=Math.min(min[j],m.vertices[i]);max[j]=Math.max(max[j],m.vertices[i])}return max.map((x,i)=>x-min[i])}
function placedModel(spec){
 const clean=validatePlaced(spec),ps=poses(clean),parts=[],solids=[];
 const release=s=>{try{s?.delete?.()}catch{}};
 const tess=s=>s.mesh({tolerance:0.05,angularTolerance:0.15});
 let final;
 try{
  for(let i=0;i<ps.length;i++){
   let solid;
   try{
    if(partCount(clean)>1){const o=clean.ops[i];solid=primitive(o.shape,o.params).translate([o.x,o.y,o.z]);}
    else solid=make(clean);
    const original=tess(solid),pose=ps[i],angle=axisAngle(pose.rotation),expected=partCount(clean)===1?expectedBounds(clean):null;
    if(expected&&expected.some((x,j)=>Math.abs(x-bounds(original)[j])>.15))throw Error('Original geometry dimensional check failed');
    const before=volumeOf(solid);
    if(angle.angle){const next=solid.rotate(angle.angle,[0,0,0],angle.axis);if(next!==solid)release(solid);solid=next}
    if(pose.offset.some(x=>x!==0)){const next=solid.translate(pose.offset);if(next!==solid)release(solid);solid=next}
    const after=volumeOf(solid);
    if(before!==null&&after!==null&&Math.abs(after-before)>Math.max(.0001,before*1e-7))throw Error('Rigid placement changed solid volume');
    const transformed=angle.angle||pose.offset.some(x=>x!==0)?tess(solid):original;
    // Compare transformed original tessellation with actual CAD tessellation bounds.
    const expectedWorld=[];for(let j=0;j<original.vertices.length;j+=3)expectedWorld.push(...transformPoint(original.vertices.slice(j,j+3),pose.rotation,pose.offset));
    const box=m=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let j=0;j<m.length;j++){let i=j%3;lo[i]=Math.min(lo[i],m[j]);hi[i]=Math.max(hi[i],m[j])}return [...lo,...hi]};
    if(box(transformed.vertices).some((x,j)=>Math.abs(x-box(expectedWorld)[j])>.15))throw Error('CAD and preview placement disagree');
    parts.push({vertices:original.vertices,triangles:original.triangles,normals:original.normals,pose});solids.push({solid,mesh:transformed});solid=null;
   }finally{release(solid)}
  }
  final=solids.length===1?solids[0].solid:R.compoundShapes(solids.map(x=>x.solid));
  // Concatenate real world meshes for OBJ export, without a second compound tessellation.
  const combined={vertices:[],triangles:[],normals:[]};
  for(const {mesh:m} of solids){const i=combined.vertices.length/3;for(const x of m.vertices)combined.vertices.push(x);for(const x of m.triangles)combined.triangles.push(x+i);if(m.normals)for(const x of m.normals)combined.normals.push(x)}
  return {solid:final,mesh:combined,parts};
 }catch(e){if(final&&!solids.some(x=>x.solid===final))release(final);final=null;throw e}
 finally{for(const {solid} of solids)if(solid!==final)release(solid)}
}
let chain=Promise.resolve();
self.onmessage=e=>{const {id,action,spec,format,rev,release}=e.data;chain=chain.then(async()=>{try{
 if(release!==RELEASE)throw Error('CAD version mismatch. Reload the page.');
 if(action==='step'){ // RC33: mesh of one program step (with only the steps it depends on), to highlight it on the model
  await init();const by=new Map(spec.steps.map(s=>[s.id,s])),need=new Set();if(!by.has(e.data.step))throw Error('Unknown step');
  (function visit(k){if(need.has(k))return;need.add(k);by.get(k).refs.forEach(visit)})(e.data.step);
  const solid=buildProgram({type:'program',params:{},steps:spec.steps.filter(s=>need.has(s.id)),result:e.data.step});
  try{const m=solid.mesh({tolerance:0.08,angularTolerance:0.2});self.postMessage({id,ok:true,release:RELEASE,vertices:m.vertices,triangles:m.triangles})}finally{try{solid.delete?.()}catch{}}return;}
 if(action==='components'){ // RC38: one mesh per component of a multi-part program (each built from only the steps it needs), so the user can pick and highlight it
  await init();const ids=e.data.ids,by=new Map(spec.steps.map(s=>[s.id,s]));if(!Array.isArray(ids)||ids.length<2||ids.length>40||ids.some(k=>!by.has(k)))throw Error('Invalid component list');
  const out=[];for(const k of ids){const need=new Set();(function visit(x){if(need.has(x))return;need.add(x);by.get(x).refs.forEach(visit)})(k);
   const solid=buildProgram({type:'program',params:{},steps:spec.steps.filter(s=>need.has(s.id)),result:k});try{const m=solid.mesh({tolerance:0.08,angularTolerance:0.2});out.push({id:k,vertices:m.vertices,triangles:m.triangles})}finally{try{solid.delete?.()}catch{}}}
  self.postMessage({id,ok:true,release:RELEASE,components:out});return;}
 if(action==='clear'){shape?.delete?.();shape=null;mesh=null;revision++;self.postMessage({id,ok:true,release:RELEASE});return;}
 await init();
 if(action==='build'||action==='validate'){
  drawingCutChecks=[];kernelWarnings=[];const t=performance.now(),built=placedModel(spec),next=built.solid;let m=built.mesh,quality;try{const v=volumeOf(next),topo=topology(next);if(!m.vertices.length||!m.triangles.length||m.vertices.length%3||m.triangles.length%3||!m.vertices.every(Number.isFinite)||!m.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<m.vertices.length/3))throw Error('Invalid mesh');const b=bounds(m);if(b.some(x=>!Number.isFinite(x)||x<=1e-6||x>10000))throw Error('Invalid model extents');const expected=spec.placements?.some(p=>axisAngle(p.rotation).angle)?null:expectedBounds(spec);const deviations=expected?expected.map((x,i)=>Math.abs(x-b[i])):null;const tolerance=0.15;if(deviations&&deviations.some(x=>x>tolerance))throw Error('Dimensional check failed: mesh extents differ from requested dimensions');quality={volume:v,topology:topo,bounds:b,dimensional:expected?'passed':'not independently checked',deviations,tolerance,drawingCuts:spec.drawing?drawingCutChecks:null};}catch(e){next.delete?.();throw e}
  if(action==='validate'){next.delete?.();self.postMessage({id,ok:true,release:RELEASE,quality,ms:Math.round(performance.now()-t)});return;}
  shape?.delete?.();shape=next;mesh=m;revision++;
  self.postMessage({id,ok:true,release:RELEASE,rev:revision,vertices:m.vertices,triangles:m.triangles,normals:m.normals,parts:built.parts,bounds:bounds(m),quality,warnings:kernelWarnings,ms:Math.round(performance.now()-t)});return;
 }
 if(action==='export'){if(!shape||rev!==revision)throw Error('Build the current model first');let blob;if(format==='step')blob=shape.blobSTEP();else if(format==='stl')blob=shape.blobSTL();else if(format==='obj')blob=obj(mesh);else throw Error('Unsupported export');if(!blob.size)throw Error('Empty export');if(format==='step'&&!(await blob.text()).includes('ISO-10303-21'))throw Error('Invalid STEP header');self.postMessage({id,ok:true,release:RELEASE,blob});return}
 throw Error('Unknown action');
 }catch(e){self.postMessage({id,ok:false,error:String(e?.message||e)})}})};
