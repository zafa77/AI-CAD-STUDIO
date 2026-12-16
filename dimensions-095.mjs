import {validateProgram} from './program-090.mjs';
export const labels={box:['Length X (mm)','Width Y (mm)','Height Z (mm)'],cube:['Edge (mm)'],cylinder:['Diameter (mm)','Height (mm)'],sphere:['Diameter (mm)'],cone:['Base diameter (mm)','Height (mm)'],frustum:['Base diameter (mm)','Top diameter (mm)','Height (mm)'],spring:['Mean diameter (mm)','Wire diameter (mm)','Pitch (mm)','Height (mm)'],thread:['Major diameter (mm)','Pitch (mm)','Length (mm)'],extrude:['Extrusion height (mm)'],twist:['Height (mm)','Twist over the height (°)','Top scale (1 = no taper)'],translate:['Offset X (mm)','Offset Y (mm)','Offset Z (mm)'],scale:['Scale factor (1 = same size)'],rotate:['Angle (°)','Pivot X (mm)','Pivot Y (mm)','Pivot Z (mm)','Axis X','Axis Y','Axis Z'],fillet:['Radius (mm)'],chamfer:['Chamfer (mm)'],linearPattern:['Count','Spacing X (mm)','Spacing Y (mm)','Spacing Z (mm)'],circularPattern:['Count','Total angle (°)'],helixPattern:['Count','Turn per copy (°)','Rise per copy (mm)']};
export const opNames={box:'Box',cube:'Cube',cylinder:'Cylinder',sphere:'Sphere',cone:'Cone',frustum:'Truncated cone',spring:'Helical spring',thread:'Thread (helix)',extrude:'Extrusion',twist:'Twisted / tapered extrusion',revolve:'Revolution',loft:'Loft',translate:'Position',scale:'Uniform scale',rotate:'Rotation',add:'Join',cut:'Cut / hole',intersect:'Intersection',fillet:'Round edges',chamfer:'Chamfer',compound:'Assembly',linearPattern:'Linear pattern',circularPattern:'Circular pattern',helixPattern:'Helical pattern'};
const close=(a,b)=>Math.abs(a-b)<1e-6;
export function specialFields(spec){
 if(spec?.type!=='program')return null;const a=spec.steps;
 if(a.length===4&&a[0].op==='cylinder'&&a[1].op==='cylinder'&&a[2].op==='translate'&&a[2].refs[0]===a[1].id&&a[2].args.join(',')==='0,0,-1'&&a[3].op==='cut'&&a[3].refs.join(',')===a[0].id+','+a[2].id&&close(a[1].args[1],a[0].args[1]+2))
 return {kind:'tube',fields:[['outer','Outer diameter (mm)',a[0].args[0]],['inner','Inner diameter (mm)',a[1].args[0]],['height','Length (mm)',a[0].args[1]]]};
 if(a.length!==1||a[0].op!=='extrude')return null;const p=a[0].points,n=p.length,h=a[0].args[0];
 if(n===4&&close(p[0][1],0)&&close(p[1][0],0)&&close(p[2][1],0)&&close(p[3][0],0)&&close(p[0][0],-p[2][0])&&close(p[1][1],-p[3][1])&&p[0][0]>0&&p[1][1]>0)return {kind:'rhombus',fields:[['d1','Diagonal X (mm)',2*p[0][0]],['d2','Diagonal Y (mm)',2*p[1][1]],['height','Extrusion height (mm)',h]]};
 const edges=p.map((v,i)=>Math.hypot(v[0]-p[(i+1)%n][0],v[1]-p[(i+1)%n][1]));
 const center=[p.reduce((t,v)=>t+v[0],0)/n,p.reduce((t,v)=>t+v[1],0)/n],radius=p.map(v=>Math.hypot(v[0]-center[0],v[1]-center[1]));
 if(edges.every(v=>close(v,edges[0]))&&radius.every(v=>close(v,radius[0])))return {kind:'regular',fields:[['side','Base edge (mm)',edges[0]],['height','Extrusion height (mm)',h]]};
 if(n===4&&close(p[0][1],p[1][1])&&close(p[2][1],p[3][1])&&close(p[0][0],-p[1][0])&&close(p[2][0],-p[3][0])&&close(p[0][1],-p[2][1])&&p[1][0]>0&&p[2][0]>0&&p[2][1]>0)return {kind:'trapezoid',fields:[['bottom','Lower base (mm)',2*p[1][0]],['top','Upper base (mm)',2*p[2][0]],['alt','Profile height (mm)',2*p[2][1]],['height','Extrusion height (mm)',h]]};
 return null;
}
export function editSpecial(spec,values){
 const meta=specialFields(spec);if(!meta)throw Error('No linked dimensions');for(const [id] of meta.fields)if(!Number.isFinite(values[id])||values[id]<=0||values[id]>1000)throw Error('Dimensions must be positive and at most 1000 mm.');
 const p=structuredClone(spec),a=p.steps,v=values;
 if(meta.kind==='tube'){if(v.inner>=v.outer)throw Error('Inner diameter must be smaller than outer diameter');a[0].args=[v.outer,v.height];a[1].args=[v.inner,v.height+2]}
 else {a[0].args=[v.height];if(meta.kind==='rhombus')a[0].points=[[v.d1/2,0],[0,v.d2/2],[-v.d1/2,0],[0,-v.d2/2]];
 else if(meta.kind==='trapezoid')a[0].points=[[-v.bottom/2,-v.alt/2],[v.bottom/2,-v.alt/2],[v.top/2,v.alt/2],[-v.top/2,v.alt/2]];
 else {const pts=a[0].points,n=pts.length,c=[pts.reduce((t,x)=>t+x[0],0)/n,pts.reduce((t,x)=>t+x[1],0)/n],scale=v.side/meta.fields[0][2];a[0].points=pts.map(x=>x.map((y,i)=>c[i]+(y-c[i])*scale))}}
 return validateProgram(p);
}