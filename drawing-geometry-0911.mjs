import {fitSlot} from './profile-primitives-0911.mjs';
import {fitFullCircle} from './curve-fit-0910.mjs';
// Generic raster-to-profile vectorization. No object-specific templates, GPU, AI, or paid API.
export const area=p=>Math.abs(p.reduce((a,v,i)=>{const q=p[(i+1)%p.length];return a+v[0]*q[1]-q[0]*v[1]},0))/2;
export function bounds2(p){let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;for(const [a,b] of p){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)}return {x,y,w:X-x,h:Y-y}}
export function inside(p,[x,y]){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[d,e]=p[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c}
function dist(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)}
function edgeDist(p,loop){return Math.min(...loop.map((a,i)=>dist(p,a,loop[(i+1)%loop.length])))}
function simplifyOpen(p,e){let m=0,k=0;for(let i=1;i<p.length-1;i++){const d=dist(p[i],p[0],p.at(-1));if(d>m){m=d;k=i}}if(m<=e)return [p[0],p.at(-1)];return [...simplifyOpen(p.slice(0,k+1),e).slice(0,-1),...simplifyOpen(p.slice(k),e)]}
function simplify(p,e=1){let k=1;for(let i=2;i<p.length;i++)if(Math.hypot(p[i][0]-p[0][0],p[i][1]-p[0][1])>Math.hypot(p[k][0]-p[0][0],p[k][1]-p[0][1]))k=i;let q;do{q=[...simplifyOpen(p.slice(0,k+1),e).slice(0,-1),...simplifyOpen([...p.slice(k),p[0]],e).slice(0,-1)];e*=1.22}while(q.length>58);return q}
function components(mask,w,h){const labels=new Int32Array(w*h),queue=new Int32Array(w*h),regions=[];let id=0;for(let k=0;k<mask.length;k++){if(!mask[k]||labels[k])continue;id++;let head=0,tail=1;queue[0]=k;labels[k]=id;let x=w,y=h,X=-1,Y=-1;while(head<tail){const j=queue[head++],a=j%w,b=(j/w)|0;x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b);for(const n of [a>0?j-1:-1,a<w-1?j+1:-1,b>0?j-w:-1,b<h-1?j+w:-1])if(n>=0&&mask[n]&&!labels[n]){labels[n]=id;queue[tail++]=n}}regions.push({id,count:tail,x,y,X,Y,border:x===0||y===0||X===w-1||Y===h-1})}return {labels,regions}}
function morph(mask,w,h,r,dilate){let a=mask;for(const vertical of [false,true]){const b=new Uint8Array(mask.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=dilate?0:1;for(let z=-r;z<=r;z++){const X=vertical?x:x+z,Y=vertical?y+z:y;const bit=X>=0&&X<w&&Y>=0&&Y<h?a[Y*w+X]:0;v=dilate?v|bit:v&bit;if(v===(dilate?1:0))break}b[y*w+x]=v}a=b}return a}
function close(mask,w,h,r){return morph(morph(mask,w,h,r,true),w,h,r,false)}
// Trace oriented pixel-cell boundaries; use rightmost continuation at a diagonal junction.
function outline(labels,id,w,h,reg){const stride=w+1,edges=new Map(),dx=[1,0,-1,0],dy=[0,1,0,-1];const add=(x,y,d)=>{const k=y*stride+x;edges.set(k,(edges.get(k)||0)|(1<<d))};const same=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&labels[y*w+x]===id;
 for(let y=reg.y;y<=reg.Y;y++)for(let x=reg.x;x<=reg.X;x++)if(same(x,y)){if(!same(x,y-1))add(x,y,0);if(!same(x+1,y))add(x+1,y,1);if(!same(x,y+1))add(x+1,y+1,2);if(!same(x-1,y))add(x,y+1,3)}
 let best=[],max=0;while(edges.size){const start=edges.keys().next().value;let k=start,d=0,loop=[],guard=0;while(guard++<4*w*h){const flags=edges.get(k)||0;if(!flags)break;const next=[(d+1)%4,d,(d+3)%4,(d+2)%4].find(j=>flags&(1<<j));const remain=flags&~(1<<next);if(remain)edges.set(k,remain);else edges.delete(k);const x=k%stride,y=(k/stride)|0;loop.push([x,y]);k=(y+dy[next])*stride+x+dx[next];d=next;if(k===start)break}if(k===start&&loop.length>=4){const a=area(loop);if(a>max){best=loop;max=a}}}return best}
