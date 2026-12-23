import {validateProgram} from './program-090.mjs';
// RC43: the “parts” language. An object is a list of named parts in millimetres; compileParts turns it into an
// editable CAD program. The object library (objects-*-100.mjs) and AI plans use the same language.
// Axes: X right, Y depth (front = -Y), Z up. Fields of a part:
//  n name · s shape: box d:[x,y,z] | cyl d:[dia,len] ax:'x'|'y'|'z' | cone d:[dia,h] | frustum d:[baseDia,topDia,h] | sphere d:[dia]
//    | lathe pts:[[r,z],…] (closed profile turned round Z) | prism h, pts:[[u,v],…], ax ('z': u,v = X,Y · 'y': X,Z front view · 'x': Y,Z side view)
//  at [x,y,z]: centre in X and Y, BOTTOM in Z (lathe, prism: where the profile origin goes; a prism on 'x'/'y' is centred along that axis)
//  rot [rx,ry,rz] degrees about the shape's own centre (lathe, prism: about `at`), applied X, then Y, then Z
//  mir 'x' | 'y' | 'xy': also the mirrored copies (true mirror of the whole part, its row included) · rep [count,dx,dy,dz] (or a list of two) · ring count: copies round the Z axis
//  op 'cut' removes the part from the previous solid (or from the one named in `of`); op 'join' fuses it to that solid
export const PART_SHAPES=['box','cyl','cone','frustum','sphere','lathe','prism'];
export const MAX_PARTS=40,MAX_STEPS=99;
const r2=v=>Math.round(v*100)/100;
const num=(v,what)=>{if(typeof v!=='number'||!Number.isFinite(v))throw Error(what+' must be a number');return v};
const vec=(v,n,what)=>{if(!Array.isArray(v)||v.length!==n)throw Error(what+' needs '+n+' numbers');return v.map(x=>num(x,what))};
const NEED={box:3,cyl:2,cone:2,frustum:3,sphere:1};
function mirrored(p,axis){const i=axis==='x'?0:1,q={...p,at:[...p.at],rot:[...p.rot],rep:p.rep.map(r=>r.map((v,k)=>k===i+1?-v:v))};q.at[i]=-q.at[i];   // a row runs the other way in the mirror
 // a mirror keeps the turn about its own axis and reverses the other two
 for(let k=0;k<3;k++)if(k!==i)q.rot[k]=-q.rot[k];
 if(p.s==='prism'){const u=p.ax==='z'?(axis==='x'?0:1):p.ax==='y'&&axis==='x'?0:p.ax==='x'&&axis==='y'?0:-1;if(u>=0)q.pts=p.pts.map(v=>v.map((c,k)=>k===u?-c:c)).reverse()}
 return q}
function clean(p,i){
 if(!p||typeof p!=='object')throw Error('Part '+(i+1)+' is not an object');
 const name=String(p.n??'Part '+(i+1)).replace(/[<>\n\r]/g,' ').trim().slice(0,50)||'Part '+(i+1),w='Part '+(i+1)+' “'+name+'”';
 if(!PART_SHAPES.includes(p.s))throw Error(w+': unknown shape '+p.s);
 const q={n:name,s:p.s,at:vec(p.at??[0,0,0],3,w+' at'),rot:vec(p.rot??[0,0,0],3,w+' rot'),ax:p.ax??'z',op:p.op,of:p.of,mir:p.mir,ring:p.ring};
 if(!['x','y','z'].includes(q.ax))throw Error(w+': ax must be x, y or z');
 if(![undefined,'cut','join'].includes(q.op))throw Error(w+': op must be cut or join');
 if(![undefined,'x','y','xy'].includes(q.mir))throw Error(w+': mir must be x, y or xy');
 if(NEED[p.s]){q.d=vec(p.d,NEED[p.s],w+' d');if(q.d.some(v=>!(v>=.1&&v<=3000)))throw Error(w+': sizes must be 0.1–3000 mm')}
 else{if(!Array.isArray(p.pts)||p.pts.length<3||p.pts.length>60)throw Error(w+': pts needs 3–60 points');q.pts=p.pts.map(v=>vec(v,2,w+' pts'));if(p.s==='prism'){q.h=num(p.h,w+' h');if(!(q.h>=.1&&q.h<=3000))throw Error(w+': h must be 0.1–3000 mm')}}
 q.rep=p.rep?(Array.isArray(p.rep[0])?p.rep:[p.rep]).map(v=>vec(v,4,w+' rep')).filter(v=>v[0]>1):[];
 if(q.ring!==undefined&&!(Number.isInteger(q.ring)&&q.ring>=2&&q.ring<=12))throw Error(w+': ring must be 2–12');
 return q}
