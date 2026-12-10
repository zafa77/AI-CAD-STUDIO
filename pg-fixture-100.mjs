// Test fixture for photogrammetry: ray-traced photos of textured solids on a textured table, with known cameras.
// Units: mm. World Z up, table at z = 0. Camera convention as photo-scan-100: x_c = R X + t, pixel = f * x_c/z_c * max(w,h) + centre, y down.
const hash=(x,y,z)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,1274126177)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296};
const sm=t=>t*t*(3-2*t);
function noise3(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),fx=sm(x-X),fy=sm(y-Y),fz=sm(z-Z);let s=0;for(let d=0;d<8;d++){const dx=d&1,dy=d>>1&1,dz=d>>2&1;s+=hash(X+dx,Y+dy,Z+dz)*(dx?fx:1-fx)*(dy?fy:1-fy)*(dz?fz:1-fz)}return s}
export function texture(x,y,z,sc){let v=0,a=1,n=0;for(let o=0;o<3;o++){v+=a*noise3(x*sc+o*17.3,y*sc,z*sc);n+=a;a*=.55;sc*=2.3}v/=n;const c=Math.max(0,Math.min(1,(v-.32)/.36));return c}
// axis-aligned box slab test -> [t0, t1, axis0, sign0, axis1, sign1] or null
function slab(o,d,b){let t0=-1e18,t1=1e18,a0=-1,s0=0,a1=-1,s1=0;for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-12){if(o[k]<b[0][k]||o[k]>b[1][k])return null;continue}let ta=(b[0][k]-o[k])/d[k],tb=(b[1][k]-o[k])/d[k],sa=-1,sb=1;if(ta>tb){[ta,tb]=[tb,ta];sa=1;sb=-1}if(ta>t0){t0=ta;a0=k;s0=sa}if(tb<t1){t1=tb;a1=k;s1=sb}}return t0<=t1?[t0,t1,a0,s0,a1,s1]:null}
// Box with an open pocket in its top face (a concavity a visual hull cannot see).
export function pocketBox(sx=60,sy=40,sz=30,px=30,py=20,pd=18){const B=[[-sx/2,-sy/2,0],[sx/2,sy/2,sz]],P=[[-px/2,-py/2,sz-pd],[px/2,py/2,sz+1]];
 return {flat:false,size:[sx,sy,sz],volume:sx*sy*sz-px*py*pd,pocket:{px,py,pd,sz},hit(o,d){const a=slab(o,d,B);if(!a||a[1]<1e-6)return null;const p=pd>0?slab(o,d,P):null;let t=a[0],ax=a[2],sg=a[3];
  if(p&&t>=p[0]&&t<p[1]){// entered through the pocket opening: next solid surface is where the ray leaves the pocket
   if(p[1]>=a[1])return null;t=p[1];ax=p[4];sg=-p[5]}if(t<1e-6)return null;const n=[0,0,0];n[ax]=sg;return {t,n}}}}
// Lambert shading with a soft key light; the textures carry the photogrammetric signal.
export function renderView(obj,{az,el,dist=260,target=[0,0,10],w=480,h=360,f=.8}){const ca=Math.cos(az*Math.PI/180),sa=Math.sin(az*Math.PI/180),ce=Math.cos(el*Math.PI/180),se=Math.sin(el*Math.PI/180);
 const eye=[target[0]+dist*ce*ca,target[1]+dist*ce*sa,target[2]+dist*se],fw=norm(sub(target,eye)),rt=norm(cross(fw,[0,0,1])),dn=cross(fw,rt),R=[rt,dn,fw],t=R.map(r=>-dot(r,eye)),s=Math.max(w,h),L=norm([.4,-.3,1]);
 const rgba=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=(x+.5-w/2)/s/f,v=(y+.5-h/2)/s/f,d=norm([rt[0]*u+dn[0]*v+fw[0],rt[1]*u+dn[1]*v+fw[1],rt[2]*u+dn[2]*v+fw[2]]);let c=[200,200,205];
  const hit=obj.hit(eye,d),tg=d[2]<0?-eye[2]/d[2]:Infinity;if(hit&&hit.t<tg){const P=[eye[0]+d[0]*hit.t,eye[1]+d[1]*hit.t,eye[2]+d[2]*hit.t],a=obj.flat?.15:texture(P[0],P[1],P[2],.18),sh=.35+.65*Math.max(0,dot(hit.n,L));c=[(70+150*a)*sh,(40+120*a)*sh,(30+90*a)*sh]}
  else if(tg<Infinity&&tg<2000){const P=[eye[0]+d[0]*tg,eye[1]+d[1]*tg,0],a=texture(P[0],P[1],0,.12),sh=.9;c=[(60+180*a)*sh,(70+175*a)*sh,(80+165*a)*sh]}
  const i=4*(y*w+x);rgba[i]=c[0];rgba[i+1]=c[1];rgba[i+2]=c[2];rgba[i+3]=255}
 return {rgba,w,h,cam:{R,t,f},eye}}
