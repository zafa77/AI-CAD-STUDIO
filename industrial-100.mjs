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

// ───────────────────────── RC35: more standard machine parts ─────────────────────────
// Each builder reads the sizes it can find, assumes the rest (and says so), and returns a validated CAD program.

const circlePts=(r,n=40,cx=0,cy=0,a0=0,a1=360)=>{const pts=[],full=Math.abs(a1-a0)>=360;const k=full?n:n-1;for(let i=0;i<n;i++){const a=(a0+(a1-a0)*i/k)*Math.PI/180;pts.push([cx+r*Math.cos(a),cy+r*Math.sin(a)])}return pts};
const stadium=(L,w,n=9)=>{const r=w/2,c=L/2-r;return [...circlePts(r,n,c,0,-90,90),...circlePts(r,n,-c,0,90,270)]};
const numAfter=(t,words)=>get(t,new RegExp('\\b(?:'+words+')\\s*(?:de\\s*|=\\s*|:\\s*|diam\\w*\\s*)?'+NUM));
const boreIn=t=>numAfter(t,'alezaj\\w*|bore|gaura centrala|gaura din centru|gaura interioara|interior\\w*|diametrul? interior|inner|id\\b|ax\\w*|arbore\\w*');
const outerIn=t=>numAfter(t,'exterior\\w*|diametrul? exterior|outer|od\\b|outside');
/** `count` copies of `tool` at equal angles about Z (works past the 12-copy pattern limit). */
function ringOf(b,tool,count){
 if(count<=12)return count===1?tool:b.circ(tool,count);
 // RC36: groups of at most 12 at the same spacing (the old version repeated copies when count was not a multiple of 12)
 const a=360/count,parts=[];
 for(let start=0;start<count;start+=12){const k=Math.min(12,count-start);let p=k===1?tool:b.add('circularPattern',[k,k*a],[tool]);if(start)p=b.turn(p,start*a,0,0,1);parts.push(p)}
 return b.group(parts);
}
const named=(b,id,label)=>b.name(id,label);
/** The first plain number right after the part name (“flanșă plată 150”, “cuplaj elastic 25”). */
const sizeAfter=(t,word)=>get(t,new RegExp('\\b(?:'+word+')(?:\\s+(?:plata|plana|oarba|orba|cu gat|patrata|rotunda|circulara|simpla|rigid\\w*|elastic\\w*|cu flanse|cu gheare|de mana|cu spite|pentru teava|pentru arbore|pentru ax|de teava|de tub|de|pt\\.?|pentru))*\\s+'+NUM+'(?![\\d.])(?!\\s*(?:grade|deg|°|grd|dinti|teeth|spite|gauri|holes|x\\d))'));

// EN 1092-1 PN16: DN → [outer D, bolt circle K, bolts, hole Ø, pipe OD, approx. thickness]
const DN16={15:[95,65,4,14,21.3,14],20:[105,75,4,14,26.9,16],25:[115,85,4,14,33.7,16],32:[140,100,4,18,42.4,18],40:[150,110,4,18,48.3,18],50:[165,125,4,18,60.3,18],65:[185,145,8,18,76.1,18],80:[200,160,8,18,88.9,20],100:[220,180,8,18,114.3,20],125:[250,210,8,18,139.7,22],150:[285,240,8,22,168.3,22],200:[340,295,12,22,219.1,24]};
function flange(t){
 const kind=/\b(?:oarba|blind|orb\w*)\b/.test(t)?'blind':/\b(?:cu gat|gat de sudura|de sudura|sudura cap la cap|weld(?:ing)? neck|wn)\b/.test(t)?'neck':/\b(?:plata|plana|simpla|fara (?:gat|butuc)|flat|plate flange|disc)\b/.test(t)?'flat':'hub';
 const square=/\b(?:patrat\w*|square)\b/.test(t);
 const notes=[],assumed=[];const dn=get(t,/\bdn\s*(\d{2,3})\b/);
 let D,K,n,hd,pipe=null,T;
 const hs=holeSpec(t);
 if(dn!==null){const row=DN16[dn];if(!row)return ask('DN'+dn+' is not in the table. Available PN16 sizes: DN'+Object.keys(DN16).join(', DN')+'.');[D,K,n,hd,pipe,T]=row;notes.push('DN'+dn+' PN16: outer Ø'+D+', bolt circle Ø'+K+', '+n+' × Ø'+hd+' holes after EN 1092-1; thickness and hub are approximate.')}
 D=outerIn(t)??diameterIn(t)??(dn===null?sizeAfter(t,'flans\\w*|flange\\w*'):null)??D??null;
 let bore=boreIn(t);T=thickIn(t)??T??null;
 const pcdIn=numAfter(t,'pcd|cerc(?:ul)? de (?:prindere|gauri|gaurire|suruburi)|pe (?:un )?cerc(?: de)?|diametrul? de (?:prindere|gaurire)|bolt circle|cerc');
 K=pcdIn??K??null;n=hs?.n&&/gaur|hole|orifici/.test(t)?hs.n:n??4;hd=hs?.d??hd??null;
 if(D===null){D=square?100:120;assumed.push((square?'side ':'outer Ø')+D)}
 if(T===null){T=Math.max(8,Math.round(D*.12));assumed.push('thickness '+T)}
 if(kind==='blind')bore=0;else if(bore===null){bore=pipe?(kind==='neck'?r3(pipe-2*Math.max(2.6,pipe*.05)):r3(pipe+1)):Math.round(D*.33);assumed.push('bore Ø'+bore)}
 if(hd===null){hd=D<=90?9:D<=160?11:D<=260?14:18;assumed.push('bolt holes Ø'+hd)}
 if(n<2||n>24)return ask('Use 2–24 bolt holes.');
 const hubD=kind==='flat'||kind==='blind'?0:Math.max(bore+Math.max(10,D*.12),pipe?pipe+8:0),hubH=kind==='neck'?Math.round(T*1.6):kind==='hub'?Math.round(T*.8):0;
 if(K===null){const lo=Math.max(hubD,bore)+hd+4,hi=(square?D*Math.SQRT2*.82:D)-hd-6;K=Math.round(Math.min(hi,Math.max(lo,(D+Math.max(hubD,bore))/2)));assumed.push('bolt circle Ø'+K)}
 if(bore>=D-8||T<=0||T>200||D>1000)return ask('A flange needs a bore smaller than its outer diameter and a positive thickness, e.g. “flanșă Ø120 alezaj 40 grosime 14 cu 4 găuri de 11”.');
 if(!square&&K+hd>D-3)return ask('The bolt holes (Ø'+fmt(hd)+' on Ø'+fmt(K)+') do not fit inside Ø'+fmt(D)+'. Give a smaller bolt circle or a larger flange.');
 if(K-hd<Math.max(hubD,bore)+2)return ask('The bolt holes (Ø'+fmt(hd)+' on Ø'+fmt(K)+') hit the hub or bore. Give a larger bolt circle.');
 const b=builder(),c=Math.min(1,T/8),cb=bore?Math.min(1,bore/10):0,rf=kind==='neck'||(dn!==null&&kind!=='flat')?Math.min(D-2*hd-10,K-hd-4):0,f=rf?2:0;
 let body;
 if(square){const plate=b.extrude(T,roundedRect(D,D,Math.min(8,D/8)));let s=plate;if(hubD){s=b.union(s,b.cyl(hubD,hubH+T*.5,0,0,T*.5))}
  body=named(b,s,'Square plate'+(hubD?' with hub':''));if(bore)body=named(b,b.cut(body,b.cyl(bore,T+hubH+2,0,0,-1)),'Bore Ø'+fmt(bore))}
 else{const z0=rf?-f:0,pts=[bore?[bore/2+cb,z0]:[0,z0]];
  if(rf)pts.push([rf/2,-f],[rf/2,0]);
  pts.push([D/2-c,0],[D/2,c],[D/2,T-c],[D/2-c,T]);
  if(hubD&&kind==='neck'){const tip=pipe??bore+Math.max(6,D*.06);pts.push([hubD/2,T],[tip/2,T+hubH-c],[tip/2-Math.min(c,(tip-bore)/4),T+hubH])}
  else if(hubD)pts.push([hubD/2,T],[hubD/2,T+hubH-c],[hubD/2-c,T+hubH]);
  const top=T+hubH;if(bore)pts.push([bore/2+cb,top],[bore/2,top-cb],[bore/2,z0+cb]);else pts.push([0,top]);
  body=named(b,b.revolve(pts),kind==='blind'?'Blind flange disc':kind==='flat'?'Flat flange disc':kind==='neck'?'Flange with welding neck':'Flange with hub')}
 const hole=named(b,b.cyl(hd,T+f+2,square?0:K/2,0,-f-1),'Bolt hole tool Ø'+fmt(hd));
 let holes;if(square){const a=K/2/Math.SQRT2;holes=b.group([[a,a],[-a,a],[a,-a],[-a,-a]].slice(0,4).map(([x,y])=>b.move(hole,x,y,0)));if(n!==4)notes.push('A square flange gets 4 corner holes.')}
 else holes=ringOf(b,hole,n);
 body=named(b,b.cut(body,holes),'Finished flange');
 const title=(square?'Square ':'')+(kind==='blind'?'Blind flange':kind==='flat'?'Flat flange':kind==='neck'?'Weld-neck flange':'Flange with hub');
 return ok(b.done(body),title,[(square?'Side '+fmt(D):'Outer Ø'+fmt(D))+', thickness '+fmt(T)+(bore?', bore Ø'+fmt(bore):'')+(hubD?', hub Ø'+fmt(hubD)+' × '+fmt(hubH):'')+(rf?', raised face Ø'+fmt(rf)+' × 2':'')+' mm; '+(square?4:n)+' × Ø'+fmt(hd)+' holes on Ø'+fmt(K)+'.',...notes,assumed.length?'Assumed: '+assumed.join(', ')+' mm.':'','Say “plată”, “cu gât”, “oarbă”, “pătrată” or “DN50” for other kinds.']);
}

// chain: [pitch, roller Ø, inner width]
const CHAINS={'04b':[6,4,2.8],'05b':[8,5,3],'06b':[9.525,6.35,5.72],'08b':[12.7,8.51,7.75],'10b':[15.875,10.16,9.65],'12b':[19.05,12.07,11.68],'16b':[25.4,15.88,17.02],'25':[6.35,3.3,3.18],'35':[9.525,5.08,4.77],'40':[12.7,7.92,7.85],'50':[15.875,10.16,9.4],'60':[19.05,11.91,12.57]};
function sprocket(t){
 const z=get(t,new RegExp(NUM+'\\s*(?:dinti|teeth|z)\\b'))??get(t,/\bz\s*=?\s*(\d+)/)??18;
 const code=(t.match(/\b(0[4-6]b|08b|1[026]b|25|35|40|50|60)\b(?!\s*(?:dinti|teeth|mm))/)||[])[1]??(/\b1\/2\b/.test(t)?'08b':'08b');
 const [p,d1,b1]=CHAINS[code];if(!Number.isInteger(z)||z<8||z>80)return ask('A sprocket here has 8–80 teeth.');
 const d=p/Math.sin(Math.PI/z),da=p*(.54+1/Math.tan(Math.PI/z)),df=d-d1,W=r3(b1*.93),bore=boreIn(t)??Math.max(8,Math.round(df*.2));
 const hub=!/\bfara butuc|without hub|plat\w*\b/.test(t),hubD=Math.min(df-2*d1,Math.max(bore*1.8,bore+16)),hubL=W*1.6;
 if(bore>=hubD-4&&hub||bore>=df-2*d1)return ask('The bore is too large for this sprocket.');
 const b=builder(),ch=Math.min(W/3,p*.12);
 let body=named(b,b.revolve([[bore/2,0],[da/2-ch,0],[da/2,ch],[da/2,W-ch],[da/2-ch,W],[bore/2,W]]),'Tooth ring blank Ø'+fmt(da));
 const tipW=Math.max(.8,p*.22),wt=Math.max(d1*1.02,2*Math.PI*(da/2+1)/z-tipW);
 const seat=b.cyl(d1*1.01,W+2,d/2,0,-1),flank=b.extrude(W+2,[[d/2,-d1*.49],[da/2+2,-wt/2],[da/2+2,wt/2],[d/2,d1*.49]],-1);
 const gapTool=named(b,b.union(seat,flank),'Tooth gap tool (roller seat Ø'+fmt(d1*1.01)+' + flanks)');
 body=named(b,b.cut(body,ringOf(b,gapTool,z)),z+' tooth gaps');
 if(hub)body=named(b,b.cut(b.union(body,b.cyl(hubD,hubL,0,0,W-.01)),b.cyl(bore,W+hubL+2,0,0,-1)),'Hub Ø'+fmt(hubD));
 return ok(b.done(body),'Chain sprocket '+code.toUpperCase()+', '+z+' teeth',['Chain pitch '+p+' mm, roller Ø'+d1+'; pitch Ø'+fmt(d)+', tip Ø'+fmt(da)+', root Ø'+fmt(df)+', tooth width '+fmt(W)+', bore Ø'+fmt(bore)+' mm.',hub?'Hub Ø'+fmt(hubD)+' × '+fmt(hubL)+' mm.':'','Tooth form approximated with circular seats and flanks (ISO 606 sizes).']);
}

function rack(t){
 const m=get(t,new RegExp('(?:modul\\w*|module|m)\\s*=?\\s*'+NUM))??2,L=lengthIn(t)??100,p=Math.PI*m;
 const bw=widthIn(t)??thickIn(t)??Math.max(10,Math.round(m*8)),H=heightIn(t)??Math.max(15,Math.round(m*6));
 const N=Math.floor((L-p/2)/p);if(m<.5||m>10||N<2||N>200||H<=2.25*m+3||L>1000)return ask('A rack needs a module of 0.5–10, a length of at least two teeth and a height above the tooth depth, e.g. “cremalieră modul 2 lungime 100”.');
 const hr=H-2.25*m,tn=Math.tan(20*Math.PI/180),wr=p/2+2*1.25*m*tn,wt=p/2-2*m*tn,x0=-(N-1)*p/2;
 const b=builder();const bar=named(b,b.extrude(bw,[[-L/2,0],[L/2,0],[L/2,hr],[-L/2,hr]]),'Rack bar');
 const tooth=named(b,b.extrude(bw,[[x0-wr/2,hr-.3],[x0+wr/2,hr-.3],[x0+wr/2,hr],[x0+wt/2,H],[x0-wt/2,H],[x0-wr/2,hr]]),'Tooth (20° flanks)');
 const k=Math.min(12,N),row=b.add('linearPattern',[k,p,0,0],[tooth]),rows=[row];for(let j=1;j*k<N;j++){const left=N-j*k;rows.push(b.move(left>=k?row:left>=2?b.add('linearPattern',[left,p,0,0],[tooth]):tooth,p*k*j,0,0))}
 let body=named(b,b.union(bar,b.group(rows)),N+' teeth');body=b.move(b.turn(body,90,1,0,0),0,bw/2,0);
 return ok(b.done(body),'Gear rack, module '+fmt(m),['Pitch '+fmt(p)+' mm, '+N+' teeth, length '+fmt(L)+', height '+fmt(H)+' (pitch line at '+fmt(hr+1.25*m)+'), face width '+fmt(bw)+' mm, 20° pressure angle. Teeth along X.']);
}

const KEY_H={2:2,3:3,4:4,5:5,6:6,8:7,10:8,12:8,14:9,16:10,18:11,20:12,22:14,25:14,28:16,32:18};
function key(t){
 const x3=dims3(t);let w,h,L;const shaftD=numAfter(t,'arbore|ax|shaft|pentru arbore\\w*|pentru ax');
 if(x3)[w,h,L]=x3;else if(shaftD){const row=KEYS.find(([u])=>shaftD<=u);if(!row)return ask('Shaft too large for the key table.');w=row[1];h=KEY_H[w]??Math.round(w*.7);L=lengthIn(t)??Math.round(shaftD*1.5)}
 else{const x2=dims2(t);if(x2){[w,h]=x2;L=lengthIn(t)??w*5}else{w=8;h=7;L=lengthIn(t)??40}}
 if(w<=0||h<=0||L<w||L>500)return ask('A key needs width × height × length with the length at least the width, e.g. “pană paralelă 8x7x40”.');
 const b=builder(),round=!/\b(?:capete drepte|drept\w*|forma b|square ends?|form b)\b/.test(t);
 const body=named(b,b.extrude(h,round?stadium(L,w):[[-L/2,-w/2],[L/2,-w/2],[L/2,w/2],[-L/2,w/2]]),'Key body');
 return ok(b.done(body),'Parallel key '+fmt(w)+' × '+fmt(h)+' × '+fmt(L),[round?'Rounded ends (DIN 6885 form A).':'Square ends (form B).',shaftD?'Size chosen for a Ø'+fmt(shaftD)+' shaft.':'','Edges are sharp; real keys have small chamfers.']);
}

function pin(t){
 const x2=dims2(t);let d=x2?x2[0]:diameterIn(t),L=x2?x2[1]:lengthIn(t);const assumed=[];
 if(d===null){d=6;assumed.push('Ø6')}if(L===null){L=d*5;assumed.push('length '+fmt(L))}
 if(d<=0||L<=d||d>100||L>500)return ask('A pin needs Ø × length with the length larger than the diameter, e.g. “știft cilindric 6x30”.');
 const b=builder(),c=Math.min(d*.15,1);let body,title;
 if(/\b(?:conic|taper)\w*\b/.test(t)){const d2=d+L/50;body=b.revolve([[0,0],[d/2-c,0],[d/2,c],[d2/2,L-c],[d2/2-c,L],[0,L]]);title='Taper pin 1:50'}
 else if(/\b(?:elastic|crestat|spring pin|roll pin|tubular)\b/.test(t)){const s=Math.max(.3,d*.1),c=Math.min(d*.15,1,s/2);body=b.revolve([[d/2-s,0],[d/2-c,0],[d/2,c],[d/2,L-c],[d/2-c,L],[d/2-s,L]]);body=b.cut(body,b.box(d,Math.max(.4,d*.12),L+2,d/2,0,-1));title='Spring (slotted) pin'}
 else{body=b.revolve([[0,0],[d/2-c,0],[d/2,c],[d/2,L-c],[d/2-c,L],[0,L]]);title='Cylindrical pin'}
 return ok(b.done(named(b,body,title)),title+' Ø'+fmt(d)+' × '+fmt(L),['Chamfered ends.',assumed.length?'Assumed: '+assumed.join(', ')+' mm.':'']);
}

