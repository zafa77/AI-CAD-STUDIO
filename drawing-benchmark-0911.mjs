import * as old from './drawing-geometry-0910.mjs';
import * as next from './drawing-geometry-0911.mjs';
// Procedural raster benchmark. No internet images, no neural training.
// The geometry family and dimensions are known independently of the tracer.
export function fullDrawingBenchmark(){
 const W=200,H=150,result={count:48,old:{correctCount:0,valid:0,iou:0,correctCircle:0,expectedCircle:0},new:{correctCount:0,valid:0,iou:0,correctCircle:0,expectedCircle:0,correctSlot:0,expectedSlot:0},failed:[]};
 for(let i=0;i<48;i++){
 const family=i%4,contrast=[0,80,155,190][Math.floor(i/4)%4],angle=(i*17%180)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle),thick=1.2+(i%3)*.25;
 const sdf=(x,y)=>{const a=x-100,b=y-75;if(family===0)return Math.max(Math.abs(a)-77,Math.abs(b)-54);if(family===1)return Math.hypot(Math.max(0,Math.abs(a)-60),Math.max(0,Math.abs(b)-37))-17;if(family===2)return (Math.hypot(a/77,b/54)-1)*54;return Math.hypot(Math.max(0,Math.abs(a)-25),b)-51;};
 const h1={x:56,y:75,r:12+i%4},h2={x:130,y:75,L:35+i%8,r:7+i%3};
 const wantCircle=i%6!==0,wantSlot=i%5!==0,gray=new Uint8Array(W*H).fill(255);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let ink=Math.abs(sdf(x,y))<thick;
 if(wantCircle){const d=Math.hypot(x-h1.x,y-h1.y);ink||=Math.abs(d-h1.r)<thick;if(i%3===0)ink||=Math.abs(d-(h1.r+6))<thick;}
 if(wantSlot){const a=(x-h2.x)*cs+(y-h2.y)*sn,b=-(x-h2.x)*sn+(y-h2.y)*cs;ink||=Math.abs(Math.hypot(Math.max(0,Math.abs(a)-h2.L/2),b)-h2.r)<thick;}
 if(ink)gray[y*W+x]=contrast;else if(i%2===0&&y===75)gray[y*W+x]=235;}
 for(const [name,alg] of [['old',old],['new',next]]){const s=result[name];s.expectedCircle+=+wantCircle;if(name==='new')s.expectedSlot+=+wantSlot;try{const p=alg.traceDrawing(gray,W,H);s.valid++;const correct=p.holes.length===+wantCircle+ +wantSlot;s.correctCount+=+correct;if(!correct)result.failed.push({case:i,version:name,expected:+wantCircle+ +wantSlot,found:p.holes.length});let union=0,inter=0;for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){const a=sdf(x,y)<=0,b=alg.inside(p.outer,[x,y]);if(a||b)union++;if(a&&b)inter++;}s.iou+=inter/union;if(wantCircle&&p.holes.some(q=>q.circle&&Math.hypot(q.circle.cx-h1.x,q.circle.cy-h1.y)<4))s.correctCircle++;if(name==='new'&&wantSlot&&p.holes.some(q=>q.slot&&Math.hypot(q.slot.center[0]-h2.x,q.slot.center[1]-h2.y)<4))s.correctSlot++;}catch(e){result.failed.push({case:i,version:name,error:e.message})}}
 }
 for(const s of [result.old,result.new])s.iou=+(s.iou/result.count).toFixed(4);return result;
}
export function slotBenchmark(){
 const result={calibration:{tp:0,fp:0,fn:0,tn:0,missing:0},evaluation:{tp:0,fp:0,fn:0,tn:0,missing:0}};
 for(let i=0;i<192;i++){
 const W=200,H=150,kind=i%4,contrast=[0,80,155,190][Math.floor(i/4)%4],angle=(i*17%180+(i>=96?1.7:0))*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle),thick=1.1+(i%3)*.3,L=30+i%15,r=6+i%6,cx=130+(i>=96?.27:0),cy=75+(i>=96?.31:0),gray=new Uint8Array(W*H).fill(255);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let ink=Math.abs(Math.max(Math.abs(x-100)-77,Math.abs(y-75)-54))<thick;const a=(x-cx)*cs+(y-cy)*sn,b=-(x-cx)*sn+(y-cy)*cs;const d=kind<2?Math.hypot(Math.max(0,Math.abs(a)-L/2),b)-r:kind===2?(Math.hypot(a/(L/2+r),b/r)-1)*r:Math.max(Math.abs(a)-(L/2+r),Math.abs(b)-r);ink||=Math.abs(d)<thick;if(ink)gray[y*W+x]=contrast;}
 const s=result[i<96?'calibration':'evaluation'];let got=false;try{const p=next.traceDrawing(gray,W,H);if(!p.holes.length)s.missing++;got=p.holes.some(h=>h.slot&&Math.hypot(h.slot.center[0]-cx,h.slot.center[1]-cy)<4)}catch{s.missing++}
 if(kind<2)got?s.tp++:s.fn++;else got?s.fp++:s.tn++;
 }return result;
}
export function runBenchmark(){return {scope:'synthetic complete raster drawings, not real-world reconstruction accuracy',fullDrawings:fullDrawingBenchmark(),slotClassification:slotBenchmark()}}
