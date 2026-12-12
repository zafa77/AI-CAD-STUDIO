import {validateProgram} from './program-090.mjs';
// RC30: industrial parts from text, without AI.
// 1. Standard parts with real catalogue dimensions: hex / socket / countersunk bolts, nuts and washers (M3–M24),
//    ball bearings (608, 6000–6205…), bushings, L brackets, L/U/T/I profiles and box tubes, V-belt and GT2
//    pulleys, enclosures, stepped shafts with keyways.
// 2. Feature composition: a base (block, plate, cube, cylinder, disc) plus features named in the text
//    (holes with placement, threaded / counterbored / blind holes, pockets, slots, bosses, chamfers, fillets).
// Every result is an editable CAD program (at most 40 steps) checked by validateProgram. Threads are cosmetic by
// default (tap-drill bores, nominal shanks); “cu filet” builds a real helical thread on bolts and nuts (RC31),
// and springs are swept along a helix.
// Coordinates: X right, Y depth, Z up; box and cylinder are centred in XY and start at z = 0.

const NUM='(\\d+(?:\\.\\d+)?)';
const r3=v=>Math.round(v*1000)/1000;
const clamp=(v,lo,hi)=>Math.min(Math.max(v,lo),hi);
const fmt=v=>String(r3(v));

export function normalizeIndustrial(input){
 return String(input).replace(/[øØ⌀∅]/g,' diam ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/(\d),(\d)/g,'$1.$2').replace(/[×*]/g,'x').replace(/(\d)\s*x\s*(?=\d)/g,'$1x')
  .replace(/(\d+(?:\.\d+)?)\s*cm\b/g,(m,v)=>String(r3(+v*10))+' mm').replace(/\s+/g,' ').trim();
}

function builder(){
 const steps=[];let n=0;
 const add=(op,args=[],refs=[],points=[])=>{if(n>=40)throw Error('TOO_COMPLEX');const id='s'+(++n);steps.push({id,op,args:args.map(r3),refs,points:points.map(p=>p.map(r3))});return id};
 const b={
  add,count:()=>n,
  // human label for a step, shown in the parameter panel next to its id
  name:(id,label)=>{const st=steps.find(x=>x.id===id);if(st)st.name=String(label).slice(0,60);return id},
  move:(id,x=0,y=0,z=0)=>Math.abs(x)+Math.abs(y)+Math.abs(z)<1e-9?id:add('translate',[x,y,z],[id]),
  turn:(id,deg,ax,ay,az)=>add('rotate',[deg,0,0,0,ax,ay,az],[id]),
  box:(l,w,h,x=0,y=0,z=0)=>b.move(add('box',[l,w,h]),x,y,z),
  cyl:(d,h,x=0,y=0,z=0)=>b.move(add('cylinder',[d,h]),x,y,z),
  frustum:(d1,d2,h,x=0,y=0,z=0)=>b.move(add('frustum',[d1,d2,h]),x,y,z),
  extrude:(h,pts,z=0)=>b.move(add('extrude',[h],[],pts),0,0,z),
  revolve:pts=>add('revolve',[],[],pts),
  spring:(D,w,p,h)=>add('spring',[D,w,p,h]),
  thread:(D,p,len,z=0)=>b.move(add('thread',[D,p,len]),0,0,z),
  cut:(a,t)=>add('cut',[],[a,t]),
  union:(a,t)=>add('add',[],[a,t]),
  inter:(a,t)=>add('intersect',[],[a,t]),
  fillet:(id,r)=>add('fillet',[r],[id]),
  chamfer:(id,r)=>add('chamfer',[r],[id]),
  circ:(id,count)=>add('circularPattern',[count,360],[id]),
  group(ids){ids=[...ids];while(ids.length>12){const head=ids.splice(0,12);ids.unshift(add('compound',[],head))}return ids.length===1?ids[0]:add('compound',[],ids)},
  // one tool body copied to every position (x,y,z) and cut from base in a single boolean
  cutAt(base,tool,positions){const copies=positions.map(([x,y,z])=>b.move(tool,x,y,z));return b.cut(base,b.group(copies))},
  done:result=>validateProgram({type:'program',params:{},steps,result})
 };
 return b;
}
const roundedRect=(l,w,r)=>{r=Math.min(r,l/2-.1,w/2-.1);const pts=[];for(const [cx,cy,a0] of [[l/2-r,w/2-r,0],[-l/2+r,w/2-r,90],[-l/2+r,-w/2+r,180],[l/2-r,-w/2+r,270]])for(let i=0;i<=6;i++){const a=(a0+15*i)*Math.PI/180;pts.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])}return pts};
const hexagon=s=>{const R=s/Math.sqrt(3);return [0,1,2,3,4,5].map(i=>[R*Math.cos(Math.PI/3*i),R*Math.sin(Math.PI/3*i)])};

// ISO metric coarse: pitch, hex across flats (ISO 4017), head height, nut height (ISO 4032), socket head Ø and key
// (ISO 4762), washer d1/d2/h (ISO 7089), tap drill.
const METRIC={
 3:{p:.5,s:5.5,k:2,m:2.4,dk:5.5,key:2.5,w:[3.2,7,.5],tap:2.5},
 4:{p:.7,s:7,k:2.8,m:3.2,dk:7,key:3,w:[4.3,9,.8],tap:3.3},
 5:{p:.8,s:8,k:3.5,m:4.7,dk:8.5,key:4,w:[5.3,10,1],tap:4.2},
 6:{p:1,s:10,k:4,m:5.2,dk:10,key:5,w:[6.4,12,1.6],tap:5},
 8:{p:1.25,s:13,k:5.3,m:6.8,dk:13,key:6,w:[8.4,16,1.6],tap:6.8},
 10:{p:1.5,s:16,k:6.4,m:8.4,dk:16,key:8,w:[10.5,20,2],tap:8.5},
 12:{p:1.75,s:18,k:7.5,m:10.8,dk:18,key:10,w:[13,24,2.5],tap:10.2},
 14:{p:2,s:21,k:8.8,m:12.8,dk:21,key:12,w:[15,28,2.5],tap:12},
 16:{p:2,s:24,k:10,m:14.8,dk:24,key:14,w:[17,30,3],tap:14},
 20:{p:2.5,s:30,k:12.5,m:18,dk:30,key:17,w:[21,37,3],tap:17.5},
 24:{p:3,s:36,k:15,m:21.5,dk:36,key:19,w:[25,44,4],tap:21}
};
const metricOf=t=>{const m=t.match(/\bm\s?(\d{1,2})(?:\s*x\s*(\d+(?:\.\d+)?))?\b/);return m&&METRIC[+m[1]]?{d:+m[1],len:m[2]?+m[2]:null,...METRIC[+m[1]]}:null};
// deep-groove ball bearings: d, D, B
const BEARINGS={'623':[3,10,4],'624':[4,13,5],'625':[5,16,5],'626':[6,19,6],'608':[8,22,7],'609':[9,24,7],'6000':[10,26,8],'6001':[12,28,8],'6002':[15,32,9],'6003':[17,35,10],'6004':[20,42,12],'6005':[25,47,12],'6006':[30,55,13],'6200':[10,30,9],'6201':[12,32,10],'6202':[15,35,11],'6203':[17,40,12],'6204':[20,47,14],'6205':[25,52,15],'6206':[30,62,16],'6300':[10,35,11],'6301':[12,37,12],'6302':[15,42,13],'6303':[17,47,14],'6304':[20,52,15]};
// parallel key (DIN 6885): shaft diameter up to -> [width, depth in shaft]
const KEYS=[[8,2,1.2],[10,3,1.8],[12,4,2.5],[17,5,3],[22,6,3.5],[30,8,4],[38,10,5],[44,12,5],[50,14,5.5],[58,16,6],[65,18,7],[75,20,7.5],[85,22,9],[1000,25,9]];