function circlip(t){
 const d=get(t,new RegExp('(?:siguranta|seeger|circlip|retaining ring|inel\\w*)\\D{0,14}'+NUM))??diameterIn(t)??20;
 const inner=/\b(?:interior|alezaj|bore|internal|472)\b/.test(t);if(d<4||d>300)return ask('Circlips here are for Ø4–Ø300 mm.');
 const s=d<=10?.8:d<=22?1.2:d<=38?1.5:d<=55?2:2.5,bw=r3(Math.max(1,d*.08+.6)),hole=r3(Math.max(1,d*.05+.6)),gap=r3(Math.max(1.5,d*.18));
 const ro=inner?d*.54:d*.46+bw,ri=ro-bw,b=builder(),lugD=r3(Math.max(2.5,d*.13)),ex=gap/2+lugD/2,ey=inner?ri+lugD*.15:ro-lugD*.15;
 let ring=named(b,b.cut(b.cyl(2*ro,s),b.cyl(2*ri,s+2,0,0,-1)),'Ring band');
 ring=b.cut(ring,b.box(gap,bw+2,s+2,0,(ri+ro)/2,-1));
 ring=named(b,b.union(ring,b.group([b.cyl(lugD,s,ex,ey,0),b.cyl(lugD,s,-ex,ey,0)])),'Plier lugs');
 ring=b.cut(ring,b.group([b.cyl(hole,s+2,ex,ey,-1),b.cyl(hole,s+2,-ex,ey,-1)]));
 return ok(b.done(named(b,ring,'Circlip')),(inner?'Bore':'Shaft')+' circlip for Ø'+fmt(d),['Thickness '+s+', band '+fmt(bw)+' mm, gap '+fmt(gap)+', plier holes Ø'+fmt(hole)+'.','Simplified shape with sizes close to DIN '+(inner?'472':'471')+'; check the catalogue before use.']);
}

function pipeSize(t){const dn=get(t,/\bdn\s*(\d{2,3})\b/);if(dn&&DN16[dn])return [DN16[dn][4],dn];return [outerIn(t)??diameterIn(t)??sizeAfter(t,'teava|tub|pipe|cot(?:ul)?|teu\\w*|elbow|tee|colier\\w*')??60.3,null]}
function elbow(t){
 const [D,dn]=pipeSize(t),wall=thickIn(t)??r3(Math.max(1.5,D*.05)),ang=get(t,new RegExp(NUM+'\\s*(?:grade|deg|°|grd)'))??90;
 const R=numAfter(t,'raza(?: de curbura)?|radius|bend radius')??r3(D*1.5);
 if(ang<=0||ang>180||wall*2>=D||R<D*.6||D>500)return ask('A pipe elbow needs an angle of 1–180°, a wall thinner than half the diameter and a bend radius of at least 0.6 × Ø.');
 const b=builder(),outer=b.revolve(circlePts(D/2,48,R,0)),inner=b.revolve(circlePts(D/2-wall,48,R,0));
 let tube=named(b,b.cut(outer,inner),'Full torus of the bend');
 const big=R+D,wedge=[[0,0],...circlePts(big*1.5,Math.max(3,Math.ceil(ang/15)+1),0,0,0,ang)];
 tube=named(b,b.inter(tube,b.extrude(D+2,wedge,-D/2-1)),'Bend '+fmt(ang)+'°');
 return ok(b.done(tube),'Pipe elbow '+fmt(ang)+'°',[(dn?'DN'+dn+', ':'')+'Ø'+fmt(D)+' × '+fmt(wall)+' mm wall, bend radius '+fmt(R)+' mm (1.5 D when not given), bend in the XY plane.']);
}
function tee(t){
 const [D,dn]=pipeSize(t),wall=thickIn(t)??r3(Math.max(1.5,D*.05)),D2=numAfter(t,'ramificatie|ramura|branch|redus\\w* la|reduced to')??D,L=lengthIn(t)??r3(D*2.4),H=r3(L/2);
 if(D2>D||wall*2>=D2||D>500)return ask('A tee needs a branch no larger than the run and walls thinner than half the diameter.');
 const b=builder(),along=(d,len)=>b.move(b.turn(b.cyl(d,len),90,0,1,0),-len/2,0,0);
 let body=named(b,b.union(along(D,L),b.cyl(D2,H)),'Run and branch');
 body=named(b,b.cut(body,b.group([along(D-2*wall,L+2),b.cyl(D2-2*wall,H+1)])),'Bores');
 return ok(b.done(body),D2<D?'Reducing pipe tee':'Equal pipe tee',[(dn?'DN'+dn+', ':'')+'Run Ø'+fmt(D)+' × '+fmt(L)+' along X, branch Ø'+fmt(D2)+' × '+fmt(H)+' up Z, wall '+fmt(wall)+' mm.']);
}
function reducer(t){
 const two=t.match(new RegExp(NUM+'\\s*(?:mm\\s*)?(?:la|in|spre|to|x|/|-)\\s*'+NUM));let D1=two?+two[1]:null,D2=two?+two[2]:null;
 if(D1===null){D1=60.3;D2=33.7}if(D2>D1)[D1,D2]=[D2,D1];
 const wall=thickIn(t)??r3(Math.max(1.5,D2*.06)),L=lengthIn(t)??r3((D1-D2)*1.2+D1*.8),l=r3(L*.22);
 if(D1===D2||wall*2>=D2||D1>500)return ask('A reducer needs two different diameters, e.g. “reducție 50 la 25”.');
 const r1=D1/2,r2=D2/2,b=builder(),ecc=/\b(?:excentric\w*|eccentric)\b/.test(t);
 let body;
 body=b.revolve([[r1-wall,0],[r1,0],[r1,l],[r2,L-l],[r2,L],[r2-wall,L],[r2-wall,L-l],[r1-wall,l]]);
 return ok(b.done(named(b,body,'Reducer')),'Concentric pipe reducer',['Ø'+fmt(D1)+' to Ø'+fmt(D2)+', wall '+fmt(wall)+', length '+fmt(L)+' mm along Z.',ecc?'An eccentric reducer is not available yet; this one is concentric.':'']);
}

function coupling(t){
 const d=boreIn(t)??diameterIn(t)??sizeAfter(t,'cuplaj\\w*|coupling\\w*')??20,b=builder(),row=KEYS.find(([u])=>d<=u)??KEYS.at(-1),[,kw,kd]=row;
 if(d<3||d>150)return ask('Couplings here are for shafts Ø3–Ø150 mm.');
 if(/\b(?:flanse|flansa|flange|flanged)\b/.test(t)){
  const D=r3(d*3.2+20),T=r3(Math.max(10,d*.6)),hubD=r3(d*1.8),hubL=r3(d*1.2),n=d<=30?4:6,hd=d<=30?9:d<=60?11:14,K=r3((D+hubD)/2);
  const half=b.revolve([[d/2,0],[D/2-1,0],[D/2,1],[D/2,T],[hubD/2,T],[hubD/2,T+hubL-1],[hubD/2-1,T+hubL],[d/2,T+hubL]]);
  const hole=b.cyl(hd,T+2,K/2,0,-1);let one=named(b,b.cut(half,ringOf(b,hole,n)),'Coupling half');
  one=b.cut(one,b.box(kd+1,kw,T+hubL+2,d/2-kd+(kd+1)/2,0,-1));
  const other=b.turn(one,180,1,0,0);
  return ok(b.done(b.group([one,other])),'Rigid flange coupling for Ø'+fmt(d),['Flanges Ø'+fmt(D)+' × '+fmt(T)+', hubs Ø'+fmt(hubD)+' × '+fmt(hubL)+', '+n+' × Ø'+hd+' bolt holes on Ø'+fmt(K)+', keyway '+kw+' × '+kd+' mm. Two halves meeting at Z = 0.']);
 }
 if(/\b(?:elastic\w*|gheare|cu gheare|jaw|stea|spider)\b/.test(t)){
  const D=r3(d*2.2+12),l=r3(d*1.3+6),jh=r3(Math.max(6,d*.5)),ri=d/2+2,ro=D/2;
  const sector=(a0)=>[...circlePts(ro,7,0,0,a0,a0+50),...circlePts(ri,7,0,0,a0+50,a0)];
  const hubA=b.union(b.cyl(D,l),b.group([0,120,240].map(a=>b.extrude(jh,sector(a-25),l-.01))));
  let A=named(b,b.cut(hubA,b.cyl(d,l+jh+2,0,0,-1)),'Jaw hub A');
  const B=named(b,b.move(b.turn(b.turn(A,60,0,0,1),180,1,0,0),0,0,2*l+jh+1),'Jaw hub B');
  return ok(b.done(b.group([A,B])),'Jaw coupling for Ø'+fmt(d),['Two hubs Ø'+fmt(D)+' × '+fmt(l)+' with 3 jaws '+fmt(jh)+' mm high each, bore Ø'+fmt(d)+'. 1 mm clearance at the jaw tips; the elastic spider between the jaws is not modelled.']);
 }
 const D=r3(d*1.8+8),L=r3(d*3+10);
 let body=named(b,b.revolve([[d/2,0],[D/2-1,0],[D/2,1],[D/2,L-1],[D/2-1,L],[d/2,L]]),'Sleeve');
 body=named(b,b.cut(body,b.box(kd+1,kw,L+2,d/2-kd+(kd+1)/2,0,-1)),'Keyway '+kw+' × '+kd);
 const tap=d<=20?5:d<=40?6.8:8.5,radial=b.turn(b.cyl(tap,D/2+1),-90,0,1,0);
 body=named(b,b.cut(body,b.group([b.move(radial,0,0,L*.25),b.move(radial,0,0,L*.75)])),'Set screw holes');
 return ok(b.done(body),'Rigid sleeve coupling for Ø'+fmt(d),['Sleeve Ø'+fmt(D)+' × '+fmt(L)+' mm, bore Ø'+fmt(d)+', keyway '+kw+' × '+kd+' mm (DIN 6885), 2 radial set-screw holes Ø'+tap+' (tap drill).','Say “cuplaj cu flanșe” or “cuplaj elastic” for other kinds.']);
}

function bearingHousing(t){
 const m=t.match(/\b(6\d{2,3})\b/);const [d,D,B]=m&&BEARINGS[m[1]]?BEARINGS[m[1]]:[20,47,14],code=m&&BEARINGS[m[1]]?m[1]:'6204';
 const b=builder();
 if(/\b(?:flansa|flanged|ucf|cu flansa|pe flansa)\b/.test(t)){
  const a=r3(D*1.9+10),T=r3(Math.max(8,B*.7)),hubD=r3(D+12),hubL=r3(B+4),K=r3(a*.72),hd=a<100?9:11;
  let body=named(b,b.union(b.extrude(T,roundedRect(a,a,Math.min(8,a/8))),b.cyl(hubD,hubL+T/2,0,0,T/2)),'Square flange with hub');
  body=b.cut(body,b.cyl(d+6,T+hubL+2,0,0,-1));body=named(b,b.cut(body,b.cyl(D,B+1,0,0,T+hubL-B)),'Bearing seat Ø'+D+' × '+B);
  const q=K/2/Math.SQRT2;body=named(b,b.cut(body,b.group([[q,q],[-q,q],[q,-q],[-q,-q]].map(([x,y])=>b.cyl(hd,T+2,x,y,-1)))),'4 mounting holes');
  return ok(b.done(body),'Flanged bearing housing for '+code,['Square flange '+fmt(a)+' × '+fmt(a)+' × '+fmt(T)+' mm, hub Ø'+fmt(hubD)+', seat Ø'+D+' × '+B+' for bearing '+code+' ('+d+' × '+D+' × '+B+'), 4 × Ø'+hd+' holes.']);
 }
 const H=r3(D*.75+6),L=r3(D*2.7+20),W=r3(B+10),hb=r3(Math.max(10,D*.3)),Dh=r3(D+16),hd=L<140?9:11;
 let body=b.union(b.box(L,W,hb,0,0,0),b.move(b.turn(b.cyl(Dh,W),90,1,0,0),0,W/2,H));
 body=named(b,b.union(body,b.box(Dh,W,H-hb+.01,0,0,hb-.01)),'Pillow block body');
 const along=(dia,len,y)=>b.move(b.turn(b.cyl(dia,len),90,1,0,0),0,y,H);
 body=named(b,b.cut(body,b.group([along(D,B,B/2),along(d+6,W+2,W/2+1)])),'Bearing seat Ø'+D+' × '+B);
 body=named(b,b.cut(body,b.group([b.cyl(hd,hb+2,L/2-hd*1.4,0,-1),b.cyl(hd,hb+2,-L/2+hd*1.4,0,-1)])),'2 mounting holes');
 return ok(b.done(body),'Pillow block for bearing '+code,['Shaft axis along Y at height '+fmt(H)+' mm, base '+fmt(L)+' × '+fmt(W)+' × '+fmt(hb)+' mm, seat Ø'+D+' × '+B+' for '+code+' ('+d+' × '+D+' × '+B+'), 2 × Ø'+hd+' holes.','Give a bearing (e.g. “lagăr 6205”) for another size.']);
}

function handle(t){
 const L=numAfter(t,'interax|distanta(?: intre gauri)?|centre|center|pitch')??lengthIn(t)??96,h=heightIn(t)??r3(Math.max(25,L*.3)),d=diameterIn(t)??r3(Math.max(8,Math.min(14,L*.1)));
 if(L<30||L>500||h<d*1.5||d<4)return ask('A bar handle needs a hole distance of 30–500 mm and a height above 1.5 × the bar Ø.');
 const b=builder(),leg=b.cyl(d,h-d/2),legs=b.group([b.move(leg,L/2,0,0),b.move(leg,-L/2,0,0)]);
 const bar=b.move(b.turn(b.cyl(d,L),90,0,1,0),-L/2,0,h-d/2),ball=b.add('sphere',[d]),balls=b.group([b.move(ball,L/2,0,h-d/2),b.move(ball,-L/2,0,h-d/2)]);
 let body=named(b,b.union(b.union(legs,bar),balls),'Bar handle');
 const M=d>=10?[5,4.2]:[4,3.3],tap=b.cyl(M[1],12,0,0,-1);body=named(b,b.cut(body,b.group([b.move(tap,L/2,0,0),b.move(tap,-L/2,0,0)])),'M'+M[0]+' holes (tap drill)');
 return ok(b.done(body),'Bar handle '+fmt(L)+' mm',['Hole distance '+fmt(L)+', height '+fmt(h)+', bar Ø'+fmt(d)+' mm, M'+M[0]+' tap-drill holes Ø'+M[1]+' × 11 in the feet.']);
}

function hinge(t){
 try{return hingeK(t,null)}catch(e){if(e.message==='TOO_COMPLEX')return hingeK(t,3);throw e}
}
function hingeK(t,force){
 const x3=dims3(t);let [L,W,s]=x3??[60,40,2];const want=clamp(get(t,/(\d)\s*(?:noduri|segmente|knuckles?)/)??3,3,5)|1,k=force??want;
 if(s<=0||s>W/4||L<20||L>400)return ask('A hinge needs length × open width × thickness, e.g. “balama 60x40x2”.');
 const b=builder(),R=r3(Math.max(s*1.6,3)),pinD=r3(R*1.1),seg=L/k,gap=.6,half=W/2,yl=R*.6,lw=half-yl;
 const xs=[...Array(k).keys()].map(i=>-L/2+i*seg+gap/2);
 const kn=b.turn(b.cyl(2*R,seg-gap),90,0,1,0),env=b.turn(b.cyl(2*R+.8,seg),90,0,1,0);
 const mine=par=>xs.filter((_,i)=>i%2===par);
 let A=b.union(b.box(L,lw,s,0,yl+lw/2,-s/2),b.group(mine(0).map(x=>b.move(kn,x,0,0)))),B=b.union(b.box(L,lw,s,0,-yl-lw/2,-s/2),b.group(mine(1).map(x=>b.move(kn,x,0,0))));
 A=named(b,b.cut(A,b.group(mine(1).map(x=>b.move(env,x-gap/2,0,0)))),'Leaf A with knuckles');B=named(b,b.cut(B,b.group(mine(0).map(x=>b.move(env,x-gap/2,0,0)))),'Leaf B with knuckles');
 const bore=b.move(b.turn(b.cyl(pinD+.3,L+2),90,0,1,0),-L/2-1,0,0);A=b.cut(A,bore);B=b.cut(B,bore);
 const hs=r3(Math.max(3,Math.min(5,s*2))),yh=yl+lw*.55,hole=b.add('linearPattern',[2,L*2/3,0,0],[b.cyl(hs,s+2,-L/3,0,-s/2-1)]);
 A=named(b,b.cut(A,b.move(hole,0,yh,0)),'Leaf A');B=named(b,b.cut(B,b.move(hole,0,-yh,0)),'Leaf B');
 const P=named(b,b.move(b.turn(b.cyl(pinD,L),90,0,1,0),-L/2,0,0),'Pin Ø'+fmt(pinD));
 return ok(b.done(b.group([A,B,P])),'Butt hinge '+fmt(L)+' × '+fmt(W),['Open width '+fmt(W)+', leaf thickness '+fmt(s)+', '+k+' knuckles Ø'+fmt(2*R)+', pin Ø'+fmt(pinD)+' mm, 2 holes Ø'+fmt(hs)+' per leaf.'+(k<want?' Built with 3 knuckles: '+want+' need more than 40 CAD steps.':'')+' Two leaves and the pin are separate bodies.']);
}

function pipeClamp(t){
 const D=diameterIn(t)??get(t,new RegExp('(?:colier|clema|clamp|bratara)\\D{0,10}?'+NUM))??40,w=widthIn(t)??r3(Math.max(12,D*.3)),s=thickIn(t)??r3(Math.max(2,D*.06));
 if(D<6||D>400||s*4>D)return ask('A pipe clamp needs the pipe Ø (6–400 mm), e.g. “colier pentru țeavă de 40”.');
 const g=r3(Math.max(3,s*1.5)),E=r3(Math.max(8,D*.25)),ro=D/2+s,b=builder();
 let body=named(b,b.cut(b.cyl(2*ro,w),b.cyl(D,w+2,0,0,-1)),'Band');
 body=b.cut(body,b.box(g,s*3,w+2,0,D/2+s/2,-1));
 const ear=b.box(s,E+s,w),ears=b.group([b.move(ear,g/2+s/2,D/2+(E+s)/2,0),b.move(ear,-g/2-s/2,D/2+(E+s)/2,0)]);
 body=named(b,b.union(body,ears),'Band with ears');
 const hd=E>=12?6.6:5.5;body=named(b,b.cut(body,b.move(b.turn(b.cyl(hd,g+4*s),90,0,1,0),-(g+4*s)/2,D/2+s+E/2,w/2)),'Bolt hole Ø'+hd);
 return ok(b.done(body),'Pipe clamp for Ø'+fmt(D),['Band '+fmt(s)+' × '+fmt(w)+' mm around Ø'+fmt(D)+', gap '+fmt(g)+', ears '+fmt(E)+' mm with a Ø'+hd+' bolt hole.']);
}

