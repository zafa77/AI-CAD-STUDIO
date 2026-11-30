import {fitCurvePath,fitFullCircle} from './curve-fit-0910.mjs';
const pdist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const parea=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0))/2;
export function capsulePath(center,length,width,angle){
 const r=width/2,l=(length-width)/2,u=[Math.cos(angle),Math.sin(angle)],v=[-u[1],u[0]],at=(x,y)=>[center[0]+u[0]*x+v[0]*y,center[1]+u[1]*x+v[1]*y],start=at(l,-r);
 return {start,segments:[{kind:'arc',center:at(l,0),radius:r,startAngle:angle-Math.PI/2,sweep:Math.PI,mid:at(l+r,0),end:at(l,r)},{kind:'line',end:at(-l,r)},{kind:'arc',center:at(-l,0),radius:r,startAngle:angle+Math.PI/2,sweep:Math.PI,mid:at(-l-r,0),end:at(-l,-r)},{kind:'line',end:start}],arcs:2,lines:2};
}
export function fitSlot(points,tol=1){
 if(points.length<10||!Number.isFinite(tol)||tol<=0)return null;
 let best=null;const angles=[];for(let i=0;i<180;i+=3)angles.push(i*Math.PI/180);
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];if(pdist(a,b)>tol*4)angles.push(Math.atan2(b[1]-a[1],b[0]-a[0]))}
 function evaluate(angle){const c=Math.cos(angle),s=Math.sin(angle),p=points.map(([x,y])=>[x*c+y*s,-x*s+y*c]);const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);const X=Math.max(...xs),x=Math.min(...xs),Y=Math.max(...ys),y=Math.min(...ys),length=X-x,width=Y-y,r=width/2,l=(length-width)/2;
 if(width<tol*5||length<width*1.22)return;const cx=(X+x)/2,cy=(Y+y)/2,err=p.map(([a,b])=>Math.abs(Math.hypot(Math.max(0,Math.abs(a-cx)-l),b-cy)-r)),rms=Math.sqrt(err.reduce((a,b)=>a+b*b,0)/err.length),max=Math.max(...err);const ref=2*l*width+Math.PI*r*r,areaError=Math.abs(parea(points)-ref)/ref;
 if(max>Math.max(tol*1.9,width*.045)||rms>Math.max(tol*.9,width*.023)||areaError>.16)return;
 const ellipseRms=Math.sqrt(p.reduce((acc,[a,b])=>acc+((Math.hypot((a-cx)/(length/2),(b-cy)/r)-1)*r)**2,0)/p.length);if(rms>ellipseRms*1.3)return;const count=[0,0];for(const [a,b] of p){if(a-cx>l+r*.25)count[0]++;if(a-cx< -l-r*.25)count[1]++}if(count.some(n=>n<2))return;
 const score=rms+areaError*width*.15;if(!best||score<best.score)best={center:[cx*c-cy*s,cx*s+cy*c],length,width,angle,score,rms,areaError};}
 angles.forEach(evaluate);if(best){const a=best.angle;for(let i=-6;i<=6;i++)evaluate(a+i*Math.PI/360)}
 return best;
}
export function fitProfile(points,tol=1){
 const circle=fitFullCircle(points,tol);if(circle){const c=[circle.cx,circle.cy],r=circle.r,start=[c[0]+r,c[1]],opposite=[c[0]-r,c[1]];return {start,segments:[{kind:'arc',center:c,radius:r,startAngle:0,sweep:Math.PI,mid:[c[0],c[1]+r],end:opposite},{kind:'arc',center:c,radius:r,startAngle:Math.PI,sweep:Math.PI,mid:[c[0],c[1]-r],end:start}],arcs:2,lines:0,kind:'circle'}}
 const slot=fitSlot(points,tol);if(slot)return {...capsulePath(slot.center,slot.length,slot.width,slot.angle),kind:'slot',slot};
 return {...fitCurvePath(points,tol),kind:'general'};
}
export function slotPoints(center,length,width,angle){const p=capsulePath(center,length,width,angle),out=[p.start];for(const s of p.segments){if(s.kind==='arc'){for(let i=1;i<12;i++){const a=s.startAngle+s.sweep*i/12;out.push([s.center[0]+s.radius*Math.cos(a),s.center[1]+s.radius*Math.sin(a)])}}out.push(s.end)}return out.slice(0,-1)}
