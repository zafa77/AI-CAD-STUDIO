// Compare actual boolean removal to exact cutter volume when cuts are independent.
export function verifyCutVolume(before,after,toolVolume,toolHeight,depth,independent=true){
 if(!independent)return {status:'overlap-review'};
 if(![before,after,toolVolume,toolHeight,depth].every(Number.isFinite)||toolHeight<=0||depth<=0)return {status:'unavailable'};
 const expected=toolVolume*depth/toolHeight,removed=before-after,error=Math.abs(removed-expected);
 if(expected<=0||error>Math.max(1e-4,expected*.015))throw Error('Cut volume mismatch: possible residual material or a cutter crossing the outer boundary.');
 return {status:'passed',expected,removed,relativeError:error/expected};
}
export function featureBox(h,d){const angle=(h.angle||0)*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle)),w=h.kind==='circle'?h.width:h.width*c+h.height*s,y=h.kind==='circle'?h.width:h.width*s+h.height*c,x=(h.center[0]-.5)*d.width,Y=(h.center[1]-.5)*d.height;return [x-w/2,Y-y/2,x+w/2,Y+y/2]}
export function overlapBox(a,b){return a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3]}