function circleFit(loop){const fit=fitFullCircle(loop,1);if(fit)return fit;const b=bounds2(loop),cx=b.x+b.w/2,cy=b.y+b.h/2,r=(b.w+b.h)/4;if(r<3||Math.abs(b.w-b.h)/Math.max(b.w,b.h)>.10)return null;const rms=Math.sqrt(loop.reduce((a,[x,y])=>a+(Math.hypot(x-cx,y-cy)-r)**2,0)/loop.length);return rms<=Math.max(.9,r*.035)&&Math.abs(area(loop)-Math.PI*r*r)/(Math.PI*r*r)<.12?{cx,cy,r}:null}
function tracePass(gray,w,h,threshold=120,gap=2,repair=0){if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w*h>1600000||gray.length!==w*h)throw Error('Unsupported raster size. Crop a single clear drawing.');
 if(!Number.isFinite(threshold)||threshold<25||threshold>240||![0,1,2,3].includes(gap))throw Error('Invalid tracing controls');
 let white=Uint8Array.from(gray,v=>v>=threshold?1:0);if(repair){const ink=Uint8Array.from(white,v=>1-v);white=Uint8Array.from(close(ink,w,h,repair),v=>1-v);}const {labels,regions}=components(white,w,h);const min=Math.max(40,w*h*.0003);
 const enclosed=regions.filter(r=>!r.border&&r.count>=min);if(!enclosed.length)throw Error('No enclosed profiles found. Adjust threshold or use a clean, closed front view.');
 const ids=new Set(enclosed.map(r=>r.id));let filled=Uint8Array.from(labels,v=>ids.has(v)?1:0);if(gap)filled=close(filled,w,h,gap);
 const parts=components(filled,w,h),main=parts.regions.sort((a,b)=>b.count-a.count)[0];if(!main||main.count<Math.max(300,w*h*.008))throw Error('No sufficiently large closed part. Crop the drawing or adjust threshold.');
 const rawOuter=outline(parts.labels,main.id,w,h,main),outer=simplify(rawOuter,Math.max(.8,Math.max(w,h)/650)),box=bounds2(outer);if(outer.length<3||box.w<10||box.h<10)throw Error('Outer contour is too small');
 const profiles=enclosed.filter(r=>r.X>=box.x&&r.x<=box.x+box.w&&r.Y>=box.y&&r.y<=box.y+box.h).map(r=>{const loop=outline(labels,r.id,w,h,r);return {loop,poly:simplify(loop,.85),a:area(loop),pixels:r.count}}).filter(r=>r.poly.length>=3&&r.a>=min);
 const candidates=profiles.filter(r=>r.a<area(outer)*.65&&r.poly.every(p=>inside(outer,p)&&edgeDist(p,outer)>Math.max(2,gap))&&!profiles.some(q=>q!==r&&q.a<r.a*.95&&inside(r.poly,q.poly[0])));
 const holes=candidates.sort((a,b)=>b.a-a.a).slice(0,10).map(r=>{const circle=circleFit(r.loop);const stride=Math.max(1,Math.floor(r.loop.length/120));return {points:r.poly,circle,sample:circle?null:r.loop.filter((_,i)=>i%stride===0)}});
 const warnings=[];if(parts.regions.slice(1).some(r=>r.count>main.count*.08))warnings.push('Multiple disconnected profiles: only the largest is traced. Crop individual parts.');
 if(candidates.length>10)warnings.push('More than ten candidate openings; only the largest ten are shown.');
 return {width:w,height:h,outer,box,holes,threshold,gap,warnings,repair};
}

 // Compare multiple line thresholds and bounded gap repairs. Favor repeatable silhouettes and compact, supported openings.