export function compileParts(parts){
 if(!Array.isArray(parts)||!parts.length||parts.length>MAX_PARTS)throw Error('A model needs 1–'+MAX_PARTS+' parts');
 const steps=[];const add=(op,args=[],refs=[],points=[])=>{if(steps.length>=MAX_STEPS)throw Error('TOO_COMPLEX: more than '+MAX_STEPS+' CAD steps; use fewer parts, rep or ring');const id='s'+(steps.length+1);steps.push({id,op,args:args.map(r2),refs,points:points.map(p=>p.map(r2))});return id};
 const move=(id,x,y,z)=>Math.abs(x)+Math.abs(y)+Math.abs(z)<.005?id:add('translate',[x,y,z],[id]);
 const name=(id,label)=>{const st=steps.find(s=>s.id===id);if(!st.name)st.name=label;return id};
 const group=ids=>{ids=[...ids];while(ids.length>12)ids.unshift(add('compound',[],ids.splice(0,12)));return ids.length===1?ids[0]:add('compound',[],ids)};
 function solid(p){
  const [x,y,z]=p.at,turned=p.rot.some(v=>v);let id,h=0;   // h: height of the shape, to turn it about its centre
  if(p.s==='box'){id=add('box',p.d);h=p.d[2]}
  else if(p.s==='cyl'){id=add('cylinder',p.d);h=p.d[1];if(p.ax!=='z'){id=add('rotate',[90,0,0,0,p.ax==='x'?0:1,p.ax==='x'?1:0,0],[id]);
   const c=turned?-p.d[0]/2:0;id=p.ax==='x'?move(id,-h/2,0,p.d[0]/2+c):move(id,0,h/2,p.d[0]/2+c);h=p.d[0];if(turned){for(let k=0;k<3;k++)if(p.rot[k])id=add('rotate',[p.rot[k],0,0,0,+(k===0),+(k===1),+(k===2)],[id]);return move(id,x,y,z+h/2)}return move(id,x,y,z)}}
  else if(p.s==='cone'){id=add('cone',p.d);h=p.d[1]}
  else if(p.s==='frustum'){id=add('frustum',p.d);h=p.d[2]}
  else if(p.s==='sphere')return move(add('sphere',p.d),x,y,z+p.d[0]/2);
  else if(p.s==='lathe')id=add('revolve',[],[],p.pts);
  else{id=add('extrude',[p.h],[],p.pts);if(p.ax==='y')id=move(add('rotate',[90,0,0,0,1,0,0],[id]),0,p.h/2,0);else if(p.ax==='x')id=move(add('rotate',[120,0,0,0,1,1,1],[id]),-p.h/2,0,0)}
  if(!turned)return move(id,x,y,z);
  if(h)id=move(id,0,0,-h/2);
  for(let k=0;k<3;k++)if(p.rot[k])id=add('rotate',[p.rot[k],0,0,0,+(k===0),+(k===1),+(k===2)],[id]);
  return move(id,x,y,z+h/2)}
 const bodies=[];   // {n, id}
 parts.map(clean).forEach((p,i)=>{
  let copies=[p];if(p.mir)for(const a of p.mir)copies=copies.flatMap(c=>[c,mirrored(c,a)]);
  let ids=copies.map(solid);
  ids=ids.map((id,k)=>{for(const [n,dx,dy,dz] of copies[k].rep)id=add('linearPattern',[Math.round(n),dx,dy,dz],[id]);return p.ring?add('circularPattern',[p.ring,360],[id]):id});
  if(!p.op){const id=name(group(ids),p.n);bodies.push({n:p.n,id});return}
  const t=p.of?bodies.find(b=>b.n===p.of):bodies.at(-1);
  if(!t)throw Error('Part '+(i+1)+' “'+p.n+'”: '+(p.of?'no earlier part is called “'+p.of+'”':'nothing to '+p.op+' yet'));
  for(const id of ids)t.id=add(p.op==='cut'?'cut':'add',[],[t.id,id]);
  const st=steps.find(s=>s.id===t.id);if(!st.name)st.name=t.n;
 });
 return validateProgram({type:'program',params:{},steps,result:group(bodies.map(b=>b.id))});
}
/** Boxes [min,max] of every copy of one part, from its real outline: corner points and circles are turned, not the box around them.
 *  ends=true keeps only the first and last copy of a row, enough for the overall size. */