const get=(t,re)=>{const m=t.match(re);return m?+m[1]:null};
const dims3=t=>{const m=t.match(new RegExp('(?<![\\d.])'+NUM+'x'+NUM+'x'+NUM+'(?![\\d.])'));return m?[+m[1],+m[2],+m[3]]:null};
const dims2=t=>{const m=t.match(new RegExp('(?<![\\d.x])'+NUM+'x'+NUM+'(?![\\d.x])'));return m?[+m[1],+m[2]]:null};
const diameterIn=t=>get(t,new RegExp('(?:diametrul?|diam\\.?|diameter|fi)\\s*(?:exterior\\s*)?(?:de\\s*|=\\s*|:\\s*)?'+NUM));
const lengthIn=t=>get(t,new RegExp('(?:lungimea?|lung\\.?|length|long)\\s*(?:de\\s*|=\\s*|:\\s*)?'+NUM));
const heightIn=t=>get(t,new RegExp('(?:inaltimea?|inalt\\w*|height|high|tall)\\s*(?:de\\s*|=\\s*|:\\s*)?'+NUM));
const thickIn=t=>get(t,new RegExp('(?:grosimea?(?:\\s*(?:de\\s*)?perete)?|perete(?:le)?|grosime|gros|thickness|thick|wall)\\s*(?:de\\s*|=\\s*|:\\s*)?'+NUM));
const widthIn=t=>get(t,new RegExp('(?:latimea?|lat|width|wide)\\s*(?:de\\s*|=\\s*|:\\s*)?'+NUM));
const COUNT={o:1,un:1,una:1,a:1,an:1,one:1,doua:2,doi:2,two:2,trei:3,three:3,patru:4,four:4,cinci:5,five:5,sase:6,six:6,opt:8,eight:8,zece:10,ten:10,douasprezece:12,twelve:12};
const ok=(spec,title,notes)=>({spec,route:'smart',notes:title+' — rule-based CAD from your description (no AI). '+notes.filter(Boolean).join(' ')+' Each step is editable in the parameter panel.'});
const ask=q=>({question:q,blocked:true});

// ───────────────────────── standard parts ─────────────────────────