function cap(t){
 const D=outerIn(t)??diameterIn(t)??50,H=heightIn(t)??r3(Math.max(12,D*.4)),s=thickIn(t)??r3(Math.max(1.5,D*.06));
 if(s*2>=D||s>=H||D>500)return ask('A cap needs a wall thinner than half its diameter and its height.');
 const c=Math.min(1,s/2),b=builder(),grip=/\b(?:moletat|striat|knurl\w*|ridges)\b/.test(t);
 let body=named(b,b.revolve([[D/2-s,0],[D/2,0],[D/2,H-c],[D/2-c,H],[0,H],[0,H-s],[D/2-s,H-s]]),'End cap');
 if(grip){const rib=b.cyl(Math.max(1,s*.9),H*.7,D/2,0,H*.1);body=named(b,b.cut(body,ringOf(b,rib,Math.min(36,Math.round(D*Math.PI/6)))),'Grip ribs')}
 return ok(b.done(body),'End cap Ø'+fmt(D),['Outer Ø'+fmt(D)+', height '+fmt(H)+', wall '+fmt(s)+' mm, closed top, open bottom.',grip?'Grip ribs around the side.':'Say “moletat” for grip ribs.']);
}

function handwheel(t){
 const D=diameterIn(t)??sizeAfter(t,'volan\\w*|roat\\w*|handwheel|hand wheel')??160,n=clamp(get(t,/(\d)\s*(?:spite|spite\w*|spokes?|brate)/)??3,2,8),bore=boreIn(t)??r3(Math.max(10,D*.1));
 if(D<60||D>600)return ask('A handwheel here is Ø60–Ø600 mm.');
 const rr=r3(Math.max(6,D*.06)),hubD=r3(bore*2.2),hubH=r3(Math.max(16,D*.16)),sd=r3(rr*1.1),b=builder();
 const rim=named(b,b.revolve(circlePts(rr,32,D/2-rr,hubH*.6)),'Rim');
 const hub=named(b,b.cyl(hubD,hubH),'Hub');
 const spoke=b.move(b.turn(b.cyl(sd,D/2-rr-hubD/2+rr),90,0,1,0),hubD/2-rr/2,0,hubH*.6);
 let body=named(b,b.union(b.union(rim,hub),ringOf(b,spoke,n)),n+' spokes');
 body=named(b,b.cut(body,b.cyl(bore,hubH+2,0,0,-1)),'Bore Ø'+fmt(bore));
 if(/\b(?:maner|manivela|handle|knob)\b/.test(t)){const k=b.cyl(rr*1.6,D*.25,D/2-rr,0,hubH*.6+rr*.6);body=named(b,b.union(body,k),'Turning handle')}
 return ok(b.done(body),'Handwheel Ø'+fmt(D),['Rim Ø'+fmt(D)+' (section Ø'+fmt(2*rr)+'), '+n+' round spokes Ø'+fmt(sd)+', hub Ø'+fmt(hubD)+' × '+fmt(hubH)+', bore Ø'+fmt(bore)+' mm.']);
}

function wheel(t){
 const D=diameterIn(t)??120,W=widthIn(t)??thickIn(t)??r3(Math.max(15,D*.22)),bore=boreIn(t)??r3(Math.max(8,D*.1)),b=builder();
 if(D<20||D>800||bore>=D*.5)return ask('A wheel needs Ø20–800 mm and a bore smaller than half of it.');
 const rim=r3(Math.max(3,D*.08)),hubD=r3(Math.max(bore*2,bore+12)),web=r3(Math.max(3,W*.3)),c=Math.min(1.5,W/8);
 const pts=[[bore/2,0],[hubD/2,0],[hubD/2,(W-web)/2],[D/2-rim,(W-web)/2],[D/2-rim,0],[D/2-c,0],[D/2,c],[D/2,W-c],[D/2-c,W],[D/2-rim,W],[D/2-rim,(W+web)/2],[hubD/2,(W+web)/2],[hubD/2,W],[bore/2,W]];
 let body=named(b,b.revolve(pts),'Wheel (rim, web, hub)');
 const n=/\b(?:fara gauri|plin|solid)\b/.test(t)?0:6;if(n&&D/2-rim-hubD/2>16){const lh=r3((D/2-rim-hubD/2)*.55);body=named(b,b.cut(body,ringOf(b,b.cyl(lh,W+2,(D/2-rim+hubD/2)/2,0,-1),n)),n+' lightening holes Ø'+fmt(lh))}
 return ok(b.done(body),'Wheel Ø'+fmt(D),['Outer Ø'+fmt(D)+' × '+fmt(W)+', web '+fmt(web)+', hub Ø'+fmt(hubD)+', bore Ø'+fmt(bore)+' mm.','Say “roată cu spițe” or “volant” for a handwheel, “roată dințată” for a gear.']);
}

function disc(t){
 const D=diameterIn(t)??get(t,new RegExp('(?:disc\\w*)\\D{0,6}?'+NUM))??100,T=thickIn(t)??heightIn(t)??r3(Math.max(3,D*.1)),bore=boreIn(t);
 if(D>1000||T>500||bore&&bore>=D-2)return ask('A disc needs a bore smaller than its diameter.');
 const c=Math.min(.8,T/6),b=builder(),pts=bore?[[bore/2,0],[D/2-c,0],[D/2,c],[D/2,T-c],[D/2-c,T],[bore/2,T]]:[[0,0],[D/2-c,0],[D/2,c],[D/2,T-c],[D/2-c,T],[0,T]];
 return ok(b.done(named(b,b.revolve(pts),'Disc')),'Disc Ø'+fmt(D),['Ø'+fmt(D)+' × '+fmt(T)+' mm'+(bore?', bore Ø'+fmt(bore):'')+', '+fmt(c)+' mm edge chamfers.','Add holes, pockets or slots in words, e.g. “disc Ø100 grosime 10 cu 6 găuri de 8 pe un cerc de 80”.']);
}

function cam(t){
 const b=builder(),T=thickIn(t)??widthIn(t)??12,bore=boreIn(t)??12;
 if(/\b(?:excentric\w*|eccentric)\b/.test(t)){const D=diameterIn(t)??50,e=numAfter(t,'excentricitate|eccentricity|offset')??r3(D*.15);
  if(bore/2+e>=D/2-2)return ask('The bore and eccentricity do not fit in the disc.');
  const body=named(b,b.cut(b.cyl(D,T,e,0,0),b.cyl(bore,T+2,0,0,-1)),'Eccentric disc');
  return ok(b.done(body),'Eccentric Ø'+fmt(D)+', e = '+fmt(e),['Disc Ø'+fmt(D)+' × '+fmt(T)+' mm offset '+fmt(e)+' mm from the Ø'+fmt(bore)+' bore (stroke '+fmt(2*e)+' mm).'])}
 const Rb=r3((numAfter(t,'cerc de baza|base circle|raza de baza')??Math.max(30,bore*2.5))/2),h=numAfter(t,'cursa|lift|ridicare|stroke')??r3(Rb*.6);
 if(bore/2>=Rb-3||h<=0||Rb+h>300)return ask('A cam needs a base circle larger than the bore and a positive lift.');
 const pts=[];for(let i=0;i<48;i++){const a=i/48*2*Math.PI,r=Rb+h*(a<Math.PI*.9?(1-Math.cos(a/.9))/2:a<Math.PI*1.1?1:(1+Math.cos((a-Math.PI*1.1)/.9))/2);pts.push([r*Math.cos(a),r*Math.sin(a)])}
 let body=named(b,b.extrude(T,pts),'Cam profile');
 const row=KEYS.find(([u])=>bore<=u)??KEYS[0];body=named(b,b.cut(body,b.cyl(bore,T+2,0,0,-1)),'Bore Ø'+fmt(bore));body=named(b,b.cut(body,b.box(row[2]+1,row[1],T+2,-(bore/2+row[2]/2-.5),0,-1)),'Keyway');
 return ok(b.done(body),'Disc cam, lift '+fmt(h),['Base circle Ø'+fmt(2*Rb)+', lift '+fmt(h)+' mm (cosine rise 162°, dwell 36°, cosine return 162°), thickness '+fmt(T)+', bore Ø'+fmt(bore)+' with keyway.']);
}

function piston(t){
 const D=diameterIn(t)??60,H=heightIn(t)??r3(D*.9),pin=numAfter(t,'bolt|pin|bolt de piston|gudgeon')??r3(D*.28);
 if(D<15||D>300||pin>=D*.5)return ask('A piston here is Ø15–Ø300 mm with a pin under half the diameter.');
 const crown=r3(Math.max(4,D*.1)),wall=r3(Math.max(2.5,D*.07)),gw=r3(Math.max(1,D*.025)),gd=r3(Math.max(1,D*.04)),R=D/2,b=builder();
 const pts=[[R-wall,0],[R,0]];let z=H-crown*.8;const grooves=[];for(let i=0;i<3;i++){grooves.push(z-gw);z-=gw*2.4}
 grooves.reverse().forEach(g=>pts.push([R,g],[R-gd,g],[R-gd,g+gw],[R,g+gw]));pts.push([R,H-.6],[R-.6,H],[0,H],[0,H-crown],[R-wall,H-crown]);
 let body=named(b,b.revolve(pts),'Piston with 3 ring grooves');
 const zp=r3(H*.42),boss=b.move(b.turn(b.cyl(pin*1.7,D-2*wall+.5),90,0,1,0),-(D-2*wall+.5)/2,0,zp);
 body=named(b,b.union(body,b.inter(boss,b.cyl(D-1,H,0,0,0))),'Pin bosses');
 body=named(b,b.cut(body,b.move(b.turn(b.cyl(pin,D+2),90,0,1,0),-(D+2)/2,0,zp)),'Pin bore Ø'+fmt(pin));
 return ok(b.done(body),'Piston Ø'+fmt(D),['Ø'+fmt(D)+' × '+fmt(H)+' mm, crown '+fmt(crown)+', skirt wall '+fmt(wall)+', 3 ring grooves '+fmt(gw)+' × '+fmt(gd)+', pin bore Ø'+fmt(pin)+' at '+fmt(zp)+' mm.']);
}

function conrod(t){
 const L=numAfter(t,'interax|lungime(?:a)? intre centre|entraxe|centre distance|center distance')??lengthIn(t)??150,Db=numAfter(t,'cap(?:ul)? mare|big end|alezaj mare')??r3(L*.27),ds=numAfter(t,'cap(?:ul)? mic|small end|alezaj mic')??r3(Db*.5),T=thickIn(t)??r3(Math.max(10,Db*.5));
 if(L<Db/2+ds/2+10||L>800||ds>=Db*1.2)return ask('A connecting rod needs a centre distance larger than both eyes, e.g. “bielă interax 150”.');
 const Rb=r3(Db*.8),Rs=r3(ds*.9),b=builder(),x0=-L/2,x1=L/2;
 const eyes=b.union(b.cyl(2*Rb,T,x0,0,0),b.cyl(2*Rs,T,x1,0,0));
 const wb=Rb*.9,ws=Rs*.75,shank=b.extrude(T,[[x0,-wb],[x1,-ws],[x1,ws],[x0,wb]]);
 let body=named(b,b.union(eyes,shank),'Rod blank');
 const pd=r3(T*.28),pl=[[x0+Rb+2,-wb*.55],[x1-Rs-2,-ws*.5],[x1-Rs-2,ws*.5],[x0+Rb+2,wb*.55]];
 if(pl[1][0]-pl[0][0]>10)body=named(b,b.cut(body,b.group([b.extrude(pd+1,pl,T-pd),b.extrude(pd+1,pl,-1)])),'I-section pockets');
 body=named(b,b.cut(body,b.group([b.cyl(Db,T+2,x0,0,-1),b.cyl(ds,T+2,x1,0,-1)])),'Eye bores');
 return ok(b.done(body),'Connecting rod, centres '+fmt(L),['Big end bore Ø'+fmt(Db)+', small end Ø'+fmt(ds)+', thickness '+fmt(T)+' mm, I-section shank with '+fmt(pd)+' mm pockets. One piece (no split cap).']);
}

function worm(t){
 const m=get(t,new RegExp('(?:modul\\w*|module|m)\\s*=?\\s*'+NUM))??2,q=10,d1=q*m,da=d1+2*m,p=Math.PI*m,Lw=lengthIn(t)??r3(Math.max(6*p,40)),dsh=r3(Math.max(8,(d1-2.4*m)*.7)),ls=r3(Lw*.45);
 if(m<.5||m>8||Lw/p>56)return ask('A worm here has module 0.5–8 and at most 56 turns.');
 const depth=.6134*p+.05,core=r3(da-2*depth+.3),b=builder();
 let body=named(b,b.union(b.cyl(core,Lw),b.thread(da,p,Lw)),'Worm thread (helix)');
 body=named(b,b.union(body,b.group([b.cyl(dsh,ls,0,0,-ls+.01),b.cyl(dsh,ls,0,0,Lw-.01)])),'Shaft ends');
 return ok(b.done(body),'Worm, module '+fmt(m),['Single start, axial pitch '+fmt(p)+', pitch Ø'+fmt(d1)+' (q = 10), tip Ø'+fmt(da)+', thread length '+fmt(Lw)+', shaft ends Ø'+fmt(dsh)+' × '+fmt(ls)+' mm.','The thread uses the 60° profile of the CAD engine, not the 40° worm flank; a worm wheel is not generated.']);
}

const PARTS35=[
 [/\b(?:lagar\w*\s*(?:cu|pe)\s*flans\w*|flanged bearing|ucf\d*|corp de lagar cu flans\w*)\b/,bearingHousing],
 [/\b(?:cuplaj\w*|coupling\w*)\b/,coupling],
 [/\b(?:flans\w*|flange\w*)\b/,flange],
 [/\b(?:lagar\w*|pillow block|suport\w* (?:de|pentru) rulment\w*|corp de lagar|bearing housing|bearing block|ucp\d*)\b/,bearingHousing],
 [/\b(?:roat\w* de lant|pinion de lant|sprocket\w*|lant\w*\s*\d{2}b)\b/,sprocket],
 [/\b(?:cremalier\w*|gear rack|rack)\b/,rack],
 [/\b(?:surub(?:ul)? melc|melc\w*|worm)\b(?!\s*wheel)/,worm],
 [/\b(?:pan[ae] (?:paralel\w*|de ghidare)|pana\s*\d|pana pentru arbore|parallel key|feather key|key \d|pana \d)\b/,key],
 [/\b(?:stift\w*|stiftul|dowel\w*|pin cilindric|taper pin|spring pin|roll pin|bolt cilindric)\b/,pin],
 [/\b(?:inel\w* de siguranta|siguranta seeger|seeger|circlip\w*|retaining ring)\b/,circlip],
 [/\b(?:cot(?:ul|uri)?|elbow\w*|curba de teava|pipe bend)\b/,elbow],
 [/\b(?:teu\w*|pipe tee|tee piece|tee fitting)\b/,tee],
 [/\b(?:reductie|reductia|reductii|reducer|pipe reducer)\b/,reducer],
 [/\b(?:maner\w*|handle|pull handle)\b(?!.*\b(?:roata|volant|wheel)\b)/,handle],
 [/\b(?:balama\w*|balamale|hinge\w*)\b/,hinge],
 [/\b(?:colier\w*|clema de teava|bratara de teava|pipe clamp|hose clamp)\b/,pipeClamp],
 [/\b(?:volan(?:ul|e|ta|t|tul|te)?|roat\w* de mana|roat\w* cu spite|handwheel|hand wheel)\b(?!.*\b(?:masin\w*|auto\w*|car|vehicul\w*|steering)\b)/,handwheel],
 [/\b(?:cam[ae]|came|cama|excentric\w*|eccentric|cam disc|disc cam)\b/,cam],
 [/\b(?:piston\w*)\b/,piston],
 [/\b(?:biel\w*|connecting rod|conrod)\b/,conrod],
 [/\b(?:capac\w*|dop\w*|end cap|cap)\b(?!.*\b(?:carcas\w*|cutie|enclosure|box)\b)/,cap]
];
export const PARTS35_LAST=[
 [/^(?:(?:vreau|fa|fa-mi|genereaza|creeaza|make|create)\s+)?(?:(?:o|un|a|an)\s+)?(?:roat[ai]|wheel)\b(?!\s*(?:dintat|de curea|de lant|melcat|cu spite|de mana))/,wheel],
 [/^(?:(?:vreau|fa|fa-mi|genereaza|creeaza|make|create)\s+)?(?:(?:o|un|a|an)\s+)?(?:disc\w*|rondel\w*)\b/,disc]
];

// ───────────────────────── RC36: gears, rotors, fasteners, fittings and fixtures ─────────────────────────
const shiftPts=(pts,dx,dy)=>pts.map(([x,y])=>[x+dx,y+dy]);
const rotPts=(pts,deg)=>{const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return pts.map(([x,y])=>[x*c-y*s,x*s+y*c])};
const teethIn=t=>get(t,new RegExp(NUM+'\\s*(?:dinti|teeth|z)\\b'))??get(t,/\bz\s*=?\s*(\d+)/);
const moduleIn=t=>get(t,new RegExp('(?:modul\\w*|module|\\bm)\\s*=?\\s*'+NUM+'(?!\\s*x)'));
const bladesIn=(t,def)=>get(t,/(\d+)\s*(?:pale|palete|palele|blades?|aripi|vanes?)\b/)??def;
const metricOr=(t,d)=>metricOf(t)??{d,len:null,...METRIC[d]};
/** Straight-flank tooth gap of a cylindrical gear in the XY plane: root circle out to `ro`, 20° flanks, half a pitch wide on the pitch circle. */
function gapPts(d,m,ro){
 const tn=Math.tan(20*Math.PI/180),hw=r=>Math.max(.12*m,Math.PI*m/4+(r-d/2)*tn),rf=d/2-1.25*m;
 return [[rf,-hw(rf)],[ro,-hw(ro)],[ro,hw(ro)],[rf,hw(rf)]];
}
/** Bore + parallel keyway (DIN 6885) cut through a body that spans z = 0…h. */
function boreKey(b,body,bore,h,key=true){
 body=named(b,b.cut(body,b.cyl(bore,h+2,0,0,-1)),'Bore Ø'+fmt(bore));
 if(!key||bore<8)return body;
 const row=KEYS.find(([u])=>bore<=u)??KEYS.at(-1);
 return named(b,b.cut(body,b.box(row[2]+1,row[1],h+2,bore/2+row[2]/2-.5,0,-1)),'Keyway '+row[1]+' × '+row[2]);
}
/** Real internal thread (or the tap drill when it would exceed the helix limit) from z0 over `len`. */
function tapped(b,body,M,len,z0=0,through=true){
 const real=wantsThread(b.t)&&len/M.p<=MAX_THREAD_TURNS;
 body=b.cut(body,b.cyl(real?M.d-1.0825*M.p:M.tap,len+(through?2:0),0,0,z0-(through?1:0)));
 if(real)body=b.cut(body,b.thread(M.d,M.p,len,z0));
 return named(b,body,(real?'M'+M.d+' internal thread':'M'+M.d+' tap drill Ø'+M.tap));
}
/** External thread along Z from z0 over `len`: root core + helical ridge (plain Ø when threads are off or too long). */
function studZ(b,M,len,z0=0){
 if(!wantsThread(b.t)||len/M.p>MAX_THREAD_TURNS){const c=Math.min(M.p,M.d*.15);return named(b,b.move(b.revolve([[0,0],[M.d/2-c,0],[M.d/2,c],[M.d/2,len],[0,len]]),0,0,z0),'Plain stud Ø'+M.d)}
 const rm=M.d/2-.6134*M.p,c=Math.min(M.p,M.d*.15);
 const core=b.move(b.revolve([[0,0],[rm-c,0],[rm,c],[rm,len],[0,len]]),0,0,z0);
 return named(b,b.union(core,b.thread(M.d,M.p,len-M.p,z0+.5*M.p)),'M'+M.d+' threaded stud');
}
const builderFor=t=>{const b=builder();b.t=t;return b};

