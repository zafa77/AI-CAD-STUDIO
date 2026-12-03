// RC8 procedural ground truth (no external image): a plate drawn as a thick outer outline, a
// thinner nested contour (pocket/step boundary) and a triangular opening inside it. Centre lines,
// a dimension line and a leader that touches the opening split the nested region into several
// white cells and notch the opening, which is what defeated earlier releases.
const segDist=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)};
function roundRect(x0,y0,x1,y1,r,n=12){const p=[],c=[[x1-r,y0+r,-Math.PI/2],[x1-r,y1-r,0],[x0+r,y1-r,Math.PI/2],[x0+r,y0+r,Math.PI]];for(const [cx,cy,a0] of c)for(let i=0;i<=n;i++){const a=a0+i*Math.PI/2/n;p.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])}return p}
export function nestedAnnotatedFixture(annotated=true){
 const w=320,h=280,gray=new Uint8Array(w*h).fill(255);
 const outer=roundRect(30,30,290,250,26),inner=roundRect(62,62,258,218,18),tri=[[160,95],[205,185],[115,185]];
 const strokes=[[outer,1.6],[inner,1.0],[tri,1.0]];
 // Centre lines are dash-dot (as in ISO 128); the two dimension lines run solid from the nested
 // contour to the opening and split the nested floor into separate cells; the leader touches the apex.
 const dashDot=(a,b)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/L,(b[1]-a[1])/L],out=[];for(let s=0;s<L;s+=20){const e=Math.min(L,s+12);out.push([[a[0]+u[0]*s,a[1]+u[1]*s],[a[0]+u[0]*e,a[1]+u[1]*e]]);if(s+16<L)out.push([[a[0]+u[0]*(s+15),a[1]+u[1]*(s+15)],[a[0]+u[0]*(s+16),a[1]+u[1]*(s+16)]])}return out};
 const lines=annotated?[...dashDot([160,14],[160,266]),...dashDot([14,140],[306,140]),[[63,150],[132,150]],[[188,150],[257,150]],[[160,70],[160,96]]]:[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let ink=false;
  for(const [poly,half] of strokes){for(let i=0;i<poly.length&&!ink;i++)if(segDist(x,y,poly[i],poly[(i+1)%poly.length])<=half)ink=true;if(ink)break}
  if(!ink)for(const [a,b] of lines)if(segDist(x,y,a,b)<=.6){ink=true;break}
  if(ink)gray[y*w+x]=0}
 return {gray,w,h,truth:{outer,inner,triangle:tri}};
}