function agreement(a,b){const x=Math.max(a.box.x,b.box.x),y=Math.max(a.box.y,b.box.y),X=Math.min(a.box.x+a.box.w,b.box.x+b.box.w),Y=Math.min(a.box.y+a.box.h,b.box.y+b.box.h);return Math.max(0,X-x)*Math.max(0,Y-y)/(a.box.w*a.box.h+b.box.w*b.box.h-Math.max(0,X-x)*Math.max(0,Y-y))}
function similarHole(a,b){const A=bounds2(a.points),B=bounds2(b.points);return Math.hypot(A.x+A.w/2-B.x-B.w/2,A.y+A.h/2-B.y-B.h/2)<Math.max(2,Math.min(A.w,A.h,B.w,B.h)*.22)&&Math.abs(area(a.points)-area(b.points))/Math.max(area(a.points),area(b.points))<.32}
function recognizeOpenings(q){q.holes=q.holes.map(({sample,...h})=>({...h,slot:h.circle||!sample?null:fitSlot(sample,1)}));return q}
export function traceDrawing(gray,w,h,threshold=120,gap=2,auto=true){
 if(!auto)return recognizeOpenings(tracePass(gray,w,h,threshold,gap,0));
 const thresholds=[...new Set([threshold,85,120,150,180,200,210,220])];const results=[];
 for(const t of thresholds)for(const repair of [0,1]){try{const q=tracePass(gray,w,h,t,gap,repair);results.push(q)}catch{}}
 if(!results.length)throw Error('No closed profile found. Crop to a single view, adjust line darkness or use manual mode.');
 const peersOf=q=>results.filter(p=>agreement(q,p)>.85&&Math.abs(area(q.outer)-area(p.outer))/Math.max(area(q.outer),area(p.outer))<.15);
 for(const q of results){const peers=peersOf(q);q.support=new Set(peers.map(p=>p.threshold)).size;q.stableHoles=q.holes.filter(h=>new Set(peers.filter(p=>p.holes.some(k=>similarHole(h,k))).map(p=>p.threshold)).size>=2).length;}
 const stable=results.filter(q=>q.support>=2),pool=stable.length?stable:results;
 const largest=Math.max(...pool.map(q=>area(q.outer))),full=pool.filter(q=>area(q.outer)>=largest*.88);
 const useful=full.filter(q=>q.stableHoles>0&&q.stableHoles>=Math.ceil(q.holes.length*.75));
 const preferred=useful.length?useful:full;
 preferred.sort((a,b)=>a.threshold-b.threshold||a.repair-b.repair||b.stableHoles-a.stableHoles||area(b.outer)-area(a.outer));
 const best=preferred[0];results.sort((a,b)=>b.support-a.support||a.threshold-b.threshold||a.repair-b.repair);
 best.warnings=[...best.warnings];if(best.support<2)best.warnings.push('Contour has limited agreement across thresholds. Inspect before building.');if(!best.holes.length)best.warnings.push('No openings detected: verify or adjust the trace.');
 best.alternatives=results.filter(q=>q!==best).filter((q,i,a)=>a.findIndex(p=>agreement(q,p)>.96&&q.holes.length===p.holes.length)===i).slice(0,5).map(({outer,box,holes,threshold,gap,repair,warnings,support,stableHoles})=>({outer,box,holes,threshold,gap,repair,warnings,support,stableHoles}));
 best.alternatives.forEach(recognizeOpenings);return recognizeOpenings(best);
}
