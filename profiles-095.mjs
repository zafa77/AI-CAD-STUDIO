import {step,validateProgram} from './program-090.mjs';
const number='(\\d+(?:[.,]\\d+)?)';
const aliases={prisma:'triangle',prism:'triangle',romb:'rhombus',rhombus:'rhombus',diamond:'rhombus',triunghi:'triangle',triangle:'triangle',pentagon:'pentagon',hexagon:'hexagon',heptagon:'heptagon',octogon:'octagon',octagon:'octagon',nonagon:'nonagon',decagon:'decagon',patrat:'square',square:'square',trapez:'trapezoid',trapezoid:'trapezoid',trapezium:'trapezoid'};
const sides={triangle:3,pentagon:5,hexagon:6,heptagon:7,octagon:8,nonagon:9,decagon:10,square:4};
function profile(points,h){return validateProgram({type:'program',params:{},steps:[step('s1','extrude',[h],[],points)],result:'s1'})}
export function planarRequest(input){
 const t=String(input).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const bare=t.replace(/^(?:(?:fa(?:-mi| mi)?|faci|vreau|vreu|genereaza|creeaza|creaza|create|generate|make|build|draw)\s+)?(?:(?:un|o|a|an)\s+)?/,'').replace(/^(?:prisma (?:cu baza|in forma) de |prism with a base of )/,'');
 const m=bare.match(/^([a-z]+)(?:\s+(.*))?$/);if(!m||!Object.hasOwn(aliases,m[1]))return null;
 const shape=aliases[m[1]],tail=(m[2]||'').trim();
 // Parse only explicitly supported qualifiers. Never discard unknown features.
 let rest=tail, h=/^(?:prisma|prism)$/.test(m[1])?50:10,d1=60,d2=40,side=30,top=30,bottom=60,alt=40;const supplied=new Set();
 const read=(key,re)=>{const hit=rest.match(re);if(!hit)return null;rest=rest.replace(hit[0],' ');supplied.add(key);return Number(hit[1].replace(',','.'))};
 const field=(words)=>new RegExp('(?:^|\\s|,)('+words+')\\s*(?:de|of|=|:)?\\s*'+number+'\\s*(?:mm)?(?=\\s|,|$)');
 const take=(key,words)=>{const hit=rest.match(field(words));if(!hit)return null;rest=rest.replace(hit[0],' ');supplied.add(key);return Number(hit[2].replace(',','.'))};
 h=take('h','grosimea?|thickness|inaltimea? (?:extrudarii|prismei)|extrude'+(/^(?:prisma|prism)$/.test(m[1])?'|inaltimea?|height':''))??h;
 if(shape==='rhombus'){
 const pair=rest.match(new RegExp('(?:diagonale(?:le)?|diagonals)\\s*(?:de|of|=|:)?\\s*'+number+'\\s*(?:mm)?\\s*(?:si|and|x|×|,)\\s*'+number+'\\s*(?:mm)?'));
 if(pair){d1=Number(pair[1].replace(',','.'));d2=Number(pair[2].replace(',','.'));rest=rest.replace(pair[0],' ');supplied.add('d1');supplied.add('d2')}
 else{d1=take('d1','diagonala mare|long diagonal|d1')??d1;d2=take('d2','diagonala mica|short diagonal|d2')??d2}
 }else if(shape==='trapezoid'){
 bottom=take('bottom','baza mare|bottom base')??bottom;top=take('top','baza mica|top base')??top;alt=take('alt','inaltimea? (?:trapezului|profilului)|profile height')??alt;
 }else side=take('side','latura|side|edge')??side;
 rest=rest.replace(/\b(?:cu|with|si|and|regulat|regular|echilateral|equilateral|isoscel|isosceles)\b/g,' ').replace(/[ ,;]+/g,'').trim();
 if(rest)return null;
 const vals=shape==='rhombus'?[d1,d2,h]:shape==='trapezoid'?[bottom,top,alt,h]:[side,h];
 if(vals.some(v=>!Number.isFinite(v)||v<.1||v>1000))return {question:'Dimensiunile trebuie sa fie intre 0.1 si 1000 mm.',blocked:true};
 let points,dimensions;
 if(shape==='rhombus'){points=[[d1/2,0],[0,d2/2],[-d1/2,0],[0,-d2/2]];dimensions='diagonals '+d1+' × '+d2+' mm'}
 else if(shape==='trapezoid'){points=[[-bottom/2,-alt/2],[bottom/2,-alt/2],[top/2,alt/2],[-top/2,alt/2]];dimensions='bases '+bottom+' / '+top+' mm, profile height '+alt+' mm'}
 else {const n=sides[shape],r=side/(2*Math.sin(Math.PI/n));if(r>2000)return {question:'Profile exceeds maximum size.',blocked:true};points=Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n+Math.PI/2;return [+(r*Math.cos(a)).toFixed(8),+(r*Math.sin(a)).toFixed(8)]});dimensions='regular '+shape+', side '+side+' mm'}
 return {spec:profile(points,h),route:'smart',notes:'Built '+shape+' prism: '+dimensions+', thickness '+h+' mm. '+(supplied.size<vals.length?'Unspecified dimensions are editable demo values.':'All dimensions supplied.')};
}
export function profileTitle(spec){
 if(spec.type!=='program'||spec.steps.length!==1||spec.steps[0].op!=='extrude')return null;
 const p=spec.steps[0].points,n=p.length;if(n<3)return null;
 const lens=p.map((v,i)=>Math.hypot(v[0]-p[(i+1)%n][0],v[1]-p[(i+1)%n][1]));
 if(n===3)return 'Triangular prism';
 if(n===4&&lens.every(x=>Math.abs(x-lens[0])<1e-6)){const d0=Math.hypot(p[0][0]-p[2][0],p[0][1]-p[2][1]),d1=Math.hypot(p[1][0]-p[3][0],p[1][1]-p[3][1]);return Math.abs(d0-d1)<1e-6?'Square prism':'Rhombus prism'}
 return null;
}
export function meaningfulQuestion(q){return typeof q==='string'&&q.trim().length>0&&(/\?|\b(?:specify|provide|what|which|how many|choose|please enter|precizeaza|specifica|care|ce dimensiuni|alege)\b/i.test(q))}
