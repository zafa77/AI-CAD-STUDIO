// RC20: isometric (or any parallel-projection) drawing -> 3D, semi-automatic.
// A parallel projection maps every plane of the part affinely onto the drawing. Once the user marks the origin and one
// known edge along X, Y and Z, any click on a face whose plane is known (z = h, y = c or x = c) is turned back into true
// mm coordinates. Features (prisms on those planes, vertical holes) become an ordinary CAD plan for the kernel.

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add2=(a,b)=>[a[0]+b[0],a[1]+b[1]],mul=(a,k)=>[a[0]*k,a[1]*k],len=a=>Math.hypot(a[0],a[1]);

// origin O (px); X/Y/Z: {point:[px,py], length:mm|null}. Missing lengths take the X scale (true isometric drawing).
export function axesFrom({O,X,Y,Z}){if(!O||!X?.point||!Y?.point||!Z?.point)throw Error('Mark the origin and one edge along X, Y and Z.');
 const d={X:sub(X.point,O),Y:sub(Y.point,O),Z:sub(Z.point,O)};if(Object.values(d).some(v=>len(v)<8))throw Error('Each axis edge must be at least 8 px long on the drawing.');
 if(!(X.length>0))throw Error('Enter the real length of the X edge (mm).');const k=len(d.X)/X.length,scale=(v,L)=>mul(v,(L>0?len(v)/L:k)/len(v));
 const ax={O,ex:mul(d.X,1/X.length),ey:scale(d.Y,Y.length),ez:scale(d.Z,Z.length)};
 const det=(a,b)=>a[0]*b[1]-a[1]*b[0];for(const [a,b] of [[ax.ex,ax.ey],[ax.ex,ax.ez],[ax.ey,ax.ez]])if(Math.abs(det(a,b))<.05*len(a)*len(b))throw Error('Two axes are almost parallel on the drawing; mark edges along three different directions.');
 return ax}
export function project(ax,[x,y,z]){return add2(ax.O,add2(add2(mul(ax.ex,x),mul(ax.ey,y)),mul(ax.ez,z)))}
// plane: {n:'z'|'y'|'x', at:mm}. Returns plane coordinates [a,b]: z-plane (x,y), y-plane (x,z), x-plane (y,z).
const basis=n=>n==='z'?['ex','ey','ez']:n==='y'?['ex','ez','ey']:['ey','ez','ex'];
export function toPlane(ax,P,{n,at}){const [A,B,N]=basis(n),r=sub(sub(P,ax.O),mul(ax[N],at)),a=ax[A],b=ax[B],D=a[0]*b[1]-a[1]*b[0];if(Math.abs(D)<1e-9)throw Error('This plane is seen edge-on in the drawing.');return [(r[0]*b[1]-r[1]*b[0])/D,(a[0]*r[1]-a[1]*r[0])/D]}
export function fromPlane([a,b],{n,at}){return n==='z'?[a,b,at]:n==='y'?[a,at,b]:[at,a,b]}
export function circle3(p,q,r){const ax=p[0],ay=p[1],bx=q[0],by=q[1],cx=r[0],cy=r[1],d=2*(ax*(by-cy)+bx*(cy-ay)+cx*(ay-by));if(Math.abs(d)<1e-9)return null;
 const s1=ax*ax+ay*ay,s2=bx*bx+by*by,s3=cx*cx+cy*cy,ux=(s1*(by-cy)+s2*(cy-ay)+s3*(ay-by))/d,uy=(s1*(cx-bx)+s2*(ax-cx)+s3*(bx-ax))/d;return {c:[ux,uy],r:Math.hypot(ax-ux,ay-uy)}}
