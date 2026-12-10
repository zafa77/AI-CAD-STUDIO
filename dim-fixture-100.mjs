// RC19 test fixture. Raster drawing: part + dimensions in the same line width (optionally coloured dimensions)
export function dimDrawing({sw=3,colour=null,leader=false,tangent=false,dims=true}={}){const w=700,h=600,rgba=new Uint8ClampedArray(w*h*4).fill(255);
 const put=(x,y,c)=>{if(x<0||y<0||x>=w||y>=h)return;const i=4*(y*w+x);rgba[i]=c[0];rgba[i+1]=c[1];rgba[i+2]=c[2]};
 const seg=(a,b,c)=>{const x0=Math.floor(Math.min(a[0],b[0])-sw),x1=Math.ceil(Math.max(a[0],b[0])+sw),y0=Math.floor(Math.min(a[1],b[1])-sw),y1=Math.ceil(Math.max(a[1],b[1])+sw),dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/L));if(Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)<=sw/2)put(x,y,c)}};
 const tri=(tip,dir,c,len=18,wid=7)=>{const [ux,uy]=dir,b=[tip[0]-ux*len,tip[1]-uy*len],p=[b[0]-uy*wid,b[1]+ux*wid],q=[b[0]+uy*wid,b[1]-ux*wid];const P=[tip,p,q];for(let y=Math.floor(Math.min(...P.map(v=>v[1]))) ;y<=Math.max(...P.map(v=>v[1]));y++)for(let x=Math.floor(Math.min(...P.map(v=>v[0])));x<=Math.max(...P.map(v=>v[0]));x++){const s=(A,B)=>(B[0]-A[0])*(y-A[1])-(B[1]-A[1])*(x-A[0]),d1=s(tip,p),d2=s(p,q),d3=s(q,tip);if((d1>=0&&d2>=0&&d3>=0)||(d1<=0&&d2<=0&&d3<=0))put(x,y,c)}};
 const circ=(cx,cy,R,c)=>{for(let y=cy-R-sw;y<=cy+R+sw;y++)for(let x=cx-R-sw;x<=cx+R+sw;x++)if(Math.abs(Math.hypot(x-cx,y-cy)-R)<=sw/2)put(x,y,c)};
 const SEG={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcfgd'};
 const text=(s,x,y,c,H=18)=>{const W=H*.55;for(const ch of s){const o={a:[[0,0],[W,0]],b:[[W,0],[W,H/2]],c:[[W,H/2],[W,H]],d:[[0,H],[W,H]],e:[[0,H/2],[0,H]],f:[[0,0],[0,H/2]],g:[[0,H/2],[W,H/2]]};for(const k of SEG[ch])seg([x+o[k][0][0],y+o[k][0][1]],[x+o[k][1][0],y+o[k][1][1]],c);x+=W+7}};
 const K=[0,0,0],D=colour||K,L=150,T=120,R=450,B=320;
 seg([L,T],[R,T],K);seg([R,T],[R,B],K);seg([R,B],[L,B],K);seg([L,B],[L,T],K);circ(300,220,35,K);
 if(tangent){circ(580,470,40,K);seg([580,430],[380,430],K);seg([620,470],[620,560],K)}
 if(dims){
 // width dimension below: extension lines continue the vertical edges
 seg([L,B],[L,B+75],D);seg([R,B],[R,B+75],D);seg([L+18,B+65],[R-18,B+65],D);tri([L,B+65],[-1,0],D);tri([R,B+65],[1,0],D);text('300',275,B+38,D);
 // height dimension at right
 seg([R,T],[R+75,T],D);seg([R,B],[R+75,B],D);seg([R+65,T+18],[R+65,B-18],D);tri([R+65,T],[0,-1],D);tri([R+65,B],[0,1],D);text('200',R+75,210,D);
 }
 if(leader){const a=Math.PI/4,tip=[300+35*Math.cos(a),220-35*Math.sin(a)];tri(tip,[-Math.cos(a),Math.sin(a)],D);seg([tip[0]+18*Math.cos(a),tip[1]-18*Math.sin(a)],[tip[0]+60*Math.cos(a),tip[1]-60*Math.sin(a)],D);text('70',tip[0]+62*Math.cos(a)+4,tip[1]-60*Math.sin(a)-22,D)}
 const gray=new Uint8Array(w*h);for(let i=0;i<w*h;i++)gray[i]=Math.round(.299*rgba[4*i]+.587*rgba[4*i+1]+.114*rgba[4*i+2]);return {rgba,gray,w,h,part:{x:L,y:T,w:R-L,h:B-T}}}