// RC33: threads are modelled by default; “fără filet” gives the fast plain version.
const NO_THREAD=/\b(?:fara filet\w*|nefiletat\w*|neted\w*|tija neteda|without threads?|no threads?|unthreaded|plain)\b/;
const wantsThread=t=>!NO_THREAD.test(t);
// One thread op holds at most 60 turns; stacked helices do not fuse reliably in the kernel, so a thread is one segment of at most 58 turns.
const MAX_THREAD_TURNS=58;
/** Standard thread length of a bolt (ISO 4014): 2d+6 up to 125 mm, 2d+12 up to 200, 2d+25 above. */
const boltThreadLength=(d,L)=>2*d+(L<=125?6:L<=200?12:25);
function spring(t){
 const ext=/\b(?:tractiune|extension|tension|intindere)\b/.test(t),x3=dims3(t);
 let wire=get(t,new RegExp('(?:sarma|sarmei|wire|fir)\\s*(?:de\\s*|diam\\w*\\s*|=\\s*)?'+NUM)),Do=diameterIn(t),H=lengthIn(t)??heightIn(t),pitch=get(t,new RegExp('(?:pas(?:ul)?|pitch)\\s*(?:de\\s*|=\\s*)?'+NUM));
 const turns=get(t,new RegExp(NUM+'\\s*(?:spire|turns|coils)'));
 if(x3){Do=Do??x3[0];wire=wire??x3[1];H=H??x3[2]}
 const assumed=[];if(Do===null){Do=20;assumed.push('outer Ø20')}if(wire===null){wire=Math.max(.5,Math.round(Do*.1*2)/2);assumed.push('wire Ø'+fmt(wire))}
 if(pitch===null){pitch=ext?wire*1.05:H!==null&&turns?H/turns:Math.round(wire*2.5*10)/10;if(!turns||H===null)assumed.push('pitch '+fmt(pitch))}
 if(H===null){H=turns?turns*pitch:Math.round(Do*2);if(!turns)assumed.push('length '+fmt(H))}
 if(wire>=Do/3||pitch<wire||H<pitch||Do>400||H>1000)return ask('A spring needs wire < a third of the diameter, pitch ≥ wire and length ≥ one pitch, e.g. “arc de compresie diametru 20 sârmă 2 pas 5 lungime 40”.');
 if(H/pitch>60)return ask('At most 60 coils: increase the pitch or shorten the spring ('+fmt(H/pitch)+' coils requested).');
 const b=builder();const body=b.move(b.spring(Do-wire,wire,pitch,H),0,0,wire/2);
 return ok(b.done(body),ext?'Extension spring':'Compression spring',['Outer Ø'+fmt(Do)+', wire Ø'+fmt(wire)+', pitch '+fmt(pitch)+', free length '+fmt(H+wire)+' mm, '+fmt(H/pitch)+' coils.','Open ends (not closed or ground'+(ext?', no hooks':'')+').',assumed.length?'Assumed: '+assumed.join(', ')+' mm.':'']);
}
function bolt(t){
 const M=metricOf(t);if(!M)return ask('Give the bolt size, e.g. “șurub M8 x 40” (M3–M24).');
 const L=M.len??lengthIn(t)??Math.round(M.d*4);if(L<M.d||L>400)return ask('Bolt length must be between the diameter and 400 mm.');
 const b=builder(),c=Math.min(M.p,M.d*.15),real=wantsThread(t);
 const std=boltThreadLength(M.d,L),full=L<=std+2*M.p||/\b(?:filetat complet|filet complet|complet filetat|fully threaded|full thread)\b/.test(t);
 const Lt=Math.min(full?L-M.p:std,MAX_THREAD_TURNS*M.p);
 let shank;
 if(real){ // core at the minor diameter, plain shank above the thread, then a 60° helical ridge up to the nominal diameter
  const rm=M.d/2-.6134*M.p,top=Lt+.5*M.p,run=M.d/2-rm;
  shank=b.revolve(top+run<L-.05?[[0,0],[rm-c,0],[rm,c],[rm,top],[M.d/2,top+run],[M.d/2,L],[0,L]]:[[0,0],[rm-c,0],[rm,c],[rm,L],[0,L]]);
  b.name(shank,'Shank core (thread root)');shank=b.name(b.union(shank,b.name(b.thread(M.d,M.p,Lt-.5*M.p,.5*M.p),'Thread ridge')),'Threaded shank');
 }else shank=b.name(b.revolve([[0,0],[M.d/2-c,0],[M.d/2,c],[M.d/2,L],[0,L]]),'Plain shank');
 const socket=/\b(?:imbus|allen|socket|cap cilindric|cilindric|hexagon socket|din 912|iso 4762)\b/.test(t),flat=/\b(?:inecat|cap conic|countersunk|flat head|iso 10642|din 7991)\b/.test(t);
 let head,kind;
 if(flat){kind='countersunk socket bolt (ISO 10642 style)';const dk=2*M.d,k=.6*M.d;head=b.frustum(M.d,dk,k,0,0,L);const hole=b.extrude(k*.7+.1,hexagon(M.key),L+k-k*.7);head=b.cut(head,hole)}
 else if(socket){kind='socket head cap bolt (ISO 4762)';const e=Math.min(.6,M.d*.08);head=b.move(b.revolve([[0,0],[M.dk/2,0],[M.dk/2,M.d-e],[M.dk/2-e,M.d],[0,M.d]]),0,0,L);const depth=.6*M.d;const hole=b.extrude(depth+.1,hexagon(M.key),L+M.d-depth);head=b.cut(head,hole)}
 else{kind='hex bolt (ISO 4017)';const R=M.s/Math.sqrt(3),wf=Math.min(.6,M.k*.12);head=b.extrude(M.k-wf,hexagon(M.s),L+wf);head=b.inter(head,b.frustum(2*R+2,M.s*.95,M.k,0,0,L));head=b.union(head,b.cyl(M.s*.94,wf+.05,0,0,L))}
 b.name(head,'Head');
 const spec=b.done(b.name(b.union(shank,head),'Finished bolt'));
 return ok(spec,'M'+M.d+' × '+fmt(L)+' '+kind,['Shank Ø'+M.d+' × '+fmt(L)+' mm, '+(flat?'head Ø'+2*M.d:socket?'head Ø'+M.dk+' × '+M.d+', key '+M.key+', chamfered rim':'across flats '+M.s+', head '+M.k+', washer face under the head')+' mm.',real?'Real helical thread, pitch '+M.p+' mm, 60° profile, '+fmt(Lt)+' mm long'+(full?' (fully threaded)':' (standard length, plain shank above)')+', chamfered tip. Add “fără filet” for a fast plain shank.':'Plain shank: the thread (pitch '+M.p+' mm) is not modelled because you asked for no thread.']);
}
/** Threaded rod / stud: real thread over the full length up to 58 turns, on both ends (stud style) when longer; chamfered ends. */
function rod(t){
 const M=metricOf(t);if(!M)return ask('Give the rod size, e.g. “tijă filetată M8 x 100” (M3–M24).');
 const L=M.len??lengthIn(t)??M.d*8;if(L<M.d||L>600)return ask('Rod length must be between the diameter and 600 mm.');
 const b=builder(),c=Math.min(M.p,M.d*.15),real=wantsThread(t),rm=M.d/2-.6134*M.p,R=M.d/2,run=R-rm;
 const full=L-M.p<=MAX_THREAD_TURNS*M.p,e=Math.min(boltThreadLength(M.d,L),MAX_THREAD_TURNS*M.p,L/2-2*run-1);
 let body,note;
 if(!real){body=b.revolve([[0,0],[R-c,0],[R,c],[R,L-c],[R-c,L],[0,L]]);note='Plain rod: thread not modelled because you asked for no thread.'}
 else if(full){body=b.union(b.revolve([[0,0],[rm-c,0],[rm,c],[rm,L-c],[rm-c,L],[0,L]]),b.thread(M.d,M.p,L-M.p,.5*M.p));note='Real helical thread over the full length, pitch '+M.p+' mm.'}
 else{body=b.revolve([[0,0],[rm-c,0],[rm,c],[rm,e+.5*M.p],[R,e+.5*M.p+run],[R,L-e-.5*M.p-run],[rm,L-e-.5*M.p],[rm,L-c],[rm-c,L],[0,L]]);
  body=b.union(body,b.thread(M.d,M.p,e,.5*M.p));body=b.union(body,b.thread(M.d,M.p,e,L-e-.5*M.p));
  note='Real helical thread on both ends ('+fmt(e)+' mm each, pitch '+M.p+' mm), plain Ø'+M.d+' in the middle: a full-length thread is modelled only up to '+fmt(MAX_THREAD_TURNS*M.p+M.p)+' mm at this pitch.'}
 b.name(body,'Finished rod');
 return ok(b.done(body),'M'+M.d+' × '+fmt(L)+' threaded rod (DIN 976 style)',['Ø'+M.d+' × '+fmt(L)+' mm, chamfered ends.',note]);
}
function nut(t){
 const M=metricOf(t);if(!M)return ask('Give the nut size, e.g. “piuliță M10” (M3–M24).');
 const b=builder(),R=M.s/Math.sqrt(3),c=Math.min(M.m*.2,(R*1.02-M.s*.475)*Math.tan(Math.PI/6));
 let body=b.extrude(M.m,hexagon(M.s));
 body=b.inter(body,b.revolve([[0,0],[M.s*.475,0],[R*1.02,c],[R*1.02,M.m-c],[M.s*.475,M.m],[0,M.m]]));
 b.name(body,'Chamfered hex body');const real=wantsThread(t);body=b.cut(body,b.cyl(real?M.d-1.0825*M.p:M.tap,M.m+2,0,0,-1));
 b.name(body,'Body with bore');if(real){body=b.name(b.cut(body,b.name(b.thread(M.d,M.p,M.m),'Thread groove tool')),'Body with internal thread');body=b.cut(body,b.frustum(M.d*1.05,M.d-1.0825*M.p,M.p*.6));body=b.cut(body,b.frustum(M.d-1.0825*M.p,M.d*1.05,M.p*.6,0,0,M.m-M.p*.6))}
 b.name(body,'Finished nut');
 return ok(b.done(body),'M'+M.d+' hex nut (ISO 4032)',['Across flats '+M.s+' mm, height '+M.m+' mm, chamfered both sides.',real?'Real internal helical thread, pitch '+M.p+' mm, countersunk at both ends. Add “fără filet” for a fast plain bore.':'Plain bore at the tap-drill Ø'+M.tap+' mm: thread not modelled because you asked for no thread.']);
}
function washer(t){
 const M=metricOf(t);if(!M)return null;
 const [d1,d2,h]=M.w,b=builder();
 return ok(b.done(b.revolve([[d1/2,0],[d2/2,0],[d2/2,h],[d1/2,h]])),'M'+M.d+' flat washer (ISO 7089)',['Ø'+d1+' / Ø'+d2+' × '+h+' mm.']);
}
function bearing(t){
 const m=t.match(/\b(6\d{2,3})(?:\s*-?\s*(?:zz|2z|2rs|rs|z))?\b/);
 if(!m)return null;
 const B0=BEARINGS[m[1]];if(!B0)return ask('Bearing '+m[1]+' is not in the table. Available: '+Object.keys(BEARINGS).join(', ')+'.');
 const [d,D,B]=B0,w=(D-d)/2,ring=Math.max(.8,w*.28),c=Math.min(.4,B*.06),b=builder();
 const outer=b.revolve([[D/2-ring,0],[D/2-c,0],[D/2,c],[D/2,B-c],[D/2-c,B],[D/2-ring,B]]);
 const inner=b.revolve([[d/2,c],[d/2+c,0],[d/2+ring,0],[d/2+ring,B],[d/2+c,B],[d/2,B-c]]);
 const shield=b.revolve([[d/2+ring+.15,.35],[D/2-ring-.15,.35],[D/2-ring-.15,B-.35],[d/2+ring+.15,B-.35]]);
 return ok(b.done(b.group([outer,inner,shield])),'Ball bearing '+m[1]+'-2Z',['d '+d+' × D '+D+' × B '+B+' mm (catalogue size).','Outer ring, inner ring and shields as separate bodies; balls and cage are not modelled.']);
}
function bushing(t){
 let D=get(t,new RegExp('\\b(?:exterior|ext\\.?|outer|od|diametrul? exterior)\\s*(?:de\\s*|=\\s*)?'+NUM)),d=get(t,new RegExp('\\b(?:interior|int\\.?|inner|id|diametrul? interior|alezaj|bore)\\s*(?:de\\s*|=\\s*)?'+NUM)),L=lengthIn(t)??heightIn(t);
 const x3=dims3(t);if(x3&&D===null&&d===null){const [a,c,e]=x3;d=Math.min(a,c);D=Math.max(a,c);L=L??e}
 const assumed=[];if(D===null&&d===null){D=diameterIn(t)??20;assumed.push('outer Ø'+D)}
 if(D===null){D=d+Math.max(4,d*.5);assumed.push('outer Ø'+fmt(D))}if(d===null){d=Math.round(D*.6);assumed.push('bore Ø'+d)}if(L===null){L=Math.round(D*1.2);assumed.push('length '+L)}
 if(d>=D||L<=0||D>600||L>600)return ask('A bushing needs inner Ø < outer Ø and a positive length, e.g. “bucșă exterior 30 interior 20 lungime 40”.');
 const collar=/\b(?:guler|flansa|cu flansa|collar|flange|flanged)\b/.test(t);
 const c=Math.min(.8,(D-d)/8,L/10),b=builder();let pts,extra='';
 if(collar){const F=get(t,new RegExp('(?:guler|flansa|collar|flange)\\D{0,6}'+NUM))??Math.round(D*1.4),ft=get(t,new RegExp('(?:guler|flansa|collar|flange)\\D{0,6}\\d+(?:\\.\\d+)?\\s*x\\s*'+NUM))??Math.max(2,Math.round(L*.15));
  if(F<=D||ft>=L)return ask('The collar must be larger than the outer diameter and thinner than the length.');
  pts=[[d/2+c,0],[F/2,0],[F/2,ft],[D/2,ft],[D/2,L-c],[D/2-c,L],[d/2+c,L],[d/2,L-c],[d/2,c]];extra='Collar Ø'+fmt(F)+' × '+fmt(ft)+' mm.'}
 else pts=[[d/2+c,0],[D/2-c,0],[D/2,c],[D/2,L-c],[D/2-c,L],[d/2+c,L],[d/2,L-c],[d/2,c]];
 return ok(b.done(b.revolve(pts)),collar?'Flanged bushing':'Bushing',['Outer Ø'+fmt(D)+', bore Ø'+fmt(d)+', length '+fmt(L)+' mm, '+fmt(c)+' mm chamfers.',extra,assumed.length?'Assumed: '+assumed.join(', ')+' mm.':'']);
}
function holeSpec(t){
 const m=t.match(/(?:\b(\d+|o|una?|doua|doi|trei|patru|sase|opt|two|three|four|six|eight|a|an)\s*)?(?:x\s*)?\b(?:gauri|gaura|gaurile|holes?|orificii|orificiu)\b/);
 if(!m)return null;
 const n=m[1]?(COUNT[m[1]]??+m[1]):(/gauri|holes|orificii/.test(m[0])?2:1);
 const after=t.slice(t.indexOf(m[0])+m[0].length);
 const M=metricOf(after);const dd=get(after,new RegExp('^\\D{0,24}?'+NUM));
 return {n:clamp(n||1,1,12),d:M?M.tap:dd,metric:M?M.d:null,pitch:M?M.p:null};
}
function bracket(t){
 const x3=dims3(t),x2=dims2(t);
 let [a,bh,th]=x3??(x2?[x2[0],x2[1],thickIn(t)??5]:[60,40,thickIn(t)??5]);
 const W=widthIn(t)??Math.max(20,Math.round(Math.min(a,bh)*.75));
 if(th<=0||th>=Math.min(a,bh)/2||a>500||bh>500||W>500)return ask('An L bracket needs legs longer than twice the thickness, e.g. “suport în L 80x40x5, lățime 30”.');
 const b=builder(),notes=['Legs '+fmt(a)+' × '+fmt(bh)+' mm, thickness '+fmt(th)+', width '+fmt(W)+' mm.'];
 let body=b.turn(b.extrude(W,[[0,0],[a,0],[a,th],[th,th],[th,bh],[0,bh]]),90,1,0,0);
 body=b.move(body,-a/2,W/2,0);
 const rib=/\b(?:nervura|nervuri|rigidizare|gusset|rib)\b/.test(t);
 if(rib){const rt=th,ri=b.turn(b.extrude(rt,[[th,th],[th+(a-th)*.55,th],[th,th+(bh-th)*.55]]),90,1,0,0);body=b.union(body,b.move(ri,-a/2,rt/2,0));notes.push('Centre rib '+fmt(rt)+' mm.')}
 const h=holeSpec(t);
 if(h){const d=h.d??Math.max(3,Math.round(th*1.2)),per=Math.max(1,Math.ceil(h.n/2)),both=h.n>=2;
  const ys=Array.from({length:per},(_,j)=>-W/2+W*(j+.5)/per).map(y=>rib&&per===1?W/4:y);
  if(d>=Math.min(W,a-th,bh-th)*.8)return ask('Holes are too large for this bracket.');
  const v=b.cyl(d,th+2);body=b.cutAt(body,v,ys.map(y=>[-a/2+th+(a-th)*.55,y,-1]));
  if(both){const hz=b.turn(b.cyl(d,th+2),90,0,1,0);body=b.cutAt(body,hz,ys.map(y=>[-a/2-1,y,th+(bh-th)*.55]))}
  notes.push((both?per*2:per)+' × Ø'+fmt(d)+' mm through-holes'+(h.metric?' (M'+h.metric+' tap drill)':'')+'.')}
 return ok(b.done(body),'L bracket',notes);
}
function profile(t){
 const kind=/\b(?:teava|tub|tube|tubing)\s+(?:rectangulara|patrata|dreptunghiulara|rectangular|square|box)|\b(?:rhs|shs|box section)\b/.test(t)?'box':/\bprofil(?:ul)?\s*(?:in\s*)?(?:u|c)\b|\b(?:u|c)[- ]?(?:profile|channel)\b|\bchannel\b/.test(t)?'u':/\bprofil(?:ul)?\s*(?:in\s*)?t\b|\bt[- ]?(?:profile|bar|beam)\b/.test(t)?'t':/\bprofil(?:ul)?\s*(?:in\s*)?(?:i|h)\b|\b(?:i|h)[- ]?(?:beam|profile)\b|\bgrinda\b/.test(t)?'i':'l';
 const x3=dims3(t),x2=dims2(t);let [A,B,th]=x3??(x2?[x2[0],x2[1],thickIn(t)??3]:[40,40,thickIn(t)??4]);
 const L=lengthIn(t)??200;
 if(th<=0||th*2>=Math.min(A,B)||A>400||B>400||L>1000)return ask('A profile needs sides longer than twice the wall, e.g. “profil U 50x30x3 lungime 200”.');
 const b=builder();let pts,inner=null,title;
 if(kind==='l'){title='L angle profile';pts=[[0,0],[A,0],[A,th],[th,th],[th,B],[0,B]]}
 else if(kind==='u'){title='U channel profile';pts=[[0,0],[B,0],[B,th],[th,th],[th,A-th],[B,A-th],[B,A],[0,A]]}
 else if(kind==='t'){title='T profile';pts=[[-th/2,0],[th/2,0],[th/2,A-th],[B/2,A-th],[B/2,A],[-B/2,A],[-B/2,A-th],[-th/2,A-th]]}
 else if(kind==='i'){title='I beam profile';pts=[[-B/2,0],[B/2,0],[B/2,th],[th/2,th],[th/2,A-th],[B/2,A-th],[B/2,A],[-B/2,A],[-B/2,A-th],[-th/2,A-th],[-th/2,th],[-B/2,th]]}
 else{title='Rectangular tube';pts=[[-A/2,-B/2],[A/2,-B/2],[A/2,B/2],[-A/2,B/2]];inner=[[-A/2+th,-B/2+th],[A/2-th,-B/2+th],[A/2-th,B/2-th],[-A/2+th,B/2-th]]}
 let body=b.extrude(L,pts);if(inner)body=b.cut(body,b.extrude(L+2,inner,-1));
 body=b.move(b.turn(b.turn(body,90,0,1,0),90,1,0,0),-L/2,0,kind==='box'?B/2:0);
 return ok(b.done(body),title,[(kind==='box'?fmt(A)+' × '+fmt(B):fmt(A)+' × '+fmt(B))+' × '+fmt(th)+' mm section, length '+fmt(L)+' mm, laid along X.',lengthIn(t)?'':'Assumed length 200 mm.']);
}
function pulley(t){
 const b=builder(),bore=get(t,new RegExp('(?:alezaj|bore|ax|arbore|gaura)\\s*(?:de\\s*|diam\\w*\\s*)?'+NUM));
 if(/\b(?:gt2|curea dintata|timing|dintata)\b/.test(t)||/\bdinti\b/.test(t)){
  const N=get(t,new RegExp(NUM+'\\s*(?:dinti|teeth|t)\\b'))??20;
  if(!Number.isInteger(N)||N<10||N>80)return ask('GT2 pulleys here have 10–80 teeth.');
  let m=1;while(!(N%m===0&&N/m<=12))m++;if(m>12)return ask('Use a tooth count with a divisor, e.g. 16, 20, 36, 40 or 60.');
  const OD=N*2/Math.PI-.508,F=OD/2+1.6,d=bore??5,W=get(t,new RegExp('(?:curea|belt|latime|width)\\D{0,6}'+NUM+'\\s*mm'))??6;
  if(d>=OD-2)return ask('The bore is too large for this pulley.');
  let body=b.revolve([[d/2,0],[F,0],[F,1],[OD/2,1],[OD/2,W+1],[F,W+1],[F,W+2],[d/2,W+2]]);
  const tooth=b.cyl(1.25,W+.2,OD/2+.12,0,.9);const copies=[tooth];for(let j=1;j<m;j++)copies.push(b.turn(tooth,360*j/N,0,0,1));
  const one=b.group(copies),all=N/m>1?b.circ(one,N/m):one;body=b.cut(body,all);
  return ok(b.done(body),'GT2 timing pulley, '+N+' teeth',['Pitch 2 mm, outside Ø'+fmt(OD)+' mm, flanges Ø'+fmt(2*F)+', belt width '+fmt(W)+', bore Ø'+fmt(d)+' mm.','Tooth gaps are approximated by round cuts.']);
 }
 const D=diameterIn(t)??get(t,new RegExp(NUM+'\\s*mm'))??80,n=clamp(get(t,/(\d)\s*(?:canale|grooves|caneluri)/)??1,1,4),d=bore??Math.max(6,Math.round(D*.2));
 const g=Math.min(D*.15,11),tw=Math.min(9.7,2*g*Math.tan(19*Math.PI/180)+2),bw=Math.max(1,tw-2*g*Math.tan(19*Math.PI/180)),pitch=tw+3,W=n*pitch+3;
 if(d>=D-2*g-4||D>600)return ask('The bore is too large for this pulley diameter.');
 const pts=[[d/2,0],[D/2,0]];for(let i=0;i<n;i++){const z0=1.5+i*pitch+1.5;pts.push([D/2,z0],[D/2-g,z0+(tw-bw)/2],[D/2-g,z0+(tw+bw)/2],[D/2,z0+tw])}pts.push([D/2,W],[d/2,W]);
 return ok(b.done(b.revolve(pts)),'V-belt pulley',['Outside Ø'+fmt(D)+' mm, '+n+' groove'+(n>1?'s':'')+' (38°, depth '+fmt(g)+' mm), width '+fmt(W)+', bore Ø'+fmt(d)+' mm.']);
}
function enclosure(t){
 const x3=dims3(t);let [L,W,H]=x3??[100,60,40];const th=thickIn(t)??2;
 if(th<=0||th*3>=Math.min(L,W,H)||Math.max(L,W,H)>600)return ask('An enclosure needs walls thinner than a third of its size, e.g. “carcasă 100x60x40 perete 2”.');
 const b=builder(),r=/\b(?:rotunj\w*|rounded|fillet|raza)\b/.test(t)?clamp(get(t,new RegExp('(?:raza|radius|rotunj\\w*|fillet)\\D{0,8}'+NUM))??3,.5,Math.min(L,W)/6):0;
 const outline=(l,w,rr)=>rr>.2?roundedRect(l,w,rr):[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]];
 let outer=b.extrude(H,outline(L,W,r));
 let body=b.cut(outer,b.extrude(H,outline(L-2*th,W-2*th,r-th),th));const notes=['Outside '+fmt(L)+' × '+fmt(W)+' × '+fmt(H)+' mm, walls '+fmt(th)+' mm, open top.',r?'Vertical corners rounded R'+fmt(r)+' mm.':''];
 if(/\b(?:stalp\w*|bosaj\w*|standoff\w*|suruburi|screw posts?|coloane)\b/.test(t)){const pd=7,ph=H-th-3,px=L/2-th-pd/2,py=W/2-th-pd/2;const post=b.cyl(pd,ph);body=b.union(body,b.group([[px,py],[-px,py],[px,-py],[-px,-py]].map(([x,y])=>b.move(post,x,y,th))));const hole=b.cyl(2.5,ph);body=b.cutAt(body,hole,[[px,py,th+1],[-px,py,th+1],[px,-py,th+1],[-px,-py,th+1]]);notes.push('4 corner screw posts Ø7 with Ø2.5 holes.')}
 if(/\b(?:capac|lid|cover)\b/.test(t)){let lid=b.extrude(th,outline(L,W,r));const lip=b.extrude(2,outline(L-2*th-.4,W-2*th-.4,r-th-.2),th);lid=b.move(b.union(lid,lip),L+15,0,0);body=b.group([body,lid]);notes.push('Separate lid with a 2 mm locating lip (0.2 mm clearance), placed beside the box.')}
 return ok(b.done(body),'Enclosure',notes);
}
function shaft(t){
 let seg=[...t.matchAll(new RegExp(NUM+'x'+NUM,'g'))].map(m=>[+m[1],+m[2]]);const notes=[];
 if(!seg.length){const ds=(t.match(new RegExp('(?:diametre|diam\\w*|trepte)\\s*(?:de\\s*)?((?:\\d+(?:\\.\\d+)?\\s*(?:mm)?\\s*(?:/|,|si|and|-)\\s*)+\\d+(?:\\.\\d+)?)'))||[])[1];
  const nums=ds?ds.match(/\d+(?:\.\d+)?/g).map(Number):[...t.matchAll(new RegExp(NUM+'\\s*mm'))].map(m=>+m[1]);
  const ls=(t.match(new RegExp('lungimi(?:le)?\\s*(?:de\\s*)?((?:\\d+(?:\\.\\d+)?\\s*(?:mm)?\\s*(?:/|,|si|and|-)\\s*)+\\d+(?:\\.\\d+)?)'))||[])[1];
  let lens=ls?ls.match(/\d+(?:\.\d+)?/g).map(Number):null;const total=lengthIn(t);
  let dia=nums.slice(0,ds?undefined:nums.length-(total&&nums.includes(total)?1:0));
  if(!ds&&total!==null){const i=dia.lastIndexOf(total);if(i>=0)dia.splice(i,1)}
  if(!dia.length)return ask('Describe the steps as diameter x length, e.g. “arbore în trepte 20x30, 30x50, 20x30”.');
  if(!lens||lens.length!==dia.length){const T=total??dia.length*40;lens=dia.map(()=>T/dia.length);notes.push('Assumed equal step lengths ('+fmt(T/dia.length)+' mm each).')}
  seg=dia.map((d,i)=>[d,lens[i]]);
 }
 const merged=[];for(const s of seg){const last=merged.at(-1);if(last&&Math.abs(last[0]-s[0])<1e-9)last[1]+=s[1];else merged.push([...s])}
 if(merged.length>12||merged.some(([d,l])=>d<=1||l<=1||d>300)||merged.reduce((a,s)=>a+s[1],0)>1000)return ask('Use 1–12 steps with positive diameters up to 300 mm and a total length up to 1000 mm.');
 const pts=[[0,0]];let z=0;const c=.5;
 merged.forEach(([d,l],i)=>{const r=d/2;const prev=i?merged[i-1][0]/2:0,next=i<merged.length-1?merged[i+1][0]/2:0;
  if(r>prev){const ch=Math.min(c,l/4,(r-prev)/2);pts.push([r-ch,z],[r,z+ch])}else pts.push([r,z]);
  z+=l;if(r>next){const ch=Math.min(c,l/4,(r-next)/2);pts.push([r,z-ch],[r-ch,z])}else pts.push([r,z])});
 pts.push([0,z]);
 const b=builder();let body=b.revolve(pts);
 if(/\b(?:pana|canal de pana|keyway|key)\b/.test(t)){let zi=0,best=0;merged.forEach(([d],i)=>{if(d>merged[best][0])best=i});for(let i=0;i<best;i++)zi+=merged[i][1];const [d,l]=merged[best];const [,kw,kd]=KEYS.find(([u])=>d<=u);const lk=Math.max(kw*2,l*.7);
  const key=b.box(kd+1,kw,lk,d/2-kd+(kd+1)/2,0,zi+(l-lk)/2);body=b.cut(body,key);notes.push('Keyway '+kw+' × '+kd+' mm (DIN 6885), '+fmt(lk)+' mm long, square ends, on the Ø'+fmt(d)+' step.')}
 return ok(b.done(body),'Stepped shaft',['Steps (Ø × length): '+merged.map(([d,l])=>fmt(d)+' × '+fmt(l)).join(', ')+' mm; total '+fmt(z)+' mm along Z; 0.5 mm chamfers.',...notes]);
}

