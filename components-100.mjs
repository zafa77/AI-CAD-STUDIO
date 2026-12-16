// RC38: the components of a CAD program are the parts of its final assembly (compound).
// Unnamed compounds made only to group more than 12 items are opened; named groups stay one component.
export function componentsOf(spec){
 if(spec?.type!=='program'||!Array.isArray(spec.steps))return [];
 const by=new Map(spec.steps.map(s=>[s.id,s])),top=by.get(spec.result);
 if(!top||top.op!=='compound')return [];
 const out=[];(function open(id){const s=by.get(id);if(s.op==='compound'&&!s.name&&id!==spec.result)s.refs.forEach(open);else if(id===spec.result)s.refs.forEach(open);else out.push(id)})(spec.result);
 return out.length>=2&&out.length<=40?out:[];
}
/** Every step a component is built from (itself included). */
export function stepsOf(spec,id){const by=new Map(spec.steps.map(s=>[s.id,s])),need=new Set();(function visit(k){if(need.has(k)||!by.has(k))return;need.add(k);by.get(k).refs.forEach(visit)})(id);return need}
/** Readable component label: its own name, or the name of the first named step under it. */
export function componentLabel(spec,id,opNames={}){
 const by=new Map(spec.steps.map(s=>[s.id,s]));let s=by.get(id);if(s?.name)return s.name;
 const seen=new Set();const queue=[id];while(queue.length){const k=queue.shift();if(seen.has(k))continue;seen.add(k);const st=by.get(k);if(!st)continue;if(st.name)return st.name+(['circularPattern','linearPattern','helixPattern'].includes(by.get(id).op)?' × '+by.get(id).args[0]:'');queue.push(...st.refs)}
 // no name anywhere: describe the shape under its moves and turns
 let base=s;while(base&&['translate','rotate','scale'].includes(base.op)&&base.refs.length===1)base=by.get(base.refs[0]);
 const f=x=>String(Math.round(x*100)/100),a=base?.args||[];
 const d={box:()=>'Box '+a.slice(0,3).map(f).join(' × '),cube:()=>'Cube '+f(a[0]),cylinder:()=>'Cylinder Ø'+f(a[0])+' × '+f(a[1]),sphere:()=>'Sphere Ø'+f(a[0]),cone:()=>'Cone Ø'+f(a[0])+' × '+f(a[1]),frustum:()=>'Truncated cone Ø'+f(a[0])+' × '+f(a[2]),revolve:()=>'Turned part',extrude:()=>'Extruded profile',twist:()=>'Twisted profile',loft:()=>'Lofted part',add:()=>'Joined body',cut:()=>'Body with cuts',intersect:()=>'Intersected body',spring:()=>'Helical spring',thread:()=>'Thread',linearPattern:()=>a[0]+' × '+componentLabel(spec,base.refs[0],opNames),circularPattern:()=>a[0]+' × '+componentLabel(spec,base.refs[0],opNames)}[base?.op];
 return d?d():(opNames[s?.op]||s?.op||'Part')+' '+id;
}