function helicalGear(t){
 const z=teethIn(t)??20,m=moduleIn(t)??2,beta=numAfter(t,'unghi(?:ul)?(?: de)?(?: inclinare| elice)?|beta|helix angle')??20;
 if(!Number.isInteger(z)||z<8||z>60||m<.5||m>10||beta<5||beta>45)return ask('A helical gear here has 8–60 teeth, module 0.5–10 and a helix angle of 5–45°.');
 const d=r3(m*z/Math.cos(beta*Math.PI/180)),W=widthIn(t)??thickIn(t)??r3(Math.max(8,m*8)),bore=boreIn(t)??r3(Math.max(6,Math.round(d*.25)));
 if(bore>=d-2.5*m-6)return ask('The bore is too large for this gear.');
 const b=builderFor(t),ra=d/2+m,c=Math.min(m*.5,W/8),L=r3((W+2)/Math.cos(beta*Math.PI/180)+2*m);
 let body=named(b,b.revolve([[0,0],[ra-c,0],[ra,c],[ra,W-c],[ra-c,W],[0,W]]),'Gear blank Ø'+fmt(2*ra));
 const gap=named(b,b.move(b.turn(b.extrude(L,gapPts(d,m,ra+1),-L/2),beta,1,0,0),0,0,W/2),'Tooth gap tool, inclined '+fmt(beta)+'°');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' inclined tooth gaps');
 body=boreKey(b,body,bore,W);
 return ok(b.done(body),'Helical gear, '+z+' teeth, module '+fmt(m),['Normal module '+fmt(m)+', helix angle '+fmt(beta)+'°, pitch Ø'+fmt(d)+', tip Ø'+fmt(2*ra)+', face width '+fmt(W)+', bore Ø'+fmt(bore)+' mm.','Each tooth gap is a straight slot inclined at the helix angle with 20° flanks: a close approximation of a true helix on narrow gears, not an involute.']);
}

function bevelGear(t){
 const z=teethIn(t)??20,m=moduleIn(t)??2,ratio=numAfter(t,'raport(?:ul)?(?: de transmisie)?|ratio')??1;
 const delta=numAfter(t,'unghi(?:ul)?(?: de)?(?: con)?|cone angle')??r3(Math.atan(1/ratio)*180/Math.PI);
 if(!Number.isInteger(z)||z<8||z>60||m<.5||m>8||delta<10||delta>80)return ask('A bevel gear here has 8–60 teeth, module 0.5–8 and a pitch cone angle of 10–80°.');
 const D=Math.PI/180,sd=Math.sin(delta*D),cd=Math.cos(delta*D),d=m*z,Re=d/2/sd,F=widthIn(t)??r3(Math.min(Re/3,10*m)),Za=d/2/Math.tan(delta*D);
 const bore=boreIn(t)??r3(Math.max(6,Math.round(d*.2)));
 const tipB=[d/2+m*cd,m*sd],tipF=[d/2-F*sd+m*cd,F*cd+m*sd],zb=r3(-1.25*m*sd-Math.max(2,m)),rootF=d/2-F*sd-1.25*m*cd;
 if(bore/2>=rootF-3)return ask('The bore is too large for this bevel gear; use a smaller bore or more teeth.');
 const hubD=r3(Math.min(2*rootF-2,Math.max(bore*1.8,bore+12))),hubL=hubD>bore+6?r3(Math.max(6,F*.8)):0,b=builderFor(t);
 const pts=[[0,zb],[tipB[0],zb],[tipB[0],tipB[1]],[tipF[0],tipF[1]]];
 if(hubL)pts.push([hubD/2,tipF[1]],[hubD/2,tipF[1]+hubL],[0,tipF[1]+hubL]);else pts.push([0,tipF[1]]);
 let body=named(b,b.revolve(pts),'Bevel blank (cone '+fmt(delta)+'°)');
 const x0=Re-F-2,x1=Re+3*m,w=x=>Math.PI*m/4*x/Re*1.05;
 const tool=b.extrude(2.25*m+2,[[x0,-w(x0)],[x1,-w(x1)],[x1,w(x1)],[x0,w(x0)]],-1.25*m);
 const gap=named(b,b.move(b.turn(tool,90-delta,0,1,0),0,0,Za),'Tooth gap tool along the cone');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' tapered tooth gaps');
 const H=tipF[1]+hubL;body=named(b,b.cut(body,b.cyl(bore,H-zb+2,0,0,zb-1)),'Bore Ø'+fmt(bore));
 return ok(b.done(body),'Bevel gear, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d)+' at the back, pitch cone '+fmt(delta)+'°'+(ratio!==1?' (ratio '+fmt(ratio)+')':' (1:1 pair)')+', face width '+fmt(F)+', bore Ø'+fmt(bore)+(hubL?', hub Ø'+fmt(hubD)+' × '+fmt(hubL):'')+' mm.','Straight teeth that taper towards the cone apex; flanks are straight, not octoid. The mating gear is a separate request.']);
}

function wormWheel(t){
 const z=teethIn(t)??30,m=moduleIn(t)??2,q=10;
 if(!Number.isInteger(z)||z<17||z>80||m<.5||m>8)return ask('A worm wheel here has 17–80 teeth and module 0.5–8 (worm diameter factor q = 10).');
 const d2=m*z,d1=q*m,a=(d1+d2)/2,rt=d1/2-m,B=widthIn(t)??r3(rt*1.7),Ro=r3(d2/2+m+rt*.45),bore=boreIn(t)??r3(Math.max(8,Math.round(d2*.22))),g=Math.atan(1/q)*180/Math.PI;
 if(bore>=d2-2.5*m-8)return ask('The bore is too large for this worm wheel.');
 const b=builderFor(t),hubD=r3(Math.min(d2-2.5*m-4,Math.max(bore*1.7,bore+14))),hubL=r3(B*.4);
 let body=named(b,b.revolve([[0,-hubL],[hubD/2,-hubL],[hubD/2,0],[Ro,0],[Ro,B],[hubD/2,B],[hubD/2,B+hubL],[0,B+hubL]]),'Wheel blank with hub');
 body=named(b,b.cut(body,b.revolve(circlePts(rt,32,a,B/2))),'Concave throat (worm envelope)');
 const L=B+4,gap=named(b,b.move(b.turn(b.extrude(L,gapPts(d2,m,Ro+1),-L/2),g,1,0,0),0,0,B/2),'Tooth gap tool, lead angle '+fmt(g)+'°');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' teeth');
 body=boreKey(b,b.move(body,0,0,hubL),bore,B+2*hubL);
 return ok(b.done(body),'Worm wheel, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d2)+', throat for a q = 10 worm (Ø'+fmt(d1)+'), centre distance '+fmt(a)+', face width '+fmt(B)+', hub Ø'+fmt(hubD)+', bore Ø'+fmt(bore)+' mm; ratio '+z+':1 with a single-start worm.','Teeth are straight gaps inclined at the worm lead angle across a concave throat (approximation of the hobbed form). Ask “melc modul '+fmt(m)+'” for the worm.']);
}

function internalGear(t){
 const z=teethIn(t)??60,m=moduleIn(t)??1;
 if(!Number.isInteger(z)||z<20||z>100||m<.3||m>6)return ask('An internal gear here has 20–100 teeth and module 0.3–6.');
 const d=m*z,D=outerIn(t)??r3(d+2*(1.25*m+Math.max(6,d*.08))),W=widthIn(t)??thickIn(t)??r3(Math.max(6,m*8));
 if(D<=d+2.5*m+4)return ask('The outer diameter must leave a rim around the teeth.');
 const b=builderFor(t),tn=Math.tan(20*Math.PI/180),hw=r=>Math.max(.12*m,Math.PI*m/4-(r-d/2)*tn),r0=d/2-m-1,r1=d/2+1.25*m;
 let body=named(b,b.revolve([[d/2-m,0],[D/2,0],[D/2,W],[d/2-m,W]]),'Ring blank');
 const gap=named(b,b.extrude(W+2,[[r0,-hw(r0)],[r1,-hw(r1)],[r1,hw(r1)],[r0,hw(r0)]],-1),'Tooth space tool');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' internal teeth');
 const rim=(D/2-r1);if(rim>=10){const hd=rim>=16?6.6:4.5;body=named(b,b.cut(body,ringOf(b,b.cyl(hd,W+2,(D/2+r1)/2,0,-1),6)),'6 mounting holes Ø'+hd)}
 return ok(b.done(body),'Internal gear, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d)+', tip (inner) Ø'+fmt(d-2*m)+', outer Ø'+fmt(D)+', width '+fmt(W)+' mm.','Straight 20° flanks (approximation of the involute).']);
}

function planetary(t){
 const m=moduleIn(t)??1.5,zs=get(t,new RegExp('(?:soare|sun)\\D{0,6}'+NUM))??12,zp=get(t,new RegExp('(?:satelit\\w*|planet\\w*)\\D{0,6}'+NUM))??12,n=3,zr=zs+2*zp;
 if(m<.5||m>5||zs<10||zp<10||zs>30||zp>30||(zr+zs)%n)return ask('A planetary set here has sun and planets with 10–30 teeth each and (ring + sun) teeth divisible by 3.');
 const W=widthIn(t)??r3(m*8),b=builderFor(t),a=m*(zs+zp)/2;
 const gear=(zz,bore,label)=>{const d=m*zz,ra=d/2+m;let g=b.revolve([[bore/2,0],[ra,0],[ra,W],[bore/2,W]]);const gap=b.extrude(W+2,gapPts(d,m,ra+1),-1);return named(b,b.cut(g,ringOf(b,gap,zz)),label)};
 const sun=gear(zs,r3(Math.max(5,m*zs*.3)),'Sun, '+zs+' teeth');
 const planet=gear(zp,r3(Math.max(4,m*zp*.3)),'Planet, '+zp+' teeth');
 const placed=b.move(planet,a,0,0),planets=[placed,b.turn(placed,120,0,0,1),b.turn(placed,240,0,0,1)];
 const dr=m*zr,D=r3(dr+2*(1.25*m+Math.max(6,dr*.08))),tn=Math.tan(20*Math.PI/180),hw=r=>Math.max(.12*m,Math.PI*m/4-(r-dr/2)*tn),r0=dr/2-m-1,r1=dr/2+1.25*m;
 let ring=b.revolve([[dr/2-m,0],[D/2,0],[D/2,W],[dr/2-m,W]]);
 ring=named(b,b.cut(ring,ringOf(b,b.extrude(W+2,[[r0,-hw(r0)],[r1,-hw(r1)],[r1,hw(r1)],[r0,hw(r0)]],-1),zr)),'Ring, '+zr+' internal teeth');
 return ok(b.done(b.group([sun,...planets,ring])),'Planetary gear set '+zs+'/'+zp+'/'+zr,['Module '+fmt(m)+': sun '+zs+' teeth (Ø'+fmt(m*zs)+'), 3 planets '+zp+' teeth on Ø'+fmt(2*a)+', ring '+zr+' teeth (Ø'+fmt(dr)+', outer Ø'+fmt(D)+'), width '+fmt(W)+' mm. Ratio with fixed ring '+fmt(1+zr/zs)+':1.','Separate bodies; straight 20° flanks, teeth are not phased for meshing and the carrier is not modelled.']);
}

function ratchet(t){
 const z=teethIn(t)??24,D=outerIn(t)??diameterIn(t)??sizeAfter(t,'clichet\\w*|ratchet\\w*')??60,T=thickIn(t)??widthIn(t)??10,bore=boreIn(t)??r3(Math.max(8,D*.2));
 if(!Number.isInteger(z)||z<6||z>29||D<20||D>400)return ask('A ratchet wheel here has 6–29 teeth and Ø20–400 mm.');
 const R=D/2,h=r3(Math.min(D*.12,Math.PI*D/z*.45)),e=2*Math.PI/z*.04,pts=[];
 if(R-h<=bore/2+4)return ask('The bore is too large for these teeth.');
 for(let i=0;i<z;i++){const a=2*Math.PI*i/z;pts.push([R*Math.cos(a),R*Math.sin(a)],[(R-h)*Math.cos(a+e),(R-h)*Math.sin(a+e)])}
 const b=builderFor(t);let body=named(b,b.extrude(T,pts),z+' saw teeth');
 body=boreKey(b,body,bore,T);
 return ok(b.done(body),'Ratchet wheel, '+z+' teeth',['Tip Ø'+fmt(D)+', tooth depth '+fmt(h)+', thickness '+fmt(T)+', bore Ø'+fmt(bore)+' mm; radial locking faces, the pawl is not included.']);
}

function crankshaft(t){
 const n=clamp(get(t,/(\d)\s*(?:cilindri\w*|cylinders?|manetoane|throws?|coturi)/)??(/\b(?:monocilindru|un cilindru|single)\b/.test(t)?1:2),1,4);
 const S=numAfter(t,'cursa|stroke')??60,r=S/2,Dm=numAfter(t,'fus(?:ul)? (?:palier|principal)|main journal|palier\\w*')??r3(Math.max(20,S*.6)),Dp=numAfter(t,'maneton\\w*|crank ?pin')??r3(Dm*.85);
 if(S<10||S>400||Dm<8||Dp<6)return ask('A crankshaft here needs a stroke of 10–400 mm.');
 const tw=r3(Math.max(6,Dm*.35)),Lp=r3(Dp*.75),Lm=r3(Dm*.7),Ww=r3(Math.max(Dm,Dp)*1.45),Rc=r3(r*1.15+Ww*.35),U=2*tw+Lp+Lm,b=builderFor(t);
 const web=[...circlePts(Ww/2,9,r,0,-90,90),...circlePts(Rc,12,0,0,110,250)];
 const w1=b.extrude(tw,web,Lm),pin=b.cyl(Dp,Lp+1,r,0,Lm+tw-.5),w2=b.extrude(tw,web,Lm+tw+Lp),main=b.cyl(Dm,Lm+1,0,0,Lm+2*tw+Lp-.5);
 const unit=named(b,b.union(b.union(b.union(w1,pin),w2),main),'Throw: 2 webs with counterweights, crankpin Ø'+fmt(Dp)+', main journal');
 const phase={1:[0],2:[0,180],3:[0,120,240],4:[0,180,180,0]}[n];
 let body=b.union(b.cyl(Dm,Lm+.5),unit);
 for(let k=1;k<n;k++)body=b.union(body,b.move(phase[k]?b.turn(unit,phase[k],0,0,1):unit,0,0,k*U));
 body=named(b,b.union(body,b.cyl(r3(Dm*.7),r3(Lm*1.2)+.5,0,0,-r3(Lm*1.2))),'Front nose');
 body=named(b,b.union(body,b.cyl(r3(Dm*2),tw,0,0,Lm+n*U-.5)),'Rear flange');
 body=named(b,b.turn(body,90,0,1,0),'Crankshaft along X');
 return ok(b.done(body),'Crankshaft, '+n+' throw'+(n>1?'s':''),['Stroke '+fmt(S)+' (throw '+fmt(r)+'), main journals Ø'+fmt(Dm)+' × '+fmt(Lm)+', crankpins Ø'+fmt(Dp)+' × '+fmt(Lp)+', webs '+fmt(tw)+' mm with counterweights; throws at '+phase.join('°, ')+'°. Lies along X.','No oil holes or fillets at the journals.']);
}

function bladePlate(b,r0,R,cmax,tb,ang){
 const chord=x=>{const u=clamp((x-r0)/(R-r0),0,1);return Math.max(cmax*.14,cmax*(.6+.8*u)*Math.pow(Math.max(0,1-u*u*u),.6))};
 const seg=(a,c,deg)=>{const xs=[...Array(6).keys()].map(i=>a+(c-a)*i/5),pts=[...xs.map(x=>[x,chord(x)*.55]),...xs.reverse().map(x=>[x,-chord(x)*.45])];return b.turn(b.extrude(tb,pts,-tb/2),deg,1,0,0)};
 return b.union(b.union(seg(r0,R*.47,ang+10),seg(R*.43,R*.77,ang)),seg(R*.73,R,ang-8));
}
function propeller(t){
 const n=clamp(bladesIn(t,3),2,8),D=diameterIn(t)??sizeAfter(t,'elic\\w*|propeller\\w*')??200,ang=numAfter(t,'unghi(?:ul)?|angle|pitch angle')??25;
 if(D<40||D>1000||ang<5||ang>60)return ask('A propeller here is Ø40–Ø1000 mm with a blade angle of 5–60°.');
 const R=D/2,hubD=r3(Math.max(12,D*.16)),hubL=r3(Math.max(10,D*.12)),bore=boreIn(t)??r3(Math.max(3,hubD*.35)),tb=r3(Math.max(1.2,D*.012)),b=builderFor(t);
 const blade=named(b,b.move(bladePlate(b,hubD*.35,R,r3(D*.16),tb,ang),0,0,hubL/2),'Blade (3 sections twisted '+fmt(ang+10)+'° → '+fmt(ang-8)+'°)');
 const hub=named(b,b.revolve([[0,0],[hubD/2,0],[hubD/2,hubL],[Math.max(1,hubD*.18),hubL+hubD*.4],[0,hubL+hubD*.4]]),'Hub with spinner');
 let body=named(b,b.union(hub,ringOf(b,blade,n)),n+' blades');
 body=named(b,b.cut(body,b.cyl(bore,hubL+hubD,0,0,-1)),'Bore Ø'+fmt(bore));
 return ok(b.done(body),n+'-blade propeller Ø'+fmt(D),['Hub Ø'+fmt(hubD)+' × '+fmt(hubL)+' with spinner, bore Ø'+fmt(bore)+', blade thickness '+fmt(tb)+' mm; each blade is three flat sections at '+fmt(ang+10)+'°, '+fmt(ang)+'° and '+fmt(ang-8)+'° (stepped twist, flat plate section, not an airfoil).']);
}

