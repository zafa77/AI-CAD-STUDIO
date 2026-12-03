// Independent procedural ground truth, no external copyrighted image.
export function semanticFixture(annotated=true){
 const w=260,h=200,gray=new Uint8Array(w*h).fill(255),outer=[[30,28],[230,28],[230,172],[30,172]],holes=[{points:Array.from({length:96},(_,i)=>[88+19*Math.cos(i*Math.PI/48),92+19*Math.sin(i*Math.PI/48)])},{points:Array.from({length:96},(_,i)=>[169+22*Math.cos(i*Math.PI/48),111+22*Math.sin(i*Math.PI/48)])}];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const edge=Math.abs(Math.max(Math.abs(x-130)-100,Math.abs(y-100)-72))<=2;
  const circle=Math.abs(Math.hypot(x-88,y-92)-19)<=2.2||Math.abs(Math.hypot(x-169,y-111)-22)<=2.2;
  const annotation=annotated&&((y===92&&x>44&&x<137)||(x===88&&y>53&&y<130)||(y===111&&x>136&&x<209)||(x===169&&y>78&&y<148)||(y===55&&x>50&&x<210)||(x===130&&y>30&&y<170));
  if(edge||circle||annotation)gray[y*w+x]=0;
 }return {gray,w,h,truth:{outer,holes}};
}