// arc from p through m to q, as points after p (q included)
export function arcPoints(p,m,q,stepDeg=10){const C=circle3(p,m,q);if(!C)return [q];const an=v=>Math.atan2(v[1]-C.c[1],v[0]-C.c[0]),a0=an(p),am=an(m),a1=an(q),norm=x=>((x%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
 let sweep=norm(a1-a0);if(norm(am-a0)>sweep)sweep-=2*Math.PI;const n=Math.max(2,Math.ceil(Math.abs(sweep)/(stepDeg*Math.PI/180))),out=[];for(let i=1;i<=n;i++){const a=a0+sweep*i/n;out.push(i===n?q:[C.c[0]+C.r*Math.cos(a),C.c[1]+C.r*Math.sin(a)])}return out}
// path: [{pt:[a,b]}, {mid:[a,b],pt:[a,b]}, ...] in plane mm; closed implicitly.
export function pathPolygon(path){if(path.length<3&&!(path.length>=2&&path.some(s=>s.mid)))throw Error('An outline needs at least 3 points (or 2 with an arc).');const pts=[path[0].pt];
 for(let i=1;i<=path.length;i++){const s=path[i%path.length],prev=pts[pts.length-1];if(i===path.length&&!s.mid&&s===path[0])break;if(s.mid)pts.push(...arcPoints(prev,s.mid,s.pt));else pts.push(s.pt)}
 if(Math.hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<1e-6)pts.pop();
 const r=pts.map(p=>[Math.round(p[0]*100)/100,Math.round(p[1]*100)/100]).filter((p,i,a)=>{const q=a[(i+a.length-1)%a.length];return i===0||p[0]!==q[0]||p[1]!==q[1]});
 if(r.length>124){const k=Math.ceil(r.length/124);return r.filter((_,i)=>i%k===0)}return r}

// features: {kind:'prism', plane:'z'|'y'|'x', from, to, path} | {kind:'hole', from, to, centre:[x,y], d}
export function isoProgram(features){const prisms=features.filter(f=>f.kind==='prism'),holes=features.filter(f=>f.kind==='hole');if(!prisms.length)throw Error('Add at least one solid feature before building.');
 const steps=[];let n=0;const id=()=>'s'+(++n),st=(op,args=[],refs=[],points=[])=>{const s={id:id(),op,args,refs,points};steps.push(s);return s.id};
 const solids=prisms.map(f=>{const H=f.to-f.from;if(!(H>0))throw Error('Each solid needs "to" greater than "from".');const e=st('extrude',[+H.toFixed(3)],[],pathPolygon(f.path));
  if(f.plane==='z')return f.from?st('translate',[0,0,f.from],[e]):e;
  if(f.plane==='y'){const r=st('rotate',[90,0,0,0,1,0,0],[e]);return st('translate',[0,f.to,0],[r])}
  const r1=st('rotate',[90,0,0,0,1,0,0],[e]),r2=st('rotate',[90,0,0,0,0,0,1],[r1]);return f.from?st('translate',[f.from,0,0],[r2]):r2});
 let body=solids[0];for(const s of solids.slice(1))body=st('add',[],[body,s]);
 for(const h of holes){const H=h.to-h.from;if(!(H>0)||!(h.d>0))throw Error('A hole needs a diameter and "to" greater than "from".');const c=st('cylinder',[+h.d.toFixed(3),+H.toFixed(3)]),t=st('translate',[+h.centre[0].toFixed(3),+h.centre[1].toFixed(3),h.from],[c]);body=st('cut',[],[body,t])}
 return {type:'program',params:{},steps,result:body}}
// 3D outline of a feature for the live overlay: list of 3D polylines
export function featureWire(f){if(f.kind==='hole'){const ring=z=>Array.from({length:37},(_,i)=>[f.centre[0]+f.d/2*Math.cos(i*Math.PI/18),f.centre[1]+f.d/2*Math.sin(i*Math.PI/18),z]);return [ring(f.from),ring(f.to)]}
 const P=pathPolygon(f.path),lo=P.map(p=>fromPlane(p,{n:f.plane,at:f.from})),hi=P.map(p=>fromPlane(p,{n:f.plane,at:f.to}));return [[...lo,lo[0]],[...hi,hi[0]],...lo.map((p,i)=>[p,hi[i]])]}