function fan(t){
 const S=sizeAfter(t,'ventilator\\w*|cooler\\w*|fan')??diameterIn(t)??120,H=thickIn(t)??heightIn(t)??(S>=80?25:S>=50?15:10),nb=clamp(bladesIn(t,7),3,12);
 if(S<25||S>250||H<6||H>60)return ask('A fan here is 25–250 mm square and 6–60 mm deep.');
 const sp={40:32,50:40,60:50,70:60,80:71.5,92:82.5,120:105,140:124.5}[S]??r3(S*.875),hd=S>=80?4.3:3.4,hubD=r3(S*.36),st=r3(Math.max(2,S*.03)),b=builderFor(t);
 let frame=named(b,b.cut(b.box(S,S,H),b.cyl(S*.94,H+2,0,0,-1)),'Frame '+S+' × '+S+' × '+H);
 const strut=b.turn(b.box(S*.6,st,st*1.4,S*.3,0,0),45,0,0,1);
 frame=named(b,b.union(frame,b.union(b.cyl(hubD,H*.35),ringOf(b,strut,4))),'Motor seat on 4 struts');
 frame=named(b,b.cutAt(frame,b.cyl(hd,H+2,0,0,-1),[[sp/2,sp/2,0],[-sp/2,sp/2,0],[sp/2,-sp/2,0],[-sp/2,-sp/2,0]]),'4 screw holes Ø'+hd+' on '+sp);
 const chord=Math.min(S*.22,H*.95),blade=b.move(b.turn(b.extrude(1.2,[[hubD*.4,-chord*.45],[S*.45,-chord*.5],[S*.455,chord*.4],[hubD*.4,chord*.5]],-.6),35,1,0,0),0,0,H*.62);
 const rotor=named(b,b.union(b.cyl(hubD*.95,H*.62,0,0,H*.37),ringOf(b,blade,nb)),'Rotor with '+nb+' blades');
 return ok(b.done(b.group([frame,rotor])),'Axial fan '+S+' mm',['Frame '+S+' × '+S+' × '+H+' mm, opening Ø'+fmt(S*.94)+', 4 holes Ø'+hd+' at '+sp+' mm spacing; rotor Ø'+fmt(S*.91)+' with '+nb+' flat blades at 35° (separate body).']);
}

function impeller(t){
 const D=diameterIn(t)??sizeAfter(t,'rotor\\w*(?: de| pentru)? pomp\\w*|impeller\\w*|rotor centrifugal')??100,n=clamp(bladesIn(t,6),3,12),closed=/\b(?:inchis|closed|shroud\w*|cu capac)\b/.test(t),bore=boreIn(t)??r3(Math.max(6,D*.12));
 if(D<30||D>600||bore>D*.35)return ask('An impeller here is Ø30–Ø600 mm with a bore under a third of it.');
 const R=D/2,r1=r3(Math.max(bore/2+6,R*.32)),bh=r3(Math.max(4,D*.1)),tb=r3(Math.max(2,D*.04)),tv=r3(Math.max(1.5,D*.025)),hubD=r3(Math.max(bore+8,bore*1.8)),hubH=r3(bh+tb+D*.05),b=builderFor(t);
 const line=[];for(let i=0;i<10;i++){const r=r1+(R-1-r1)*i/9;line.push([r,1.1*Math.log(r/r1)])}
 const vane=[...line.map(([r,a])=>{const da=tv/2/r;return [r*Math.cos(a+da),r*Math.sin(a+da)]}),...line.reverse().map(([r,a])=>{const da=tv/2/r;return [r*Math.cos(a-da),r*Math.sin(a-da)]})];
 let body=named(b,b.revolve([[0,0],[R-.5,0],[R,.5],[R,tb],[hubD/2,tb],[hubD/2,hubH],[0,hubH]]),'Back disc and hub');
 body=named(b,b.union(body,ringOf(b,b.extrude(bh+.3,vane,tb-.3),n)),n+' backward-curved vanes');
 if(closed)body=named(b,b.union(body,b.revolve([[r1*.9,tb+bh-.3],[R,tb+bh-.3],[R,tb+bh+tb*.8],[r1*.9,tb+bh+tb*.8]])),'Front shroud');
 body=boreKey(b,body,bore,hubH,bore>=10);
 return ok(b.done(body),(closed?'Closed':'Open')+' centrifugal impeller Ø'+fmt(D),['Back disc Ø'+fmt(D)+' × '+fmt(tb)+', '+n+' log-spiral vanes '+fmt(tv)+' mm thick, '+fmt(bh)+' mm high, eye Ø'+fmt(2*r1)+', hub Ø'+fmt(hubD)+', bore Ø'+fmt(bore)+' mm.',closed?'':'Say “închis” for a front shroud.']);
}

function turbine(t){
 const D=diameterIn(t)??sizeAfter(t,'turbin\\w*(?: axial\\w*)?')??160,n=clamp(bladesIn(t,16),4,24),bore=boreIn(t)??r3(Math.max(6,D*.1));
 if(D<40||D>800)return ask('A turbine rotor here is Ø40–Ø800 mm.');
 const R=D/2,hubD=r3(D*.42),L=r3(Math.max(10,D*.16)),s=r3(Math.max(2,D*.03)),b=builderFor(t),chord=r3(Math.min(L*1.1,Math.PI*hubD/n*.85/Math.cos(Math.PI/6)));
 const blade=b.move(b.turn(b.extrude(r3(Math.max(1,D*.01)),[[hubD/2-1,-chord/2],[R-s+.5,-chord*.4],[R-s+.5,chord*.4],[hubD/2-1,chord/2]],-Math.max(.5,D*.005)),30,1,0,0),0,0,L/2);
 let body=named(b,b.union(b.cyl(hubD,L),ringOf(b,named(b,blade,'Blade at 30°'),n)),n+' blades on hub Ø'+fmt(hubD));
 body=named(b,b.union(body,b.revolve([[R-s,0],[R,0],[R,L],[R-s,L]])),'Outer shroud ring');
 body=boreKey(b,body,bore,L,bore>=10);
 return ok(b.done(body),'Axial turbine rotor Ø'+fmt(D),['Hub Ø'+fmt(hubD)+' × '+fmt(L)+', '+n+' flat blades at 30°, shroud ring '+fmt(s)+' mm, bore Ø'+fmt(bore)+' mm.','Blades are flat plates, not aerofoils.']);
}

function eyeBolt(t){
 const M=metricOr(t,10),d=M.d,nutStyle=/\b(?:piulit\w*|nut)\b/.test(t),Di=r3(2.5*d),s=r3(d),Dc=r3(2.5*d),hc=r3(Math.max(2,.45*d)),l=r3(1.7*d),b=builderFor(t);
 const Rc=Di/2+s/2,zc=r3(hc+Rc+s*.2);
 const ring=named(b,b.move(b.turn(b.revolve(circlePts(s/2,24,Rc,0)),90,1,0,0),0,0,zc),'Lifting ring');
 const neck=b.frustum(Dc*.8,s*1.2,zc-Rc-hc+.2+s*.3,0,0,hc-.2);
 let body=named(b,b.union(b.union(b.revolve([[0,0],[Dc/2-.5,0],[Dc/2,.5],[Dc/2,hc],[0,hc]]),neck),ring),'Collar, neck and ring');
 if(nutStyle){const hn=r3(1.2*d);body=b.union(b.move(body,0,0,hn-.01),b.cyl(Dc,hn));body=tapped(b,body,M,hn,0);
  return ok(b.done(body),'M'+d+' eye nut (DIN 582 style)',['Ring Ø'+fmt(Di)+' inside, section Ø'+fmt(s)+', collar Ø'+fmt(Dc)+' × '+fmt(hn)+' with M'+d+' internal thread.','Proportions after DIN 582; check the rated load in the standard.'])}
 body=named(b,b.union(body,studZ(b,M,l+.5,-l)),'Threaded shank');
 return ok(b.done(body),'M'+d+' eye bolt (DIN 580 style)',['Ring Ø'+fmt(Di)+' inside, section Ø'+fmt(s)+', collar Ø'+fmt(Dc)+' × '+fmt(hc)+', thread M'+d+' × '+fmt(l)+' mm.','Proportions after DIN 580; check the rated load in the standard.']);
}

function hook(t){
 const Di=numAfter(t,'deschidere|opening|throat|interior')??sizeAfter(t,'carlig\\w*(?: de macara| de ridicare)?|hook')??40,s=thickIn(t)??r3(Di*.45);
 if(Di<8||Di>400||s<2||s>Di)return ask('A hook here has an inner bend Ø of 8–400 mm.');
 const R=Di/2+s/2,Ls=r3(Di*1.4),L=2*R+s,b=builderFor(t);
 let arc=b.revolve(circlePts(s/2,24,R,0));
 const wedge=[[0,0],[L*Math.cos(Math.PI/4),L*Math.sin(Math.PI/4)],[0,L],[-L,L],[-L,0]];
 arc=named(b,b.cut(arc,b.extrude(s+2,wedge,-s/2-1)),'Hook bend (225°)');
 const tip=b.move(b.add('sphere',[r3(s*1.08)]),R*Math.cos(Math.PI/4),R*Math.sin(Math.PI/4),0);
 const shank=b.move(b.turn(b.cyl(s,Ls),-90,1,0,0),-R,0,0);
 const eye=b.move(b.revolve(circlePts(s*.32,16,s*.85,0)),-R,Ls+s*.75,0);
 let body=named(b,b.union(b.union(b.union(arc,tip),shank),eye),'Hook, shank and eye');
 body=named(b,b.turn(body,90,1,0,0),'Hook standing in the XZ plane');
 return ok(b.done(body),'Hook, opening Ø'+fmt(Di),['Inner bend Ø'+fmt(Di)+', round section Ø'+fmt(s)+', shank '+fmt(Ls)+' mm with an eye; rounded tip.','Illustrative shape, not a rated lifting hook (DIN 15401 sections are not round).']);
}

function wallHook(t){
 const two=/\b(?:cuier\w*|coat hook|dublu|double|2 brate|doua brate)\b/.test(t),s=thickIn(t)??8,A=lengthIn(t)??sizeAfter(t,'cuier\\w*|carlig\\w* de (?:perete|haine|prosop)|wall hook|coat hook')??60;
 if(A<15||A>250)return ask('A wall hook arm here is 15–250 mm long.');
 const Wp=r3(Math.max(22,s*3)),Hp=r3(A*1.1+20),tp=r3(Math.max(4,s*.6)),b=builderFor(t);
 let plate=named(b,b.box(Wp,tp,Hp,0,tp/2,0),'Wall plate');
 const hole=b.turn(b.cyl(4.5,tp+2),-90,1,0,0);plate=named(b,b.cut(plate,b.group([b.move(hole,0,-1,Hp*.12+3),b.move(hole,0,-1,Hp*.88-3)])),'2 screw holes Ø4.5');
 const arm=(len,deg,z)=>{const a=b.move(b.turn(b.turn(b.cyl(s,len),-90,1,0,0),deg,1,0,0),0,tp-.5,z),rad=deg*Math.PI/180;return b.union(a,b.move(b.add('sphere',[s*1.7]),0,tp-.5+len*Math.cos(rad),z+len*Math.sin(rad)))};
 let body=b.union(plate,arm(A,30,Hp*.3));
 if(two)body=b.union(body,arm(A*.55,55,Hp*.55));
 body=named(b,body,two?'Coat hook with 2 arms':'Wall hook');
 return ok(b.done(body),two?'Coat hook':'Wall hook',['Plate '+fmt(Wp)+' × '+fmt(Hp)+' × '+fmt(tp)+' mm with 2 Ø4.5 holes, round arm Ø'+fmt(s)+' × '+fmt(A)+' at 30°'+(two?' and a short upper arm at 55°':'')+', ball ends. Wall plane XZ, arms point +Y.']);
}

function wingNut(t){
 const M=metricOf(t);if(!M)return ask('Give the size, e.g. “piuliță fluture M6” (M3–M24).');
 const d=M.d,Db=r3(2*d),Hb=r3(1.3*d),h=r3(2.5*d),e=r3(5.5*d),tw=r3(Math.max(1.5,.5*d)),b=builderFor(t);
 const prof=[[Db*.3,0],[e/2*.75,Hb*.35],[e/2,h*.65],[e/2*.92,h*.92],[e/2*.72,h],[Db*.3,Hb*.95]];
 const wing=b.turn(b.extrude(tw,prof,-tw/2),90,1,0,0);
 let body=named(b,b.union(b.frustum(Db,Db*.8,Hb),b.union(wing,b.turn(wing,180,0,0,1))),'Boss and 2 wings');
 body=tapped(b,body,M,Hb,0);
 return ok(b.done(body),'M'+d+' wing nut (DIN 315 style)',['Boss Ø'+fmt(Db)+' × '+fmt(Hb)+', wing span '+fmt(e)+', height '+fmt(h)+', wings '+fmt(tw)+' mm thick.','Proportions after DIN 315.']);
}

function capNut(t){
 const M=metricOf(t);if(!M)return ask('Give the size, e.g. “piuliță înfundată M8” (M3–M24).');
 const d=M.d,s=M.s,hh=M.m,H=r3(1.9*d),Ds=r3(s*.95),R=s/Math.sqrt(3),b=builderFor(t);
 let hex=b.inter(b.extrude(hh,hexagon(s)),b.revolve([[0,0],[s*.475,0],[R*1.02,R*.2],[R*1.02,hh+1],[0,hh+1]]));
 let body=named(b,b.union(b.union(hex,b.cyl(Ds,H-Ds/2-hh+1,0,0,hh-.5)),b.move(b.add('sphere',[Ds]),0,0,H-Ds/2)),'Hex with dome');
 const Lt=r3(Math.min(H*.65,MAX_THREAD_TURNS*M.p));body=tapped(b,body,M,Lt,0,false);
 return ok(b.done(body),'M'+d+' cap nut (DIN 1587 style)',['Across flats '+s+', height '+fmt(H)+' mm, domed top, blind M'+d+' thread '+fmt(Lt)+' mm deep.']);
}

function tNut(t){
 const w=numAfter(t,'canal(?:ul)?|slot|crestatur\\w*')??(/\b20(?:20|40|60|80)\b/.test(t)?6:8),M=metricOr(t,w<=6?4:w<=8?5:6);
 if(w<4||w>22)return ask('A T-slot nut here fits a slot of 4–22 mm.');
 const wn=r3(w-.3),hn=r3(w<=6?1.8:w<=8?2.2:3),wb=r3(w*1.75),hb=r3(Math.max(3,w*.55)),L=lengthIn(t)??r3(Math.max(10,w*1.8)),b=builderFor(t);
 let body=named(b,b.union(b.box(L,wb,hb),b.box(L,wn,hn+.5,0,0,hb-.5)),'T body');
 body=tapped(b,body,M,hb+hn,0);
 return ok(b.done(body),'T-slot nut M'+M.d+' for '+fmt(w)+' mm slot',['Neck '+fmt(wn)+' × '+fmt(hn)+', base '+fmt(wb)+' × '+fmt(hb)+', length '+fmt(L)+' mm, M'+M.d+' through thread.']);
}

function standoff(t){
 const M=metricOr(t,3),L=M.len??lengthIn(t)??10,hex=/\bhex\w*\b/.test(t),b=builderFor(t);
 if(L<2||L>200)return ask('A spacer here is 2–200 mm long.');
 if(hex){let body=named(b,b.extrude(L,hexagon(M.s)),'Hex body, '+M.s+' AF');
  const male=/\b(?:tata|male|cu stift|m-f|tata-mama)\b/.test(t);body=tapped(b,body,M,L,0);
  if(male)body=named(b,b.union(body,studZ(b,M,r3(M.d*1.6),L-.01)),'Male stud');
  return ok(b.done(body),'M'+M.d+' × '+fmt(L)+' hex standoff'+(male?' (male-female)':' (female-female)'),['Across flats '+M.s+' mm, M'+M.d+' thread through'+(male?' and a male stud on top':'')+'.'])}
 const OD=outerIn(t)??diameterIn(t)??r3(M.d*2+1),hole=r3(M.d+.3),c=Math.min(.4,(OD-hole)/6);
 if(OD<=hole+1)return ask('The outer diameter must be larger than the hole.');
 const body=named(b,b.revolve([[hole/2,0],[OD/2-c,0],[OD/2,c],[OD/2,L-c],[OD/2-c,L],[hole/2,L]]),'Round spacer');
 return ok(b.done(body),'Round spacer for M'+M.d+', '+fmt(L)+' mm',['Ø'+fmt(OD)+' × '+fmt(L)+' mm, clearance hole Ø'+fmt(hole)+'. Say “hexagonal” for a threaded standoff.']);
}

function insert(t){
 const M=metricOr(t,5),OD=r3(M.d*1.4+1.2),L=lengthIn(t)??r3(Math.max(3,M.d*1.4)),b=builderFor(t);
 let body=named(b,b.revolve([[0,0],[OD/2-.4,0],[OD/2,.4],[OD/2,L],[0,L]]),'Insert body Ø'+fmt(OD));
 body=named(b,b.cut(body,ringOf(b,b.cyl(r3(Math.max(.6,OD*.12)),L*.75,OD/2+OD*.02,0,L*.15),12)),'12 knurl grooves');
 body=tapped(b,body,M,L,0);
 return ok(b.done(body),'M'+M.d+' threaded insert',['Ø'+fmt(OD)+' × '+fmt(L)+' mm with 12 grip grooves and an M'+M.d+' internal thread (heat-set / press-in style).']);
}

// T-slot aluminium profile: slot opening, lip, slot depth, chamber width, centre hole
const SLOTS={20:[6.2,1.8,6.1,11,4.2],30:[8.2,2.2,9,16.5,6.8],40:[8.2,4.3,12.2,20,6.8]};
function extrusion(t){
 const m=t.match(/\b(20|30|40)x?(20|30|40|60|80)\b/)??['','20','20'],a=+m[1],w2=+m[2],L=lengthIn(t)??numAfter(t,'l')??200;
 if(w2%a||w2/a>2||L<5||L>1000)return ask('Profiles here: 2020, 2040, 3030, 3060, 4040, 4080, length 5–1000 mm.');
 const [w,lip,dep,wc,hole]=SLOTS[a],u=w2/a,b=builderFor(t),wb=wc-2*(dep-lip);
 let body=named(b,b.box(a,w2,L),'Bar '+a+' × '+w2);
 const tool=b.extrude(L+2,[[a/2+1,w/2],[a/2-lip,w/2],[a/2-lip,wc/2],[a/2-dep,wb/2],[a/2-dep,-wb/2],[a/2-lip,-wc/2],[a/2-lip,-w/2],[a/2+1,-w/2]],-1);
 let slots;
 if(u===1)slots=b.circ(tool,4);
 else{const ys=[-a/2,a/2],xs=[];for(const y of ys){xs.push(b.move(tool,0,y,0),b.move(b.turn(tool,180,0,0,1),0,y,0))}
  xs.push(b.move(b.turn(tool,90,0,0,1),0,(w2-a)/2,0),b.move(b.turn(tool,-90,0,0,1),0,-(w2-a)/2,0));slots=b.group(xs)}
 body=named(b,b.cut(body,slots),(u===1?4:6)+' T-slots '+w+' mm');
 const holes=u===1?b.cyl(hole,L+2,0,0,-1):b.group([b.cyl(hole,L+2,0,-a/2,-1),b.cyl(hole,L+2,0,a/2,-1)]);
 body=named(b,b.cut(body,holes),'Centre hole'+(u>1?'s':'')+' Ø'+hole);
 return ok(b.done(body),a+''+w2+' T-slot aluminium profile, '+fmt(L)+' mm',['Section '+a+' × '+w2+' mm, slot opening '+w+', lip '+lip+', slot depth '+dep+', centre hole Ø'+hole+' (for M'+(a===20?5:8)+' tapping), length '+fmt(L)+' along Z.','Simplified section: solid core without the inner cavities of the real extrusion.']);
}

