import {validate,gearPoints,ovoidProfile} from './spec-074.mjs';
const RELEASE='0.7.4';
let R,shape,mesh,revision=0;
async function init(){
 if(R)return;
 const root='https://cdn.jsdelivr.net/npm/replicad-opencascadejs@1.2.1/';
 let last;
 for(const dir of ['dist/','src/']){
  try{const [r,oc]=await Promise.all([import('https://esm.sh/replicad@1.2.1?bundle'),import(root+dir+'replicad_single.js')]);
  const instance=await oc.default({locateFile:f=>root+dir+f});r.setOC(instance);R=r;return;}catch(e){last=e}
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
function make(spec){
 const {type,params:p,ops}=validate(spec);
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
function bounds(m){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<m.vertices.length;i++){const j=i%3;min[j]=Math.min(min[j],m.vertices[i]);max[j]=Math.max(max[j],m.vertices[i])}return max.map((x,i)=>x-min[i])}
let chain=Promise.resolve();
self.onmessage=e=>{const {id,action,spec,format,rev,release}=e.data;chain=chain.then(async()=>{try{
 if(release!==RELEASE)throw Error('CAD version mismatch. Reload the page.');
 await init();
 if(action==='build'){
  const t=performance.now(),next=make(spec);let m;try{m=next.mesh({tolerance:0.05,angularTolerance:0.15});if(!m.vertices.length||!m.triangles.length||m.vertices.length%3||m.triangles.length%3||!m.vertices.every(Number.isFinite)||!m.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<m.vertices.length/3))throw Error('Invalid mesh');}catch(e){next.delete?.();throw e}
  shape?.delete?.();shape=next;mesh=m;revision++;
  self.postMessage({id,ok:true,release:RELEASE,rev:revision,vertices:m.vertices,triangles:m.triangles,normals:m.normals,bounds:bounds(m),ms:Math.round(performance.now()-t)});return;
 }
 if(action==='export'){if(!shape||rev!==revision)throw Error('Build the current model first');let blob;if(format==='step')blob=shape.blobSTEP();else if(format==='stl')blob=shape.blobSTL();else if(format==='obj')blob=obj(mesh);else throw Error('Unsupported export');if(!blob.size)throw Error('Empty export');if(format==='step'&&!(await blob.text()).includes('ISO-10303-21'))throw Error('Invalid STEP header');self.postMessage({id,ok:true,release:RELEASE,blob});return}
 throw Error('Unknown action');
 }catch(e){self.postMessage({id,ok:false,error:String(e?.message||e)})}})};
