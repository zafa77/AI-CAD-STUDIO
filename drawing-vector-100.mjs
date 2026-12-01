// Strict native SVG subset. Never silently omit unsupported geometry.
import {area,bounds2,inside} from './drawing-geometry-100.mjs';
function numeric(v){if(v===null||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(v).trim()))throw Error('Expected unitless SVG coordinate');const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>1e8)throw Error('Coordinate outside import limits');return n}
function polygonNumbers(v){const vals=String(v).trim().split(/[\s,]+/).map(numeric);if(vals.length<6||vals.length%2||vals.length>248)throw Error('Polygon requires 3–124 vertices');const p=[];for(let i=0;i<vals.length;i+=2)p.push([vals[i],vals[i+1]]);if(p.length>3&&p[0][0]===p.at(-1)[0]&&p[0][1]===p.at(-1)[1])p.pop();return p}
function circular(cx,cy,r){if(!(r>0))throw Error('Circle radius must be positive');return {circle:{cx,cy,r},points:Array.from({length:64},(_,i)=>[cx+r*Math.cos(i*Math.PI/32),cy+r*Math.sin(i*Math.PI/32)])}}
export function vectorTrace(entities,w,h){
 if(!entities.length||entities.length>25)throw Error('Vector import requires 1–25 closed entities');
 const ranked=entities.slice().sort((a,b)=>area(b.points)-area(a.points)),main=ranked[0],outer=main.points,box=bounds2(outer);if(box.w<=0||box.h<=0)throw Error('Invalid vector outer boundary');
 const holes=ranked.slice(1).map(q=>{if(!q.points.every(p=>inside(outer,p)))throw Error('Disconnected or touching vector entities; import one closed part at a time');return {...q,slot:null}});
 for(let i=0;i<holes.length;i++)for(let j=i+1;j<holes.length;j++)if(holes[i].points.some(p=>inside(holes[j].points,p))||holes[j].points.some(p=>inside(holes[i].points,p)))throw Error('Nested/overlapping vector boundaries need explicit feature interpretation; use raster review.');
 return {width:w,height:h,outer,box,holes,interior:[],threshold:0,gap:0,repair:0,strategy:'native-svg',warnings:['Vector coordinates preserved; verify units and extrusion depth.'],alternatives:[],precision:'vector',outerCircle:!!main.circle,sourceCheck:{status:'review',ratio:null,reason:'Native vector geometry parsed, no raster approximation.'}};
}
export function parseSVG(svg,w,h){
 if(svg.length>2000000)throw Error('SVG too large for native import');const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),root=doc.documentElement;
 if(root.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid SVG document');
 if(root.hasAttribute('transform')||root.hasAttribute('style')||root.hasAttribute('preserveAspectRatio')&&root.getAttribute('preserveAspectRatio')!=='xMidYMid meet')throw Error('SVG root transforms or custom aspect ratio unsupported');
 const v=root.getAttribute('viewBox');let vx=0,vy=0,VW,VH;
 if(v){const a=v.trim().split(/[\s,]+/).map(numeric);if(a.length!==4)throw Error('Invalid viewBox');[vx,vy,VW,VH]=a}else{VW=numeric(root.getAttribute('width'));VH=numeric(root.getAttribute('height'))}
 if(VW<=0||VH<=0||Math.abs(w/h-VW/VH)/(VW/VH)>.01)throw Error('SVG viewport aspect ratio must match the viewBox');
 const sx=w/VW,sy=h/VH,map=([x,y])=>[(x-vx)*sx,(y-vy)*sy],entities=[];
 for(const node of root.children){const tag=node.localName;if(['title','desc','metadata'].includes(tag))continue;if(!['rect','circle','polygon'].includes(tag)||['transform','style','clip-path','mask','filter','display','visibility','class'].some(a=>node.hasAttribute(a)))throw Error('Unsupported SVG entity: '+tag+'. Native mode accepts plain rect, circle and polygon only.');
 const attr=(name,def=null)=>node.hasAttribute(name)?numeric(node.getAttribute(name)):def;let e;
 if(tag==='circle'){const r=attr('r');e=circular(...map([attr('cx',0),attr('cy',0)]),r*(sx+sy)/2)}
 else if(tag==='rect'){const x=attr('x',0),y=attr('y',0),a=attr('width'),b=attr('height');if(!(a>0&&b>0)||attr('rx',0)||attr('ry',0))throw Error('Rounded/invalid SVG rectangle unsupported');e={points:[[x,y],[x+a,y],[x+a,y+b],[x,y+b]].map(map),circle:null}}
 else e={points:polygonNumbers(node.getAttribute('points')).map(map),circle:null};
 if(e.points.some(([x,y])=>x<0||y<0||x>w||y>h))throw Error('Vector shape extends outside viewport');entities.push(e)
 }
 return vectorTrace(entities,w,h)
}