const NEMA={14:[35.2,26,3.4,22],17:[42.3,31,3.4,22],23:[56.4,47.14,5.2,38.1],34:[86,69.6,6.6,73]};
function lBracketWithFace(b,W,H,Lb,s){
 const face=b.box(W,s,H,0,s/2,0),base=b.box(W,Lb,s,0,Lb/2,0),G=r3(Math.min(H,Lb)*.45),tg=r3(Math.max(3,s));
 const tri=b.turn(b.turn(b.extrude(tg,[[0,0],[G,0],[0,G]]),90,1,0,0),90,0,0,1);
 return b.union(b.union(face,base),b.group([b.move(tri,W/2-tg,s-.3,s-.3),b.move(tri,-W/2,s-.3,s-.3)]));
}
function nemaMount(t){
 const n=get(t,/\bnema\s*(\d{2})\b/)??17,row=NEMA[n];if(!row)return ask('Motor mounts here: NEMA 14, 17, 23 or 34.');
 const [f,hs,hd,pil]=row,s=thickIn(t)??(n>=23?5:4),W=r3(f+8),H=r3(f+s+6),Lb=r3(f*.9+10),zc=r3(s+3+f/2),b=builderFor(t);
 let body=named(b,lBracketWithFace(b,W,H,Lb,s),'L bracket with 2 gussets');
 const along=(dia,x,z)=>b.move(b.turn(b.cyl(dia,s+2),-90,1,0,0),x,-1,z);
 body=named(b,b.cut(body,b.group([along(pil+1,0,zc),...[[1,1],[-1,1],[1,-1],[-1,-1]].map(([i,j])=>along(hd,i*hs/2,zc+j*hs/2))])),'Pilot Ø'+fmt(pil+1)+' and 4 × Ø'+hd+' on '+fmt(hs));
 const slot=b.extrude(s+2,rotPts(stadium(r3(Lb*.4),hd+1.5),90),-1);
 body=named(b,b.cut(body,b.group([b.move(slot,W*.3,s+(Lb-s)*.55,0),b.move(slot,-W*.3,s+(Lb-s)*.55,0)])),'2 adjustment slots');
 return ok(b.done(body),'NEMA '+n+' motor mount',['Face '+fmt(W)+' × '+fmt(H)+' × '+fmt(s)+' mm with pilot Ø'+fmt(pil+1)+' and 4 × Ø'+hd+' holes at '+fmt(hs)+' mm; base '+fmt(W)+' × '+fmt(Lb)+' with 2 slots; motor axis along Y at height '+fmt(zc)+'.']);
}

function servoMount(t){
 const micro=/\b(?:sg90|micro|9g|mg90)\b/.test(t),[bl,bw,sp,hd]=micro?[23,12.4,27.5,2.2]:[40.8,20.4,49.5,4.2],s=thickIn(t)??3;
 const W=r3(sp+hd+10),H=r3(bw+12+s),Lb=r3(bw+16),zc=r3(s+6+bw/2),b=builderFor(t);
 let body=named(b,lBracketWithFace(b,W,H,Lb,s),'L bracket with 2 gussets');
 body=named(b,b.cut(body,b.box(bl+.6,s+2,bw+.6,0,s/2,zc-(bw+.6)/2)),'Servo window '+fmt(bl+.6)+' × '+fmt(bw+.6));
 const pts=micro?[[sp/2,0],[-sp/2,0]]:[[sp/2,5],[sp/2,-5],[-sp/2,5],[-sp/2,-5]];
 body=named(b,b.cut(body,b.group(pts.map(([x,z])=>b.move(b.turn(b.cyl(hd,s+2),-90,1,0,0),x,-1,zc+z)))),pts.length+' ear holes Ø'+hd);
 body=named(b,b.cut(body,b.group([b.cyl(3.4,s+2,W*.3,s+(Lb-s)*.55,-1),b.cyl(3.4,s+2,-W*.3,s+(Lb-s)*.55,-1)])),'2 base holes Ø3.4');
 return ok(b.done(body),(micro?'Micro servo (SG90)':'Standard servo')+' mount',['Window '+fmt(bl+.6)+' × '+fmt(bw+.6)+' mm, '+pts.length+' ear holes Ø'+hd+' at '+sp+' mm, plate '+fmt(s)+' mm, base with 2 Ø3.4 holes.']);
}

function shaftCollar(t){
 const d=boreIn(t)??sizeAfter(t,'guler\\w*|inel\\w* de (?:fixare|blocare|oprire|retinere)|shaft collar|collar\\w*')??10;
 if(d<3||d>150)return ask('Shaft collars here are for Ø3–Ø150 shafts.');
 const split=/\b(?:sectionat\w*|cu strangere|strangere|clamp\w*|split|despicat\w*|cu fanta)\b/.test(t),D=r3(Math.max(d+8,Math.round(d*2))),W=r3(Math.max(6,Math.round(d*.8+2))),Ms=METRIC[d<=8?4:d<=14?5:d<=20?6:d<=40?8:10],ms=d<=8?4:d<=14?5:d<=20?6:d<=40?8:10,b=builderFor(t);
 let body=named(b,b.revolve([[d/2+.4,0],[D/2-.5,0],[D/2,.5],[D/2,W-.5],[D/2-.5,W],[d/2+.4,W],[d/2,W-.4],[d/2,.4]]),'Collar ring');
 if(split){const g=r3(Math.max(1,d*.06)),xm=-(d/2+(D-d)/4);
  body=named(b,b.cut(body,b.box((D-d)/2+2,g,W+2,-(d/2+(D-d)/4),0,-1)),'Split '+fmt(g));
  body=named(b,b.cut(body,b.move(b.turn(b.cyl(Ms.tap,D+2),-90,1,0,0),xm,-(D/2+1),W/2)),'Clamp screw hole M'+ms+' (tap drill)');
  return ok(b.done(body),'Clamping shaft collar for Ø'+fmt(d),['Ø'+fmt(D)+' × '+fmt(W)+' mm, bore Ø'+fmt(d)+', split '+fmt(g)+' mm with a tangential M'+ms+' clamp screw hole.'])}
 const depth=(D-d)/2+1,M={d:ms,...Ms},real=wantsThread(t);
 const tool=c=>b.move(b.turn(c,90,0,1,0),d/2-.5,0,W/2);
 body=b.cut(body,tool(b.cyl(real?ms-1.0825*Ms.p:Ms.tap,depth+1)));if(real)body=b.cut(body,tool(b.thread(ms,Ms.p,depth)));
 body=named(b,body,'Radial M'+ms+' set screw hole');
 return ok(b.done(body),'Shaft collar for Ø'+fmt(d)+' (DIN 705 style)',['Ø'+fmt(D)+' × '+fmt(W)+' mm, bore Ø'+fmt(d)+', radial M'+ms+(real?' thread':' tap drill')+'. Say “cu strângere” for a split clamp collar.']);
}

const LMUU={6:[12,19,13.5],8:[15,24,17.5],10:[19,29,22],12:[21,30,23],13:[23,32,23],16:[28,37,26.5],20:[32,42,30.5],25:[40,59,41],30:[45,64,44.5],35:[52,70,49.5],40:[60,80,60.5]};
function linearBearing(t){
 const d=get(t,/\blm\s?(\d{1,2})\s?(?:uu|luu)?\b/)??boreIn(t)??diameterIn(t)??8,row=LMUU[d];if(!row)return ask('Linear bearings here: LM'+Object.keys(LMUU).join('UU, LM')+'UU.');
 const [D,L,B]=row,g=1.1,gd=r3(Math.max(.35,D*.025)),z1=(L-B)/2,b=builderFor(t);
 const body=b.revolve([[d/2,0],[D/2-.4,0],[D/2,.4],[D/2,z1-g/2],[D/2-gd,z1-g/2],[D/2-gd,z1+g/2],[D/2,z1+g/2],[D/2,L-z1-g/2],[D/2-gd,L-z1-g/2],[D/2-gd,L-z1+g/2],[D/2,L-z1+g/2],[D/2,L-.4],[D/2-.4,L],[d/2,L]]);
 return ok(b.done(named(b,body,'Shell with 2 ring grooves')),'LM'+d+'UU linear bearing',['Bore Ø'+d+', outer Ø'+D+' × '+L+' mm, retaining ring grooves '+B+' mm apart. Outer shell only: the ball circuits are not modelled.']);
}

function leadNut(t){
 const m=t.match(/\b(?:tr|t)\s?(\d{1,2})(?:\s*x\s*(\d+(?:\.\d+)?))?\b/),d=m?+m[1]:8,p=m&&m[2]?+m[2]:d<=8?2:d<=12?3:4;
 if(d<6||d>40)return ask('Lead screw nuts here are Tr6–Tr40.');
 const bodyD=r3(d*1.28),fD=r3(d*2.75),L=r3(d*1.9),ft=r3(Math.max(3,d*.44)),hd=r3(Math.max(3.4,d*.44)),K=r3(d*2),bore=r3(d-p*.5),b=builderFor(t);
 let body=named(b,b.revolve([[bore/2,0],[fD/2-.5,0],[fD/2,.5],[fD/2,ft],[bodyD/2,ft],[bodyD/2,L-.5],[bodyD/2-.5,L],[bore/2,L]]),'Flange nut body');
 body=named(b,b.cut(body,ringOf(b,b.cyl(hd,ft+2,K/2,0,-1),4)),'4 × Ø'+fmt(hd)+' on Ø'+fmt(K));
 return ok(b.done(body),'Tr'+d+' × '+p+' lead screw flange nut',['Flange Ø'+fmt(fD)+' × '+fmt(ft)+', body Ø'+fmt(bodyD)+' × '+fmt(L)+' mm, 4 holes Ø'+fmt(hd)+' on Ø'+fmt(K)+'.','The trapezoidal thread is not modelled: plain bore Ø'+fmt(bore)+'.']);
}

function beamCoupling(t){
 const m=t.match(/(?<![\d.])(\d+(?:\.\d+)?)\s*(?:x|la|-|\/)\s*(\d+(?:\.\d+)?)(?![\d.x])/),d1=m?+m[1]:5,d2=m?+m[2]:8;
 const D=outerIn(t)??diameterIn(t)??r3(Math.max(d1,d2)*2+3),L=lengthIn(t)??r3(D*1.32),b=builderFor(t);
 if(Math.max(d1,d2)>=D-6||d1<2||D>120)return ask('A flexible coupling needs both bores at least 6 mm smaller than its outer Ø.');
 let body=named(b,b.revolve([[0,0],[D/2-.5,0],[D/2,.5],[D/2,L-.5],[D/2-.5,L],[0,L]]),'Coupling body Ø'+fmt(D));
 body=named(b,b.cut(body,b.group([b.cyl(d1,L*.42+1,0,0,-1),b.cyl(d2,L*.42+1,0,0,L*.58)])),'Bores Ø'+fmt(d1)+' / Ø'+fmt(d2));
 const gw=r3(Math.max(.8,D*.05)),web=D*.3,slot=b.box(D-web+1,D+2,gw,(web+1)/2,0,0),zs=[.36,.45,.55,.64].map(f=>r3(L*f-gw/2));
 body=named(b,b.cut(body,b.group(zs.map((z,i)=>b.move(i%2?b.turn(slot,180,0,0,1):slot,0,0,z)))),'4 staggered flex slots');
 const M=METRIC[D<=20?3:D<=30?4:5],tap=b.turn(b.cyl(M.tap,D/2+1),90,0,1,0);
 body=named(b,b.cut(body,b.group([b.move(b.turn(tap,90,0,0,1),0,0,L*.18),b.move(b.turn(tap,90,0,0,1),0,0,L*.82)])),'2 set screw holes');
 return ok(b.done(body),'Flexible coupling '+fmt(d1)+' × '+fmt(d2),['Ø'+fmt(D)+' × '+fmt(L)+' mm, bores Ø'+fmt(d1)+' and Ø'+fmt(d2)+', 4 staggered slots '+fmt(gw)+' mm wide, 2 radial set-screw tap holes.','Flexibility from staggered transverse slots (a helical-beam cut is not modelled).']);
}

function heatsink(t){
 const d3=dims3(t),d2=dims2(t),L=d3?d3[0]:d2?d2[0]:60,W=d3?d3[1]:d2?d2[1]:60,H=d3?d3[2]:heightIn(t)??20,n=clamp(get(t,/(\d+)\s*(?:aripioare|fins?|lamele|nervuri)/)??Math.round(W/5),3,24);
 if(L<10||W<10||H<4||L>400||W>400||H>200)return ask('A heatsink here is 10–400 mm per side and 4–200 mm tall.');
 const tb=thickIn(t)??r3(Math.max(2,H*.15)),tf=r3(Math.max(1,W/n*.35)),p=(W-tf)/(n-1),b=builderFor(t);
 const fin=b.box(L,tf,H-tb+.5,0,-W/2+tf/2,tb-.5),k=Math.min(12,n);
 let fins=b.add('linearPattern',[k,0,p,0],[fin]);if(n>12)fins=b.group([fins,n-12>1?b.move(b.add('linearPattern',[n-12,0,p,0],[fin]),0,12*p,0):b.move(fin,0,12*p,0)]);
 const body=named(b,b.union(b.box(L,W,tb),fins),'Base '+fmt(tb)+' mm with '+n+' fins');
 return ok(b.done(body),'Heatsink '+fmt(L)+' × '+fmt(W)+' × '+fmt(H),['Base '+fmt(L)+' × '+fmt(W)+' × '+fmt(tb)+', '+n+' straight fins '+fmt(tf)+' mm thick at '+fmt(p)+' mm pitch.']);
}

function wrench(t){
 const pair=t.match(/\b(\d{1,2}(?:\.\d)?)\s*(?:-|x|\/|si)\s*(\d{1,2}(?:\.\d)?)\b/),s1=pair?+pair[1]:sizeAfter(t,'cheie\\w*(?: fixa| inelara| combinata| plata| de piulite)?|spanner|wrench')??13,s2=pair?+pair[2]:null;
 if(s1<4||s1>50||s2!==null&&(s2<4||s2>50))return ask('Spanner sizes here are 4–50 mm across flats.');
 const ringEnd=/\b(?:inelar\w*|combinat\w*|ring|box end|combination)\b/.test(t),S=Math.max(s1,s2??0),T=r3(Math.max(4,S*.4)),Ls=r3(S*10+40),wh=r3(S*.85+4),b=builderFor(t);
 const head=s=>r3(s*2.3+4);
 let body=b.union(b.extrude(T,stadium(Ls,wh)),b.cyl(head(s1),T,Ls/2,0,0));
 const jaw=(s,x,deg)=>b.move(b.turn(b.union(b.cyl(s+.3,T+2,0,0,-1),b.box(head(s),s+.3,T+2,head(s)/2,0,-1)),deg,0,0,1),x,0,0);
 body=b.cut(body,jaw(s1,Ls/2+head(s1)*.08,15));
 let note='open end '+s1;
 if(ringEnd){body=b.union(body,b.cyl(r3(s1*1.7+4),T,-Ls/2,0,0));const twelve=b.union(b.extrude(T+2,hexagon(s1+.2),-1),b.turn(b.extrude(T+2,hexagon(s1+.2),-1),30,0,0,1));body=b.cut(body,b.move(twelve,-Ls/2,0,0));note+=', 12-point ring end '+s1}
 else if(s2){body=b.union(body,b.cyl(head(s2),T,-Ls/2,0,0));body=b.cut(body,jaw(s2,-Ls/2-head(s2)*.08,195));note+=', open end '+s2}
 body=named(b,body,ringEnd?'Combination spanner':'Open-end spanner');
 return ok(b.done(body),(ringEnd?'Combination spanner ':'Open-end spanner ')+s1+(s2&&!ringEnd?' × '+s2:''),[note+' mm (jaws at 15°), length '+fmt(Ls)+', thickness '+fmt(T)+' mm.']);
}

function hexKey(t){
 const s=sizeAfter(t,'cheie\\w* (?:imbus|allen|hexagonal\\w*|in l)|allen key|hex key|hex wrench')??numAfter(t,'imbus|allen')??5;
 if(s<1.5||s>24)return ask('Hex keys here are 1.5–24 mm.');
 const L1=lengthIn(t)??r3(s*11+30),L2=r3(s*2.6+12),b=builderFor(t);
 const long=b.move(b.turn(b.extrude(L1,hexagon(s)),90,0,1,0),-s/2,0,0),short=b.extrude(L2,hexagon(s),-s*.45);
 return ok(b.done(named(b,b.union(long,short),'L-shaped hex key')),'Hex key '+fmt(s)+' mm (ISO 2936 style)',['Hexagon '+fmt(s)+' AF, long arm '+fmt(L1)+' along X, short arm '+fmt(L2)+' mm along Z.']);
}

function lever(t,crank=false){
 const L=numAfter(t,'interax|lungime(?:a)?|length|brat\\w*')??sizeAfter(t,'levier\\w*|parghi\\w*|lever|manet\\w*|manivel\\w*|crank\\w*')??(crank?120:100);
 if(L<20||L>600)return ask('A lever here is 20–600 mm long between centres.');
 const D1=r3(Math.max(16,L*.25)),D2=r3(Math.max(10,L*.14)),T=thickIn(t)??r3(Math.max(6,L*.08)),bore=boreIn(t)??r3(D1*.45),knob=crank||/\b(?:manet\w*|cu maner|cu buton|knob|handle)\b/.test(t),b=builderFor(t);
 let body=b.union(b.extrude(T,[[0,-D1*.4],[L,-D2*.4],[L,D2*.4],[0,D1*.4]]),b.cyl(D2,T,L,0,0));
 body=named(b,b.union(body,b.cyl(D1,r3(T*1.5))),'Arm with pivot boss');
 body=boreKey(b,body,bore,r3(T*1.5),bore>=10);
 if(crank){const gd=r3(Math.max(12,L*.16)),gl=r3(L*.55);const grip=named(b,b.union(b.cyl(gd,gl,L,0,T+1.5),b.move(b.add('sphere',[gd*1.15]),L,0,T+1.5+gl)),'Grip');body=b.union(body,b.union(b.cyl(r3(gd*.45),3,L,0,T-.5),grip))}
 else if(knob)body=b.union(body,b.union(b.cyl(r3(D2*.8),r3(L*.3),L,0,T-.5),b.move(b.add('sphere',[r3(D2*1.3)]),L,0,T-.5+r3(L*.3))));
 else body=b.cut(body,b.cyl(r3(D2*.45),T+2,L,0,-1));
 body=named(b,body,crank?'Crank handle':knob?'Hand lever':'Lever');
 return ok(b.done(body),(crank?'Crank handle':knob?'Hand lever':'Lever')+' '+fmt(L)+' mm',['Centres '+fmt(L)+', pivot boss Ø'+fmt(D1)+' with bore Ø'+fmt(bore)+', arm '+fmt(T)+' mm thick, '+(crank?'free grip at the end':knob?'ball knob at the end':'end hole Ø'+fmt(r3(D2*.45)))+'.']);
}