export function partBoxes(part,ends=false){
 const q=clean(part,0);let cs=[q];if(q.mir)for(const a of q.mir)cs=cs.flatMap(c=>[c,mirrored(c,a)]);
 return cs.flatMap(p=>{
  // points [x,y,z] and circles [centre, axis, radius], relative to the point the shape turns about
  const P=[],C=[],Z=[0,0,1];let h=0;
  if(p.s==='box'){h=p.d[2];for(const i of [-.5,.5])for(const j of [-.5,.5])for(const k of [-.5,.5])P.push([i*p.d[0],j*p.d[1],k*h])}
  else if(p.s==='sphere')h=p.d[0];
  else if(p.s==='cyl'){const a=p.ax==='x'?[1,0,0]:p.ax==='y'?[0,1,0]:Z;h=p.ax==='z'?p.d[1]:p.d[0];for(const k of [-.5,.5])C.push([a.map(v=>v*k*p.d[1]),a,p.d[0]/2])}
  else if(p.s==='cone'){h=p.d[1];C.push([[0,0,-h/2],Z,p.d[0]/2]);P.push([0,0,h/2])}
  else if(p.s==='frustum'){h=p.d[2];C.push([[0,0,-h/2],Z,p.d[0]/2],[[0,0,h/2],Z,p.d[1]/2])}
  else if(p.s==='lathe')for(const [r,z] of p.pts)C.push([[0,0,z],Z,r]);
  else for(const [u,v] of p.pts)for(const k of p.ax==='z'?[0,p.h]:[-p.h/2,p.h/2])P.push(p.ax==='z'?[u,v,k]:p.ax==='y'?[u,k,v]:[k,u,v]);
  const spin=(v,ax,deg)=>{if(!deg)return v;const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),m=(ax+1)%3,n=(ax+2)%3,w=[...v];w[m]=c*v[m]-s*v[n];w[n]=s*v[m]+c*v[n];return w},turn=v=>p.rot.reduce((w,deg,ax)=>spin(w,ax,deg),v);
  const move=v=>[v[0]+p.at[0],v[1]+p.at[1],v[2]+p.at[2]+h/2],pts=P.map(v=>move(turn(v))),rings=C.map(([c,a,r])=>[move(turn(c)),turn(a),r]);if(p.s==='sphere')rings.push([move([0,0,0]),[0,0,0],h/2]);
  let steps=[[0,0,0]];for(const [n,...d] of p.rep)steps=steps.flatMap(o=>(ends?[0,Math.round(n)-1]:Array.from({length:Math.round(n)},(_,i)=>i)).map(i=>o.map((v,k)=>v+i*d[k])));
  const out=[];for(let i=0;i<(p.ring||1);i++){const deg=i*360/(p.ring||1);for(const o of steps){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],see=(v,e)=>{for(let m=0;m<3;m++){lo[m]=Math.min(lo[m],v[m]-e(m));hi[m]=Math.max(hi[m],v[m]+e(m))}},add=v=>spin(v.map((x,k)=>x+o[k]),2,deg);
   for(const v of pts)see(add(v),()=>0);for(const [c,a,r] of rings){const b=spin(a,2,deg);see(add(c),m=>r*Math.sqrt(Math.max(0,1-b[m]*b[m])))}
   out.push([lo,hi])}}
  return out})}
/** Overall box of the parts before cuts. */
export function partsBounds(parts){
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
 for(const p of parts)if(p?.op!=='cut')for(const [a,b] of partBoxes(p,true))for(let m=0;m<3;m++){lo[m]=Math.min(lo[m],a[m]);hi[m]=Math.max(hi[m],b[m])}
 return {min:lo,max:hi,size:hi.map((v,m)=>v-lo[m])};
}