// ───────────────────────── feature composition ─────────────────────────

const FEATURE_WORDS=/\b(?:gauri|gaura|holes?|orificii|orificiu|buzunar\w*|pocket\w*|degajar\w*|locas\w*|canal\w*|slot\w*|fant\w*|bosaj\w*|boss\w*|stift\w*|pin|cep|stud|tesit\w*|chamfer\w*|rotunj\w*|fillet\w*|racordar\w*|raza|alezaj|bore|lamaj\w*|counterbor\w*|filetat\w*|threaded|scobit\w*|golit\w*|hollow\w*|shell|decupaj\w*|decupar\w*|crestatur\w*|notch\w*|colturi rotunjite|rounded corners)\b|\bcilindru\b.*\b(?:deasupra|pe fata|on top|sus)\b/;
const SHAPED=/\b(?:piesa|placa|placuta|bloc|block|plate|part)\s*(?:in\s*(?:forma\s*(?:de\s*)?)?)?(l|t|u)\b|\b(l|t|u)[- ]shaped?\b/;
function shapedOutline(k,A,B,T){
 if(k==='l')return {pts:[[-A/2,-B/2],[A/2,-B/2],[A/2,-B/2+T],[-A/2+T,-B/2+T],[-A/2+T,B/2],[-A/2,B/2]],spots:[[T/2,-B/2+T/2],[-A/2+T/2,T/2],[-A/2+T/2,-B/2+T/2]]};
 if(k==='t')return {pts:[[-T/2,-B/2],[T/2,-B/2],[T/2,B/2-T],[A/2,B/2-T],[A/2,B/2],[-A/2,B/2],[-A/2,B/2-T],[-T/2,B/2-T]],spots:[[-(A+T)/4,B/2-T/2],[(A+T)/4,B/2-T/2],[0,-T/2]]};
 return {pts:[[-A/2,-B/2],[A/2,-B/2],[A/2,B/2],[A/2-T,B/2],[A/2-T,-B/2+T],[-A/2+T,-B/2+T],[-A/2+T,B/2],[-A/2,B/2]],spots:[[-A/2+T/2,T/2],[A/2-T/2,T/2],[0,-B/2+T/2]]};
}
function baseOf(t){
 const sh=t.match(SHAPED);
 if(sh){const k=sh[1]||sh[2],x3=dims3(t),x2=dims2(t);let [A,B,H]=x3??(x2?[x2[0],x2[1],heightIn(t)??thickIn(t)??10]:[60,40,heightIn(t)??thickIn(t)??10]);
  const T=get(t,new RegExp('(?:brat\\w*|arm\\w*|latime(?:a)?\\s*brat\\w*)\\s*(?:de\\s*|=\\s*)?'+NUM))??Math.round(Math.min(A,B)/3);
  if(T>=Math.min(A,B)-1)return {error:'The arm width must be smaller than both sides of the '+k.toUpperCase()+' piece.'};
  const o=shapedOutline(k,A,B,T);return {kind:'block',shape:k,L:A,W:B,H,arm:T,outline:o.pts,spots:o.spots,assumed:!x3&&!x2};}
 const tubeAt=t.search(/\b(?:teava|tub|tube|pipe)\b/);
 if(tubeAt>=0&&!/\b(?:rectangulara|patrata|dreptunghiulara|rectangular|square)\b/.test(t)){
  let D=get(t,new RegExp('\\b(?:exterior|outer|od)\\s*(?:de\\s*|=\\s*)?'+NUM))??diameterIn(t)??get(t.slice(tubeAt),new RegExp(NUM)),wall=thickIn(t),d=get(t,new RegExp('\\b(?:interior|inner|id)\\s*(?:de\\s*|=\\s*)?'+NUM)),H=lengthIn(t)??heightIn(t);
  const assumed=D===null||H===null||(d===null&&wall===null);D=D??50;d=d??(wall!==null?D-2*wall:D*.8);H=H??100;
  if(d<=0||d>=D)return {error:'A tube needs inner Ø < outer Ø.'};
  return {kind:'cylinder',D,H,bore:d,assumed};}
 const blockAt=t.search(/\b(?:bloc|block|placa|placuta|plate|paralelipiped|cuboid|cub|cube|piesa|baza|base)\b/),cylAt=t.search(/\b(?:cilindru|cylinder|disc|disk|rondela)\b/);
 if(blockAt<0&&cylAt<0)return null;
 if(blockAt>=0&&(cylAt<0||blockAt<cylAt)){
  const head=t.slice(blockAt,blockAt+60);const x3=dims3(head),x2=dims2(head);
  if(/\b(?:cub|cube)\b/.test(head)&&!x3){const s=get(head,new RegExp('(?:latura|side|cub|cube)\\D{0,10}'+NUM))??30;return {kind:'block',L:s,W:s,H:s,assumed:get(head,new RegExp(NUM))===null}}
  const cr=/\b(?:colturi rotunjite|rounded corners)\b/.test(t)?get(t,new RegExp('(?:colturi rotunjite|rounded corners)\\s*(?:de\\s*|cu\\s*)?(?:raza\\s*|r\\s*|radius\\s*)?(?:de\\s*)?'+NUM))??5:0;
  const mk=(L,W,H,assumed)=>cr?{kind:'block',L,W,H,assumed,corner:Math.min(cr,L/2-.5,W/2-.5),outline:roundedRect(L,W,cr)}:{kind:'block',L,W,H,assumed};
  if(x3)return mk(x3[0],x3[1],x3[2]);
  if(x2){const th=thickIn(t)??heightIn(t);return mk(x2[0],x2[1],th??10,th===null)}
  return {kind:'block',L:80,W:50,H:/placa|plate|placuta/.test(head)?8:20,assumed:true};
 }
 const head=t.slice(cylAt);const x2=dims2(head.slice(0,40));
 let D=diameterIn(head.slice(0,50))??(x2?x2[0]:get(head.slice(0,40),new RegExp(NUM))),H=heightIn(t)??thickIn(t)??lengthIn(t)??(x2?x2[1]:null);
 const assumed=D===null||H===null;D=D??60;H=H??(/disc|disk|rondela/.test(head)?10:40);
 return {kind:'cylinder',D,H,assumed};
}
function positionsFor(base,n,place,inset,pcd){
 if(base.kind==='cylinder'||place==='circle'){const R=(pcd??(base.kind==='cylinder'?base.D*.65:Math.min(base.L,base.W)*.6))/2;if(n===1&&!pcd)return [[0,0]];const a0=n===4?45:90;return Array.from({length:n},(_,i)=>{const a=(a0+360*i/n)*Math.PI/180;return [R*Math.cos(a),R*Math.sin(a)]})}
 const ex=base.L/2-inset,ey=base.W/2-inset;
 if(place==='center'||n===1)return n===1?[[0,0]]:Array.from({length:n},(_,i)=>[-ex+2*ex*i/(n-1),0]);
 if(place==='row')return Array.from({length:n},(_,i)=>[-ex+2*ex*i/(n-1),0]);
 if(place==='corners'||n===4){const c=[[ex,ey],[-ex,ey],[-ex,-ey],[ex,-ey]];return n===2?[c[0],c[2]]:c.slice(0,Math.min(4,n)).concat(n>4?Array.from({length:n-4},(_,i)=>[-ex+2*ex*(i+1)/(n-3),0]):[])}
 if(n%2===0&&n>=6){const k=n/2;return [-ey,ey].flatMap(y=>Array.from({length:k},(_,i)=>[-ex+2*ex*i/(k-1),y]))}
 return Array.from({length:n},(_,i)=>[-ex+2*ex*i/(n-1),0]);
}
/** A hole position given in the text: “x 20 y -10” (from the centre) or “20 de stânga și 15 de jos” (from the edges). */
function exactXY(c,base){
 const hw=(base.kind==='block'?base.L:base.D)/2,hd=(base.kind==='block'?base.W:base.D)/2;
 const xy=c.match(/\bx\s*=?\s*(-?\d+(?:\.\d+)?)\s*,?\s*(?:&\s*)?y\s*=?\s*(-?\d+(?:\.\d+)?)/);
 let x=null,y=null;
 if(xy){x=+xy[1];y=+xy[2]}
 else{
  const from=(words)=>get(c,new RegExp(NUM+'\\s*(?:mm)?\\s*(?:de\\s*|from\\s*)?(?:la\\s*|the\\s*)?(?:marginea\\s*|latura\\s*)?(?:din\\s*|de\\s*)?(?:'+words+')\\b'));
  const l=from('stanga|left'),r=from('dreapta|right'),bo=from('jos|bottom|fata|front'),tp=from('sus|top|spate|back');
  if(l===null&&r===null&&bo===null&&tp===null)return null;
  x=l!==null?-hw+l:r!==null?hw-r:0;y=bo!==null?-hd+bo:tp!==null?hd-tp:0;
 }
 if(Math.abs(x)>=hw||Math.abs(y)>=hd)return {error:'That hole position is outside the base ('+fmt(2*hw)+' × '+fmt(2*hd)+' mm).'};
 return {x,y};
}
export function featureRequest(input){
 const t=normalizeIndustrial(input);
 if(!FEATURE_WORDS.test(t))return null;
 const base=baseOf(t);if(!base)return null;if(base.error)return ask(base.error);
 const b=builder(),notes=[],done=[];let advanced=base.kind==='cylinder'||!!base.outline;
 const top=base.kind==='block'?base.H:base.H,minXY=base.kind==='block'?Math.min(base.L,base.W):base.D;
 let body=base.outline?b.extrude(base.H,base.outline):base.kind==='block'?b.box(base.L,base.W,base.H):b.cyl(base.D,base.H);
 b.name(body,'Base');if(base.bore)body=b.name(b.cut(body,b.cyl(base.bore,base.H+2,0,0,-1)),'Tube');
 notes.push(base.shape?base.shape.toUpperCase()+'-shaped base '+fmt(base.L)+' × '+fmt(base.W)+' mm, arm '+fmt(base.arm)+', height '+fmt(base.H)+' mm.':base.bore?'Tube Ø'+fmt(base.D)+' / Ø'+fmt(base.bore)+' × '+fmt(base.H)+' mm.':base.kind==='block'?'Base '+fmt(base.L)+' × '+fmt(base.W)+' × '+fmt(base.H)+' mm'+(base.corner?', corners R'+fmt(base.corner):'')+'.':'Base cylinder Ø'+fmt(base.D)+' × '+fmt(base.H)+' mm.');
 if(base.corner)done.push('rounded corners R'+fmt(base.corner));
 if(base.assumed)notes.push('Some base dimensions were assumed: give them, e.g. “bloc 80x50x20”.');
 const minDim=Math.min(minXY,base.H);
 const fil=t.match(new RegExp('(?:rotunj\\w*|fillet\\w*|racordar\\w*|raza)(?:\\s*(?:de|r|=))?\\s*'+NUM));
 const cha=t.match(new RegExp('(?:tesit\\w*|chamfer\\w*)(?:\\s*(?:de|=))?\\s*'+NUM));
 const tf=t.replace(/colturi rotunjite(?:\s*(?:de|cu))?(?:\s*(?:raza|r))?(?:\s*de)?\s*\d*(?:\.\d+)?|rounded corners/g,' ');
 if(/\b(?:rotunj\w*|fillet\w*|racordar\w*)\b/.test(tf)){const r=clamp(fil?+fil[1]:2,.3,minDim/3);body=b.fillet(body,r);advanced=true;done.push('all edges rounded R'+fmt(r))}
 else if(/\b(?:tesit\w*|chamfer\w*)\b/.test(t)){const c=clamp(cha?+cha[1]:1,.2,minDim/3);body=b.chamfer(body,c);advanced=true;done.push('all edges chamfered '+fmt(c)+' mm')}
 if(/\b(?:scobit\w*|golit\w*|hollow\w*|shell)\b/.test(t)&&!base.bore){
  if(base.shape)return ask('Hollowing works on blocks, rounded plates and cylinders, not on L/T/U pieces yet.');
  const w=thickIn(t)??2;if(w*2.5>=minDim)return ask('The wall '+fmt(w)+' mm is too thick for this base.');
  const inner=base.kind==='cylinder'?b.cyl(base.D-2*w,base.H,0,0,w):base.corner&&base.corner-w>.3?b.extrude(base.H,roundedRect(base.L-2*w,base.W-2*w,base.corner-w),w):b.box(base.L-2*w,base.W-2*w,base.H,0,0,w);
  body=b.name(b.cut(body,b.name(inner,'Cavity')),'Hollowed base');advanced=true;done.push('hollowed, wall '+fmt(w)+' mm, open top');
 }
 // bosses go on top before the holes so a central hole can pass through them
 // keep “20 de stânga și 15 de jos” and “x 10 și y 5” in one clause
 const tc=t.replace(/\b(?:si|and)\s+(?=(?:y\b|\d+(?:\.\d+)?\s*(?:mm\s*)?(?:de\s*|from\s*)?(?:la\s*|the\s*)?(?:jos|sus|stanga|dreapta|bottom|top|left|right|fata|spate|front|back)\b))/g,'& ');
 const clauses=tc.split(/,|;|\bsi\b|\band\b|\bplus\b|\bcu\b|\bwith\b/).map(s=>s.trim()).filter(Boolean);
 let topZ=top;
 for(const c of clauses){
  if(/\b(?:bosaj\w*|boss\w*|stift\w*|pin|cep|stud|stalp\w*)\b/.test(c)||(/\bcilindru\b/.test(c)&&base.kind==='block')){
   const d=diameterIn(c)??get(c,new RegExp(NUM))??Math.round(minXY*.3),h=heightIn(c)??get(c,new RegExp(NUM+'\\s*(?:mm)?\\s*(?:inaltime|inalt|height|high|tall)'))??Math.round(Math.min(d,base.H));
   if(d>=minXY)return ask('The boss Ø'+d+' is larger than the base.');
   body=b.name(b.union(body,b.name(b.cyl(d,h,0,0,top),'Boss Ø'+fmt(d))),'With boss');topZ=top+h;advanced=true;done.push('boss Ø'+fmt(d)+' × '+fmt(h)+' mm on top');
  }
 }
 for(const c of clauses){
  if(/\b(?:canal de pana|keyway)\b/.test(c))continue;
  if(/\b(?:decupaj\w*|decupar\w*|crestatur\w*|notch\w*)\b/.test(c)){
   if(base.kind!=='block')return ask('Edge notches work on blocks and plates.');
   const [na,nb]=dims2(c)??[base.L*.2,base.W*.3];if(na>=base.L||nb>=base.W)return ask('The notch is larger than the base.');
   const corner=/\b(?:colt\w*|corner)\b/.test(c);
   body=b.cut(body,b.box(na+1,nb+(corner?1:0),base.H+2,base.L/2-na/2+.5,corner?base.W/2-nb/2+.5:0,-1));advanced=true;done.push('notch '+fmt(na)+' × '+fmt(nb)+' mm '+(corner?'at a corner':'in the middle of the right edge'));continue;
  }
  if(/\b(?:buzunar\w*|pocket\w*|degajar\w*|locas\w*)\b/.test(c)){
   const x2=dims2(c),dep=get(c,new RegExp('(?:adanc\\w*|depth|deep|adancime)\\s*(?:de\\s*)?'+NUM))??Math.round(base.H/2*10)/10;
   const round=/\b(?:rotund|circular|round)\b/.test(c)||(!x2&&diameterIn(c)!==null);
   if(dep>=base.H)return ask('The pocket depth must be less than the base height ('+fmt(base.H)+' mm).');
   if(round){const d=diameterIn(c)??get(c,new RegExp(NUM))??minXY*.5;if(d>=minXY-2)return ask('The pocket is larger than the base.');body=b.name(b.cut(body,b.name(b.cyl(d,dep+1,0,0,top-dep),'Round pocket tool')),'With round pocket');done.push('round pocket Ø'+fmt(d)+' × '+fmt(dep)+' deep')}
   else{const [pl,pw]=x2??[base.kind==='block'?base.L*.5:base.D*.4,base.kind==='block'?base.W*.5:base.D*.4];if(base.kind==='block'?(pl>=base.L-2||pw>=base.W-2):Math.hypot(pl,pw)>=base.D-2)return ask('The pocket is larger than the base.');body=b.name(b.cut(body,b.name(b.box(pl,pw,dep+1,0,0,top-dep),'Pocket tool')),'With pocket');done.push('pocket '+fmt(pl)+' × '+fmt(pw)+' × '+fmt(dep)+' deep')}
   advanced=true;continue;
  }
  if(/\b(?:canal\w*|slot\w*|fant\w*|lumina)\b/.test(c)){
   const x2=dims2(c)??[base.kind==='block'?base.L*.4:base.D*.4,Math.max(4,minXY*.12)];const [sl,sw]=x2[0]>=x2[1]?x2:[x2[1],x2[0]];
   const dep=get(c,new RegExp('(?:adanc\\w*|depth|deep)\\s*(?:de\\s*)?'+NUM));const h=dep??base.H;const z=dep?top-dep:-1;
   if(sl>=(base.kind==='block'?base.L:base.D)-2)return ask('The slot is longer than the base.');
   const slot=b.union(b.box(sl-sw,sw,h+(dep?1:2)),b.union(b.cyl(sw,h+(dep?1:2),(sl-sw)/2,0,0),b.cyl(sw,h+(dep?1:2),-(sl-sw)/2,0,0)));
   body=b.name(b.cut(body,b.name(b.move(slot,0,0,z),'Slot tool')),'With slot');done.push((dep?'slot ':'through slot ')+fmt(sl)+' × '+fmt(sw)+(dep?' × '+fmt(dep)+' deep':'')+' (rounded ends)');advanced=true;continue;
  }
  const h=holeSpec(c);
  if(h||/\b(?:alezaj|bore)\b/.test(c)){
   const spec=h??{n:1,d:get(c,new RegExp('(?:alezaj|bore)\\D{0,12}'+NUM)),metric:null};
   const d=spec.d??Math.max(3,Math.round(minXY*.1));if(d>=minXY*.9)return ask('Hole Ø'+d+' is too large for the base.');
   const place=/\b(?:colt\w*|corner\w*)\b/.test(c)?'corners':/\b(?:cerc|pcd|circle|circular|pe diametrul)\b/.test(c)?'circle':/\b(?:centr\w*|center|middle|mijloc)\b/.test(c)||/\b(?:alezaj|bore)\b/.test(c)?'center':/\b(?:linie|rand|row|line|in sir)\b/.test(c)?'row':null;
   const side=/\b(?:lateral\w*|side|transversal\w*|radial\w*|cross)\b/.test(c)?'x':/\b(?:frontal\w*|din fata|front)\b/.test(c)?'y':null;
   if(side){
    const zc=get(c,new RegExp('(?:inaltimea?|height|z)\\s*(?:de\\s*|=\\s*)?'+NUM))??base.H/2;if(zc-d/2<.5||zc+d/2>base.H-.5)return ask('The side hole does not fit the height '+fmt(base.H)+' mm.');
    const span=base.kind==='cylinder'?base.D:side==='x'?base.L:base.W,across=base.kind==='cylinder'?0:side==='x'?base.W:base.L;
    const tool=b.turn(b.cyl(d,span+2),90,side==='x'?0:-1,side==='x'?1:0,0);
    const offs=base.kind==='cylinder'||spec.n===1?[0]:Array.from({length:spec.n},(_,i)=>-across/2+across*(i+.5)/spec.n);
    const zs=base.kind==='cylinder'&&spec.n>1?Array.from({length:spec.n},(_,i)=>base.H*(i+.5)/spec.n):null;
    const posS=zs?zs.map(z=>[-span/2-1,0,z]):offs.map(o=>side==='x'?[-span/2-1,o,zc]:[o,-span/2-1,zc]);
    body=b.cutAt(body,tool,posS);advanced=true;done.push(posS.length+' × Ø'+fmt(d)+' side hole'+(posS.length>1?'s':'')+' along '+(side==='x'?'X':'Y')+(zs?'':' at height '+fmt(zc)+' mm'));continue;
   }
   const exact=exactXY(c,base);
   if(exact){if(exact.error)return ask(exact.error);const dep0=get(c,new RegExp('(?:adanc\\w*|depth|deep)\\s*(?:de\\s*)?'+NUM));body=b.cutAt(body,dep0?b.cyl(d,dep0+1):b.cyl(d,topZ+2),[[exact.x,exact.y,dep0?top-dep0:-1]]);advanced=true;done.push('1 × Ø'+fmt(d)+(dep0?' blind '+fmt(dep0)+' deep':' through')+' hole at x '+fmt(exact.x)+', y '+fmt(exact.y)+' mm from the centre');continue}
   const grid=c.match(/(?:grila|matrice|grid)\D{0,6}(\d+)x(\d+)/),step=get(c,new RegExp('(?:pas(?:ul)?|pitch|distanta)\\s*(?:de\\s*|=\\s*)?'+NUM));
   if(base.kind==='block'&&(grid||(step&&spec.n>1))){
    const cols=grid?+grid[1]:spec.n,rows=grid?+grid[2]:1,p=step??Math.min((base.L-3*d)/Math.max(1,cols-1),(base.W-3*d)/Math.max(1,rows-1||1));
    if(cols*rows>24||cols<1||rows<1)return ask('At most 24 holes in a grid.');
    if((cols-1)*p+d>=base.L||(rows-1)*p+d>=base.W)return ask('The hole pattern ('+fmt((cols-1)*p)+' × '+fmt((rows-1)*p)+' mm) does not fit the base.');
    const posG=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)posG.push([-(cols-1)*p/2+i*p,-(rows-1)*p/2+j*p,-1]);
    body=b.cutAt(body,b.cyl(d,topZ+2),posG);advanced=true;done.push(posG.length+' × Ø'+fmt(d)+' through holes, '+(rows>1?cols+' × '+rows+' grid':'row')+' at '+fmt(p)+' mm pitch');continue;
   }
   if(base.spots&&!place){if(spec.n>base.spots.length)return ask('On a '+base.shape.toUpperCase()+' piece give each hole a position, e.g. “gaură de 6 la x 10 y -5”.');body=b.cutAt(body,b.cyl(d,topZ+2),base.spots.slice(0,spec.n).map(([x,y])=>[x,y,-1]));done.push(spec.n+' × Ø'+fmt(d)+' through hole'+(spec.n>1?'s':'')+' centred on the arms');continue}
   if(base.kind==='block'&&!place&&![1,2,4].includes(spec.n))return ask('Where should the '+spec.n+' holes go: at the corners, in a row (“în linie”) or on a circle (“pe un cerc de 60”)?');
   const pcd=place==='circle'?get(c,new RegExp('(?:cerc|pcd|circle|diametrul)\\D{0,12}'+NUM)):null;
   const inset=get(c,new RegExp('(?:la|at)\\s*'+NUM+'\\s*(?:mm)?\\s*(?:de|from)\\s*(?:margin\\w*|marg\\w*|edge\\w*|colt\\w*|bord\\w*)'))??Math.max(d*1.5,minXY*.12);
   if(base.kind==='block'&&(inset<d/2+.5||inset>=Math.min(base.L,base.W)/2&&spec.n>1))return ask('The hole inset does not fit the base.');
   const dep=get(c,new RegExp('(?:adanc\\w*|depth|deep|orb\\w*|blind)\\s*(?:de\\s*)?'+NUM));const cb=/\b(?:lamaj\w*|lamat\w*|counterbor\w*|inecat\w*|cap inecat)\b/.test(c);
   if(dep||cb||spec.metric||place==='circle')advanced=true;
   const pos=positionsFor(base,spec.n,place,inset,pcd);
   const thru=topZ+2;const tool=dep?b.cyl(d,dep+1):b.cyl(d,thru);
   let positions=pos.map(([x,y])=>[x,y,dep?top-dep:-1]);
   b.name(tool,'Hole tool Ø'+fmt(d));body=b.name(b.cutAt(body,tool,positions),'With '+pos.length+' × Ø'+fmt(d)+' hole'+(pos.length>1?'s':''));
   if(cb){const cbd=d*1.8,cbh=Math.min(d,base.H/2);body=b.cutAt(body,b.cyl(cbd,cbh+1),pos.map(([x,y])=>[x,y,top-cbh]))}
   done.push(pos.length+' × Ø'+fmt(d)+(spec.metric?' (M'+spec.metric+' threaded, tap drill)':'')+(dep?' blind '+fmt(dep)+' deep':' through')+' hole'+(pos.length>1?'s':'')+(cb?', counterbored Ø'+fmt(d*1.8):'')+(place==='corners'||(!place&&spec.n===4&&base.kind==='block')?' at the corners ('+fmt(inset)+' mm from the edges)':place==='circle'||base.kind==='cylinder'&&pos.length>1?' on a Ø'+fmt(pcd??base.D*.65)+' circle':''));
   if(spec.metric){
    const z0=dep?top-dep+spec.pitch:0,len=dep?dep-spec.pitch:topZ,turns=len/spec.pitch;
    if(!wantsThread(c)||!wantsThread(t))notes.push('Threaded holes left plain at the tap-drill diameter, as requested.');
    else if(pos.length>4||turns>58||turns<1.5)notes.push('Thread not modelled on these holes ('+(pos.length>4?'more than 4 threaded holes':'thread depth out of range')+'): they use the tap-drill diameter.');
    else{body=b.name(b.cutAt(body,b.name(b.thread(spec.metric,spec.pitch,len),'M'+spec.metric+' thread groove tool'),pos.map(([x,y])=>[x,y,z0])),'With M'+spec.metric+' threads');done.push('real M'+spec.metric+' × '+spec.pitch+' internal thread in '+(pos.length>1?'each hole':'the hole'));advanced=true}
   }
  }
 }
 if(!done.length)return null;
 b.name(body,'Finished part');
 let spec;try{spec=b.done(body)}catch(e){return ask(e.message==='TOO_COMPLEX'?'Too many features for one part (40 CAD steps). Split the request or use fewer holes.':e.message)}
 return {...ok(spec,'Custom part',[notes[0],'Features: '+done.join('; ')+'.',...notes.slice(1)]),advanced};
}