function oRing(t){
 const two=dims2(t),d1=two?two[0]:numAfter(t,'interior|id\\b')??20,d2=two?two[1]:numAfter(t,'sectiune(?:a)?|section|cs\\b')??2;
 if(d2<.5||d2>20||d1<1||d1>500)return ask('An O-ring here is ID 1–500 mm with a 0.5–20 mm section, e.g. “o-ring 20x2”.');
 const b=builderFor(t);
 return ok(b.done(named(b,b.revolve(circlePts(d2/2,32,d1/2+d2/2,d2/2)),'O-ring')),'O-ring '+fmt(d1)+' × '+fmt(d2),['Inner Ø'+fmt(d1)+', cross-section Ø'+fmt(d2)+', outer Ø'+fmt(d1+2*d2)+' mm (ISO 3601 notation ID × CS).']);
}
function gasket(t){
 const T=thickIn(t)??2,dn=get(t,/\bdn\s*(\d{2,3})\b/),rect=/\b(?:dreptunghi\w*|rectangular\w*|patrat\w*|rama|frame)\b/.test(t),b=builderFor(t);
 if(dn!==null){const row=DN16[dn];if(!row)return ask('DN'+dn+' is not in the PN16 table.');const [D,K,n,hd,pipe]=row,ID=r3(pipe+2),OD=r3(K-hd);
  return ok(b.done(named(b,b.revolve([[ID/2,0],[OD/2,0],[OD/2,T],[ID/2,T]]),'Raised-face gasket')),'Flange gasket DN'+dn+' PN16',['Inner Ø'+fmt(ID)+', outer Ø'+fmt(OD)+' (inside the bolt circle), thickness '+fmt(T)+' mm.'])}
 const two=dims2(t),a=two?Math.max(two[0],two[1]):60,c=two?Math.min(two[0],two[1]):40;
 if(rect){const w=widthIn(t)??numAfter(t,'banda|lat')??10;if(2*w>=c)return ask('The frame width must be under half the short side.');
  const body=named(b,b.cut(b.box(a,c,T),b.box(a-2*w,c-2*w,T+2,0,0,-1)),'Gasket frame');return ok(b.done(body),'Rectangular gasket '+fmt(a)+' × '+fmt(c),['Outer '+fmt(a)+' × '+fmt(c)+', band '+fmt(w)+', thickness '+fmt(T)+' mm.'])}
 if(a-c<1)return ask('Give the outer and inner diameters, e.g. “garnitură 50x30”.');
 const hs=holeSpec(t);let body=named(b,b.revolve([[c/2,0],[a/2,0],[a/2,T],[c/2,T]]),'Gasket ring');
 if(hs&&hs.n>1&&hs.d){body=named(b,b.cut(body,ringOf(b,b.cyl(hs.d,T+2,(a+c)/4,0,-1),hs.n)),hs.n+' bolt holes Ø'+fmt(hs.d))}
 return ok(b.done(body),'Flat gasket Ø'+fmt(a)+' / Ø'+fmt(c),['Outer Ø'+fmt(a)+', inner Ø'+fmt(c)+', thickness '+fmt(T)+' mm.']);
}

function roller(t){
 const D=diameterIn(t)??sizeAfter(t,'rol[ae]\\w*|role|roller\\w*|tambur\\w*')??40,L=lengthIn(t)??r3(D*1.5),b=builderFor(t);
 if(D<10||D>500||L<5||L>2000)return ask('A roller here is Ø10–500 mm and 5–2000 mm long.');
 const c=Math.min(1,D/20);
 if(/\b(?:cu ax|cu arbore|with shaft|cu fusuri|plin|solid)\b/.test(t)){const ds=r3(Math.max(6,D*.3)),ls=r3(Math.max(10,ds*1.5));
  const body=b.revolve([[0,-ls],[ds/2,-ls],[ds/2,0],[D/2-c,0],[D/2,c],[D/2,L-c],[D/2-c,L],[ds/2,L],[ds/2,L+ls],[0,L+ls]]);
  return ok(b.done(named(b,body,'Roller with shaft ends')),'Roller Ø'+fmt(D)+' × '+fmt(L),['Solid roller with shaft ends Ø'+fmt(ds)+' × '+fmt(ls)+' mm.'])}
 const pick=Object.entries(BEARINGS).filter(([,[d,Db,B]])=>Db<=D-6&&B<=L/3).sort((x,y)=>y[1][1]-x[1][1])[0];
 if(!pick){const bore=r3(D*.4);return ok(b.done(named(b,b.revolve([[bore/2,0],[D/2,0],[D/2,L],[bore/2,L]]),'Roller sleeve')),'Roller Ø'+fmt(D)+' × '+fmt(L),['Plain sleeve, bore Ø'+fmt(bore)+' (too small for bearing seats).'])}
 const [code,[bd,Db,B]]=pick,ri=Db/2-2;
 const body=b.revolve([[Db/2,0],[D/2-c,0],[D/2,c],[D/2,L-c],[D/2-c,L],[Db/2,L],[Db/2,L-B],[ri,L-B],[ri,B],[Db/2,B]]);
 return ok(b.done(named(b,body,'Roller tube with 2 bearing seats')),'Conveyor roller Ø'+fmt(D)+' × '+fmt(L),['Tube Ø'+fmt(D)+' × '+fmt(L)+' mm with bearing seats Ø'+Db+' × '+B+' at both ends for '+code+' ('+bd+' × '+Db+' × '+B+'). Say “cu ax” for a solid roller with shaft ends.']);
}

function clevis(t){
 const M=metricOr(t,10),d=M.d,pin=numAfter(t,'bolt\\w*|pin|stift')??d,g=numAfter(t,'deschidere|gap|fanta|slot')??d,W=r3(2*d),L=r3(4*d),Ls=r3(2*d),b=builderFor(t);
 if(g>=W-4||pin>=W-4)return ask('The slot and pin must be smaller than the clevis width ('+fmt(W)+' mm).');
 let body=b.box(W,W,L);
 const roundTop=b.union(b.box(W+2,W+2,L-Ls/2+.01),b.move(b.turn(b.cyl(W,W+2),90,0,1,0),-(W+2)/2,0,L-Ls/2));
 body=named(b,b.inter(body,roundTop),'Body with rounded prongs');
 body=named(b,b.cut(body,b.box(g,W+2,Ls+1,0,0,L-Ls)),'Slot '+fmt(g));
 body=named(b,b.cut(body,b.move(b.turn(b.cyl(pin+.2,W+2),90,0,1,0),-(W+2)/2,0,L-Ls/2)),'Pin hole Ø'+fmt(pin+.2));
 body=tapped(b,body,M,r3(1.5*d),0,false);
 const P=named(b,b.move(b.turn(b.union(b.cyl(pin,W+4),b.cyl(r3(pin*1.6),r3(pin*.4),0,0,W+4)),-90,0,1,0),(W+4)/2,0,L-Ls/2),'Pin Ø'+fmt(pin)+' with head');
 return ok(b.done(b.group([body,P])),'Clevis M'+d+' with pin',['Body '+fmt(W)+' × '+fmt(W)+' × '+fmt(L)+', slot '+fmt(g)+' × '+fmt(Ls)+', pin Ø'+fmt(pin)+', M'+d+' thread '+fmt(1.5*d)+' mm deep (DIN 71752 style). Pin is a separate body.']);
}

function rodEnd(t){
 const M=metricOr(t,8),d=M.d,male=/\b(?:exterior|tata|male|filet exterior)\b/.test(t),dk=r3(d*1.98),Bb=d,C=r3(d*.8),Dh=r3(d*3),h=r3(d*5.25),ds=r3(d*1.56),b=builderFor(t);
 if(Dh/2-2<=dk/2)return ask('Rod ends here are M5 and larger.');
 let housing=named(b,b.cut(b.cyl(Dh,C,0,0,-C/2),b.add('sphere',[dk])),'Eye housing with spherical seat');
 const ball=named(b,b.cut(b.inter(b.add('sphere',[dk-.2]),b.box(dk+2,dk+2,Bb,0,0,-Bb/2)),b.cyl(d,Bb+2,0,0,-Bb/2-1)),'Ball Ø'+fmt(dk)+' with bore Ø'+d);
 const alongX=(id,x)=>b.move(b.turn(id,-90,0,1,0),x,0,0);
 if(male){const neck=alongX(b.cyl(ds,h*.35),-(Dh/2-2));housing=b.union(housing,neck);housing=b.union(housing,alongX(studZ(b,M,r3(h*.7)),-(Dh/2-2+h*.35-.5)))}
 else{housing=b.union(housing,alongX(b.cyl(ds,h-Dh/2+2),-(Dh/2-2)));const l=r3(2*d),real=wantsThread(t)&&l/M.p<=MAX_THREAD_TURNS;
  housing=b.cut(housing,b.move(b.turn(b.cyl(real?d-1.0825*M.p:M.tap,l+1),90,0,1,0),-h-1,0,0));if(real)housing=b.cut(housing,b.move(b.turn(b.thread(d,M.p,l),90,0,1,0),-h,0,0))}
 housing=named(b,housing,male?'Housing with male thread':'Housing with female thread');
 return ok(b.done(b.group([housing,ball])),'M'+d+' rod end ('+(male?'male':'female')+')',['Ball Ø'+fmt(dk)+' × '+Bb+' with bore Ø'+d+', eye Ø'+fmt(Dh)+' × '+fmt(C)+', shank Ø'+fmt(ds)+', centre to end '+fmt(male?Dh/2-2+h*.35+h*.7:h)+' mm (ISO 12240-4 style). Ball and housing are separate bodies.']);
}

function valve(t){
 const ds=numAfter(t,'tij\\w*|stem|coada')??7,Dh=diameterIn(t)??numAfter(t,'taler\\w*|cap(?:ul)?|head')??r3(ds*4.3),L=lengthIn(t)??r3(Dh*3.3),b=builderFor(t);
 if(ds<3||ds>30||Dh<ds*2||L<Dh)return ask('A poppet valve here needs a head at least twice the stem Ø and a length above the head Ø.');
 const e=r3(Math.max(1,Dh*.06)),k=(Dh/2-ds/2)*.55,z1=e+k,gz=L-r3(ds*1.2);
 const pts=[[0,0],[Dh/2,0],[Dh/2,e],[Dh/2-k,z1],[Math.max(ds*.55,Math.min(ds*1.1,Dh/2-k-.2)),z1+Dh*.2],[ds/2,z1+Dh*.4],[ds/2,gz-1],[ds/2-.6,gz-.4],[ds/2-.6,gz+.4],[ds/2,gz+1],[ds/2,L-.5],[ds/2-.5,L],[0,L]];
 return ok(b.done(named(b,b.revolve(pts),'Valve head, seat and stem')),'Poppet valve Ø'+fmt(Dh),['Head Ø'+fmt(Dh)+', 45° seat, stem Ø'+fmt(ds)+' × '+fmt(L)+' mm with a keeper groove.']);
}

function plug(t){
 const M=metricOf(t);if(!M)return ask('Give the thread, e.g. “dop filetat M16” (M3–M24).');
 const d=M.d,Lt=r3(Math.max(8,d*.8)),Dc=r3(d*1.45),hc=r3(Math.max(1.5,d*.15)),hh=r3(d*.55),b=builderFor(t);
 let body=b.union(studZ(b,M,Lt+.5,-Lt),b.cyl(Dc,hc+.3,0,0,-.3));
 body=named(b,b.union(body,b.extrude(hh,hexagon(M.s),hc-.01)),'Hex head, collar and thread');
 return ok(b.done(body),'M'+d+' threaded plug (DIN 910 style)',['Thread M'+d+' × '+fmt(Lt)+', collar Ø'+fmt(Dc)+' × '+fmt(hc)+', hex '+M.s+' AF × '+fmt(hh)+' mm.']);
}