export function orbitViews(obj,{n=12,els=[30,55],w=480,h=360,f=.8,dist=260}={}){const out=[];for(const el of els)for(let i=0;i<n;i++)out.push(renderView(obj,{az:i*360/n+(el>40?15:0),el,w,h,f,dist}));return out}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)};
// RC21 turntable: fixed camera, the object turned by `rot` degrees about the vertical axis on a plain desk
// (texture and shading move with the object; the desk and an optional textured wall behind stay still).
// shake: hand-held phone, the eye wanders up to ±shake mm and the aim point up to ±shake/2 mm (deterministic per rotation)
export function renderTurntable(obj,{rot,el=35,dist=220,target=[0,0,12],w=480,h=360,f=.8,desk=25,wall=true,shake=0}){const ca=1,sa=0,ce=Math.cos(el*Math.PI/180),se=Math.sin(el*Math.PI/180),jit=k=>shake*(2*(((Math.sin((rot+1)*12.9898+k*78.233)*43758.5453)%1+1)%1)-1);
 target=[target[0]+jit(4)/2,target[1]+jit(5)/2,target[2]+jit(6)/2];const eye=[target[0]+dist*ce*ca+jit(1),target[1]+dist*ce*sa+jit(2),target[2]+dist*se+jit(3)],fw=norm(sub(target,eye)),rt=norm(cross(fw,[0,0,1])),dn=cross(fw,rt),s=Math.max(w,h),L=norm([.5,-.4,1]),c=Math.cos(-rot*Math.PI/180),sn=Math.sin(-rot*Math.PI/180),toObj=v=>[c*v[0]-sn*v[1],sn*v[0]+c*v[1],v[2]],toWorld=v=>[c*v[0]+sn*v[1],-sn*v[0]+c*v[1],v[2]];
 const rgba=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=(x+.5-w/2)/s/f,v=(y+.5-h/2)/s/f,d=norm([rt[0]*u+dn[0]*v+fw[0],rt[1]*u+dn[1]*v+fw[1],rt[2]*u+dn[2]*v+fw[2]]);let col=[desk,desk,desk+3];
  const hit=obj.hit(toObj(eye),toObj(d)),tg=d[2]<0?-eye[2]/d[2]:Infinity,tw=wall&&d[0]<0?(-150-eye[0])/d[0]:Infinity;
  if(hit&&hit.t<tg&&hit.t<tw){const P=toObj([eye[0]+d[0]*hit.t,eye[1]+d[1]*hit.t,eye[2]+d[2]*hit.t]),a=obj.flat?.15:texture(P[0],P[1],P[2],.18),sh=.35+.65*Math.max(0,dot(toWorld(hit.n),L));col=[(70+150*a)*sh,(40+120*a)*sh,(30+90*a)*sh]}
  else if(tw<tg){const P=[eye[0]+d[0]*tw,eye[1]+d[1]*tw,eye[2]+d[2]*tw],a=texture(0,P[1],P[2],.1);col=[120+100*a,120+90*a,110+80*a]}
  const i=4*(y*w+x);rgba[i]=col[0];rgba[i+1]=col[1];rgba[i+2]=col[2];rgba[i+3]=255}
 return {rgba,w,h,cam:{f},eye,rot}}
