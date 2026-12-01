export function reliabilityFixture(kind='line'){
 const w=260,h=200,gray=new Uint8Array(w*h).fill(255),holes=kind==='many'?Array.from({length:12},(_,i)=>[52+(i%6)*31,65+Math.floor(i/6)*70,8]):[[85,90,16],[175,110,23]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const b=Math.max(Math.abs(x-130)-108,Math.abs(y-100)-76),inside=holes.some(([a,c,r])=>Math.hypot(x-a,y-c)<r);
 let ink=kind==='filled'?b<0&&!inside:Math.abs(b)<1.2||holes.some(([a,c,r])=>Math.abs(Math.hypot(x-a,y-c)-r)<1.2);
 if(kind==='open'&&y<26&&x>116&&x<145)ink=false;gray[y*w+x]=ink?0:255;if(kind==='inverted')gray[y*w+x]=255-gray[y*w+x];}
 return {gray,w,h,holes};
}
