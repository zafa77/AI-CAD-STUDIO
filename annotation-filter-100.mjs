// RC19: separate dimensions from part outlines without relying on line weight.
// 1. Colour: when the drawing uses several ink colours, keep one colour layer for the part (auto: black / darkest).
// 2. Structure: a filled arrowhead + a straight shaft is a dimension or leader. The arrowheads, shafts, extension lines
//    (one short free overshoot, one long side up to the part) and the small text components next to the shafts are erased.

// ---------- colour layers ----------
const HUES=['red','orange','yellow','green','cyan','blue','purple','magenta'];
const hueName=h=>h<15||h>=345?'red':h<45?'orange':h<70?'yellow':h<165?'green':h<200?'cyan':h<255?'blue':h<290?'purple':'magenta';
function hsv(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),c=mx-mn;let h=0;if(c){if(mx===r)h=((g-b)/c+6)%6;else if(mx===g)h=(b-r)/c+2;else h=(r-g)/c+4;h*=60}return [h,c,mx]}
// Groups ink pixels into 'black' (achromatic) and named hues. Returns groups with >= 4 % of the ink.
export function inkColours(rgba,w,h){const n=w*h;let bg=0;{const hist=new Uint32Array(256);for(let i=0;i<n;i+=7)hist[Math.round(.299*rgba[4*i]+.587*rgba[4*i+1]+.114*rgba[4*i+2])]++;let best=0;for(let v=0;v<256;v++)if(hist[v]>best){best=hist[v];bg=v}}
 const label=new Uint8Array(n),count=new Map();let ink=0;
 for(let i=0;i<n;i++){const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2],y=.299*r+.587*g+.114*b,[hh,c]=hsv(r,g,b);let k=0;
  if(c>=70&&(Math.abs(y-bg)>25||c>=110))k=1+HUES.indexOf(hueName(hh));else if(y<bg-60)k=9;if(k){label[i]=k;ink++;count.set(k,(count.get(k)||0)+1)}}
 const groups=[...count].filter(([,c])=>c>=.04*ink).map(([k,c])=>({key:k===9?'black':HUES[k-1],share:c/ink,code:k})).sort((a,b)=>b.share-a.share);
 return {groups,label,ink}}
// Gray image keeping only the chosen colour group (others become background). choice: 'auto' | 'all' | colour key.
export function colourLayer(rgba,w,h,choice='auto'){const info=inkColours(rgba,w,h),gray=new Uint8Array(w*h);for(let i=0;i<gray.length;i++)gray[i]=Math.round(.299*rgba[4*i]+.587*rgba[4*i+1]+.114*rgba[4*i+2]);
 if(choice==='all'||info.groups.length<2)return {gray,groups:info.groups,used:'all'};
 const pick=choice==='auto'?(info.groups.find(g=>g.key==='black'&&g.share>=.15)||info.groups[0]):info.groups.find(g=>g.key===choice);if(!pick)return {gray,groups:info.groups,used:'all'};
 for(let i=0;i<gray.length;i++)if(info.label[i]&&info.label[i]!==pick.code)gray[i]=255;
 // a chromatic group traced on its own: make its ink fully dark so the threshold keeps it
 if(pick.key!=='black')for(let i=0;i<gray.length;i++)if(info.label[i]===pick.code)gray[i]=Math.min(gray[i],40);
 return {gray,groups:info.groups,used:pick.key}}

// ---------- structural dimension removal ----------
function strokeWidth(M,w,h){const hist=new Uint32Array(32);const run=(len)=>{if(len>0&&len<32)hist[len]++};
 for(let y=0;y<h;y++){let l=0;for(let x=0;x<w;x++){if(M[y*w+x])l++;else{run(l);l=0}}run(l)}
 for(let x=0;x<w;x++){let l=0;for(let y=0;y<h;y++){if(M[y*w+x])l++;else{run(l);l=0}}run(l)}
 let best=1;for(let v=1;v<32;v++)if(hist[v]>hist[best])best=v;return best}
function components(mask,w,h,min=1){const lab=new Int32Array(w*h),list=[],st=new Int32Array(w*h);let id=0;
 for(let s=0;s<w*h;s++){if(!mask[s]||lab[s])continue;id++;let top=0;st[top++]=s;lab[s]=id;const px=[];
  while(top){const i=st[--top];px.push(i);const x=i%w,y=(i-x)/w;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(mask[j]&&!lab[j]){lab[j]=id;st[top++]=j}}}
  list.push({id,px})}
 return {lab,list:list.filter(c=>c.px.length>=min)}}
