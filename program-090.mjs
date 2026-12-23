export const OPS={
 box:{n:3,r:0},cube:{n:1,r:0},cylinder:{n:2,r:0},sphere:{n:1,r:0},cone:{n:2,r:0},frustum:{n:3,r:0},
 spring:{n:4,r:0},thread:{n:3,r:0},
 extrude:{n:1,r:0,points:1},twist:{n:3,r:0,points:1},revolve:{n:0,r:0,points:1},loft:{n:0,r:0,points:2},
 translate:{n:3,r:1},scale:{n:1,r:1},rotate:{n:7,r:1},add:{n:0,r:2},cut:{n:0,r:2},intersect:{n:0,r:2},
 fillet:{n:1,r:1},chamfer:{n:1,r:1},compound:{n:0,r:-1},linearPattern:{n:4,r:1},circularPattern:{n:2,r:1},helixPattern:{n:3,r:1}
};
const finite=(x,lo=-5000,hi=5000)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi;
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function polygon(points,radial){
 if(points.length<3||points.length>60||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(v=>finite(v))||radial&&p[0]<0))throw Error('Profile needs 3–60 valid XY or radius/Z points');
 const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(a,b,p)=>Math.abs(orient(a,b,p))<1e-8&&p[0]>=Math.min(a[0],b[0])-1e-8&&p[0]<=Math.max(a[0],b[0])+1e-8&&p[1]>=Math.min(a[1],b[1])-1e-8&&p[1]<=Math.max(a[1],b[1])+1e-8;
 const crosses=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
 let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];if(same(a,b))throw Error('Duplicate profile vertex');area+=a[0]*b[1]-a[1]*b[0];for(let j=i+2;j<points.length;j++){if(i===0&&j===points.length-1)continue;if(crosses(a,b,points[j],points[(j+1)%points.length]))throw Error('Self-intersecting profile')}}
 if(Math.abs(area)<1e-6)throw Error('Zero-area profile');
 return points.map(p=>[...p]);
}
export function validateProgram(p){
 if(!p||p.type!=='program'||!Array.isArray(p.steps)||p.steps.length<1||p.steps.length>99||typeof p.result!=='string')throw Error('A program needs 1–99 steps and a result ID');
 const ids=new Map();const complexity=new Map();let workload=0;
 const steps=p.steps.map((s,i)=>{
  if(!s||typeof s.id!=='string'||!/^s[1-9][0-9]?$/.test(s.id)||ids.has(s.id)||!Object.hasOwn(OPS,s.op)||Object.keys(s).some(k=>!['id','op','args','refs','points','name'].includes(k))||s.name!==undefined&&(typeof s.name!=='string'||s.name.length<1||s.name.length>60||/[<>\n\r]/.test(s.name)))throw Error('Invalid operation or duplicate ID at step '+(i+1));
  const rule=OPS[s.op],a=s.args??[],r=s.refs??[],pts=s.points??[];
  if(!Array.isArray(a)||a.length!==rule.n||!a.every(v=>finite(v))||!Array.isArray(r)||!Array.isArray(pts)||(rule.r===-1?(r.length<2||r.length>12||new Set(r).size!==r.length):r.length!==rule.r)||r.some(x=>!ids.has(x)))throw Error(s.id+': invalid arguments or references to earlier steps');
  if(['box','cube','cylinder','sphere','cone','frustum','extrude','fillet','chamfer'].includes(s.op)&&!a.every(x=>finite(x,0.1,3000)))throw Error(s.id+': dimensions must be positive');
  // RC31 helix ops. spring[meanD,wireD,pitch,height]: round wire on a helix. thread[majorD,pitch,length]: 60° ridge to join to a core or cut from a bore.
  if(s.op==='spring'&&!(a.every(x=>finite(x,0.1,1000))&&a[1]<a[0]&&a[2]>=a[1]&&a[3]>=a[2]&&a[3]/a[2]<=60))throw Error(s.id+': spring needs wire < mean diameter, pitch ≥ wire and at most 60 turns');
  if(s.op==='thread'&&!(a.every(x=>finite(x,0.1,1000))&&a[1]<a[0]/3&&a[2]>=a[1]&&a[2]/a[1]<=60))throw Error(s.id+': thread needs pitch < diameter/3 and at most 60 turns');
  // RC38 twist[height,angle,topScale]: an XY profile extruded while it turns (helical teeth, blades) and/or shrinks (bevel teeth)
  if(s.op==='twist'&&!(finite(a[0],0.1,1000)&&finite(a[1],-360,360)&&finite(a[2],0.05,3)&&(a[1]!==0||a[2]!==1)))throw Error(s.id+': twist needs height 0.1–1000, angle −360…360° and top scale 0.05–3');
  let points=[];
  if(rule.points===1)points=polygon(pts,s.op==='revolve');
  else if(rule.points===2){if(pts.length<2||pts.length>8||pts.some((v,j)=>!Array.isArray(v)||v.length!==4||!v.every(x=>finite(x))||v[0]<0.1||j&&v[1]<=pts[j-1][1]))throw Error(s.id+': loft sections [diameter,z,x,y] need increasing Z');points=pts.map(v=>[...v]);}
  else if(pts.length)throw Error(s.id+': unexpected points');
  if(s.op==='scale'&&!(finite(a[0],0.05,20)&&a[0]!==1))throw Error(s.id+': scale factor must be between 0.05 and 20');
  if(s.op==='rotate'&&(Math.abs(a[0])>360||Math.hypot(...a.slice(4))<1e-6))throw Error(s.id+': invalid rotation');
  if(s.op==='linearPattern'&&(!Number.isInteger(a[0])||a[0]<2||a[0]>12||Math.hypot(...a.slice(1))<0.1))throw Error(s.id+': invalid linear pattern');
  // RC39 helixPattern[count,angle per copy,rise per copy]: copies along a helix (balls in a ball nut), joined as a compound
  if(s.op==='helixPattern'&&(!Number.isInteger(a[0])||a[0]<2||a[0]>60||!finite(a[1],-360,360)||!finite(a[2],-1000,1000)||Math.abs(a[1])+Math.abs(a[2])<1e-6))throw Error(s.id+': helical pattern needs 2–60 copies and a non-zero step');
  if(s.op==='circularPattern'&&(!Number.isInteger(a[0])||a[0]<2||a[0]>12||a[1]<=0||a[1]>360))throw Error(s.id+': invalid circular pattern');
  const inherited=r.reduce((sum,id)=>sum+complexity.get(id),0);const cost=['linearPattern','circularPattern','helixPattern'].includes(s.op)?a[0]*inherited:['spring','thread'].includes(s.op)?10:Math.max(1,inherited);if(cost>(['linearPattern','circularPattern','helixPattern'].includes(s.op)?120:240))throw Error('Expanded CAD program exceeds complexity budget');complexity.set(s.id,cost);workload+=['linearPattern','circularPattern','helixPattern'].includes(s.op)?a[0]:1;if(workload>240)throw Error('Program exceeds operation budget');
  const clean={id:s.id,op:s.op,args:[...a],refs:[...r],points};if(s.name)clean.name=s.name;ids.set(s.id,clean);return clean;
 });
 if(!ids.has(p.result))throw Error('Result ID does not exist');
 const used=new Set();function visit(id){if(used.has(id))return;used.add(id);ids.get(id).refs.forEach(visit)}visit(p.result);
 if(used.size!==steps.length)throw Error('Unused CAD operations: every step must contribute to result');
 return {type:'program',params:{},steps,result:p.result};
}
export function step(id,op,args=[],refs=[],points=[]){return {id,op,args,refs,points}}
export const examples={
 bracket:{title:'L bracket with two mounting holes',brief:'80 × 50 × 8 mm base, 40 mm upright, 2 × Ø8 mm through-holes',spec:{type:'program',params:{},steps:[
 step('s1','extrude',[8],[],[[-40,-25],[40,-25],[40,25],[-40,25]]),
 step('s2','box',[80,8,40]),step('s3','translate',[0,-21,7],['s2']),step('s4','add',[],['s1','s3']),
 step('s5','cylinder',[8,10]),step('s6','translate',[-22,10,-1],['s5']),step('s7','cut',[],['s4','s6']),step('s8','translate',[44,0,0],['s6']),step('s9','cut',[],['s7','s8'])],result:'s9'}},
 shaft:{title:'Stepped shaft with axial bore',brief:'Revolved stepped radial profile, Ø12 mm axial bore',spec:{type:'program',params:{},steps:[
 step('s1','revolve',[],[],[[0,0],[20,0],[20,20],[14,20],[14,65],[9,65],[9,85],[0,85]]),
 step('s2','cylinder',[12,87]),step('s3','translate',[0,0,-1],['s2']),step('s4','cut',[],['s1','s3'])],result:'s4'}},
 loft:{title:'Offset reducer',brief:'Three circular cross-sections, 65 mm height',spec:{type:'program',params:{},steps:[step('s1','loft',[],[],[[60,0,0,0],[45,30,8,0],[28,65,16,0]])],result:'s1'}},
 housing:{title:'Open enclosure with mounting holes',brief:'100 × 70 × 30 mm outside, 4 mm wall, two Ø6 mm bottom holes',spec:{type:'program',params:{},steps:[
 step('s1','box',[100,70,30]),step('s2','box',[92,62,28]),step('s3','translate',[0,0,4],['s2']),step('s4','cut',[],['s1','s3']),
 step('s5','cylinder',[6,6]),step('s6','translate',[-30,0,-1],['s5']),step('s7','cut',[],['s4','s6']),step('s8','translate',[60,0,0],['s6']),step('s9','cut',[],['s7','s8'])],result:'s9'}}
};
export function checkProgramIntent(prompt,p){
 const text=String(prompt).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const ops=p.steps.map(s=>s.op);
 if(/\b(?:gaura|gauri|hole|holes|bore|alezaj|decupaj)\b/.test(text)&&!ops.includes('cut'))throw Error('Requested hole/cut missing from plan');
 if(/\b(?:fillet|racordare|rotunjire)\b/.test(text)&&!ops.includes('fillet'))throw Error('Requested fillet missing');
 if(/\b(?:chamfer|tesitura|tesire)\b/.test(text)&&!ops.includes('chamfer'))throw Error('Requested chamfer missing');
 return p;
}
export const programGuide='Return {question:"...",steps:[],result:"",notes:""} if information is missing. Otherwise question="", steps array, result=last useful step ID, notes=assumptions. Each step has id ("s1","s2",...), op, args (numbers), refs (earlier IDs), points (arrays of numbers). Use empty arrays for unused fields. mm and degrees only. Operations: box args[L,W,H], cube[S], cylinder[D,H], cone[D,H], frustum[baseD,topD,H], sphere[D]; extrude args[H] points[[x,y],...] closed polygon (no repeated closing vertex); revolve args[] points[[radius,z],...] closed profile, positive radius, around Z; loft args[] points[[diameter,z,x,y],...] increasing z; translate args[x,y,z] refs[shape]; rotate args[degrees,originX,originY,originZ,axisX,axisY,axisZ] refs[shape]; add/cut/intersect args[] refs[base,tool]; fillet/chamfer args[radius] refs[shape] all edges; compound refs[2–12 independent shapes]; linearPattern args[count,dx,dy,dz] refs[shape]; circularPattern args[count,totalAngle] refs[shape] around global Z. Boxes/cylinders centered XY at z=0, sphere at origin. Use operations only, no code. For holes subtract a cylinder spanning the material. For independent pieces use compound, not fuse. All steps must contribute to result. Ask when dimensions/features are unsupported; do not silently omit. Never infer real measurements from image descriptions.';
export const outputSchema={type:'object',properties:{question:{type:'string'},steps:{type:'array',items:{type:'object',properties:{id:{type:'string'},op:{type:'string',enum:Object.keys(OPS)},args:{type:'array',items:{type:'number'}},refs:{type:'array',items:{type:'string'}},points:{type:'array',items:{type:'array',items:{type:'number'}}}},required:['id','op','args','refs','points'],additionalProperties:false}},result:{type:'string'},notes:{type:'string'}},required:['question','steps','result','notes'],additionalProperties:false};
export function parseProgramOutput(raw){const p=JSON.parse(raw);if(typeof p.question==='string'&&p.question.trim())return {question:p.question.slice(0,2000)};return {spec:validateProgram({type:'program',params:{},steps:p.steps,result:p.result}),notes:typeof p.notes==='string'?p.notes.slice(0,2000):''}}
