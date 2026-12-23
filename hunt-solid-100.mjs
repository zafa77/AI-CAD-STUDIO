// Point membership of a validated program, from its steps (independent of OpenCascade). bodies(spec) -> [{n, has(p)}]
export function bodies(spec){const by=new Map(spec.steps.map(s=>[s.id,s]));const E=1e-9;
 const pin=(P,u,v)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [a,b]=P[i],[d,e]=P[j];if((b>v)!==(e>v)&&u<(d-a)*(v-b)/(e-b)+a)c=!c}return c};
 const rot=(p,deg,c,ax)=>{const L=Math.hypot(...ax),k=ax.map(x=>x/L),t=deg*Math.PI/180,C=Math.cos(t),S=Math.sin(t),v=p.map((x,i)=>x-c[i]),d=k[0]*v[0]+k[1]*v[1]+k[2]*v[2],x=[k[1]*v[2]-k[2]*v[1],k[2]*v[0]-k[0]*v[2],k[0]*v[1]-k[1]*v[0]];return v.map((q,i)=>q*C+x[i]*S+k[i]*d*(1-C)+c[i])};
 const F=id=>{const s=by.get(id),a=s.args,r=(s.refs||[]);switch(s.op){
  case 'box':return p=>Math.abs(p[0])<=a[0]/2&&Math.abs(p[1])<=a[1]/2&&p[2]>=0&&p[2]<=a[2];
  case 'cylinder':return p=>p[2]>=0&&p[2]<=a[1]&&Math.hypot(p[0],p[1])<=a[0]/2;
  case 'cone':return p=>p[2]>=0&&p[2]<=a[1]&&Math.hypot(p[0],p[1])<=a[0]/2*(1-p[2]/a[1]);
  case 'frustum':return p=>p[2]>=0&&p[2]<=a[2]&&Math.hypot(p[0],p[1])<=(a[0]+(a[1]-a[0])*p[2]/a[2])/2;
  case 'sphere':return p=>Math.hypot(...p)<=a[0]/2;
  case 'revolve':return p=>pin(s.points,Math.hypot(p[0],p[1]),p[2]);
  case 'extrude':return p=>p[2]>=0&&p[2]<=a[0]&&pin(s.points,p[0],p[1]);
  case 'translate':{const f=F(r[0]);return p=>f([p[0]-a[0],p[1]-a[1],p[2]-a[2]])}
  case 'rotate':{const f=F(r[0]);return p=>f(rot(p,-a[0],a.slice(1,4),a.slice(4,7)))}
  case 'add':{const f=F(r[0]),g=F(r[1]);return p=>f(p)||g(p)}
  case 'cut':{const f=F(r[0]),g=F(r[1]);return p=>f(p)&&!g(p)}
  case 'compound':{const f=r.map(F);return p=>f.some(g=>g(p))}
  case 'linearPattern':{const f=F(r[0]);return p=>{for(let i=0;i<a[0];i++)if(f([p[0]-i*a[1],p[1]-i*a[2],p[2]-i*a[3]]))return true;return false}}
  case 'circularPattern':{const f=F(r[0]);return p=>{for(let i=0;i<a[0];i++)if(f(rot(p,-a[1]*i/a[0],[0,0,0],[0,0,1])))return true;return false}}
  default:throw Error('op '+s.op)}};
 const top=[];const walk=id=>{const s=by.get(id);if(s.op==='compound'&&!s.name)s.refs.forEach(walk);else top.push({n:s.name||id,has:F(id)})};walk(spec.result);return top}
export const anyOf=B=>p=>B.some(b=>b.has(p));
/** Solid intervals [from,to] along the ray o + t*d (d unit), 0..len. */
export function spans(has,o,d,len=300,step=.05){const at=t=>has(o.map((v,i)=>v+t*d[i])),out=[];let on=null,prev=at(1e-7);if(prev)on=0;for(let t=step;t<=len+1e-9;t+=step){const c=at(t);if(c!==prev){let a=t-step,b=t;for(let i=0;i<30;i++){const m=(a+b)/2;at(m)===prev?a=m:b=m}const x=(a+b)/2;if(c)on=x;else{out.push([on,x]);on=null}prev=c}}if(on!==null)out.push([on,len]);return out.map(v=>v.map(x=>Math.round(x*1000)/1000))}
/** Free length through p along ±d until material: the hole width / gap at a point that is empty. */
export function gap(has,p,d,max=200){const L=Math.hypot(...d);d=d.map(v=>v/L);const f=s=>{for(let t=.02;t<max;t+=.02)if(has(p.map((v,i)=>v+s*t*d[i]))){let a=t-.02,b=t;for(let i=0;i<30;i++){const m=(a+b)/2;has(p.map((v,i)=>v+s*m*d[i]))?b=m:a=m}return (a+b)/2}return Infinity};return Math.round((f(1)+f(-1))*1000)/1000}
export const thick=(has,p,d,max=200)=>gap(q=>!has(q),p,d,max);