export function removeDimensions(gray,w,h,{threshold=128}={}){
 const n=w*h,M=new Uint8Array(n);for(let i=0;i<n;i++)M[i]=gray[i]<threshold?1:0;
 // thin dimension lines in anti-aliased images are grey: shafts, extension lines and labels are followed on a weaker mask
 let bg=255;{const hist=new Uint32Array(256);for(let i=0;i<n;i+=3)hist[gray[i]]++;let best=0;for(let v=0;v<256;v++)if(hist[v]>best){best=hist[v];bg=v}}const weak=Math.max(threshold,Math.round((threshold+bg)/2)),Mw=new Uint8Array(n);for(let i=0;i<n;i++)Mw[i]=gray[i]<weak?1:0;const Me=new Uint8Array(n);for(let i=0;i<n;i++)Me[i]=gray[i]<bg-20?1:0;// erase down to the faint anti-aliased edge
 const sw=strokeWidth(M,w,h),r=Math.floor(sw/2)+1,off=[];for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r+1)off.push([x,y]);// r²+1 also reaches across 45° lines on the pixel grid
 const core=new Uint8Array(n);for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){if(!M[y*w+x])continue;let ok=true;for(const [dx,dy] of off)if(!M[(y+dy)*w+x+dx]){ok=false;break}if(ok)core[y*w+x]=1}
 const opened=new Uint8Array(n);for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++)if(core[y*w+x])for(const [dx,dy] of off)opened[(y+dy)*w+x+dx]=1;
 const {lab,list}=components(opened,w,h,Math.max(6,2*sw*sw)),ink=(x,y)=>{x=Math.round(x);y=Math.round(y);return x>=0&&y>=0&&x<w&&y<h&&Mw[y*w+x]===1};
 const maxLen=.15*Math.min(w,h),arrows=[];
 for(const c of list){let mx=0,my=0;for(const i of c.px){mx+=i%w;my+=(i/w|0)}mx/=c.px.length;my/=c.px.length;let a=0,b=0,d=0;for(const i of c.px){const x=i%w-mx,y=(i/w|0)-my;a+=x*x;b+=x*y;d+=y*y}
  const tr=a+d,det=a*d-b*b,l1=tr/2+Math.sqrt(Math.max(0,tr*tr/4-det)),l2=tr/2-Math.sqrt(Math.max(0,tr*tr/4-det));if(l1<1.4*Math.max(l2,.25))continue;
  let ux=b,uy=l1-a;if(Math.abs(ux)+Math.abs(uy)<1e-9){ux=1;uy=0}const L0=Math.hypot(ux,uy);ux/=L0;uy/=L0;
  // small blobs give a rough principal axis: turn it to the direction along which the shaft runs straightest
  {const runAt=(vx,vy,sg)=>{let k=0,miss=0,last=0;for(k=1;k<600;k++){const x=mx+vx*sg*k,y=my+vy*sg*k;let hit=false;for(const j of [0,-1,1])if(ink(x-vy*j,y+vx*j)){hit=true;break}if(hit){miss=0;last=k}else if(++miss>2)break}return last};
   const a0=Math.atan2(uy,ux);let best=-1,ba=a0;for(let da=-12;da<=12;da+=2){const a=a0+da*Math.PI/180,vx=Math.cos(a),vy=Math.sin(a),v=Math.max(runAt(vx,vy,1),runAt(vx,vy,-1))-Math.abs(da)*.05;if(v>best){best=v;ba=a}}ux=Math.cos(ba);uy=Math.sin(ba)}
  let p0=Infinity,p1=-Infinity;for(const i of c.px){const p=(i%w-mx)*ux+((i/w|0)-my)*uy;p0=Math.min(p0,p);p1=Math.max(p1,p)}const len=p1-p0;if(len<2*sw||len>maxLen)continue;
  // the narrow end is the tip: compare widths near both ends
  const width=p=>{const cx=mx+ux*p,cy=my+uy*p;let k1=0,k2=0;while(k1<12&&ink(cx-uy*(k1+1),cy+ux*(k1+1)))k1++;while(k2<12&&ink(cx+uy*(k2+1),cy-ux*(k2+1)))k2++;return k1>=12||k2>=12?-1:ink(cx,cy)?1+k1+k2:0};// -1: a crossing line, not the arrow
  let wA=0,wB=0,nA=0,nB=0;for(let p=p0;p<=p1;p+=.5){const v=width(p);if(v<0)continue;if(p<p0+len*.35){wA+=v;nA++}else if(p>p1-len*.35){wB+=v;nB++}}wA/=nA||1;wB/=nB||1;
  // the shaft leaves the base: a long straight line continues on one side only (small arrows are tapered by too few pixels)
  const run=sg=>{const e=sg>0?p1+r:p0-r;let k=0,miss=0,last=0;for(k=1;k<4*Math.max(w,h);k++){const x=mx+ux*(e+sg*k),y=my+uy*(e+sg*k);let hit=false;for(const j of [0,-1,1])if(ink(x-uy*j,y+ux*j)){hit=true;break}if(hit){miss=0;last=k}else if(++miss>2)break}return last};
  const rA=run(-1),rB=run(1);let s;if(Math.max(rA,rB)>=1.5*len&&Math.max(rA,rB)>=2.5*Math.max(1,Math.min(rA,rB)))s=rA>rB?1:-1;else{if(Math.max(wA,wB)<1.3*Math.min(wA,wB)||Math.max(wA,wB)<2.5)continue;s=wA<wB?-1:1}
  const tx=s*ux,ty=s*uy,tipP=(s>0?p1:-p0)+r,baseP=(s>0?-p0:p1);
  let wmax=0;for(const i of c.px){const q=Math.abs(-(i%w-mx)*ty+((i/w|0)-my)*tx);wmax=Math.max(wmax,2*q)}if(wmax<2*sw)continue;
  let tk=0;for(let k=0;k<=len;k++){if(ink(mx+tx*(tipP-r+k),my+ty*(tipP-r+k)))tk=k;else if(k>tk+1)break}const tipC=tipP-r+Math.max(0,tk-sw/2);
  const tip=[mx+tx*tipC,my+ty*tipC],base=[mx-tx*baseP,my-ty*baseP];
  // a real arrowhead ends abruptly at its base with one thin shaft behind it; a wedge where a line meets a curve
  // tangentially has two strokes diverging behind its wide end
  {let side=false;for(const k of [2,3,4])for(let o=sw+2;o<=wmax;o++)for(const sg of [1,-1])if(ink(base[0]-tx*k-ty*o*sg,base[1]-ty*k+tx*o*sg)){side=true}if(side)continue}
  // shaft: thin straight ink behind the base
  let k=1,miss=0,end=base,pair=0;for(;k<4*Math.max(w,h);k++){let x=base[0]-tx*k,y=base[1]-ty*k,hit=false;for(const j of [0,-1,1]){if(ink(x-ty*j,y+tx*j)){hit=true;break}}
   if(hit){miss=0;end=[x,y];const L=lab[Math.round(y)*w+Math.round(x)];if(L&&L!==c.id){pair=L;break}}else if(++miss>2)break}
  const shaft=Math.hypot(end[0]-base[0],end[1]-base[1]);if(shaft<1.5*len)continue;
  // an unpaired shaft (leader) must stop in empty paper: a straight run that is really a part edge bends on instead
  if(!pair){let blocked=false;for(let rr=sw+2;rr<=sw+3&&!blocked;rr++)for(let da=-60;da<=60;da+=10){const an=Math.atan2(-ty,-tx)+da*Math.PI/180;if(ink(end[0]+Math.cos(an)*rr,end[1]+Math.sin(an)*rr)){blocked=true;break}}if(blocked)continue}
  arrows.push({id:c.id,px:c.px,tip,base,end,t:[tx,ty],len,pair})}
 if(!arrows.length)return {gray,dimensions:0,arrows:0,strokeWidth:sw};
 const E=new Uint8Array(n),band=(a,b,hw)=>{const x0=Math.max(0,Math.floor(Math.min(a[0],b[0])-hw-1)),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0])+hw+1)),y0=Math.max(0,Math.floor(Math.min(a[1],b[1])-hw-1)),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1])+hw+1)),dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy||1;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/L2));if(Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)<=hw&&Me[y*w+x])E[y*w+x]=1}};
 const hw=sw/2+1.5,shafts=[];
 for(const A of arrows){for(const i of A.px){const x=i%w,y=i/w|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&Me[Y*w+X])E[Y*w+X]=1}}
  band(A.base,A.end,hw);shafts.push([A.base,A.end,A.len]);
  // extension line through the tip, perpendicular to the shaft
  const [tx,ty]=A.t,nx=-ty,ny=tx,walk=sg=>{let s=0,miss=0,last=0;for(s=1;s<4*Math.max(w,h);s++){const x=A.tip[0]+nx*sg*s,y=A.tip[1]+ny*sg*s;let hit=false;for(const j of [0,-1,1,-2,2])if(ink(x+tx*j,y+ty*j)){hit=true;break}if(hit){miss=0;last=s}else if(++miss>2)break}return last};
  const junction=(sg,limit)=>{for(let s=Math.ceil(A.len/2+sw);s<=limit;s++){const x=A.tip[0]+nx*sg*s,y=A.tip[1]+ny*sg*s;for(const q of [sw/2+2,sw/2+3])if(ink(x+tx*q,y+ty*q)||ink(x-tx*q,y-ty*q))return s-1}return limit};
  const a=walk(1),b=walk(-1),shortMax=1.6*A.len+2*sw,longMin=2*A.len;
  // an extension line's overshoot ends in empty paper; a part edge that merely bends away keeps going
  const free=(sg,len)=>{const ex=A.tip[0]+nx*sg*len,ey=A.tip[1]+ny*sg*len;for(let rr=sw+2;rr<=sw+5;rr++)for(let da=-80;da<=80;da+=10){const an=Math.atan2(ny*sg,nx*sg)+da*Math.PI/180;if(ink(ex+Math.cos(an)*rr,ey+Math.sin(an)*rr))return false}return true};
  for(const [sg,mine,other] of [[1,a,b],[-1,b,a]])if(mine<=shortMax&&other>=longMin&&free(sg,mine)){band(A.tip,[A.tip[0]+nx*sg*mine,A.tip[1]+ny*sg*mine],hw);const stop=junction(-sg,other);band(A.tip,[A.tip[0]-nx*sg*stop,A.tip[1]-ny*sg*stop],hw)}}
 // text: small components left next to a shaft, not straddling it
 const G=new Uint8Array(n);for(let i=0;i<n;i++)G[i]=Mw[i]&&!E[i]?1:0;const rest=components(G,w,h,1).list;let text=0;
 const segD=(x,y,[a,b])=>{const dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/L2));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)};
 for(const c of rest){let x0=w,y0=h,x1=0,y1=0;for(const i of c.px){const x=i%w,y=i/w|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}const cx=(x0+x1)/2,cy=(y0+y1)/2,size=Math.max(x1-x0,y1-y0);
  c.box=[x0,y0,x1,y1];c.size=size;for(const S of shafts){const L=S[2];if(size>2.5*L)continue;const d=segD(cx,cy,S);if(d>2.5*L||d<Math.max(2,Math.min(x1-x0,y1-y0)/2-sw))continue;c.text=true;break}}
 // the rest of a label: small components in line with a removed character
 for(let grow=true;grow;){grow=false;for(const c of rest){if(c.text||c.size>0)continue}for(const c of rest){if(c.text||!c.box)continue;for(const t of rest){if(!t.text)continue;const th=Math.max(t.box[3]-t.box[1],t.box[2]-t.box[0]),gx=Math.max(0,Math.max(c.box[0],t.box[0])-Math.min(c.box[2],t.box[2])),gy=Math.max(0,Math.max(c.box[1],t.box[1])-Math.min(c.box[3],t.box[3]));
   if(c.size<=1.6*th&&c.size>=.3*th&&Math.hypot(gx,gy)<=.8*th&&(gx===0||gy===0)){c.text=true;grow=true;break}}}}
 for(const c of rest)if(c.text){for(const i of c.px){E[i]=1;const x=i%w,y=i/w|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&Me[Y*w+X])E[Y*w+X]=1}}text++}
 const out=Uint8Array.from(gray);let removed=0;for(let i=0;i<n;i++)if(E[i]){out[i]=255;removed++}
 const dims=new Set();for(const A of arrows){if(A.pair){const B=arrows.find(q=>q.id===A.pair);if(B){dims.add([Math.min(A.id,B.id),Math.max(A.id,B.id)].join('-'));continue}}dims.add(String(A.id))}
 return {gray:out,dimensions:dims.size,arrows:arrows.length,text,removed,strokeWidth:sw}}