// ───────────────────────── router ─────────────────────────

const STANDARD=[
 [/\b(?:arc(?:uri|ul)?\s*(?:elicoidal\w*|de\s*compresie|de\s*tractiune|spiral\w*)|springs?|resort\w*)\b/,spring],
 [/\b(?:tij\w*\s*filetat\w*|bara\s*filetat\w*|prezon\w*|threaded rod|stud|studs|allthread)\b/,rod],
 [/\b(?:surub\w*|bolt\w*|screw\w*)\b/,bolt],
 [/\b(?:piulit\w*|nut|nuts)\b/,nut],
 [/\b(?:saib\w*|washer\w*)\b/,washer],
 [/\b(?:rulment\w*|bearing\w*)\b/,bearing],
 [/\b(?:bucs\w*|bushing\w*|manson\w*|sleeve)\b/,bushing],
 [/\b(?:coltar\w*|suport(?:ul)?\s*(?:in\s*|de\s*tip\s*|tip\s*)?l\b|l[- ]?bracket\w*|bracket\w*\s*l\b|angle bracket)\b/,bracket],
 [/\b(?:profil(?:ul)?\s*(?:in\s*)?(?:l|u|c|t|i|h)\b|cornier\w*|(?:u|c|t|i|h)[- ]?(?:profile|channel|beam)\b|channel|grinda|i[- ]?beam|teava\s+(?:rectangulara|patrata|dreptunghiulara)|rectangular tube|square tube|rhs|shs)\b/,profile],
 [/\b(?:fulie|fulia|roata de curea|pulley|gt2|roata dintata pentru curea)\b/,pulley],
 [/\b(?:carcas\w*|enclosure|housing|cutie(?:\s+de\s+\w+)?|box with walls)\b/,enclosure],
 [/\b(?:arbore|ax)\s*(?:in\s*)?trepte\b|\bstepped shaft\b|\barbore\b.*\b(?:trepte|pana)\b/,shaft]
];
/** A standard industrial part named in the brief (bolt M8x40, bearing 608, profile U…), or null. */
export function industrialRequest(input){
 const t=normalizeIndustrial(input);
 for(const [re,make] of STANDARD){if(!re.test(t))continue;
  try{const r=make(t);if(r)return r}catch(e){return ask(e.message==='TOO_COMPLEX'?'This part needs more than 40 CAD steps; simplify it.':e.message)}
 }
 return null;
}
export const industrialNames=['hex / socket / countersunk bolt M3–M24','nut','washer','ball bearing (608, 6000–6304)','bushing','L bracket','L/U/T/I profile, rectangular tube','V-belt and GT2 pulley','enclosure','stepped shaft with keyway','compression / extension spring'];