const GPIPE={'1/8':[9.728,.907],'1/4':[13.157,1.337],'3/8':[16.662,1.337],'1/2':[20.955,1.814],'3/4':[26.441,1.814],'1':[33.249,2.309],'1 1/4':[41.91,2.309],'1 1/2':[47.803,2.309],'2':[59.614,2.309]};
function nipple(t){
 const g=(t.match(/(?:^|[^\d/])(1 1\/[24]|1\/8|1\/4|3\/8|1\/2|3\/4|2|1)(?=\s*(?:"|''|inch|toli?|tzol\w*|$|\s))/)||[])[1],M=metricOf(t);
 const [D,p]=g?GPIPE[g]:M?[M.d,M.p]:GPIPE['1/2'],name=g?'G'+g:M?'M'+M.d:'G1/2';
 const s=r3(Math.round(D*1.15+3)),hh=r3(Math.max(6,D*.35)),lt=r3(Math.min(D*.6+6,MAX_THREAD_TURNS*p)),bore=r3(D*.62),b=builderFor(t),T={d:D,p};
 let body=b.union(b.union(studZ(b,T,lt+.5,0),b.move(studZ(b,T,lt+.5,0),0,0,lt+hh-.5)),b.extrude(hh,hexagon(s),lt));
 body=named(b,b.cut(body,b.cyl(bore,2*lt+hh+2,0,0,-1)),'Hex nipple with bore Ø'+fmt(bore));
 return ok(b.done(body),'Hex nipple '+name,['Thread '+name+' (Ø'+fmt(D)+', pitch '+fmt(p)+') × '+fmt(lt)+' both ends, hex '+fmt(s)+' AF × '+fmt(hh)+', bore Ø'+fmt(bore)+' mm.','Parallel thread drawn with the 60° profile of the CAD engine.']);
}

function yFitting(t){
 const cross=/\b(?:cruce\w*|cross)\b/.test(t),[D,dn]=pipeSize(t),w=thickIn(t)??r3(Math.max(1.5,D*.08)),ang=cross?90:numAfter(t,'unghi(?:ul)?|angle')??45,Lm=r3(D*3),Lb=r3(D*1.8),b=builderFor(t);
 if(w*2>=D||D>400||ang<20||ang>90)return ask('A Y or cross fitting needs walls thinner than half the Ø and a branch angle of 20–90°.');
 const zb=cross?Lm/2:Lm*.35,branch=(dia,len)=>cross?b.move(b.turn(b.cyl(dia,len),90,0,1,0),-len/2,0,zb):b.move(b.turn(b.cyl(dia,len),ang,0,1,0),0,0,zb);
 const bl=cross?Lm:Lb;
 let body=named(b,b.union(b.cyl(D,Lm),branch(D,bl)),'Run and branch');
 body=named(b,b.cut(b.cut(body,b.cyl(D-2*w,Lm+2,0,0,-1)),branch(D-2*w,bl+(cross?2:1))),'Bores');
 return ok(b.done(body),cross?'Pipe cross':'Y fitting '+fmt(ang)+'°',[(dn?'DN'+dn+', ':'')+'Ø'+fmt(D)+' × '+fmt(w)+' mm wall, run '+fmt(Lm)+' along Z, '+(cross?'through branch along X':'branch '+fmt(Lb)+' at '+fmt(ang)+'°')+'.']);
}

function ovalFlange(t){
 const hs=holeSpec(t),hd=hs?.d??9,K=numAfter(t,'interax|distanta(?: intre gauri)?|pcd|centre|center')??60,T=thickIn(t)??8,bore=boreIn(t)??r3(K*.35);
 const R=r3(Math.max(bore/2+8,K*.38)),r=r3(Math.max(hd*1.1,hd/2+5)),c=K/2;
 if(c+r<=R+1||R<=r||c-hd/2<bore/2+3)return ask('The two holes must sit outside the bore: give a larger hole distance, e.g. “flanșă ovală interax 60 alezaj 20”.');
 const th=Math.acos((R-r)/c)*180/Math.PI,pts=[...circlePts(r,10,c,0,-th,th),...circlePts(R,10,0,0,th,180-th),...circlePts(r,10,-c,0,180-th,180+th),...circlePts(R,10,0,0,180+th,360-th)],b=builderFor(t);
 let body=named(b,b.extrude(T,pts),'Oval plate');
 const hubD=r3(bore+Math.max(10,bore*.4));if(hubD<2*R-4)body=named(b,b.union(body,b.cyl(hubD,r3(T*.8)+.5,0,0,T-.5)),'Hub Ø'+fmt(hubD));
 body=named(b,b.cut(body,b.group([b.cyl(bore,T*2+2,0,0,-1),b.cyl(hd,T+2,c,0,-1),b.cyl(hd,T+2,-c,0,-1)])),'Bore and 2 holes');
 return ok(b.done(body),'Oval flange, 2 holes',['Holes Ø'+fmt(hd)+' at '+fmt(K)+' mm, centre Ø'+fmt(2*R)+', ears R'+fmt(r)+', thickness '+fmt(T)+', bore Ø'+fmt(bore)+' mm.']);
}

function dinRail(t){
 const L=lengthIn(t)??sizeAfter(t,'sin\\w* din|din[- ]?rail|ts\\s?35|sina')??100,b=builderFor(t);
 if(L<20||L>600)return ask('A DIN rail here is 20–600 mm long.');
 let body=b.union(b.union(b.box(L,27,1),b.group([b.box(L,1,7.5,0,13,0),b.box(L,1,7.5,0,-13,0)])),b.group([b.box(L,4,1,0,15.5,6.5),b.box(L,4,1,0,-15.5,6.5)]));
 body=named(b,body,'Top-hat section 35 × 7.5');
 const n=clamp(Math.floor(L/25),1,12),slot=b.extrude(3,stadium(15,5.2),-1);
 body=named(b,b.cut(body,n>1?b.move(b.add('linearPattern',[n,25,0,0],[slot]),-(n-1)*12.5,0,0):slot),n+' slots 15 × 5.2');
 return ok(b.done(body),'DIN rail TS35 × 7.5, '+fmt(L)+' mm',['EN 60715 top-hat 35 × 7.5 × 1 mm, '+n+' mounting slots 15 × 5.2 at 25 mm pitch, along X.']);
}

function phoneStand(t){
 const ang=numAfter(t,'unghi(?:ul)?|angle|inclinare')??65,W=widthIn(t)??70,T=thickIn(t)??4,b=builderFor(t);
 if(ang<40||ang>85||W<30||W>300)return ask('A stand here leans 40–85° and is 30–300 mm wide.');
 const D=Math.PI/180,Hb=100,lean=Math.sin((90-ang)*D),Lb=r3(Math.max(90,2*(12+Hb*lean)+10));
 let body=b.box(W,Lb,T);
 body=b.union(body,b.move(b.turn(b.box(W,T,Hb),90-ang,1,0,0),0,-12,T-.5));
 body=b.union(body,b.box(W,T,14,0,10,T-.5));
 body=named(b,b.cut(body,b.box(18,T+2,15,0,10,T)),'Stand with lip and cable slot');
 const zc=r3(Hb*.5*Math.cos((90-ang)*D)),yc=-12-zc*Math.tan((90-ang)*D),brace=b.turn(b.turn(b.extrude(T,[[-12,0],[yc-8,0],[yc,zc]]),90,1,0,0),90,0,0,1);
 body=named(b,b.union(body,b.group([b.move(brace,W/2-T,0,T-.5),b.move(brace,-W/2,0,T-.5)])),'2 side braces');
 return ok(b.done(body),'Phone stand '+fmt(ang)+'°',['Base '+fmt(W)+' × '+fmt(Lb)+' × '+fmt(T)+', back rest '+Hb+' mm at '+fmt(ang)+'°, front lip 14 mm with an 18 mm cable slot, 2 braces.']);
}

function foot(t){
 const M=metricOr(t,10),Lst=M.len??lengthIn(t)??r3(M.d*5),D=diameterIn(t)??r3(M.d*4),b=builderFor(t);
 if(Lst<M.d||Lst>300||D<M.d*2)return ask('A levelling foot needs a stud of 1 d to 300 mm and a pad at least twice the thread Ø.');
 const H1=r3(Math.max(4,M.d*.6)),H2=r3(H1+M.d*.4),hh=r3(M.m*.8);
 let body=named(b,b.revolve([[0,0],[D/2-1.5,0],[D/2,1.5],[D/2,H1],[D*.3,H2],[0,H2]]),'Pad Ø'+fmt(D));
 body=b.union(body,b.extrude(hh,hexagon(M.s),H2-.3));
 body=named(b,b.union(body,studZ(b,M,Lst,H2+hh-.5)),'Hex and M'+M.d+' stud');
 return ok(b.done(body),'Levelling foot M'+M.d+' × '+fmt(Lst),['Pad Ø'+fmt(D)+' × '+fmt(H2)+', hex '+M.s+' AF, stud M'+M.d+' × '+fmt(Lst)+' mm.']);
}

function wheelHub(t){
 const pat=t.match(/\b([3-8])\s*x\s*(\d{2,3}(?:\.\d+)?)\b/),n=pat?+pat[1]:5,pcd=pat?+pat[2]:112,pilot=numAfter(t,'centraj|center bore|cb|alezaj central')??r3(Math.round(pcd*.51*10)/10),b=builderFor(t);
 if(pcd<60||pcd>250||pilot>=pcd-30)return ask('A wheel hub here has a bolt pattern like “5x112” (PCD 60–250 mm).');
 const D=r3(pcd+34),T=r3(Math.max(8,pcd*.09)),hubO=r3(pilot+24),Lh=r3(pcd*.35),bore=r3(pilot-12);
 let body=named(b,b.revolve([[bore/2,-Lh],[hubO/2,-Lh],[hubO/2,0],[D/2-1,0],[D/2,1],[D/2,T],[pilot/2,T],[pilot/2,T+6],[bore/2,T+6]]),'Hub flange, spigot Ø'+fmt(pilot));
 const stud=b.cyl(12,T+32,pcd/2,0,0);body=named(b,b.union(body,ringOf(b,stud,n)),n+' wheel studs Ø12');
 return ok(b.done(body),'Wheel hub '+n+'x'+fmt(pcd),['Flange Ø'+fmt(D)+' × '+fmt(T)+', '+n+' studs Ø12 on PCD '+fmt(pcd)+', centre spigot Ø'+fmt(pilot)+', rear hub Ø'+fmt(hubO)+' × '+fmt(Lh)+', bore Ø'+fmt(bore)+' mm. Studs are plain cylinders.']);
}

function starKnob(t){
 const M=metricOr(t,8),n=clamp(get(t,/(\d)\s*(?:lobi|lobes|brate|varfuri|colturi)/)??5,3,8),D=diameterIn(t)??r3(M.d*5),H=heightIn(t)??r3(M.d*2.2),b=builderFor(t);
 if(D<M.d*2.5||D>200)return ask('The knob must be at least 2.5 × the thread Ø.');
 const pts=[];for(let i=0;i<48;i++){const a=2*Math.PI*i/48,r=D/2*(.8+.2*Math.cos(n*a));pts.push([r*Math.cos(a),r*Math.sin(a)])}
 let body=b.union(b.extrude(r3(H*.65),pts),b.frustum(r3(D*.42),r3(D*.32),H));
 body=named(b,body,n+'-lobe knob');
 body=tapped(b,body,M,H,0);
 return ok(b.done(body),'Star knob M'+M.d+', '+n+' lobes',['Ø'+fmt(D)+' × '+fmt(H)+' mm, '+n+' lobes, centre boss, M'+M.d+' thread through.']);
}

const PARTS36=[
 [/\b(?:roat\w* melcat\w*|roata (?:pentru|de) melc|worm ?wheel|worm gear)\b/,wormWheel],
 [/\b(?:reductor\w* planetar\w*|set planetar|angrenaj planetar|planetar\w*|planetary)\b/,planetary],
 [/\b(?:pinion\w* conic\w*|roat\w* (?:dintat\w* )?conic\w*|angrenaj conic|bevel (?:gear|pinion)\w*)\b/,bevelGear],
 [/\b(?:roat\w* (?:dintat\w* )?(?:elicoidal\w*|cu dinti inclinati)|helical gear\w*|dinti inclinati)\b/,helicalGear],
 [/\b(?:roat\w* (?:dintat\w* )?interioar\w*|coroan\w* dintat\w*|dantur\w* interioar\w*|internal gear|ring gear)\b/,internalGear],
 [/\b(?:clichet\w*|ratchet\w*)\b/,ratchet],
 [/\b(?:arbore\w* cotit\w*|vilbrochen\w*|crankshaft\w*|crank shaft)\b/,crankshaft],
 [/\b(?:elice\w*|propeller\w*)\b/,propeller],
 [/\b(?:turbin\w*)\b/,turbine],
 [/\b(?:rotor\w* (?:de |pentru )?pomp\w*|rotor\w* centrifugal\w*|impeller\w*)\b/,impeller],
 [/\b(?:ventilator\w*|cooler\w*|fan)\b/,fan],
 [/\b(?:surub\w* cu (?:ochi|inel)|inel\w* de ridicare|ochi de ridicare|eye ?bolt|lifting eye|piulit\w* cu (?:ochi|inel)|eye nut)\b/,eyeBolt],
 [/\b(?:cuier\w*|carlig\w* de (?:perete|haine|prosop)|wall hook|coat hook)\b/,wallHook],
 [/\b(?:carlig\w*|hook)\b/,hook],
 [/\b(?:piulit\w* (?:fluture|cu aripioare|aripa)|wing ?nut|butterfly nut)\b/,wingNut],
 [/\b(?:piulit\w* (?:infundat\w*|oarba|cu cap(?:ac)?|cupola)|cap nut|acorn nut|dome nut)\b/,capNut],
 [/\b(?:piulit\w* (?:pentru )?(?:surub )?trapezoidal\w*|piulit\w* tr\s?\d+|lead ?screw nut|piulit\w* (?:de |pentru )?(?:surub )?t8)\b/,leadNut],
 [/\b(?:piulit\w* (?:in )?t\b|piulit\w* (?:pentru|de) canal|t-?nut|t-?slot nut|piulit\w* ciocan|hammer nut)\b/,tNut],
 [/\b(?:distantier\w*|distantor\w*|standoff\w*|spacer\w*)\b/,standoff],
 [/\b(?:insert\w*|bucs\w* filetat\w*|threaded insert|heat[- ]?set)\b/,insert],
 [/\b(?:profil\w* (?:de )?(?:aluminiu|al\b|v-?slot|cu canal\w*)|profil\w* (?:20|30|40)x?(?:20|30|40|60|80)\b|(?:20|30|40)x?(?:20|30|40|60|80) (?:profil\w*|extrusion)|alumin\w* extrusion|v-?slot)/,extrusion],
 [/\b(?:suport\w* (?:de |pentru )?motor\w*|motor mount|nema\s*\d{2})\b/,nemaMount],
 [/\b(?:suport\w* (?:de |pentru )?servo\w*|servo (?:mount|bracket))\b/,servoMount],
 [/(?<!\bcu )\b(?:guler\w*|inel\w* de (?:fixare|blocare|oprire|retinere)|shaft collar|collar\w*)\b/,shaftCollar],
 [/\b(?:lagar\w* liniar\w*|rulment\w* liniar\w*|bucs\w* liniar\w*|linear bearing|lm\s?\d{1,2}\s?l?uu)\b/,linearBearing],
 [/\b(?:cuplaj\w* (?:flexibil\w*|cu lamele|cu fante|elicoidal\w*)|flexible coupling|beam coupling)\b/,beamCoupling],
 [/\b(?:radiator\w*|heat ?sink\w*|disipator\w*)\b/,heatsink],
 [/\b(?:cheie\w* (?:imbus|allen|hexagonal\w*|in l)|allen key|hex key|hex wrench)\b/,hexKey],
 [/\b(?:cheie\w* (?:fixa|inelara|combinata|plata|de piulite)|cheie \d|spanner\w*|open[- ]end wrench|wrench)\b/,wrench],
 [/\b(?:manivel\w*|crank handle|crank arm)\b/,t=>lever(t,true)],
 [/\b(?:buton\w* (?:stea|rotativ|de reglaj)|maner\w* (?:stea|rotativ)|star knob|knob\w*)\b/,starKnob],
 [/\b(?:levier\w*|parghi\w*|lever\w*|manet\w*)\b/,t=>lever(t)],
 [/\b(?:o-?ring\w*|garnitur\w* (?:o|inelar\w*|toric\w*))\b/,oRing],
 [/\b(?:garnitur\w*|gasket\w*)\b/,gasket],
 [/\b(?:rol[ae]|role|roller\w*|tambur\w*)\b/,roller],
 [/\b(?:articulati\w* sferic\w*|cap\w* de bara|capat\w* de bara|rod end\w*|cap articulat\w*|rotul\w*|heim joint|ball joint)\b/,rodEnd],
 [/\b(?:furca|furci|furcii|clevis)\b|\bfurc\w* (?:de cilindru|cu bolt|articulat\w*|filetat\w*)/,clevis],
 [/\b(?:supap\w*|poppet valve|engine valve)\b/,valve],
 [/\b(?:dop\w* filetat\w*|dop\w* (?:cu filet|de golire|magnetic)|buson\w*|threaded plug|drain plug)\b/,plug],
 [/\b(?:niplu\w*|nipluri|nipple|racord\w* (?:dublu )?filetat\w*)\b/,nipple],
 [/\b(?:racord\w* (?:in )?y|ramificati\w*|y[- ](?:fitting|piece|branch|junction)|cruce\w* (?:de )?(?:teava|tub|racord\w*)|cross fitting|pipe cross)\b/,yFitting],
 [/\b(?:flans\w* oval\w*|oval\w* flans\w*|oval flange)\b/,ovalFlange],
 [/\b(?:sin\w* din|din[- ]?rail|rail din|ts\s?35|sina omega)\b/,dinRail],
 [/\b(?:suport\w* (?:de |pentru )?(?:telefon|tableta|mobil)|phone (?:stand|holder)|tablet stand)\b/,phoneStand],
 [/\b(?:picior\w* (?:reglabil\w*|de nivelare|nivelare|cu filet)|leveling foot|levelling foot|adjustable foot|talp\w* reglabil\w*)\b/,foot],
 [/\b(?:butuc\w* (?:de |pentru )?roat\w*|butuc\w* roti|wheel hub)\b/,wheelHub]
];

// ───────────────────────── router ─────────────────────────

const STANDARD=[
 ...PARTS36,
 [/\b(?:arc(?:uri|ul)?\s*(?:elicoidal\w*|de\s*compresie|de\s*tractiune|spiral\w*)|springs?|resort\w*)\b/,spring],
 [/\b(?:tij\w*\s*filetat\w*|bara\s*filetat\w*|prezon\w*|threaded rod|stud|studs|allthread)\b/,rod],
 PARTS35[6],
 [/\b(?:surub\w*|bolt\w*|screw\w*)\b/,bolt],
 [/\b(?:piulit\w*|nut|nuts)\b/,nut],
 [/\b(?:saib\w*|washer\w*)\b/,washer],
 PARTS35[0],
 PARTS35[3],
 [/\b(?:rulment\w*|bearing\w*)\b/,bearing],
 PARTS35[1],
 [/\b(?:bucs\w*|bushing\w*|manson\w*|sleeve)\b/,bushing],
 PARTS35[2],
 [/\b(?:coltar\w*|suport(?:ul)?\s*(?:in\s*|de\s*tip\s*|tip\s*)?l\b|l[- ]?bracket\w*|bracket\w*\s*l\b|angle bracket)\b/,bracket],
 [/\b(?:profil(?:ul)?\s*(?:in\s*)?(?:l|u|c|t|i|h)\b|cornier\w*|(?:u|c|t|i|h)[- ]?(?:profile|channel|beam)\b|channel|grinda|i[- ]?beam|teava\s+(?:rectangulara|patrata|dreptunghiulara)|rectangular tube|square tube|rhs|shs)\b/,profile],
 PARTS35[4],
 [/\b(?:fulie|fulia|roata de curea|pulley|gt2|roata dintata pentru curea)\b/,pulley],
 [/\b(?:carcas\w*|enclosure|housing|cutie(?:\s+de\s+\w+)?|box with walls)\b/,enclosure],
 [/\b(?:arbore|ax)\s*(?:in\s*)?trepte\b|\bstepped shaft\b|\barbore\b.*\b(?:trepte|pana)\b/,shaft],
 PARTS35[5],
 PARTS35[7],
 PARTS35[8],
 PARTS35[9],
 PARTS35[10],
 PARTS35[11],
 PARTS35[12],
 PARTS35[16],
 PARTS35[13],
 PARTS35[14],
 PARTS35[15],
 PARTS35[17],
 PARTS35[18],
 PARTS35[19],
 PARTS35[20]
];
/** A standard industrial part named in the brief (bolt M8x40, bearing 608, profile U…), or null. */
export function industrialRequest(input){
 const t=normalizeIndustrial(input);
 for(const [re,make] of STANDARD){if(!re.test(t))continue;
  try{const r=make(t);if(r)return r}catch(e){return ask(e.message==='TOO_COMPLEX'?'This part needs more than 40 CAD steps; simplify it.':e.message)}
 }
 return null;
}
export function lastPartRequest(input){const t=normalizeIndustrial(input);for(const [re,make] of PARTS35_LAST){if(!re.test(t))continue;try{const r=make(t);if(r)return r}catch(e){return ask(e.message==='TOO_COMPLEX'?'This part needs more than 40 CAD steps; simplify it.':e.message)}}return null}
export const industrialNames=['flange (round, square, blind, weld-neck, DN15–DN200)','chain sprocket','gear rack','worm','parallel key','pin','circlip','pipe elbow / tee / reducer','coupling (sleeve, flange, jaw)','pillow block / flanged bearing housing','bar handle','hinge','pipe clamp','end cap','handwheel','wheel','disc','cam / eccentric','piston','connecting rod','hex / socket / countersunk bolt M3–M24','nut','washer','ball bearing (608, 6000–6304)','bushing','L bracket','L/U/T/I profile, rectangular tube','V-belt and GT2 pulley','enclosure','stepped shaft with keyway','compression / extension spring'];
/** RC36: ready-made briefs for the “Example parts” picker in the Text tab, grouped for the dropdown. */
export const examplePrompts=[
 ['Gears and transmission',['roată dințată 24 dinți modul 2','roată dințată elicoidală 20 dinți modul 2','pinion conic 20 dinți modul 2','roată melcată 30 dinți modul 2','melc modul 2','roată dințată interioară 60 dinți modul 1','reductor planetar modul 1.5','cremalieră modul 2 lungime 100','roată de lanț 20 dinți','fulie GT2 20 dinți alezaj 5','roată cu clichet 24 dinți']],
 ['Shafts, bearings, couplings',['arbore în trepte 20x30, 30x50, 25x40 cu canal de pană','arbore cotit 4 cilindri','rulment 6204','lagăr 6205','lagăr cu flanșă','lagăr liniar LM8UU','cuplaj elastic 25','cuplaj cu flanșe 30','cuplaj flexibil 5 x 8','guler de arbore 20 cu strângere','pană paralelă 8x7x40']],
 ['Fasteners',['șurub M8 x 40','șurub imbus M6x20','piuliță M10','piuliță fluture M6','piuliță înfundată M8','piuliță T pentru canal 8','șurub cu ochi M10','tijă filetată M8 x 50','distanțier hexagonal M3 x 20','insert filetat M5','știft cilindric 6x30','inel de siguranță 20','dop filetat M16']],
 ['Pipes and seals',['flanșă cu bază circulară și 4 găuri','flanșă DN50','flanșă ovală interax 60','cot de țeavă 90 grade','teu 50','racord în Y','reducție 50 la 25','niplu 1/2','garnitură DN50','o-ring 20x2','colier 40']],
 ['Rotors and fans',['elice cu 3 pale','ventilator 120 mm','rotor de pompă închis','turbină']],
 ['Mechanisms',['camă','piston','bielă','supapă','furcă M10','cap de bară M8','balama','manivelă','levier 100','volant','arc de compresie diametru 20 sârmă 2 pas 5 lungime 40']],
 ['Frames and mounts',['profil aluminiu 2020 lungime 200','profil 4080 lungime 150','colțar 60x60x4 cu nervură și 4 găuri de 5','profil U 50x30x3 lungime 200','suport motor NEMA 17','suport servo','șină DIN 100','radiator cu aripioare 60x60','carcasă 120x80x50 perete 2 rotunjită cu capac și stâlpi']],
 ['Tools and everyday parts',['cheie fixă 13-17','cheie combinată 13','cheie imbus 5','buton stea M8','mâner','cârlig','cuier','suport telefon','picior reglabil M10','butuc roată 5x112']],
 ['Parts described in words',['bloc 80x50x20 cu 4 găuri de 6 la colțuri, un buzunar 40x20 adânc 5 și teșituri de 1 mm','placă 120x80x6 cu grilă 4x3 găuri de 5 pas 20','disc diametru 100 grosime 10 cu 6 găuri de 8 pe un cerc de 80 și alezaj 20','piesă în L 80x60x10 braț 20 cu 2 găuri de 6']]
];
