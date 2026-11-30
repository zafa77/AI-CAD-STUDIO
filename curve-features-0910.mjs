// Constrained least squares circle with fixed endpoints.
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function arcFeatures(p,tol){
 if(p.length<4||!(tol>0))return null;
 const a=p[0],b=p.at(-1),chord=distance(a,b);if(chord<tol*3)return null;
 const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],n=[-(b[1]-a[1])/chord,(b[0]-a[0])/chord];
 let xx=0,xy=0;for(const [x,y] of p.slice(1,-1)){const u=x-m[0],v=y-m[1],z=2*(u*n[0]+v*n[1]);xx+=z*z;xy+=z*(u*u+v*v-chord*chord/4)}
 if(xx<1e-10)return null;const k=xy/xx,c=[m[0]+k*n[0],m[1]+k*n[1]],r=distance(a,c);if(!Number.isFinite(r)||r<tol*2||r>chord*25)return null;
 const angles=p.map(q=>Math.atan2(q[1]-c[1],q[0]-c[0])),steps=angles.slice(1).map((v,i)=>Math.atan2(Math.sin(v-angles[i]),Math.cos(v-angles[i]))),sweep=steps.reduce((s,v)=>s+v,0),sign=Math.sign(sweep);
 if(!sign||Math.abs(sweep)>.5+Math.PI||Math.abs(sweep)<.19||steps.some(v=>sign*v<-.035))return null;
 const maxStep=Math.max(...steps.map(Math.abs)),sag=r*(1-Math.cos(Math.abs(sweep)/2)),err=Math.max(...p.map(q=>Math.abs(distance(q,c)-r))),chordSag=r*(1-Math.cos(maxStep/2));
 return {center:c,radius:r,startAngle:angles[0],sweep,mid:[c[0]+r*Math.cos(angles[0]+sweep/2),c[1]+r*Math.sin(angles[0]+sweep/2)],end:b,err:err/tol,sag:sag/tol,chordSag:chordSag/tol,maxStep};
}
export function acceptsArc(a,p){return !!a&&a.err<=p.error&&a.sag>=p.sag&&a.chordSag<=p.chordSag&&a.maxStep<=1.05}
