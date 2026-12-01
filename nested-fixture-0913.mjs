export function nestedFixture(){
 const w=260,h=220,gray=new Uint8Array(w*h).fill(255);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const box=(cx,cy,a,b)=>Math.max(Math.abs(x-cx)-a,Math.abs(y-cy)-b);
 const outer=Math.abs(box(130,110,102,83))<1.4,inner=Math.abs(box(130,110,75,58))<1.4,rad=Math.hypot(x-130,y-110),circle=Math.abs(rad-22)<1.4;
 const spur=x>=149&&x<=154&&Math.abs(y-110)<.6; // a leader attached to the circular edge
 if(outer||inner||circle||spur)gray[y*w+x]=0;
 }return {gray,w,h};
}