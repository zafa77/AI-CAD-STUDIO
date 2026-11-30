export function annotationFixture(){
 const w=320,h=280,gray=new Uint8Array(w*h).fill(255),p=[[55,40],[190,40],[190,112],[265,112],[265,225],[140,225],[105,190],[105,125],[55,125]];
 const dist=(x,y,a,b)=>{const u=b[0]-a[0],v=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*u+(y-a[1])*v)/(u*u+v*v||1)));return Math.hypot(x-a[0]-t*u,y-a[1]-t*v)};
 const holes=[[151,83,19],[224,176,25]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const outline=p.some((a,i)=>dist(x,y,a,p[(i+1)%p.length])<=1.2)||holes.some(([a,b,r])=>Math.abs(Math.hypot(x-a,y-b)-r)<=1.2);
 const annotation=dist(x,y,[55,125],[55,190])<.6||dist(x,y,[55,190],[105,190])<.6||holes.some(([a,b,r])=>(Math.abs(x-a)<.6&&Math.abs(y-b)<r+9)||(Math.abs(y-b)<.6&&Math.abs(x-a)<r+9));
 if(outline||annotation)gray[y*w+x]=0;
 }return {gray,w,h,p,holes};
}
