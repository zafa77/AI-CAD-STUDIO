import {arcFeatures,acceptsArc} from './curve-features-0910.mjs';
// Labelled synthetic segments, not full CAD drawings.
function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
export function sampleFeatures(count,seed){const random=rng(seed),out=[];for(let i=0;i<count;i++){
 const kind=i%4,n=6+Math.floor(random()*13),r=15+random()*85,span=(.65+random()*2.2),theta=random()*6.28,noise=.1+random()*.55,pts=[];
 for(let j=0;j<n;j++){const t=j/(n-1),angle=theta+span*t;let x,y;
 if(kind===0||kind===1){x=r*Math.cos(angle);y=r*Math.sin(angle)}
 else if(kind===2){const u=(t-.5)*2;x=u*r;y=Math.abs(u)*r*(.15+random()*.015)}
 else{x=r*(t-.5)*2;y=(Math.sin(t*5.5)-t*.1)*r*.15}
 pts.push([x+(random()-.5)*noise*2,y+(random()-.5)*noise*2]);}
 out.push({f:arcFeatures(pts,1),label:kind<2&&r*(1-Math.cos(span/2))>=1.8});
 }return out}
function evaluate(data,policy){let tp=0,fp=0,tn=0,fn=0;for(const x of data){const y=acceptsArc(x.f,policy);if(y&&x.label)tp++;else if(y)fp++;else if(x.label)fn++;else tn++}return {tp,fp,tn,fn,precision:tp/(tp+fp||1),recall:tp/(tp+fn||1),accuracy:(tp+tn)/data.length}}
export function calibrate(){const train=sampleFeatures(100000,9137),holdout=sampleFeatures(20000,583213);let best=null;
 for(const error of [.8,1,1.2,1.4,1.6])for(const sag of [1.4,1.8,2.2,2.6])for(const chordSag of [1.5,2.5,4,6]){
 const policy={error,sag,chordSag},m=evaluate(train,policy),score=(m.tp-5*m.fp)/train.length;
 if(!best||score>best.score)best={policy,train:m,score};}
 return {trainingCount:train.length,holdoutCount:holdout.length,seeds:[9137,583213],policy:best.policy,training:best.train,holdout:evaluate(holdout,best.policy),scope:'synthetic labelled curve segments, not full drawing reconstruction'};
}
