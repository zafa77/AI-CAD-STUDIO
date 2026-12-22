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
  .replace(/(\d+(?:\.\d+)?)\s*cm\b/g,(m,v)=>String(r3(+v*10))+' mm').replace(/(\d+(?:\.\d+)?)\s*m\b/g,(m,v)=>String(r3(+v*1000))+' mm').replace(/\s+/g,' ').trim();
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
  twist:(h,deg,scale,pts,z=0)=>b.move(add('twist',[h,deg,scale],[],pts),0,0,z),
  revolve:pts=>add('revolve',[],[],pts),
  spring:(D,w,p,h)=>add('spring',[D,w,p,h]),
  thread:(D,p,len,z=0)=>b.move(add('thread',[D,p,len]),0,0,z),
  cut:(a,t)=>add('cut',[],[a,t]),
  union:(a,t)=>add('add',[],[a,t]),
  inter:(a,t)=>add('intersect',[],[a,t]),
  fillet:(id,r)=>add('fillet',[r],[id]),
  chamfer:(id,r)=>add('chamfer',[r],[id]),
  circ:(id,count)=>add('circularPattern',[count,360],[id]),
  helix:(id,count,deg,rise)=>add('helixPattern',[count,deg,rise],[id]),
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
 const m=t.match(/\b(6\d{2,3})(?:\s*-?\s*(zz|2z|2rs|rs|z))?\b/);
 if(!m)return null;
 const B0=BEARINGS[m[1]];if(!B0)return ask('Bearing '+m[1]+' is not in the table. Available: '+Object.keys(BEARINGS).join(', ')+'.');
 // RC38: real anatomy: grooved raceways, a full ring of balls, a cage, and shields only when asked for (2Z / 2RS)
 const [d,D,B]=B0,shield=!!m[2]||/\b(?:capac\w*|etans\w*|protejat\w*|sealed|shielded)\b/.test(t),b=builderFor(t);
 const Dw=r3((D-d)*.3),dm=(d+D)/2,z=clamp(Math.floor(Math.PI*dm/(1.6*Dw)),6,16),c=Math.min(.4,B*.06),ri=r3(dm/2-Dw*.32),ro=r3(dm/2+Dw*.32),h=B/2;
 const groove=b.revolve(circlePts(r3(Dw/2*1.03),24,dm/2,h));
 const outer=named(b,b.cut(b.revolve([[ro,0],[D/2-c,0],[D/2,c],[D/2,B-c],[D/2-c,B],[ro,B]]),groove),'Outer ring with raceway');
 const inner=named(b,b.cut(b.revolve([[d/2,c],[d/2+c,0],[ri,0],[ri,B],[d/2+c,B],[d/2,B-c]]),groove),'Inner ring with raceway');
 const balls=named(b,ringOf(b,b.move(b.add('sphere',[Dw]),dm/2,0,h),z),z+' balls Ø'+fmt(Dw));
 const parts=[outer,inner,balls];
 if(shield){for(const z0 of [.25,B-.65])parts.push(named(b,b.revolve([[ri+.15,z0],[ro-.15,z0],[ro-.15,z0+.4],[ri+.15,z0+.4]]),z0<1?'Shield (front)':'Shield (back)'))}
 else{const w=r3(Dw*.18),hh=r3(Dw*.3);const cage=b.revolve([[dm/2-w,h-hh],[dm/2+w,h-hh],[dm/2+w,h+hh],[dm/2-w,h+hh]]);
  parts.push(named(b,b.cut(cage,ringOf(b,b.move(b.add('sphere',[r3(Dw*1.06)]),dm/2,0,h),z)),'Cage with '+z+' pockets'))}
 return ok(b.done(b.group(parts)),'Ball bearing '+m[1]+(shield?'-2Z':''),['d '+d+' × D '+D+' × B '+B+' mm (catalogue size).',z+' balls Ø'+fmt(Dw)+' in grooved raceways'+(shield?', 2 shields':', open with a cage')+'; ball size and count are approximated.']);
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
// RC42: drawer (sertar). Width = front (X), length/depth = front to back (Y), height (Z). Above 300 mm it is a
// furniture drawer from 18 mm panels with an 8 mm bottom and an overlay front; below, a thin-walled printed drawer.
// „latime 500” and „500 latime” are both used; one sentence keeps one order, so the first dimension word decides
// which side its number is read from („4000 latime 500 lungime” is 4000 wide, 500 long).
const DIM_WORDS='latime|lat|width|wide|lungime|lugime|lung|length|long|adancime|adanc|depth|deep|inaltime|inalt|height|high|tall';
const numberFirst=t=>{const m=t.match(new RegExp('\\b(?:'+DIM_WORDS+')'));return !!m&&new RegExp(NUM+'\\s*(?:mm)?\\s*(?:de\\s*|in\\s*)?$').test(t.slice(0,m.index))};
const dimNear=(t,words)=>{const w='(?:'+words+')',after=()=>get(t,new RegExp('\\b'+w+'\\w*\\s*(?:de\\s*|=\\s*|:\\s*)?'+NUM)),before=()=>get(t,new RegExp(NUM+'\\s*(?:mm)?\\s*(?:de\\s*|in\\s*)?'+w));return numberFirst(t)?before()??after():after()??before()};
const HANDLE_PITCH=[64,96,128,160,192,256,320,448,640];
function drawer(t){
 const x3=dims3(t),x2=x3?null:dims2(t);
 let W=dimNear(t,'latime|lat|width|wide')??x3?.[0]??x2?.[0]??null,L=dimNear(t,'lungime|lugime|lungime|lung|length|long|adancime|adanc|depth|deep')??x3?.[1]??x2?.[1]??null;
 if(W==null&&L==null){W=500;L=450}else if(W==null)W=Math.min(L,600);else if(L==null)L=Math.min(W,500);
 const furniture=Math.max(W,L)>=300;
 const H=dimNear(t,'inaltime|inalt|height|high|tall')??x3?.[2]??(furniture?clamp(Math.round(Math.min(W,L)*.15/10)*10,100,250):clamp(Math.round(Math.min(W,L)*.35),20,120));
 const th=thickIn(t)??(furniture?18:clamp(Math.round(Math.min(W,L)*.04*2)/2,1.5,4)),bot=furniture?Math.min(8,th):th,ft=furniture?18:th+1,ov=furniture?10:Math.max(2,th);
 if([W,L,H].some(v=>!(v>=30&&v<=3000)))return ask('A drawer needs width, length and height between 30 and 3000 mm, e.g. “sertar 500 lățime, 450 lungime, 150 înălțime”.');
 if(th*3>=Math.min(W,L,H))return ask('The drawer walls must be thinner than a third of its smallest size.');
 const b=builder(),rect=(l,w)=>[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]];
 const box=named(b,b.cut(b.extrude(H,rect(W,L)),b.extrude(H,rect(W-2*th,L-2*th),bot)),'Drawer box');
 const front=named(b,b.box(W+2*ov,ft,H+ov,0,-L/2-ft/2,-ov),'Front panel');
 // bar handle centred on the front: largest standard hole distance up to 40 % of the width
 const c=HANDLE_PITCH.filter(p=>p<=W*.4).pop()??r3(Math.max(16,W*.4)),d=furniture?12:clamp(r3(W*.04),3,10),hh=furniture?35:r3(d*2.5);
 const leg=b.cyl(d,hh-d/2),bar=b.move(b.turn(b.cyl(d,c),90,0,1,0),-c/2,0,hh-d/2);
 let handle=b.union(b.group([b.move(leg,c/2,0,0),b.move(leg,-c/2,0,0)]),bar);
 handle=named(b,b.move(b.turn(handle,90,1,0,0),0,-L/2-ft,(H-ov)/2),'Handle '+fmt(c)+' mm');
 const parts=[box,front,handle],notes=['Width '+fmt(W)+' (front), length '+fmt(L)+' (front to back), height '+fmt(H)+' mm.',
  furniture?'Furniture drawer: '+fmt(th)+' mm side panels, '+fmt(bot)+' mm bottom, '+fmt(ft)+' mm overlay front ('+fmt(ov)+' mm all round except the top).':'Printed drawer: '+fmt(th)+' mm walls and bottom, '+fmt(ft)+' mm front.',
  'Inside '+fmt(W-2*th)+' × '+fmt(L-2*th)+' × '+fmt(H-bot)+' mm ≈ '+fmt(Math.round((W-2*th)*(L-2*th)*(H-bot)/1e5)/10)+' l.','Bar handle, hole distance '+fmt(c)+' mm.'];
 if(/\b(?:glisier\w*|sine\b|slides?|runners?)\b/.test(t)){const sw=furniture?12.7:Math.max(2,th),sh=furniture?Math.min(45,H*.6):Math.max(4,H*.3),sl=L-(furniture?10:2*th);
  const rail=b.box(sw,sl,sh,0,0,(H-sh)/2);parts.push(named(b,b.group([b.move(rail,W/2+sw/2,0,0),b.move(rail,-W/2-sw/2,0,0)]),'Drawer slides (pair)'));notes.push('Side slides '+fmt(sw)+' × '+fmt(r3(sh))+' × '+fmt(sl)+' mm each side (simplified blocks, not the ball-bearing mechanism).')}
 if(Math.max(W,L)>1200)notes.push('Very large drawer: a real one needs a centre support or a thicker bottom.');
 return ok(b.done(b.group(parts)),'Drawer',notes);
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
  const nums=ds?ds.match(/\d+(?:\.\d+)?/g).map(Number):[...t.matchAll(new RegExp(NUM+'\\s*mm','g'))].map(m=>+m[1]);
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
 const strands=/\b(?:triplu|triplex|tripla)\b/.test(t)?3:/\b(?:dublu|duplex|dubla)\b/.test(t)?2:1,e=r3(p*1.096);
 const d=p/Math.sin(Math.PI/z),da=p*(.54+1/Math.tan(Math.PI/z)),df=d-d1,W1=r3(b1*.93),W=r3(W1+(strands-1)*e),bore=boreIn(t)??Math.max(8,Math.round(df*.2));
 const hub=!/\bfara butuc|without hub|plat\w*\b/.test(t),hubD=Math.min(df-2*d1,Math.max(bore*1.8,bore+16)),hubL=W*1.6;
 if(bore>=hubD-4&&hub||bore>=df-2*d1)return ask('The bore is too large for this sprocket.');
 const b=builder(),ch=Math.min(W/3,p*.12);
 let body=named(b,b.revolve([[bore/2,0],[da/2-ch,0],[da/2,ch],[da/2,W-ch],[da/2-ch,W],[bore/2,W]]),'Tooth ring blank Ø'+fmt(da));
 const tipW=Math.max(.8,p*.22),wt=Math.max(d1*1.02,2*Math.PI*(da/2+1)/z-tipW);
 const seat=b.cyl(d1*1.01,W+2,d/2,0,-1),flank=b.extrude(W+2,[[d/2,-d1*.49],[da/2+2,-wt/2],[da/2+2,wt/2],[d/2,d1*.49]],-1);
 const gapTool=named(b,b.union(seat,flank),'Tooth gap tool (roller seat Ø'+fmt(d1*1.01)+' + flanks)');
 body=named(b,b.cut(body,ringOf(b,gapTool,z)),z+' tooth gaps');
 if(strands>1)body=named(b,b.cut(body,b.group([...Array(strands-1)].map((_,i)=>b.move(b.revolve([[df/2-1,0],[da/2+1,0],[da/2+1,e-W1],[df/2-1,e-W1]]),0,0,W1+i*e)))),(strands-1)+' groove(s) between strands');
 if(hub)body=named(b,b.cut(b.union(body,b.cyl(hubD,hubL,0,0,W-.01)),b.cyl(bore,W+hubL+2,0,0,-1)),'Hub Ø'+fmt(hubD));
 return ok(b.done(body),(strands===3?'Triplex':strands===2?'Duplex':'Chain')+' sprocket '+code.toUpperCase()+', '+z+' teeth',['Chain pitch '+p+' mm, roller Ø'+d1+'; pitch Ø'+fmt(d)+', tip Ø'+fmt(da)+', root Ø'+fmt(df)+', tooth width '+fmt(W1)+(strands>1?' × '+strands+' strands at '+fmt(e)+' mm':'')+', bore Ø'+fmt(bore)+' mm.',hub?'Hub Ø'+fmt(hubD)+' × '+fmt(hubL)+' mm.':'','Tooth form approximated with circular seats and flanks (ISO 606 sizes).']);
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
/** Tooth gap of a cylindrical gear in the XY plane, centred on +X: root circle out to `ro`. */
function gapPts(d,m,ro,k=6){
 // RC39: involute flanks (20° pressure angle) from the base circle to the tip, radial below the base circle, round root
 const a=20*Math.PI/180,z=d/m,r=d/2,rb=r*Math.cos(a),rf=r-1.25*m,ra=r+m;
 const psi=p=>Math.PI/(2*z)+inv(a)-inv(Math.acos(Math.min(1,rb/Math.max(p,rb)))),gam=p=>Math.max(.12*m/p,Math.PI/z-psi(p));
 const pts=[];let rs=Math.max(rb,rf);if(rb-rf>.05*m)pts.push([rf,gam(rb)]);else rs=rf;
 for(let i=0;i<=k;i++){const p=rs+(ra-rs)*i/k;pts.push([p,gam(p)])}
 pts.push([ro,gam(ra)]);
 const [p0,g0]=pts[0];
 return [...pts.map(([p,g])=>[p*Math.cos(g),-p*Math.sin(g)]),...pts.slice().reverse().map(([p,g])=>[p*Math.cos(g),p*Math.sin(g)]),[p0*Math.cos(g0/3),p0*Math.sin(g0/3)],[p0*Math.cos(g0/3),-p0*Math.sin(g0/3)]];
}
const inv=x=>Math.tan(x)-x;
/** RC39: tooth space of an internal gear (shaped like the tooth of the mating external gear), from r0 inside the tip to the root r1. */
function internalSpacePts(d,m,r0,r1){
 const a=20*Math.PI/180,z=d/m,r=d/2,rb=r*Math.cos(a),psi=p=>Math.max(.12*m/p,Math.PI/(2*z)+inv(a)-inv(Math.acos(Math.min(1,rb/Math.max(p,rb)))));
 const ri=r-m,re=r+m,pts=[[r0,psi(ri)]];
 for(let i=0;i<=6;i++){const p=ri+(re-ri)*i/6;pts.push([p,psi(p)])}
 pts.push([r1,psi(re)]);
 return [...pts.map(([p,g])=>[p*Math.cos(g),-p*Math.sin(g)]),...pts.slice().reverse().map(([p,g])=>[p*Math.cos(g),p*Math.sin(g)])];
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
 const cb=Math.cos(beta*Math.PI/180),mt=m/cb,d=r3(m*z/cb),W=widthIn(t)??thickIn(t)??r3(Math.max(8,m*8)),bore=boreIn(t)??r3(Math.max(6,Math.round(d*.25)));
 if(bore>=d-2.5*m-6)return ask('The bore is too large for this gear.');
 const b=builderFor(t),ra=d/2+m,c=Math.min(m*.5,W/8),twist=r3((W+2)*Math.tan(beta*Math.PI/180)/(d/2)*180/Math.PI);
 let body=named(b,b.revolve([[0,0],[ra-c,0],[ra,c],[ra,W-c],[ra-c,W],[0,W]]),'Gear blank Ø'+fmt(2*ra));
 // RC38: each tooth gap follows a true helix (the transverse gap profile turns as it rises)
 const gap=named(b,b.twist(W+2,twist,1,gapPts(d,mt,ra+1,4),-1),'Helical tooth gap, '+fmt(beta)+'° helix');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' helical tooth gaps');
 body=boreKey(b,body,bore,W);
 return ok(b.done(body),'Helical gear, '+z+' teeth, module '+fmt(m),['Normal module '+fmt(m)+', helix angle '+fmt(beta)+'°, pitch Ø'+fmt(d)+', tip Ø'+fmt(2*ra)+', face width '+fmt(W)+', bore Ø'+fmt(bore)+' mm.','Involute teeth (20° normal pressure angle) along a true helix.']);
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
 // RC39: the involute gap of the back-cone (Tredgold) gear, scaled down towards the cone apex
 const R1=Re+2*m,R0=Math.max(Re*.15,Re-F-2),sc=R1/Re,dv=d/cd*sc,ms=m*sc;
 const prof=gapPts(dv,ms,dv/2+ms+1).map(([x,y])=>[x-dv/2,y]);
 const gap=named(b,b.move(b.turn(b.twist(R1-R0,0,r3(R0/R1),prof),-delta,0,1,0),r3(R1*sd),0,r3(Za-R1*cd)),'Involute tooth gap tapering to the apex');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' tapered tooth gaps');
 const H=tipF[1]+hubL;body=named(b,b.cut(body,b.cyl(bore,H-zb+2,0,0,zb-1)),'Bore Ø'+fmt(bore));
 return ok(b.done(body),'Bevel gear, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d)+' at the back, pitch cone '+fmt(delta)+'°'+(ratio!==1?' (ratio '+fmt(ratio)+')':' (1:1 pair)')+', face width '+fmt(F)+', bore Ø'+fmt(bore)+(hubL?', hub Ø'+fmt(hubD)+' × '+fmt(hubL):'')+' mm.','Straight involute teeth (back-cone approximation) tapering to the cone apex. The mating gear is a separate request.']);
}

function wormWheel(t){
 const z=teethIn(t)??30,m=moduleIn(t)??2,q=10;
 if(!Number.isInteger(z)||z<17||z>80||m<.5||m>8)return ask('A worm wheel here has 17–80 teeth and module 0.5–8 (worm diameter factor q = 10).');
 const d2=m*z,d1=q*m,a=(d1+d2)/2,rt=d1/2-m,B=widthIn(t)??r3(rt*1.7),Ro=r3(d2/2+m+rt*.45),bore=boreIn(t)??r3(Math.max(8,Math.round(d2*.22))),g=Math.atan(1/q)*180/Math.PI;
 if(bore>=d2-2.5*m-8)return ask('The bore is too large for this worm wheel.');
 const b=builderFor(t),hubD=r3(Math.min(d2-2.5*m-4,Math.max(bore*1.7,bore+14))),hubL=r3(B*.4);
 let body=named(b,b.revolve([[0,-hubL],[hubD/2,-hubL],[hubD/2,0],[Ro,0],[Ro,B],[hubD/2,B],[hubD/2,B+hubL],[0,B+hubL]]),'Wheel blank with hub');
 body=named(b,b.cut(body,b.revolve(circlePts(rt,32,a,B/2))),'Concave throat (worm envelope)');
 // involute gap inclined at the lead angle (a straight cut: the helical sweep of 30+ gaps takes over a minute to build)
 const L=B+4,gap=named(b,b.move(b.turn(b.extrude(L,gapPts(d2,m,Ro+1),-L/2),g,1,0,0),0,0,B/2),'Involute tooth gap, lead angle '+fmt(g)+'°');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' teeth');
 body=boreKey(b,b.move(body,0,0,hubL),bore,B+2*hubL);
 return ok(b.done(body),'Worm wheel, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d2)+', throat for a q = 10 worm (Ø'+fmt(d1)+'), centre distance '+fmt(a)+', face width '+fmt(B)+', hub Ø'+fmt(hubD)+', bore Ø'+fmt(bore)+' mm; ratio '+z+':1 with a single-start worm.','Involute teeth inclined at the worm lead angle, across a concave throat (approximation of the hobbed form). Ask “melc modul '+fmt(m)+'” for the worm.']);
}

function internalGear(t){
 const z=teethIn(t)??60,m=moduleIn(t)??1;
 if(!Number.isInteger(z)||z<20||z>100||m<.3||m>6)return ask('An internal gear here has 20–100 teeth and module 0.3–6.');
 const d=m*z,D=outerIn(t)??r3(d+2*(1.25*m+Math.max(6,d*.08))),W=widthIn(t)??thickIn(t)??r3(Math.max(6,m*8));
 if(D<=d+2.5*m+4)return ask('The outer diameter must leave a rim around the teeth.');
 const b=builderFor(t),r0=d/2-m-1,r1=d/2+1.25*m;
 let body=named(b,b.revolve([[d/2-m,0],[D/2,0],[D/2,W],[d/2-m,W]]),'Ring blank');
 const gap=named(b,b.extrude(W+2,internalSpacePts(d,m,r0,r1),-1),'Involute tooth space tool');
 body=named(b,b.cut(body,ringOf(b,gap,z)),z+' internal teeth');
 const rim=(D/2-r1);if(rim>=10){const hd=rim>=16?6.6:4.5;body=named(b,b.cut(body,ringOf(b,b.cyl(hd,W+2,(D/2+r1)/2,0,-1),6)),'6 mounting holes Ø'+hd)}
 return ok(b.done(body),'Internal gear, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d)+', tip (inner) Ø'+fmt(d-2*m)+', outer Ø'+fmt(D)+', width '+fmt(W)+' mm.','Involute tooth spaces, 20° pressure angle.']);
}

function planetary(t){
 const m=moduleIn(t)??1.5,zs=get(t,new RegExp('(?:soare|sun)\\D{0,6}'+NUM))??12,zp=get(t,new RegExp('(?:satelit\\w*|planet\\w*)\\D{0,6}'+NUM))??12,n=3,zr=zs+2*zp;
 if(m<.5||m>5||zs<10||zp<10||zs>30||zp>30||(zr+zs)%n)return ask('A planetary set here has sun and planets with 10–30 teeth each and (ring + sun) teeth divisible by 3.');
 const W=widthIn(t)??r3(m*8),b=builderFor(t),a=m*(zs+zp)/2;
 const gear=(zz,bore,label)=>{const d=m*zz,ra=d/2+m;let g=b.revolve([[bore/2,0],[ra,0],[ra,W],[bore/2,W]]);const gap=b.extrude(W+2,gapPts(d,m,ra+1),-1);return named(b,b.cut(g,ringOf(b,gap,zz)),label)};
 const sun=gear(zs,r3(Math.max(5,m*zs*.3)),'Sun, '+zs+' teeth');
 const planet=gear(zp,r3(Math.max(4,m*zp*.3)),'Planet, '+zp+' teeth');
 // RC39: each planet is turned so its teeth sit in the sun's and the ring's tooth spaces (meshing assembly)
 const ps=360/zs,planets=[0,120,240].map((phi,k)=>{const u=((phi%ps)+ps)%ps,psi=180-180/zp+phi+u*zs/zp;return named(b,b.move(b.turn(planet,r3(((psi%360)+360)%360),0,0,1),r3(a*Math.cos(phi*Math.PI/180)),r3(a*Math.sin(phi*Math.PI/180)),0),'Planet '+(k+1)+', '+zp+' teeth')});
 const dr=m*zr,D=r3(dr+2*(1.25*m+Math.max(6,dr*.08))),r0=dr/2-m-1,r1=dr/2+1.25*m;
 let ring=b.revolve([[dr/2-m,0],[D/2,0],[D/2,W],[dr/2-m,W]]);
 ring=b.cut(ring,ringOf(b,b.extrude(W+2,internalSpacePts(dr,m,r0,r1),-1),zr));
 if(zp%2)ring=b.turn(ring,r3(180/zr),0,0,1);
 ring=named(b,ring,'Ring, '+zr+' internal teeth');
 return ok(b.done(b.group([sun,...planets,ring])),'Planetary gear set '+zs+'/'+zp+'/'+zr,['Module '+fmt(m)+': sun '+zs+' teeth (Ø'+fmt(m*zs)+'), 3 planets '+zp+' teeth on Ø'+fmt(2*a)+', ring '+zr+' teeth (Ø'+fmt(dr)+', outer Ø'+fmt(D)+'), width '+fmt(W)+' mm. Ratio with fixed ring '+fmt(1+zr/zs)+':1.','Separate bodies with involute teeth, placed in mesh (planets turned to fit the sun and the ring); the carrier is not modelled.']);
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

/** RC38: cambered aerofoil section, chord c, thickness t, leading edge at -x. */
function aerofoil(c,t){return [[-c/2,0],[-c*.42,t*.38],[-c*.25,t*.5],[0,t*.46],[c*.25,t*.32],[c/2,0],[c*.25,-t*.06],[0,-t*.12],[-c*.25,-t*.14],[-c*.42,-t*.1]]}
/** RC38: a blade from radius r0 to R: pitch angle ang0 at the root, ang1 at the tip, tip chord scaled by taper. */
function twistedBlade(b,r0,R,chord,thick,ang0,ang1,taper){
 const sec=rotPts(aerofoil(chord,thick),90-ang0);
 return b.move(alongX(b,b.twist(r3(R-r0),r3(ang0-ang1),taper,sec)),r0,0,0);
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
 const blade=named(b,b.move(twistedBlade(b,hubD*.35,R,r3(D*.15),r3(Math.max(tb*2.2,D*.02)),ang+12,ang-8,.5),0,0,hubL/2),'Aerofoil blade, twisted '+fmt(ang+12)+'° → '+fmt(ang-8)+'°');
 const hub=named(b,b.revolve([[0,0],[hubD/2,0],[hubD/2,hubL],[Math.max(1,hubD*.18),hubL+hubD*.4],[0,hubL+hubD*.4]]),'Hub with spinner');
 let body=named(b,b.union(hub,ringOf(b,blade,n)),n+' blades');
 body=named(b,b.cut(body,b.cyl(bore,hubL+hubD,0,0,-1)),'Bore Ø'+fmt(bore));
 return ok(b.done(body),n+'-blade propeller Ø'+fmt(D),['Hub Ø'+fmt(hubD)+' × '+fmt(hubL)+' with spinner, bore Ø'+fmt(bore)+', blades with a cambered aerofoil section, twisted from '+fmt(ang+12)+'° at the root to '+fmt(ang-8)+'° at the tip and tapered to half chord (shape for display, not an aerodynamic design).']);
}

function fan(t){
 const S=sizeAfter(t,'ventilator\\w*|cooler\\w*|fan')??diameterIn(t)??120,H=thickIn(t)??heightIn(t)??(S>=80?25:S>=50?15:10),nb=clamp(bladesIn(t,7),3,12);
 if(S<25||S>250||H<6||H>60)return ask('A fan here is 25–250 mm square and 6–60 mm deep.');
 const sp={40:32,50:40,60:50,70:60,80:71.5,92:82.5,120:105,140:124.5}[S]??r3(S*.875),hd=S>=80?4.3:3.4,hubD=r3(S*.36),st=r3(Math.max(2,S*.03)),b=builderFor(t);
 let frame=named(b,b.cut(b.box(S,S,H),b.cyl(S*.94,H+2,0,0,-1)),'Frame '+S+' × '+S+' × '+H);
 const strut=b.turn(b.box(S*.6,st,st*1.4,S*.3,0,0),45,0,0,1);
 frame=named(b,b.union(frame,b.union(b.cyl(hubD,H*.35),ringOf(b,strut,4))),'Motor seat on 4 struts');
 frame=named(b,b.cutAt(frame,b.cyl(hd,H+2,0,0,-1),[[sp/2,sp/2,0],[-sp/2,sp/2,0],[sp/2,-sp/2,0],[-sp/2,-sp/2,0]]),'Frame with 4 screw holes Ø'+hd+' on '+sp);
 const chord=Math.min(S*.22,H*1.1),blade=b.move(twistedBlade(b,hubD*.4,S*.452,r3(chord*.8),r3(Math.max(1.2,S*.012)),42,26,1.25),0,0,H*.62);
 const rotor=named(b,b.union(b.cyl(hubD*.95,H*.62,0,0,H*.37),ringOf(b,blade,nb)),'Rotor with '+nb+' blades');
 return ok(b.done(b.group([frame,rotor])),'Axial fan '+S+' mm',['Frame '+S+' × '+S+' × '+H+' mm, opening Ø'+fmt(S*.94)+', 4 holes Ø'+hd+' at '+sp+' mm spacing; rotor Ø'+fmt(S*.91)+' with '+nb+' twisted aerofoil blades, 42° → 26°, wider at the tip (separate body).']);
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
 const blade=b.move(twistedBlade(b,hubD/2-1,R-s+.5,r3(chord*.9),r3(Math.max(1.2,D*.02)),36,24,.85),0,0,L/2);
 let body=named(b,b.union(b.cyl(hubD,L),ringOf(b,named(b,blade,'Twisted aerofoil blade'),n)),n+' blades on hub Ø'+fmt(hubD));
 body=named(b,b.union(body,b.revolve([[R-s,0],[R,0],[R,L],[R-s,L]])),'Outer shroud ring');
 body=boreKey(b,body,bore,L,bore>=10);
 return ok(b.done(body),'Axial turbine rotor Ø'+fmt(D),['Hub Ø'+fmt(hubD)+' × '+fmt(L)+', '+n+' twisted aerofoil blades (36° → 24°), shroud ring '+fmt(s)+' mm, bore Ø'+fmt(bore)+' mm.','Blade shape is for display, not an aerodynamic design.']);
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
 const xy=dims2(t),D=diameterIn(t)??(xy?xy[0]:null)??sizeAfter(t,'rol[ae]\\w*|role|roller\\w*|tambur\\w*')??40,L=lengthIn(t)??(xy?xy[1]:null)??r3(D*1.5),b=builderFor(t);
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

// ───────────────────────── RC37: more engineering parts ─────────────────────────
// Axes: Z up. alongX / alongY lay a Z-axis body (cylinder, extrusion) along +X / +Y.
const alongX=(b,id)=>b.turn(id,90,0,1,0);
const alongY=(b,id)=>b.turn(id,-90,1,0,0);
/** Closed ring band between radii r1 < r2 from angle a0 to a1 (degrees) in XY. */
const bandPts=(r1,r2,a0,a1,n=16)=>[...circlePts(r2,n,0,0,a0,a1),...circlePts(r1,n,0,0,a1,a0)];
const firstNum=t=>get(t,/(?<![\w.])(\d+(?:\.\d+)?)(?![\d.])/);
const hexNut=(b,M,h)=>{const R=M.s/Math.sqrt(3),c=Math.min(h*.2,(R*1.02-M.s*.475)*Math.tan(Math.PI/6));return b.inter(b.extrude(h,hexagon(M.s)),b.revolve([[0,0],[M.s*.475,0],[R*1.02,c],[R*1.02,h-c],[M.s*.475,h],[0,h]]))};
const ringBody=(b,d,D,h,z=0)=>b.move(b.revolve([[d/2,0],[D/2,0],[D/2,h],[d/2,h]]),0,0,z);

// springs
function leafSpring(t){
 const d3=dims3(t),L=d3?d3[0]:lengthIn(t)??600,W=d3?d3[1]:widthIn(t)??50,T=d3?d3[2]:thickIn(t)??6,n=clamp(get(t,/(\d+)\s*(?:foi|lamele|lame|leaves|leafs|foile)\b/)??4,1,8);
 if(L<100||L>2000||W<10||W>200||T<2||T>30)return ask('A leaf spring here is 100–2000 mm long, 10–200 mm wide, with leaves 2–30 mm thick.');
 const camber=r3(clamp(numAfter(t,'sageata|camber|arcuire')??L*.08,L*.01,L*.25)),R=(L*L/4+camber*camber)/(2*camber),cy=camber-R,b=builderFor(t),leaves=[];
 for(let i=0;i<n;i++){const ri=R-i*T,half=L/2*(1-i*.8/n),th=Math.asin(Math.min(.999,half/ri))*180/Math.PI;
  const pts=[...circlePts(ri+T,14,0,cy,90+th,90-th),...circlePts(ri,14,0,cy,90-th,90+th)];
  leaves.push(b.extrude(W,pts,-W/2))}
 const th0=Math.asin(Math.min(.999,L/2/R)),xe=r3((R+T)*Math.sin(th0)),ze=r3(cy+(R+T)*Math.cos(th0)),Di=r3(Math.max(10,W*.4)),Do=r3(Di+2*T);
 let main=b.union(leaves[0],b.group([b.cyl(Do,W,xe,ze+Di/2,-W/2),b.cyl(Do,W,-xe,ze+Di/2,-W/2)]));
 main=named(b,b.cut(main,b.group([b.cyl(Di,W+2,xe,ze+Di/2,-W/2-1),b.cyl(Di,W+2,-xe,ze+Di/2,-W/2-1)])),'Main leaf with 2 eyes Ø'+fmt(Di));
 const bolt=b.move(alongY(b,b.cyl(r3(Math.max(6,W*.2)),r3((n+1.6)*T))),0,r3(camber-(n-.2)*T),0);
 const body=b.turn(b.group([main,...leaves.slice(1),named(b,bolt,'Centre bolt')]),90,1,0,0);
 return ok(b.done(named(b,body,'Leaf pack')),'Leaf spring '+fmt(L)+' × '+fmt(W)+' × '+fmt(T)+', '+n+' leaves',['Main leaf '+fmt(L)+' mm between eye centres, camber '+fmt(camber)+' mm, '+n+' leaves '+fmt(T)+' mm thick, eyes Ø'+fmt(Di)+' mm, centre bolt.','Leaves are separate bodies (no clips); length along X, width along Y.']);
}
function belleville(t){
 const D=outerIn(t)??diameterIn(t)??sizeAfter(t,'arc\\w* (?:disc|taler|belleville)|disc spring|belleville\\w*|saib\\w* (?:belleville|conica)')??20,k=clamp(get(t,/(\d+)\s*(?:discuri|buc|bucati|pcs|discs?)\b/)??1,1,8);
 if(D<8||D>250)return ask('Disc springs here are Ø8–250 mm.');
 const d=r3(D*.51),s=r3(Math.max(.3,D/18)),h0=r3(s*.4),l0=r3(h0+s),b=builderFor(t),discs=[];
 for(let i=0;i<k;i++){const up=i%2===0,z=i*l0;discs.push(b.revolve(up?[[d/2,z+h0],[D/2,z],[D/2,z+s],[d/2,z+h0+s]]:[[d/2,z],[D/2,z+h0],[D/2,z+h0+s],[d/2,z+s]]))}
 return ok(b.done(named(b,discs.length>1?b.group(discs):discs[0],k>1?k+' discs in series':'Disc spring')),'Disc spring (Belleville) Ø'+fmt(D),['Ø'+fmt(D)+' / Ø'+fmt(d)+' × '+fmt(s)+' mm, free height '+fmt(l0)+' mm (DIN 2093 series A proportions)'+(k>1?', '+k+' discs stacked in series':'')+'.']);
}
function torsionSpring(t){
 const D=diameterIn(t)??outerIn(t)??sizeAfter(t,'arc\\w* (?:de )?torsiune|torsion spring')??15,w=get(t,new RegExp('(?:sarma|wire|fir)\\s*(?:de\\s*|diam\\w*\\s*)?'+NUM))??r3(Math.max(.5,D*.1)),n=clamp(get(t,/(\d+)\s*(?:spire|turns|coils)\b/)??5,1,40),Lg=lengthIn(t)??r3(D*1.6);
 if(w>=D/3||D>200)return ask('A torsion spring needs a wire thinner than a third of its diameter.');
 const p=r3(w*1.08),H=r3(n*p),Rm=(D-w)/2,b=builderFor(t);
 const coil=b.spring(D-w,w,p,H),leg1=b.move(b.turn(b.cyl(w,Lg),90,1,0,0),Rm,0,0),leg2=b.move(alongY(b,b.cyl(w,Lg)),Rm,0,H);
 return ok(b.done(named(b,b.move(b.group([coil,leg1,leg2]),0,0,w/2),'Coil and 2 legs')),'Torsion spring Ø'+fmt(D),['Outer Ø'+fmt(D)+', wire Ø'+fmt(w)+', '+n+' close-wound coils, 2 straight tangential legs '+fmt(Lg)+' mm (legs parallel, 0° free angle).']);
}

// bearings
const THRUST={'51100':[10,24,9],'51101':[12,26,9],'51102':[15,28,9],'51103':[17,30,9],'51104':[20,35,10],'51105':[25,42,11],'51106':[30,47,11],'51107':[35,52,12],'51108':[40,60,13],'51109':[45,65,14],'51110':[50,70,14],'51200':[10,26,11],'51201':[12,28,11],'51202':[15,32,12],'51203':[17,35,12],'51204':[20,40,14],'51205':[25,47,15],'51206':[30,52,16]};
function thrustBearing(t){
 const code=(t.match(/\b(51[12]\d\d)\b/)||[])[1]??'51105',row=THRUST[code];if(!row)return ask('Thrust bearings here: '+Object.keys(THRUST).join(', ')+'.');
 const [d,D,H]=row,tw=r3(H*.27),dB=r3(H*.56),Rp=(d+D)/4,zc=H/2,n=clamp(Math.floor(2*Math.PI*Rp/(dB*1.3)),6,24),b=builderFor(t);
 const groove=b.revolve(circlePts(dB/2*1.04,20,Rp,zc));
 const w1=named(b,b.cut(b.revolve([[d/2,0],[D/2-.6,0],[D/2-.6,tw],[d/2,tw]]),groove),'Shaft washer');
 const w2=named(b,b.cut(b.revolve([[d/2+1,H-tw],[D/2,H-tw],[D/2,H],[d/2+1,H]]),groove),'Housing washer');
 const balls=named(b,ringOf(b,b.move(b.add('sphere',[dB]),Rp,0,zc),n),n+' balls Ø'+fmt(dB));
 return ok(b.done(b.group([w1,w2,balls])),'Thrust ball bearing '+code,['d '+d+' × D '+D+' × H '+H+' mm (catalogue size), '+n+' balls Ø'+fmt(dB)+' in grooved washers; the cage is not modelled.']);
}
const TAPERED={'30203':[17,40,13.25,12,11],'30204':[20,47,15.25,14,12],'30205':[25,52,16.25,15,13],'30206':[30,62,17.25,16,14],'30207':[35,72,18.25,17,15],'30208':[40,80,19.75,18,16],'30209':[45,85,20.75,19,16],'30210':[50,90,21.75,20,17]};
function taperedBearing(t){
 const code=(t.match(/\b(30[23]\d\d)\b/)||[])[1]??'30205',row=TAPERED[code];if(!row)return ask('Tapered roller bearings here: '+Object.keys(TAPERED).join(', ')+'.');
 const [d,D,T,B,C]=row,Rm=(d+D)/4,dr=r3((D-d)/2*.38),zc=T/2,ta=Math.tan(12*Math.PI/180),rin=z=>Rm-dr/2+(zc-z)*ta,rout=z=>Rm+dr/2+(zc-z)*ta,Lr=r3(B*.72),b=builderFor(t);
 const rib=rin(0)+dr*.35,cone=named(b,b.revolve([[d/2,0],[rib,0],[rib,B*.14],[rin(B*.14),B*.14],[rin(B),B],[d/2,B]]),'Cone (inner ring)');
 const cup=named(b,b.revolve([[rout(T-C),T-C],[D/2,T-C],[D/2,T],[rout(T),T]]),'Cup (outer ring)');
 const n=clamp(Math.floor(2*Math.PI*Rm/(dr*1.32)),8,30);
 const roller=b.move(b.turn(b.frustum(r3(dr*.96),r3(dr*.8),Lr,0,0,-Lr/2),-12,0,1,0),Rm,0,zc);
 return ok(b.done(b.group([cone,cup,named(b,ringOf(b,roller,n),n+' tapered rollers')])),'Tapered roller bearing '+code,['d '+d+' × D '+D+' × T '+T+' mm (catalogue size), cone width '+B+', cup width '+C+', '+n+' rollers at 12°; the cage is not modelled.']);
}
function needleBearing(t){
 const x=dims3(t),d=x?x[0]:boreIn(t)??8,D=x?x[1]:outerIn(t)??d+4,B=x?x[2]:widthIn(t)??lengthIn(t)??10;
 if(D-d<2||D-d>20||B<4||B>60||d<3)return ask('Drawn-cup needle bearings here: d × D × B, e.g. “rulment cu ace 8x12x10”.');
 const w=(D-d)/2,s=r3(Math.max(.3,w*.28)),dn=r3(w-s-.06),lip=d/2+dn*.4,Rn=d/2+dn/2,n=clamp(Math.floor(2*Math.PI*Rn/(dn*1.08)),6,40),b=builderFor(t);
 const cup=named(b,b.revolve([[lip,0],[D/2,0],[D/2,B],[lip,B],[lip,B-s],[D/2-s,B-s],[D/2-s,s],[lip,s]]),'Drawn cup');
 const needle=b.cyl(dn,r3(B-2*s-.4),Rn,0,s+.2);
 return ok(b.done(b.group([cup,named(b,ringOf(b,needle,n),n+' needles Ø'+fmt(dn))])),'Needle roller bearing '+fmt(d)+' × '+fmt(D)+' × '+fmt(B),['Drawn cup with 2 lips, '+n+' needles Ø'+fmt(dn)+' running on a Ø'+fmt(d)+' shaft.']);
}
function flangedBushing(t){
 const x=dims3(t),d=x?x[0]:boreIn(t)??12,D=x?x[1]:outerIn(t)??d+4,L=x?x[2]:lengthIn(t)??d*1.25,Df=get(t,new RegExp('(?:flans\\w*|guler\\w*|collar|flange)\\s*(?:de\\s*|diam\\w*\\s*)?'+NUM+'(?![\\d.x])'))??r3(D+6),f=thickIn(t)??r3(Math.max(1,(D-d)/2));
 if(D<=d||Df<=D||L<=f||D>300)return ask('A flanged bushing needs d < D < flange Ø and a length longer than the flange.');
 const c=Math.min(.5,(D-d)/4),b=builderFor(t);
 const body=b.revolve([[d/2+c,0],[D/2-c,0],[D/2,c],[D/2,L-f],[Df/2-c,L-f],[Df/2,L-f+c],[Df/2,L],[d/2+c,L],[d/2,L-c],[d/2,c]]);
 return ok(b.done(named(b,body,'Flanged bushing')),'Flanged bushing '+fmt(d)+' × '+fmt(D)+' × '+fmt(L),['Bore Ø'+fmt(d)+', outer Ø'+fmt(D)+', length '+fmt(L)+', flange Ø'+fmt(Df)+' × '+fmt(f)+' mm (ISO 4379 F style), chamfered.']);
}
function plainBearing(t){
 const x=dims3(t),d=x?x[0]:boreIn(t)??20,D=x?x[1]:outerIn(t)??r3(d*1.25),L=x?x[2]:lengthIn(t)??d;
 if(D<=d+1||L<4||D>400)return ask('A plain bearing bush needs d × D × L with D > d, e.g. “lagăr de alunecare 20x25x20”.');
 const g=r3(Math.max(.4,(D-d)/8)),gw=r3(Math.max(1.5,L*.12)),b=builderFor(t);
 let body=b.revolve([[d/2,0],[D/2,0],[D/2,L],[d/2,L],[d/2,L/2+gw/2],[d/2+g,L/2+gw/2],[d/2+g,L/2-gw/2],[d/2,L/2-gw/2]]);
 body=named(b,b.cut(body,b.move(alongX(b,b.cyl(r3(Math.max(2,gw*.8)),D/2+1)),0,0,L/2)),'Bush with oil groove and oil hole');
 return ok(b.done(body),'Plain bearing bush '+fmt(d)+' × '+fmt(D)+' × '+fmt(L),['Bore Ø'+fmt(d)+', outer Ø'+fmt(D)+', length '+fmt(L)+' mm, internal oil groove '+fmt(gw)+' × '+fmt(g)+' and a radial oil hole.']);
}

// couplings and joints
function cardan(t){
 const d=boreIn(t)??sizeAfter(t,'cuplaj\\w* cardanic\\w*|articulati\\w* cardanic\\w*|cardan\\w*|universal joint|u-?joint|cruce cardanic\\w*')??diameterIn(t)??20;
 if(d<4||d>80)return ask('Universal joints here are for Ø4–Ø80 shafts.');
 const D=r3(d*2+8),Lh=r3(d*1.5+6),e=r3(D*.22),He=r3(D*.9),pc=r3(He*.6),dp=r3(D*.25),b=builderFor(t);
 let yoke=b.cyl(D,Lh,0,0,-pc-Lh);
 const ear=b.box(e,D*.5,He,D/2-e/2,0,-pc);
 yoke=b.union(b.union(yoke,ear),b.turn(ear,180,0,0,1));
 yoke=b.cut(yoke,b.cyl(d,Lh*.85+1,0,0,-pc-Lh-1));
 yoke=named(b,b.cut(yoke,b.move(alongX(b,b.cyl(dp,D+2)),-D/2-1,0,0)),'Yoke with bore Ø'+fmt(d)+' and pin holes');
 const yoke2=named(b,b.turn(b.turn(yoke,180,1,0,0),90,0,0,1),'Second yoke');
 const armX=b.move(alongX(b,b.cyl(dp*.98,D)),-D/2,0,0);
 const cross=named(b,b.union(b.union(armX,b.turn(armX,90,0,0,1)),b.box(dp*1.5,dp*1.5,dp*1.5,0,0,-dp*.75)),'Cross (spider)');
 return ok(b.done(b.group([yoke,yoke2,cross])),'Universal joint (cardan) for Ø'+fmt(d),['Two yokes Ø'+fmt(D)+' with hubs '+fmt(Lh)+' mm long and bores Ø'+fmt(d)+', cross with 4 trunnions Ø'+fmt(dp)+' mm; shaft axis along Z.','Needle bearings and circlips are not modelled.']);
}
function oldham(t){
 const d=boreIn(t)??sizeAfter(t,'cuplaj\\w* oldham|oldham\\w*')??diameterIn(t)??20;
 if(d<3||d>80)return ask('Oldham couplings here are for Ø3–Ø80 shafts.');
 const D=r3(d*2+10),Lh=r3(d*1.2+6),ws=r3(D*.3),hs=r3(Math.max(3,D*.12)),g=.5,b=builderFor(t);
 let hub=b.cut(b.cyl(D,Lh),b.cyl(d,Lh+2,0,0,-1));
 hub=named(b,b.cut(hub,b.box(D+2,ws,hs+1,0,0,Lh-hs)),'Hub with slot '+fmt(ws));
 const z0=Lh+g,Tcore=r3(Math.max(4,D*.15)),th=r3(hs-.3+g+.01);
 const disc=named(b,b.union(b.union(b.cyl(D,Tcore,0,0,z0),b.box(D-1,ws-.4,th,0,0,Lh-hs+.3)),b.box(ws-.4,D-1,th,0,0,z0+Tcore-.01)),'Centre disc with 2 tongues at 90°');
 const hub2=named(b,b.move(b.turn(b.turn(hub,180,1,0,0),90,0,0,1),0,0,z0+Tcore+g+Lh),'Second hub');
 return ok(b.done(b.group([hub,disc,hub2])),'Oldham coupling for Ø'+fmt(d),['Hubs Ø'+fmt(D)+' × '+fmt(Lh)+' with slots '+fmt(ws)+' × '+fmt(hs)+', centre disc '+fmt(Tcore)+' mm with two tongues at 90°, 0.5 mm gaps; bores Ø'+fmt(d)+'.']);
}
function pinCoupling(t){
 const d=boreIn(t)??firstNum(t)??30;
 if(d<10||d>120)return ask('Pin-and-bush couplings here are for Ø10–Ø120 shafts.');
 const D=r3(d*3+30),T=r3(Math.max(12,d*.5)),hubD=r3(d*1.8),hubL=r3(d*1.1),n=d<=40?6:8,pd=r3(Math.max(8,d*.32)),bd=r3(pd*1.6),K=r3((D+hubD)/2),g=3,b=builderFor(t);
 const halfProfile=[[d/2,0],[D/2-1,0],[D/2,1],[D/2,T],[hubD/2,T],[hubD/2,T+hubL-1],[hubD/2-1,T+hubL],[d/2,T+hubL]];
 const A=named(b,b.cut(b.revolve(halfProfile),ringOf(b,b.cyl(bd+1,T+2,K/2,0,-1),n)),'Half A with '+n+' bush holes');
 const bushes=named(b,ringOf(b,b.move(b.revolve([[pd/2,0],[bd/2,0],[bd/2,T],[pd/2,T]]),K/2,0,0),n),n+' rubber bushes');
 const Bh=b.move(b.turn(b.revolve(halfProfile),180,1,0,0),0,0,-g);
 const pins=b.cyl(pd,T*1.5+g,K/2,0,-g-T*.5);
 const Bp=named(b,b.union(Bh,ringOf(b,pins,n)),'Half B with '+n+' pins Ø'+fmt(pd));
 return ok(b.done(b.group([A,bushes,Bp])),'Pin-and-bush flexible coupling for Ø'+fmt(d),['Flanges Ø'+fmt(D)+' × '+fmt(T)+', hubs Ø'+fmt(hubD)+' × '+fmt(hubL)+', '+n+' pins Ø'+fmt(pd)+' in rubber bushes Ø'+fmt(bd)+' on Ø'+fmt(K)+', '+g+' mm gap between halves.']);
}

// brakes and clutches
function brakeDisc(t){
 const D=diameterIn(t)??sizeAfter(t,'disc\\w* de frana|brake disc|rotor de frana')??280,T=thickIn(t)??r3(Math.max(6,D*.08));
 if(D<80||D>500)return ask('Brake discs here are Ø80–500 mm.');
 const vented=/\bventilat\w*|vented\b/.test(t)||!/\b(?:plin|solid|neventilat\w*)\b/.test(t)&&D>=260,Dm=r3(D*.55),wt=r3(D*.02),Hh=r3(D*.17),tm=r3(D*.03),Dc=r3(D*.24),pcd=r3(D*.4),hd=D>=200?14:10,b=builderFor(t),c=1;
 let body=b.revolve([[Dc/2,Hh],[Dm/2-wt,Hh],[Dm/2-wt,0],[D/2-c,0],[D/2,c],[D/2,T-c],[D/2-c,T],[Dm/2,T],[Dm/2,Hh+tm],[Dc/2,Hh+tm]]);
 body=named(b,b.cut(body,ringOf(b,b.cyl(hd,tm+2,pcd/2,0,Hh-1),5)),'Hat with 5 bolt holes Ø'+hd+' on Ø'+fmt(pcd));
 const r1=Dm/2+(D/2-Dm/2)*.35,r2=Dm/2+(D/2-Dm/2)*.68,dh=r3(Math.max(4,T*.3));
 body=named(b,b.cut(body,b.group([ringOf(b,b.cyl(dh,T+2,r1,0,-1),12),b.turn(ringOf(b,b.cyl(dh,T+2,r2,0,-1),12),15,0,0,1)])),'24 cross-drilled holes Ø'+fmt(dh));
 if(vented){const vw=r3(Math.max(2,D*.012)),vh=r3(T*.4);body=named(b,b.cut(body,ringOf(b,b.box(D/2-Dm/2,vw,vh,(D/2+Dm/2)/2+2,0,(T-vh)/2),30)),'30 radial cooling vanes')}
 return ok(b.done(body),(vented?'Vented':'Solid')+' brake disc Ø'+fmt(D),['Ø'+fmt(D)+' × '+fmt(T)+' mm, hat '+fmt(Hh+tm)+' mm high, centre bore Ø'+fmt(Dc)+', 5 bolt holes on Ø'+fmt(pcd)+', 24 cross-drilled holes'+(vented?', 30 radial vanes':'')+'.']);
}
function brakeCaliper(t){
 const T=thickIn(t)??numAfter(t,'disc\\w*|rotor')??22,P=numAfter(t,'piston\\w*')??r3(Math.max(30,T*1.9));
 if(T<5||T>45||P<15||P>80)return ask('A caliper here fits a disc 5–45 mm thick with pistons Ø15–80 mm.');
 const pad=r3(Math.max(8,T*.45)),wall=r3(P*.45),L=r3(P*2.6+20),W=r3(P*1.25),H=r3(T+2*pad+2*wall),gap=T+2*pad+2,b=builderFor(t);
 let body=b.box(L,W,H,0,0,-H/2);
 body=b.cut(body,b.box(L+2,W*.72+1,gap,0,-W/2+W*.36-.5,-gap/2));
 body=named(b,b.cut(body,b.group([-L/4,L/4].map(x=>b.cyl(P,wall*.7,x,-W/2+W*.36,gap/2-.01)))),'Caliper body with 2 piston bores Ø'+fmt(P));
 const lug=b.cut(b.box(wall*1.6,W*.5,H*.45,0,W/2+W*.25-.01,-H*.225),b.cyl(r3(Math.max(8,P*.33)),H*.45+2,0,W/2+W*.25,-H*.225-1));
 body=named(b,b.union(body,b.group([b.move(lug,-L/2+wall,0,0),b.move(lug,L/2-wall,0,0)])),'2 mounting lugs');
 const pads=named(b,b.group([b.box(L*.75,W*.7,pad,0,-W/2+W*.36,T/2),b.box(L*.75,W*.7,pad,0,-W/2+W*.36,-T/2-pad)]),'2 brake pads');
 return ok(b.done(b.group([body,pads])),'Brake caliper for a '+fmt(T)+' mm disc',['Fixed-type body '+fmt(L)+' × '+fmt(W)+' × '+fmt(H)+' mm, disc slot '+fmt(gap)+' mm, 2 piston bores Ø'+fmt(P)+', 2 pads '+fmt(pad)+' mm thick, 2 mounting lugs.','Simplified housing: no fluid passages, seals or bleed screws.']);
}
function brakeShoes(t){
 const D=diameterIn(t)??sizeAfter(t,'sabot\\w*(?: de frana)?|tambur\\w*(?: de frana)?|brake shoes?|brake drum')??200,W=widthIn(t)??r3(D*.2);
 if(D<60||D>600)return ask('Drum brakes here are Ø60–600 mm.');
 const b=builderFor(t);
 if(/\btambur\w*|drum\b/.test(t)){const Hd=r3(W+12),tw=r3(Math.max(4,D*.04)),tb=r3(Math.max(5,D*.04)),bore=r3(D*.28),pcd=r3(D*.42);
  let drum=b.revolve([[bore/2,0],[D/2+tw,0],[D/2+tw,Hd],[D/2,Hd],[D/2,tb],[bore/2,tb]]);
  drum=named(b,b.cut(drum,ringOf(b,b.cyl(12,tb+2,pcd/2,0,-1),4)),'Brake drum with 4 bolt holes');
  return ok(b.done(drum),'Brake drum Ø'+fmt(D),['Braking surface Ø'+fmt(D)+' × '+fmt(Hd-tb)+' mm, wall '+fmt(tw)+', base '+fmt(tb)+' mm with bore Ø'+fmt(bore)+' and 4 holes on Ø'+fmt(pcd)+'.'])}
 const tl=r3(Math.max(4,D*.03)),tt=3,R=D/2-.5,web=r3(Math.max(20,D*.12));
 const lining=b.extrude(W,bandPts(R-tl,R,-55,55),0),table=b.extrude(W,bandPts(R-tl-tt,R-tl+.01,-58,58),0),webPl=b.extrude(5,bandPts(R-tl-tt-web,R-tl-tt+.01,-50,50),W/2-2.5);
 const shoe=named(b,b.group([lining,b.union(table,webPl)]),'Shoe (lining, table and web)');
 return ok(b.done(b.group([shoe,b.turn(shoe,180,0,0,1)])),'Brake shoes for a Ø'+fmt(D)+' drum',['Two shoes, linings '+fmt(tl)+' mm thick over 110°, '+fmt(W)+' mm wide, webs '+fmt(web)+' mm deep; anchor pins and springs are not modelled. Say “tambur de frână” for the drum.']);
}
function clutchDisc(t){
 const D=diameterIn(t)??sizeAfter(t,'disc\\w* de ambreiaj|ambreiaj\\w*|clutch\\w*(?: disc)?')??200;
 if(D<100||D>450)return ask('Clutch discs here are Ø100–450 mm.');
 const Di=r3(D*.64),ft=3.5,ct=1.5,hubD=r3(D*.22),hubL=22,spl=r3(D*.11),b=builderFor(t);
 let body=b.revolve([[Di/2,-ft-ct/2],[D/2,-ft-ct/2],[D/2,ft+ct/2],[Di/2,ft+ct/2]]);
 body=b.union(body,b.revolve([[hubD/2-.01,-ct/2],[Di/2+.01,-ct/2],[Di/2+.01,ct/2],[hubD/2-.01,ct/2]]));
 const win=b.box(r3(D*.06),r3(D*.12),ct+2,r3(D*.21),0,-ct/2-1);
 body=named(b,b.cut(body,ringOf(b,win,6)),'Facings and carrier plate with 6 spring windows');
 body=b.union(body,b.cyl(hubD,hubL,0,0,-hubL/2));
 body=b.cut(body,b.cyl(spl,hubL+2,0,0,-hubL/2-1));
 body=named(b,b.cut(body,ringOf(b,b.box(r3(spl*.16),r3(spl*.16),hubL+2,spl/2,0,-hubL/2-1),10)),'Hub with 10 splines Ø'+fmt(spl));
 const spr=b.move(b.turn(b.cyl(r3(D*.05),r3(D*.11)),90,1,0,0),r3(D*.21),r3(D*.055),0);
 return ok(b.done(b.group([body,named(b,ringOf(b,spr,6),'6 torsion springs')])),'Clutch disc Ø'+fmt(D),['Friction ring Ø'+fmt(D)+' / Ø'+fmt(Di)+', 2 facings '+ft+' mm on a '+ct+' mm carrier, hub Ø'+fmt(hubD)+' × '+hubL+' with a 10-spline bore Ø'+fmt(spl)+', 6 damper springs.','Splines are simplified square teeth.']);
}

// splines
const SPLINES=[[6,11,14,3],[6,13,16,3.5],[6,16,20,4],[6,18,22,5],[6,21,25,5],[6,23,26,6],[6,26,30,6],[6,28,32,7],[8,32,36,6],[8,36,40,7],[8,42,46,8],[8,46,50,9],[8,52,58,10],[8,56,62,10],[8,62,68,12],[10,72,78,12],[10,82,88,12],[10,92,98,14],[10,102,108,16],[10,112,120,18]];
const splineRow=x=>SPLINES.reduce((best,r)=>Math.min(Math.abs(r[1]-x),Math.abs(r[2]-x))<Math.min(Math.abs(best[1]-x),Math.abs(best[2]-x))?r:best,SPLINES[0]);
function splineShaft(t){
 const x=boreIn(t)??diameterIn(t)??sizeAfter(t,'arbore\\w* canelat\\w*|ax\\w* canelat\\w*|spline shaft|splined shaft')??firstNum(t)??25,[n,d,D,w]=splineRow(x),L=lengthIn(t)??r3(Math.max(60,D*4)),b=builderFor(t);
 if(L<10||L>1000)return ask('A splined shaft here is 10–1000 mm long.');
 const core=b.revolve([[0,0],[d/2-.5,0],[d/2,.5],[d/2,L-.5],[d/2-.5,L],[0,L]]);
 const sp=b.box((D-d)/2+.5,w,L-1,d/2+(D-d)/4-.25,0,.5);
 return ok(b.done(named(b,b.union(core,ringOf(b,sp,n)),n+' splines')),'Splined shaft '+n+' × '+d+' × '+D,['ISO 14 straight-sided splines: '+n+' × '+d+' × '+D+', spline width '+w+' mm, '+fmt(L)+' mm long along Z.']);
}
function splineHub(t){
 const x=boreIn(t)??diameterIn(t)??sizeAfter(t,'butuc\\w* canelat\\w*|bucs\\w* canelat\\w*|splined hub|spline hub')??firstNum(t)??25,[n,d,D,w]=splineRow(x),Do=outerIn(t)??r3(D*1.8),L=lengthIn(t)??r3(D*1.2),b=builderFor(t);
 if(Do<=D+4||L<5||L>500)return ask('A splined hub needs an outer Ø at least 4 mm larger than the spline.');
 let body=b.revolve([[d/2,0],[Do/2-1,0],[Do/2,1],[Do/2,L-1],[Do/2-1,L],[d/2,L]]);
 body=named(b,b.cut(body,ringOf(b,b.box((D-d)/2+1,w+.1,L+2,d/2+(D-d)/4,0,-1),n)),n+' spline slots');
 return ok(b.done(body),'Splined hub '+n+' × '+d+' × '+D,['ISO 14 internal splines '+n+' × '+d+' × '+D+' (width '+w+'), hub Ø'+fmt(Do)+' × '+fmt(L)+' mm.']);
}

// mechanisms
function geneva(t){
 const n=clamp(get(t,/(\d+)\s*(?:sloturi|fante|canale|slots|statii|pozitii)\b/)??4,3,8),D=diameterIn(t)??get(t,/(?:geneva|maltese\w*|malte\w*|malta)\s+(?:de\s+)?(\d+(?:\.\d+)?)(?![\d.])(?!\s*(?:sloturi|fante|canale|slots|statii|pozitii))/)??80,T=thickIn(t)??r3(Math.max(5,D*.1));
 if(D<20||D>400)return ask('Geneva wheels here are Ø20–400 mm.');
 const R=D/2,a=R/Math.cos(Math.PI/n),r=a*Math.sin(Math.PI/n),dp=r3(R*.15),ws=r3(dp*1.06),Ls=R+r-a+dp*.6,Rl=r3(r-dp*.9),b=builderFor(t);
 let wheel=b.cut(b.cyl(D,T),b.cyl(r3(D*.15),T+2,0,0,-1));
 const slot=b.union(b.box(Ls+1,ws,T+2,R-Ls/2+.5,0,-1),b.cyl(ws,T+2,R-Ls,0,-1));
 wheel=b.cut(wheel,ringOf(b,slot,n));
 wheel=named(b,b.cut(wheel,b.turn(ringOf(b,b.cyl(2*Rl+1,T+2,a,0,-1),n),180/n,0,0,1)),'Geneva wheel with '+n+' slots');
 const top=T+.5,ta=r3(Math.max(3,T*.6));
 let drv=b.cut(b.cyl(2*Rl,T,a,0,0),b.cyl(2*R+2,T+2,0,0,-1));
 drv=b.union(drv,b.cyl(r3(dp*2.2),top+ta,a,0,0));
 drv=b.union(drv,b.extrude(ta,shiftPts(stadium(r+dp*2,dp*2.2),a-r/2,0),top));
 drv=named(b,b.union(drv,b.cyl(dp,top+ta-T*.2,a-r,0,T*.2)),'Driver: locking disc, crank and pin');
 return ok(b.done(b.group([wheel,drv])),'Geneva mechanism, '+n+' stations',['Wheel Ø'+fmt(D)+' × '+fmt(T)+' with '+n+' slots '+fmt(ws)+' mm wide, centre distance '+fmt(a)+', crank radius '+fmt(r)+', pin Ø'+fmt(dp)+', locking disc R'+fmt(Rl)+' mm; shown with the pin in a slot.']);
}

// ball screws and linear guides
const BALLSCREW={1204:[12,4],1605:[16,5],1610:[16,10],2005:[20,5],2505:[25,5],2510:[25,10],3205:[32,5],3210:[32,10]};
const BALLNUT={12:[24,35,40,10,4.5,32,30],16:[28,42,48,10,5.5,38,40],20:[36,42,58,10,6.6,47,44],25:[40,42,62,10,6.6,51,48],32:[50,45,80,12,9,65,62]};
function ballSpec(t){const code=(t.match(/\bsfu\s?(\d{4})\b/)||[])[1];if(code&&BALLSCREW[code])return BALLSCREW[code];const d=sizeAfter(t,'surub\\w* cu bil\\w*|piulit\\w* cu bil\\w*|ball ?screw|ball nut')??firstNum(t)??16,k=Object.keys(BALLSCREW).find(c=>BALLSCREW[c][0]===d);return k?BALLSCREW[k]:null}
function ballNut(t,b0=null,shift=null){
 const s=ballSpec(t);if(!s)return ask('Ball screws here: SFU'+Object.keys(BALLSCREW).join(', SFU')+' (diameter 12–32).');
 const [d,p]=s,[D,L,Df,T,hd,pcd,fw]=BALLNUT[d],b=b0??builderFor(t);
 // RC39: inner ball groove, the balls of the circuit, an external return tube and 2 wipers
 const Dw=r3(Math.min(p*.62,d*.2)),turns=Math.max(1,Math.min(3,Math.floor((L-6)/p))),zg=r3((L-turns*p)/2+(shift??0));
 let nut=b.revolve([[d/2+.2,0],[Df/2,0],[Df/2,T],[D/2,T],[D/2,L-1],[D/2-1,L],[d/2+.2,L]]);
 nut=b.cut(nut,b.group([b.box(Df,Df,T+2,0,fw/2+Df/2,-1),b.box(Df,Df,T+2,0,-fw/2-Df/2,-1)]));
 nut=b.cut(nut,ringOf(b,b.cyl(hd,T+2,pcd/2,0,-1),6));
 nut=named(b,b.cut(nut,b.move(b.spring(d,r3(Dw*1.04),p,r3(turns*p)),0,0,zg)),'Nut body: flange, 6 holes, '+turns+'-turn ball groove');
 const per=Math.floor(Math.PI*d/(Dw*1.08)),n=Math.min(60,turns*per-1),a0=180/per;
 const ball=b.move(b.add('sphere',[Dw]),r3(d/2*Math.cos(a0*Math.PI/180)),r3(d/2*Math.sin(a0*Math.PI/180)),r3(zg+p*a0/360));
 const balls=named(b,b.helix(ball,n,r3(360/per),r3(p/per)),n+' balls Ø'+fmt(Dw));
 const tr=r3(Math.max(1.5,Dw*.55)),yt=r3(D/2+tr),zt0=r3(zg+Dw/2),zt1=r3(zg+turns*p-Dw/2);
 const u0=r3(zt0-tr),u1=r3(zt0+tr),u2=r3(zt1-tr),u3=r3(zt1+tr),v0=r3(d/2+Dw/2+.4),v1=r3(yt-tr),v2=r3(yt+tr);
 const rt=named(b,b.turn(b.extrude(r3(2*tr),[[u0,v0],[u1,v0],[u1,v1],[u2,v1],[u2,v0],[u3,v0],[u3,v2],[u0,v2]],-tr),-90,0,1,0),'Return tube');
 const wiper=named(b,b.add('linearPattern',[2,0,0,L+2],[b.revolve([[d/2+.1,-2],[d/2+3,-2],[d/2+3,0],[d/2+.1,0]])]),'2 wipers');
 const parts=[nut,balls,rt,wiper];
 if(b0)return parts;
 return ok(b.done(b.group(parts)),'Ball nut SFU'+d+(p<10?'0':'')+p,['Body Ø'+D+' × '+L+', flange Ø'+Df+' × '+T+' with 6 × Ø'+hd+' on Ø'+pcd+' and flats '+fw+' mm apart.','Inner ball groove over '+turns+' turns with '+n+' balls Ø'+fmt(Dw)+', an external return tube and 2 wipers.']);
}
function ballScrew(t){
 const s=ballSpec(t);if(!s)return ask('Ball screws here: SFU'+Object.keys(BALLSCREW).join(', SFU')+' (diameter 12–32).');
 const [d,p]=s,L=lengthIn(t)??300,j=r3(Math.max(6,d-6)),lj=r3(Math.max(12,d*1.2)),Lt=r3(Math.min(L-2*lj,58*p)),b=builderFor(t);
 if(L<4*lj||L>1500)return ask('A ball screw here is '+fmt(4*lj)+'–1500 mm long.');
 // RC38: the ball track is a round groove swept along the lead helix (any lead), ball Ø about 0.62 × lead
 const Dw=r3(Math.min(p*.62,d*.2)),shaft0=b.revolve([[0,0],[j/2,0],[j/2,lj],[d/2,lj],[d/2,L-lj],[j/2,L-lj],[j/2,L],[0,L]]);
 // long tracks are swept in pieces of at most 25 whole turns (one long sweep fails in OpenCascade); whole turns keep the helix continuous
 const turns=Math.floor(Lt/p),nSeg=Math.ceil(turns/25),zs=lj+(L-2*lj-turns*p)/2;let shaft=shaft0,done=0;
 for(let k=0;k<nSeg;k++){const tk=Math.floor(turns/nSeg)+(k<turns%nSeg?1:0);shaft=b.cut(shaft,b.move(b.spring(d,r3(Dw*1.04),p,r3(tk*p)),0,0,r3(zs+done*p)));done+=tk}
 shaft=named(b,shaft,'Shaft with ball track over '+fmt(turns*p)+' mm');
 const parts=[shaft];
 if(/\bcu piulit\w*|with nut|si piulit\w*/.test(t)){
  // the nut's ball groove starts in phase with the shaft's ball track, so the balls sit in both
  const Ln=BALLNUT[d][1],zn=r3(L/2-Ln/2),tn=Math.max(1,Math.min(3,Math.floor((Ln-6)/p))),zg0=(Ln-tn*p)/2,off=zs-(zn+zg0),k=off-Math.round(off/p)*p;
  for(const id of ballNut(t,b,k))parts.push(b.move(id,0,0,zn))}
 return ok(b.done(parts.length>1?b.group(parts):shaft),'Ball screw SFU'+d+(p<10?'0':'')+p+' × '+fmt(L),['Ø'+d+' × lead '+p+' mm, '+fmt(L)+' mm long, machined ends Ø'+fmt(j)+' × '+fmt(lj)+'.',(parts.length>1?'Nut with ball groove, balls, return tube and wipers. ':'')+'Round ball track for Ø'+fmt(Dw)+' balls along the lead helix'+(Math.floor(Lt/p)*p<L-2*lj-p?', limited to '+Math.floor(Lt/p)+' turns ('+fmt(Math.floor(Lt/p)*p)+' mm)':'')+'; the gothic-arch profile is approximated by a circle.']);
}
const RAIL={15:[15,15,60,4.5,7.5,5.3],20:[20,17.5,60,6,9.5,8.5],25:[23,22,60,7,11,9],30:[28,26,80,9,14,12],35:[34,29,80,9,14,12]};
const CARRIAGE={15:[34,61.4,28,4.3,26,26,4],20:[44,77.5,30,4.6,36,32,5],25:[48,84,40,5.5,35,35,6],30:[60,97.4,45,6,40,40,8],35:[70,111.4,55,7.5,50,50,8]};
function linearGuide(t){
 const size=get(t,/\b(?:hg[rhw]?|mgn?|sbr)?\s?(15|20|25|30|35)\b/)??15,row=RAIL[size];if(!row)return ask('Linear guides here: size 15, 20, 25, 30 or 35.');
 const [Wr,Hr,P,hdia,cb,ch]=row,[Wb,Lb,Ht,H1,C,Bs,Mt]=CARRIAGE[size],b=builderFor(t),parts=[];
 const railOnly=/\bsin\w* liniar\w*|linear rail|rail\b/.test(t)&&!/\b(?:sanie|carucior|patina|carriage|block|cu sanie)\b/.test(t),carOnly=/\b(?:sanie|carucior|patina|carriage|block)\b/.test(t)&&!/\b(?:ghidaj|sina|rail|cu sina)\b/.test(t);
 let L=lengthIn(t)??sizeAfter(t,'sina|rail|lungime')??null;if(L===null||L<Lb+20)L=Math.max(Lb+40,240);
 if(L>12*P)return ask('A rail here is at most '+12*P+' mm long (12 mounting holes).');
 if(!carOnly){const g=Wr*.1,pr=[[-Wr/2,0],[Wr/2,0],[Wr/2,Hr*.55],[Wr/2-g,Hr*.62],[Wr/2-g,Hr*.75],[Wr/2,Hr*.82],[Wr/2,Hr],[-Wr/2,Hr],[-Wr/2,Hr*.82],[-Wr/2+g,Hr*.75],[-Wr/2+g,Hr*.62],[-Wr/2,Hr*.55]].map(([y,z])=>[-z,y]);
  let rail=b.move(alongX(b,b.extrude(L,pr)),-L/2,0,0);
  const k=Math.max(1,Math.floor((L-P*.3)/P)+1),x0=-(k-1)*P/2,hole=b.union(b.cyl(cb,ch+1,x0,0,Hr-ch),b.cyl(hdia,Hr+2,x0,0,-1));
  rail=named(b,b.cut(rail,k>1?b.add('linearPattern',[k,P,0,0],[hole]):hole),'Rail '+Wr+' × '+Hr+' with '+k+' counterbored holes');parts.push(rail)}
 if(!railOnly){const Lbody=r3(Lb*.78),endL=r3((Lb-Lbody)/2);
  let car=b.box(Lbody,Wb,Ht-H1,0,0,H1);
  car=b.cut(car,b.box(Lbody+2,Wr+.4,Hr-H1+1.1,0,0,H1-1));
  const tap=b.add('linearPattern',[2,0,Bs,0],[b.add('linearPattern',[2,C,0,0],[b.cyl(METRIC[Mt].tap,Ht-Hr-1,-C/2,-Bs/2,Hr+1.5)])]);
  car=named(b,b.cut(car,tap),'Carriage block with 4 × M'+Mt+' tap holes');
  const cap=b.move(b.cut(b.box(endL,Wb-2,Ht-H1-2,0,0,H1+1),b.box(endL+2,Wr+.6,Hr-H1+.5,0,0,H1)),-Lbody/2-endL/2,0,0);
  car=b.group([car,named(b,b.add('linearPattern',[2,Lbody+endL,0,0],[cap]),'2 end seals')]);parts.push(car)}
 const title=railOnly?'Linear rail size '+size:carOnly?'Linear carriage size '+size:'Linear guide size '+size+' (rail + carriage)';
 return ok(b.done(parts.length>1?b.group(parts):parts[0]),title,[(carOnly?'':'Rail '+Wr+' × '+Hr+' × '+fmt(L)+' mm along X, hole pitch '+P+'. ')+(railOnly?'':'Carriage '+Wb+' × '+Lb+' mm, height '+Ht+' from the rail base, 4 × M'+Mt+' on '+C+' × '+Bs+'.'),'HGR/HGH-style sizes; ball recirculation is not modelled.']);
}

// fluid power
const PNEU_TG={32:[32.5,6],40:[38,6],50:[46.5,8],63:[56.5,8],80:[72,10],100:[89,10]};
const PNEU={32:[45,12,10,26],40:[54,16,12,30],50:[64,20,16,32],63:[75,20,16,33],80:[93,25,20,38],100:[110,25,20,40]};
function pneumaticCylinder(t){
 const D=boreIn(t)??diameterIn(t)??sizeAfter(t,'cilindr\\w* pneumatic\\w*|pneumatic cylinder|piston pneumatic')??32,S=numAfter(t,'cursa|cursa de|stroke')??100,row=PNEU[D];
 if(!row)return ask('Pneumatic cylinders here (ISO 15552): bore '+Object.keys(PNEU).join(', ')+' mm.');
 if(S<5||S>1000)return ask('Strokes here are 5–1000 mm.');
 // RC39: open bore with piston, seals and magnet inside; rod through the front cap with a wiper; 4 mounting threads per end
 const [E,rod,Mr,endL]=row,[TG,Mm]=PNEU_TG[D],pl=r3(Math.max(14,D*.42)),nh=r3(Mr*.8),Lb=r3(S+pl+nh+2),b=builderFor(t),Ltot=2*endL+Lb,ztop=Ltot+6;
 let body=b.cut(b.extrude(Ltot,roundedRect(E,E,E*.12)),b.cyl(D,Lb,0,0,endL));
 body=b.union(body,b.cyl(rod*2,6,0,0,Ltot-.01));
 body=b.cut(body,b.revolve([[0,endL+Lb-1],[rod/2+.3,endL+Lb-1],[rod/2+.3,ztop-3],[rod/2+2,ztop-3],[rod/2+2,ztop+1],[0,ztop+1]]));
 const port=b.move(alongX(b,b.cyl(8.8,12)),E/2-11,0,0);
 body=b.cut(body,b.group([b.move(port,0,0,endL/2),b.move(port,0,0,endL*1.5+Lb)]));
 const tap=b.add('linearPattern',[2,0,TG,0],[b.add('linearPattern',[2,TG,0,0],[b.cyl(METRIC[Mm].tap,r3(Mm*1.6+1),-TG/2,-TG/2,-1)])]);
 body=named(b,b.cut(body,b.group([tap,b.move(tap,0,0,r3(Ltot-Mm*1.6))])),'Barrel and end caps: 2 ports, 8 × M'+Mm+' mounting threads');
 const gd=r3(Math.max(1.5,D*.06)),gw=r3(pl*.18),zp=r3(endL+nh+1),ro=r3(D/2-.3),zm=r3(zp+pl/2-gw/2);
 const piston=named(b,b.revolve([[rod/2*.7,zp],[ro,zp],[ro,zp+1],[ro-gd,zp+1],[ro-gd,zp+1+gw],[ro,zp+1+gw],[ro,zm],[ro-gd*.6,zm],[ro-gd*.6,zm+gw],[ro,zm+gw],[ro,zp+pl-1-gw],[ro-gd,zp+pl-1-gw],[ro-gd,zp+pl-1],[ro,zp+pl-1],[ro,zp+pl],[rod/2*.7,zp+pl]]),'Piston');
 const seal=b.revolve([[ro-gd,zp+1],[D/2,zp+1+gw*.15],[D/2,zp+1+gw*.85],[ro-gd,zp+1+gw]]);
 const seals=named(b,b.add('linearPattern',[2,0,0,r3(pl-2-gw)],[seal]),'2 piston seals');
 const magnet=named(b,b.revolve([[ro-gd*.6,zm],[ro-.1,zm],[ro-.1,zm+gw],[ro-gd*.6,zm+gw]]),'Magnet ring (for sensors)');
 const pnut=named(b,b.extrude(nh,hexagon(r3(rod*1.3)),zp-nh),'Piston nut');
 const Lr=r3(rod*1.2+15),M={d:Mr,...METRIC[Mr]},zr=ztop+Lr;
 const rodBody=named(b,b.union(b.revolve([[0,zp-nh*.5],[rod/2*.7,zp-nh*.5],[rod/2*.7,zp+pl],[rod/2,zp+pl],[rod/2,zr-.5],[rod/2-.5,zr],[0,zr]]),studZ(b,M,r3(Mr*2),zr-.02)),'Piston rod Ø'+rod+' with M'+Mr+' thread');
 const wiper=named(b,b.revolve([[rod/2,ztop-3],[rod/2+2,ztop-3],[rod/2+2,ztop],[rod/2+.6,ztop+.8],[rod/2,ztop+.8]]),'Rod wiper');
 return ok(b.done(b.group([body,piston,seals,magnet,pnut,rodBody,wiper])),'Pneumatic cylinder Ø'+D+' × '+fmt(S),['ISO 15552-style: profile '+E+' × '+E+', stroke '+fmt(S)+', rod Ø'+rod+' with M'+Mr+' thread, 2 G1/8 ports (Ø8.8), 4 × M'+Mm+' on '+TG+' mm at each end.','Inside: piston with 2 lip seals and a magnet ring, piston nut, rod wiper in the front cap. Cushioning is not modelled.']);
}
function hydraulicCylinder(t){
 const D=boreIn(t)??diameterIn(t)??sizeAfter(t,'cilindr\\w* hidraulic\\w*|hydraulic cylinder|piston hidraulic|vérin')??50,S=numAfter(t,'cursa|cursa de|stroke')??200;
 if(D<20||D>250||S<10||S>2000)return ask('Hydraulic cylinders here: bore Ø20–250, stroke 10–2000 mm.');
 // RC39: hollow barrel, threaded gland with rod seal and wiper, piston with seals, rod shown partly extended
 const rod=r3(Math.round(D*.56)),OD=r3(D+2*Math.max(5,D*.12)),capL=r3(D*.5),pl=r3(D*.5),Lb=S+pl+r3(D*.2),gl=r3(D*.55),eye=r3(rod*1.6),pin=r3(rod*.7),b=builderFor(t);
 const zt=capL+Lb;
 let body=b.revolve([[0,0],[OD/2,0],[OD/2,zt],[D/2,zt],[D/2,capL],[0,capL]]);
 const pinT=alongY(b,b.cyl(pin,eye*.8+2));
 body=b.union(body,b.union(b.box(eye,eye*.8,eye*.9,0,0,-eye*.9+.01),b.move(alongY(b,b.cyl(eye,eye*.8)),0,-eye*.4,-eye*.9)));
 body=b.cut(body,b.move(pinT,0,-eye*.4-1,-eye*.9));
 const boss=alongX(b,b.cyl(r3(D*.35),OD/2+8)),hole=alongX(b,b.cyl(r3(D*.16),OD/2+10));
 body=b.union(body,b.group([b.move(boss,0,0,r3(capL+D*.25)),b.move(boss,0,0,r3(zt-gl*.6-D*.25))]));
 body=named(b,b.cut(body,b.group([b.move(hole,0,0,r3(capL+D*.25)),b.move(hole,0,0,r3(zt-gl*.6-D*.25))])),'Barrel with rear clevis and 2 ports');
 const g0=r3(zt-gl*.6),gd=r3(Math.max(1.5,rod*.08)),rr=r3(rod/2+.2);
 const gland=named(b,b.revolve([[rr,g0],[D/2,g0],[D/2,zt],[OD/2-2,zt],[OD/2-2,zt+gl],[rr,zt+gl],[rr,zt+gl-2],[rr+gd,zt+gl-2],[rr+gd,zt+gl-5],[rr,zt+gl-5],[rr,g0+gl*.35],[rr+gd,g0+gl*.35],[rr+gd,g0+gl*.15],[rr,g0+gl*.15]]),'Gland (rod guide)');
 const rodSeal=named(b,b.revolve([[rod/2,g0+gl*.15],[rr+gd,g0+gl*.15],[rr+gd,g0+gl*.35],[rod/2,g0+gl*.35]]),'Rod seal');
 const wiper=named(b,b.revolve([[rod/2,zt+gl-5],[rr+gd,zt+gl-5],[rr+gd,zt+gl-2],[rod/2,zt+gl-1.5]]),'Wiper');
 const ext=r3(Math.max(0,Math.min(S*.35,g0-pl-capL-3))),zp=r3(capL+1+ext),ro=r3(D/2-.3),gp=r3(Math.max(2,D*.06)),gw=r3(pl*.2),rin=r3(rod*.35);
 const piston=named(b,b.revolve([[rin,zp],[ro,zp],[ro,zp+2],[ro-gp,zp+2],[ro-gp,zp+2+gw],[ro,zp+2+gw],[ro,zp+pl-2-gw],[ro-gp,zp+pl-2-gw],[ro-gp,zp+pl-2],[ro,zp+pl-2],[ro,zp+pl],[rin,zp+pl]]),'Piston');
 const pseals=named(b,b.add('linearPattern',[2,0,0,r3(pl-4-gw)],[b.revolve([[ro-gp,zp+2],[D/2,zp+2],[D/2,zp+2+gw],[ro-gp,zp+2+gw]])]),'2 piston seals');
 const z1=zt+gl,Lr=r3(Math.max(rod*1.2,20)+ext),ze=z1+Lr+eye*.4;
 let r=b.union(b.revolve([[0,zp],[rin,zp],[rin,zp+pl],[rod/2,zp+pl],[rod/2,z1+Lr],[0,z1+Lr]]),b.move(alongY(b,b.cyl(eye,eye*.8)),0,-eye*.4,ze));
 r=named(b,b.cut(r,b.move(pinT,0,-eye*.4-1,ze)),'Piston rod Ø'+fmt(rod)+' with rod eye');
 return ok(b.done(b.group([body,gland,rodSeal,wiper,piston,pseals,r])),'Hydraulic cylinder Ø'+fmt(D)+' × '+fmt(S),['Bore Ø'+fmt(D)+', barrel Ø'+fmt(OD)+', stroke '+fmt(S)+', rod Ø'+fmt(rod)+' shown '+fmt(ext)+' mm out, clevis and rod eye with Ø'+fmt(pin)+' pin holes, 2 port bosses.','Inside: piston with 2 seals, gland with rod seal and wiper. Cushioning is not modelled.']);
}
function pistonRod(t){
 const d=diameterIn(t)??sizeAfter(t,'tij\\w* (?:de |pentru )?piston\\w*|piston rod')??20,L=lengthIn(t)??r3(d*10);
 if(d<6||d>150||L<d*2||L>3000)return ask('A piston rod here is Ø6–150 mm and at least twice its diameter long.');
 const Md=[...Object.keys(METRIC)].map(Number).filter(m=>m<=d*.8).at(-1)??3,M={d:Md,...METRIC[Md]},lt=r3(Md*1.6),c=Math.min(1,d*.05),b=builderFor(t);
 const rod=b.revolve([[0,0],[d/2-c,0],[d/2,c],[d/2,L-c],[d/2-c,L],[0,L]]);
 return ok(b.done(named(b,b.union(rod,studZ(b,M,lt,L-.01)),'Rod with M'+Md+' end thread')),'Piston rod Ø'+fmt(d)+' × '+fmt(L),['Ground rod Ø'+fmt(d)+' × '+fmt(L)+' mm with an M'+Md+' × '+fmt(lt)+' threaded end, chamfered.']);
}

// valves and fittings
function butterflyValve(t){
 const dn=get(t,/\bdn\s*(\d{2,3})\b/)??sizeAfter(t,'valv\\w* fluture|clapet\\w* fluture|robinet\\w* fluture|butterfly valve')??50,row=DN16[dn];
 if(!row)return ask('Butterfly valves here: DN'+Object.keys(DN16).join(', DN')+'.');
 // RC39: rubber liner with face lips, lens-shaped disc with hub bosses, stem, top flange with 4 holes and a notched lever
 const [Dfl,K,,hd]=row,Ro=r3((K-hd)/2-2),Wf=r3(40+dn*.1),lt=r3(Math.max(3,dn*.05)),neck=r3(dn*.3+14),b=builderFor(t),top=r3(Ro+dn*.6+18);
 let body=b.revolve([[dn/2+lt,0],[Ro,0],[Ro,Wf],[dn/2+lt,Wf]]);
 body=b.union(body,b.move(alongX(b,b.cyl(neck,r3(dn*.6+20))),Ro-2,0,Wf/2));
 const tf=b.move(alongX(b,b.cyl(r3(neck*1.8),8)),top-.01,0,Wf/2);
 body=b.union(body,tf);
 const fh=b.move(alongX(b,b.turn(b.circ(b.cyl(r3(Math.max(5,neck*.18)),12,r3(neck*.65),0,0),4),45,0,0,1)),top-2,0,Wf/2);
 body=named(b,b.cut(b.cut(body,b.move(alongX(b,b.cyl(r3(dn*.12+6),Ro+dn*.6+30)),dn/2-1,0,Wf/2)),fh),'Wafer body, neck and top flange with 4 holes');
 const liner=named(b,b.revolve([[dn/2,-.5],[dn/2+lt+r3(dn*.08),-.5],[dn/2+lt+r3(dn*.08),1],[dn/2+lt,1],[dn/2+lt,Wf-1],[dn/2+lt+r3(dn*.08),Wf-1],[dn/2+lt+r3(dn*.08),Wf+.5],[dn/2,Wf+.5]]),'Rubber liner (seat)');
 const dt=r3(Math.max(5,dn*.14)),sd=r3(dn*.12+5);
 const disc=b.revolve([[0,Wf/2-dt/2],[dn/2-.6,Wf/2-1],[dn/2-.6,Wf/2+1],[0,Wf/2+dt/2]]);
 const stem=b.move(alongX(b,b.cyl(sd,Ro+dn*1.1+40)),-dn/2,0,Wf/2),hub=b.move(alongX(b,b.cyl(r3(sd*1.8),dn-4)),-dn/2+2,0,Wf/2);
 const lever=b.box(14,r3(dn*2+60),10,top+22,r3(dn+30)-7,Wf/2-5);
 const all=b.group([body,liner,named(b,b.union(b.union(disc,hub),stem),'Lens disc with hub and stem'),named(b,lever,'Hand lever')].map(id=>b.turn(id,-90,0,1,0)));
 return ok(b.done(all),'Butterfly valve DN'+dn,['Wafer body Ø'+fmt(2*Ro)+' × '+fmt(Wf)+' mm for PN16 flanges, rubber liner with face lips, lens disc Ø'+fmt(dn-1.2)+' shown closed, stem up Z with a top flange and hand lever; pipe axis along X.']);
}
function ballValve(t){
 const size=(t.match(/\b(1\/8|1\/4|3\/8|1\/2|3\/4|1(?:\s1\/4|\s1\/2)?|2)\b/)||[])[1]??'1/2',row=GPIPE[size];
 if(!row)return ask('Ball valves here: G1/4–G2.');
 // RC39: real anatomy: body with a spherical chamber, a bored ball, 2 PTFE seats, stem and lever (flow along Z before the final turn)
 const [OD,p]=row,Dm=r3(OD*1.9),h=r3(OD*.75),Lc=r3(OD*1.3),s=r3(OD*1.25),b=builderFor(t);
 const zc=r3(h+Lc/2-1),Lt=2*h+Lc-2,Rc=r3(OD*.6),rb=r3(OD*.31),rp=r3((OD-1.6*p)/2),arc=(R,r,n)=>{const a=Math.asin(Math.min(.999,r/R)),out=[];for(let i=0;i<=n;i++){const q=-Math.PI/2+a+(Math.PI-2*a)*i/n;out.push([r3(R*Math.cos(q)),r3(zc+R*Math.sin(q))])}return out};
 let body=b.union(b.union(b.extrude(h,hexagon(s)),b.cyl(Dm,Lc,0,0,h-1)),b.extrude(h,hexagon(s),h+Lc-2));
 body=b.union(body,b.move(alongX(b,b.cyl(r3(OD*.55),Dm/2+8)),0,0,zc));
 body=b.cut(body,b.revolve([[0,-1],[rp,-1],[rp,h],[rb+.01,h],...arc(Rc,rb+.01,10),[rb+.01,Lt-h],[rp,Lt-h],[rp,Lt+1],[0,Lt+1]]));
 const stemD=r3(OD*.28);
 body=named(b,b.cut(body,b.move(alongX(b,b.cyl(stemD+.4,Dm/2+10)),0,0,zc)),'Body: hex ends, female G'+size+' ports, ball chamber');
 const Rb=r3(Rc-.3),bore=r3(rb*.95),ball0=b.revolve(arc(Rb,bore,14).map(([r,z])=>[Math.max(bore,r),z]).filter((q,i,A)=>i===0||q[0]!==A[i-1][0]||q[1]!==A[i-1][1]));
 const ball=named(b,b.cut(ball0,b.box(r3(stemD*.5),r3(stemD*1.1),r3(Rb),r3(Rb*.95),0,r3(zc-Rb/2))),'Ball with full bore and stem slot');
 const seatW=r3(Math.max(1.5,OD*.12)),zs0=r3(zc-Math.sqrt(Rc*Rc-(rb+seatW)*(rb+seatW))),seat=z0=>b.revolve([[rb,z0],[r3(rb+seatW*2),z0],[r3(rb+seatW*2),r3(z0+seatW)],[rb,r3(z0+seatW)]]);
 const seats=named(b,b.group([seat(r3(zs0-seatW*.6)),seat(r3(2*zc-zs0-seatW*.4))]),'2 PTFE seats');
 const xs=r3(Rb*.95-stemD*.25),xe=r3(Dm/2+16),lw=r3(Math.max(4,OD*.2));
 const stem=named(b,b.move(alongX(b,b.cyl(stemD,r3(xe-xs))),xs,0,zc),'Stem');
 const lever=named(b,b.box(lw,14,r3(Dm*2.2),r3(xe+lw/2-1),0,zc-6),'Lever (open)');
 // each part is turned on its own so the assembly stays a list of selectable components
 return ok(b.done(b.group([body,ball,seats,stem,lever].map(id=>b.turn(id,-90,0,1,0)))),'Ball valve G'+size,['2-piece body Ø'+fmt(Dm)+', hex '+fmt(s)+', female G'+size+' ports (plain Ø'+fmt(2*rp)+'), flow along X.','Inside: ball Ø'+fmt(2*Rb)+' with a Ø'+fmt(2*bore)+' bore (shown open), 2 PTFE seats, stem and lever. The pipe thread is not modelled.']);
}
function quickCoupling(t){
 const tube=sizeAfter(t,'racord\\w* rapid\\w*|cupl\\w* rapid\\w*|push[- ]?in(?: fitting)?|quick (?:coupling|connector)')??diameterIn(t)??8,size=(t.match(/\b(1\/8|1\/4|3\/8|1\/2)\b/)||[])[1]??(tube<=6?'1/8':tube<=10?'1/4':'3/8'),[OD,p]=GPIPE[size];
 if(tube<3||tube>16)return ask('Push-in fittings here are for 3–16 mm tube.');
 const s=r3(Math.max(OD+3,tube*1.6)),hh=r3(Math.max(5,OD*.45)),lt=r3(OD*.8),bodyD=r3(tube*1.75),bodyL=r3(tube*1.5),b=builderFor(t);
 const M={d:OD,p,tap:OD-1.6*p};
 // the bore is cut before the thread is added: OpenCascade fails when a cut crosses a helix sweep
 const real=wantsThread(t)&&lt/p<=MAX_THREAD_TURNS,rm=OD/2-.6134*p,c=Math.min(p,OD*.15);
 const stud=real?b.move(b.revolve([[0,0],[rm-c,0],[rm,c],[rm,lt],[0,lt]]),0,0,-lt+.01):studZ(b,M,lt,-lt+.01);
 let body=b.union(b.union(hexNut(b,{s},hh),stud),b.cyl(bodyD,bodyL,0,0,hh-.01));
 body=b.cut(b.cut(body,b.cyl(tube,bodyL*.8,0,0,hh+bodyL*.2+.01)),b.cyl(r3(tube*.6),hh+bodyL+lt+2,0,0,-lt-1));
 if(real)body=b.union(body,b.thread(OD,p,lt-p,-lt+.01+.5*p));
 body=named(b,body,'Body with hex, G'+size+' thread and tube socket');
 const collet=named(b,b.cut(b.cyl(r3(tube*1.45),3,0,0,hh+bodyL),b.cyl(tube,5,0,0,hh+bodyL-1)),'Release collet');
 return ok(b.done(b.group([body,collet])),'Push-in fitting '+fmt(tube)+' mm × G'+size,['Male G'+size+' thread, hex '+fmt(s)+', socket for Ø'+fmt(tube)+' tube with a release collet.']);
}
function nozzle(t){
 const d=diameterIn(t)??sizeAfter(t,'duz\\w*|ajutaj\\w*|nozzle')??10;
 if(d<.5||d>80)return ask('Nozzles here have an orifice of Ø0.5–80 mm.');
 const Di=r3(d*3),Ro=r3(Di/2+Math.max(2,d*.6)),L=r3(d*5+10),wt=r3(Math.max(1,d*.25)),b=builderFor(t),s=r3(Ro*2*1.05),hh=r3(Math.max(6,Di*.4));
 let body=b.revolve([[Di/2,0],[Ro,0],[Ro,L*.45],[d/2+wt,L],[d/2,L],[d/2,L-Math.max(1,d*.5)],[Di/2,L*.45]]);
 body=b.union(b.move(body,0,0,hh-.01),b.cut(hexNut(b,{s},hh),b.cyl(Di,hh+2,0,0,-1)));
 return ok(b.done(named(b,body,'Convergent nozzle with hex base')),'Nozzle, orifice Ø'+fmt(d),['Inlet Ø'+fmt(Di)+' converging to an orifice Ø'+fmt(d)+', overall '+fmt(L+hh)+' mm with a hex '+fmt(s)+' base.']);
}
function yStrainer(t){
 const dn=get(t,/\bdn\s*(\d{2,3})\b/),size=(t.match(/\b(1\/2|3\/4|1|2)\b/)||[])[1],OD=dn&&DN16[dn]?DN16[dn][4]:size&&GPIPE[size]?GPIPE[size][0]:33.7;
 const flanged=/\bflans\w*|flanged\b/.test(t)||dn>=50,Db=r3(OD*1.3),Lr=r3(OD*3.4),b=builderFor(t);
 const run=b.move(alongX(b,b.cyl(Db,Lr)),-Lr/2,0,0);
 const br=b.move(b.turn(b.cyl(r3(OD*1.1),r3(OD*2.1)),135,0,1,0),0,0,0);
 let body=b.union(run,br);
 const capPos=[OD*2.1*Math.SQRT1_2,-OD*2.1*Math.SQRT1_2].map(r3);
 body=b.union(body,b.move(b.turn(b.cyl(r3(OD*1.35),r3(OD*.5)),135,0,1,0),capPos[0],0,capPos[1]));
 const endD=flanged&&dn&&DN16[dn]?DN16[dn][0]:r3(OD*1.45),endL=flanged?r3(Math.max(14,DN16[dn]?.[5]??16)):r3(OD*.6);
 const end=flanged?alongX(b,b.cyl(endD,endL)):alongX(b,b.extrude(endL,hexagon(endD)));
 body=b.union(body,b.group([b.move(end,-Lr/2-endL+.01,0,0),b.move(end,Lr/2-.01,0,0)]));
 body=named(b,b.cut(body,b.group([b.move(alongX(b,b.cyl(r3(OD*.8),Lr+2*endL+2)),-Lr/2-endL-1,0,0),b.turn(b.cyl(r3(OD*.85),r3(OD*2.1)),135,0,1,0)])),'Y strainer body with screen leg');
 return ok(b.done(body),'Y strainer '+(dn?'DN'+dn:'G'+(size??'1')),['Run Ø'+fmt(Db)+' × '+fmt(Lr)+' along X with '+(flanged?'flanged':'hex')+' ends, 45° screen leg with cap.','The screen is not modelled.']);
}
function heatExchanger(t){
 const x=dims2(t),D=x?x[0]:diameterIn(t)??200,L=x?x[1]:lengthIn(t)??r3(D*5);
 if(D<50||D>1500||L<D*1.5||L>10000)return ask('A shell-and-tube exchanger here has a shell Ø50–1500 mm and a length of at least 1.5 × Ø.');
 const fl=r3(D*1.22),ft=r3(Math.max(10,D*.06)),hd=r3(D*.35),noz=r3(D*.3),b=builderFor(t);
 const hp=[...Array(9)].map((_,i)=>{const a=i/8*Math.PI/2;return [r3(D/2*Math.cos(a)),r3(hd*Math.sin(a))]});
 let body=b.revolve([...hp.map(([r,z])=>[r,-ft-z]).reverse().slice(0,-1),[D/2,-ft],[fl/2,-ft],[fl/2,0],[D/2,0],[D/2,L],[fl/2,L],[fl/2,L+ft],[D/2,L+ft],...hp.slice(1).map(([r,z])=>[r,L+ft+z])]);
 // nozzles: built along +Z from radius r0, then laid along -X (up once the shell lies along X) or +X (down)
 const nz=r0=>b.union(b.cyl(noz,r3(D/2+D*.35-r0),0,0,r0),b.cyl(r3(noz*1.6),r3(Math.max(8,D*.04)),0,0,r3(D/2+D*.35-Math.max(8,D*.04))));
 const up=r0=>b.turn(nz(r0),-90,0,1,0);
 body=b.union(body,b.group([b.move(up(D/2-2),0,0,L*.12),b.move(b.turn(nz(D/2-2),90,0,1,0),0,0,L*.88),b.move(up(0),0,0,-ft-hd*.5),b.move(up(0),0,0,L+ft+hd*.5)]));
 const shell=b.move(b.turn(named(b,body,'Shell, flanges, heads and 4 nozzles'),90,0,1,0),0,0,r3(D*.85));
 const saddle=b.box(r3(D*.25),r3(D*.9),r3(D*.5),L*.2,0,0);
 const saddles=named(b,b.add('linearPattern',[2,L*.6,0,0],[saddle]),'2 saddles');
 return ok(b.done(b.group([shell,saddles])),'Shell-and-tube heat exchanger Ø'+fmt(D)+' × '+fmt(L),['Shell Ø'+fmt(D)+' × '+fmt(L)+' along X, body flanges Ø'+fmt(fl)+', elliptical heads, 2 shell and 2 channel nozzles Ø'+fmt(noz)+', 2 saddles.','Outer envelope only: tube bundle and baffles are not modelled.']);
}
function pressureTank(t){
 const x=dims2(t),D=x?x[0]:diameterIn(t)??sizeAfter(t,'rezervor\\w*(?: cilindric\\w*)?|vas\\w* (?:sub presiune|de presiune)|butelie|recipient\\w*|pressure vessel|tank')??400,L=x?x[1]:lengthIn(t)??heightIn(t)??r3(D*2);
 if(D<50||D>4000||L<10||L>20000)return ask('A tank here is Ø50–4000 mm.');
 const tw=thickIn(t)??r3(Math.max(2,D*.01)),a=D/2,hb=D/4,horiz=/\borizontal\w*|horizontal|culcat\b/.test(t),b=builderFor(t),k=10;
 if(tw*4>=D)return ask('The wall is too thick for this diameter.');
 const ell=(A,B,z0,up)=>[...Array(k+1)].map((_,i)=>{const th=i/k*Math.PI/2;return [r3(A*Math.cos(th)),r3(z0+(up?1:-1)*B*Math.sin(th))]});
 const outer=[...ell(a,hb,0,false).reverse(),...ell(a,hb,L,true)],inner=[...ell(a-tw,hb-tw,L,true).reverse(),...ell(a-tw,hb-tw,0,false)];
 let body=named(b,b.revolve([...outer,...inner]),'Shell with 2:1 elliptical heads, wall '+fmt(tw));
 const noz=r3(Math.max(20,D*.12));
 body=named(b,b.union(body,b.cut(b.cyl(noz,r3(D*.08+20),0,0,L+hb-tw-1),b.cyl(noz-2*tw,D*.08+22,0,0,L+hb-tw-2))),'Vessel with top nozzle Ø'+fmt(noz));
 let all;
 if(horiz){const v=b.move(b.turn(body,90,0,1,0),0,0,r3(D*.85));
  const saddle=b.box(r3(D*.25),r3(D*.85),r3(D*.5),L*.2,0,0);
  all=b.group([v,named(b,b.add('linearPattern',[2,L*.6,0,0],[saddle]),'2 saddles')])}
 else{const leg=b.cyl(r3(Math.max(20,D*.08)),r3(hb+D*.35),a*.75,0,-hb-D*.35);all=b.move(b.group([body,named(b,ringOf(b,leg,D>=800?4:3),'Legs')]),0,0,r3(hb+D*.35))}
 return ok(b.done(all),'Pressure vessel Ø'+fmt(D)+' × '+fmt(L),['Cylindrical shell Ø'+fmt(D)+' × '+fmt(L)+', 2:1 elliptical heads, wall '+fmt(tw)+' mm (hollow), top nozzle, '+(horiz?'2 saddles (horizontal)':'legs (vertical; say “orizontal” for saddles)')+'.','Wall thickness is illustrative, not a pressure design (EN 13445 / ASME VIII).']);
}
function flangedPipe(t){
 const dn=get(t,/\bdn\s*(\d{2,3})\b/)??50,row=DN16[dn];if(!row)return ask('Flanged pipes here: DN'+Object.keys(DN16).join(', DN')+'.');
 const [D,K,n,hd,OD,T]=row,wt=r3(Math.max(2,OD*.05)),ri=OD/2-wt,b=builderFor(t);
 const flangeZ=b.cut(b.cyl(D,T),b.group([b.cyl(2*ri,T+2,0,0,-1),ringOf(b,b.cyl(hd,T+2,K/2,0,-1),n)]));
 if(/\bcot\w*|elbow|curb\w*/.test(t)){
  const ang=get(t,new RegExp(NUM+'\\s*(?:grade|deg|°|grd)'))??90,Rb=r3(OD*1.5),big=Rb+OD*2;
  if(ang<15||ang>90)return ask('Flanged elbows here are 15–90°.');
  let bend=b.cut(b.revolve(circlePts(OD/2,40,Rb,0)),b.revolve(circlePts(ri,40,Rb,0)));
  bend=b.cut(bend,b.extrude(OD+2,[[0,0],[big*Math.cos(ang*Math.PI/180),big*Math.sin(ang*Math.PI/180)],[-big,big],[-big,-big],[big,-big],[big,0]],-OD/2-1));
  const f1=b.move(b.turn(flangeZ,90,1,0,0),Rb,0,0),f2=b.turn(b.move(b.turn(flangeZ,-90,1,0,0),Rb,0,0),ang,0,0,1);
  return ok(b.done(named(b,b.union(b.union(bend,f1),f2),'Bend with 2 flanges')),'Flanged elbow '+fmt(ang)+'° DN'+dn,['Pipe Ø'+OD+' × '+fmt(wt)+', bend radius '+fmt(Rb)+' (1.5 D), 2 PN16 flanges Ø'+D+' × '+T+' with '+n+' × Ø'+hd+' on Ø'+K+'.'])}
 const L=lengthIn(t)??500;if(L<3*T||L>12000)return ask('A flanged pipe here is '+3*T+'–12000 mm long.');
 const pipe=b.revolve([[ri,0],[OD/2,0],[OD/2,L],[ri,L]]);
 return ok(b.done(named(b,b.union(b.union(pipe,flangeZ),b.move(flangeZ,0,0,L-T)),'Pipe spool with 2 flanges')),'Flanged pipe spool DN'+dn+' × '+fmt(L),['Pipe Ø'+OD+' × '+fmt(wt)+' × '+fmt(L)+' mm along Z with 2 PN16 flanges Ø'+D+' × '+T+', '+n+' × Ø'+hd+' on Ø'+K+'.']);
}

// structures
function zProfile(t){
 const x=dims3(t),h=x?x[0]:60,bf=x?x[1]:40,s=x?x[2]:3,L=lengthIn(t)??500,b=builderFor(t);
 if(s*3>=Math.min(h,bf)||L<10||L>12000)return ask('A Z profile needs h × b × t with t well below b, e.g. “profil Z 60x40x3 lungime 500”.');
 const pts=[[0,0],[bf,0],[bf,s],[s,s],[s,h],[s-bf,h],[s-bf,h-s],[0,h-s]];
 return ok(b.done(named(b,b.extrude(L,shiftPts(pts,-s/2,-h/2)),'Z section')),'Z profile '+fmt(h)+' × '+fmt(bf)+' × '+fmt(s),['Web '+fmt(h)+', flanges '+fmt(bf)+', thickness '+fmt(s)+' mm, '+fmt(L)+' mm long along Z (sharp corners).']);
}
function omegaProfile(t){
 const x=dims3(t),a=x?x[0]:sizeAfter(t,'profil\\w* omega|omega profile|hat (?:profile|section)')??30,h=x?x[1]:r3(a*.6),s=x?x[2]:thickIn(t)??r3(Math.max(1,a*.05)),f=r3(a*.5),W=a+2*f,L=lengthIn(t)??500,b=builderFor(t);
 if(s*3>=Math.min(a,h)||L<10||L>12000)return ask('An omega (hat) profile needs top width × height × thickness, e.g. “profil omega 30x20x1.5 lungime 500”.');
 const pts=[[-W/2,0],[-a/2+s,0],[-a/2+s,h-s],[a/2-s,h-s],[a/2-s,0],[W/2,0],[W/2,s],[a/2,s],[a/2,h],[-a/2,h],[-a/2,s],[-W/2,s]];
 return ok(b.done(named(b,b.extrude(L,pts),'Hat section')),'Omega (hat) profile '+fmt(a)+' × '+fmt(h)+' × '+fmt(s),['Top '+fmt(a)+', height '+fmt(h)+', flanges '+fmt(f)+', thickness '+fmt(s)+' mm, '+fmt(L)+' mm long along Z.']);
}
function basePlate(t){
 const x=dims3(t),L=x?x[0]:300,W=x?x[1]:L,T=x?x[2]:thickIn(t)??20,hd=get(t,/gaur\w*\s*(?:de\s*)?(\d+(?:\.\d+)?)/)??22;
 if(L<80||W<80||L>2000||W>2000||T<5||T>100)return ask('A column base plate here is 80–2000 mm per side and 5–100 mm thick.');
 const C=r3(Math.min(L,W)*.45),cw=r3(Math.max(4,C*.06)),Hc=r3(Math.max(150,C*1.5)),e=r3(Math.max(hd*1.6,30)),gt=r3(Math.max(8,T*.6)),gl=r3(Math.min(L,W)/2-C/2-4),gh=r3(Math.min(Hc*.7,gl*1.4)),sn=r3(Math.min(12,gl*.3,gh*.3)),b=builderFor(t);
 if(gl<10||Math.min(L,W)/2-e-hd/2<C/2+gt)return ask('The plate is too small for a column, gussets and 4 holes; make it larger.');
 let body=b.box(L,W,T);
 body=b.union(body,b.cut(b.box(C,C,Hc,0,0,T-.01),b.box(C-2*cw,C-2*cw,Hc+2,0,0,T)));
 const gus=b.move(b.turn(b.extrude(gt,[[0,0],[gl,0],[gl,sn],[sn,gh],[0,gh]]),90,1,0,0),C/2-.01,gt/2,T-.01);
 body=named(b,b.union(body,ringOf(b,gus,4)),'Plate, column stub '+fmt(C)+' × '+fmt(cw)+' and 4 gussets');
 const hole=b.cyl(hd,T+2,-L/2+e,-W/2+e,-1);
 body=named(b,b.cut(body,b.add('linearPattern',[2,0,W-2*e,0],[b.add('linearPattern',[2,L-2*e,0,0],[hole])])),'4 anchor holes Ø'+fmt(hd));
 return ok(b.done(body),'Column base plate '+fmt(L)+' × '+fmt(W)+' × '+fmt(T),['Plate '+fmt(L)+' × '+fmt(W)+' × '+fmt(T)+' with 4 anchor holes Ø'+fmt(hd)+' at '+fmt(e)+' mm from the edges, square hollow column stub '+fmt(C)+' × '+fmt(cw)+' × '+fmt(Hc)+', 4 gussets '+fmt(gt)+' mm.','Welds are not modelled.']);
}
function gusset(t){
 const x=dims3(t),A=x?x[0]:100,B=x?x[1]:A,T=x?x[2]:thickIn(t)??8,b=builderFor(t);
 if(A<20||B<20||A>1000||B>1000||T<2||T>60)return ask('A gusset here is 20–1000 mm per leg and 2–60 mm thick.');
 const sn=r3(Math.min(A,B)*.12),c=r3(Math.min(A,B)*.1);
 const body=b.turn(b.extrude(T,[[sn,0],[A,0],[A,c],[c,B],[0,B],[0,sn]],-T/2),90,1,0,0);
 return ok(b.done(named(b,body,'Triangular gusset')),'Triangular gusset '+fmt(A)+' × '+fmt(B)+' × '+fmt(T),['Legs '+fmt(A)+' and '+fmt(B)+', thickness '+fmt(T)+' mm, weld snipe '+fmt(sn)+' mm in the corner, flat end '+fmt(c)+' mm; stands in the XZ plane.']);
}
function truss(t){
 const x=dims2(t),L=x?x[0]:lengthIn(t)??1200,H=x?x[1]:heightIn(t)??r3(L*.25),N=clamp(2*Math.round((get(t,/(\d+)\s*(?:panouri|campuri|panels|ochiuri)\b/)??6)/2),2,10),w=r3(Math.max(10,Math.min(L,H)*.05)),T=thickIn(t)??w,b=builderFor(t);
 if(L<200||L>30000||H<50||H>L)return ask('A truss here is 200–30000 mm long with a height below its span.');
 const pan=L/N,y=xx=>xx<=L/2?H*xx/(L/2):H*(L-xx)/(L/2),holes=[];
 const inset=tri=>{const [A,B,C]=tri,la=Math.hypot(B[0]-C[0],B[1]-C[1]),lb=Math.hypot(A[0]-C[0],A[1]-C[1]),lc=Math.hypot(A[0]-B[0],A[1]-B[1]),p=la+lb+lc,I=[(la*A[0]+lb*B[0]+lc*C[0])/p,(la*A[1]+lb*B[1]+lc*C[1])/p],area=Math.abs((B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]))/2,r=2*area/p,k=(r-w/2)/r;return k>.15?tri.map(([px,py])=>[r3(I[0]+(px-I[0])*k),r3(I[1]+(py-I[1])*k)]):null};
 for(let i=0;i<N/2;i++){const x0=i*pan,x1=(i+1)*pan;
  for(const tri of [[[x0,0],[x1,0],[x1,y(x1)]],i?[[x0,0],[x1,y(x1)],[x0,y(x0)]]:null]){const h=tri&&inset(tri);if(h)holes.push(b.extrude(T+2,h))}}
 if(!holes.length)return ask('The members are too wide for this truss; give a larger height or fewer panels.');
 const left=b.group(holes),right=b.move(b.turn(left,180,0,1,0),L,0,T+2);
 let body=b.cut(b.extrude(T,[[0,0],[L,0],[L/2,H]],1),b.group([left,right]));
 body=named(b,b.move(b.turn(body,90,1,0,0),-L/2,r3(T/2+1),0),'Truss with '+2*holes.length+' openings');
 return ok(b.done(body),'Triangular truss '+fmt(L)+' × '+fmt(H),['Span '+fmt(L)+', height '+fmt(H)+', '+N+' panels with verticals and diagonals, members '+fmt(w)+' mm wide, '+fmt(T)+' mm thick; one plate in the XZ plane.','Members are flat bars cut from one plate, not separate sections.']);
}
function splicePlate(t){
 const x=dims3(t),L=x?x[0]:200,W=x?x[1]:80,T=x?x[2]:thickIn(t)??10,n=clamp(2*Math.round((get(t,/(\d+)\s*(?:gauri|holes|suruburi|bolts)\b/)??4)/2),2,12),given=get(t,/gaur\w* de\s*(\d+(?:\.\d+)?)/),b=builderFor(t);
 if(L<40||W<20||L>2000||W>500||T<2||T>60)return ask('A splice plate here is 40–2000 × 20–500 × 2–60 mm.');
 // largest standard clearance hole that fits (13/17 mm for M12/M16 down to 5.5 for M5) unless a size was given
 const fit=hd=>{const rows=W>=hd*5&&n%4===0?2:1,cols=n/rows/2,e=r3(Math.max(hd*1.5,Math.min(20,hd*2))),gap=e,px=cols>1?(L/2-gap-e)/(cols-1):0,py=rows>1?W-2*e:0;return (cols>1&&px<hd*2.4||rows>1&&py<hd*2.4||L/2-gap-e<0||W<hd*2.4)?null:{hd,rows,cols,e,gap,px,py}};
 const g=given?fit(given):[...(T<=8?[13]:[17,13]),11,9,6.6,5.5].map(fit).find(Boolean);
 if(!g)return ask('The holes do not fit; use a longer plate or fewer holes.');
 const {hd,rows,cols,e,gap,px,py}=g;
 const pos=[];for(const s of [-1,1])for(let c=0;c<cols;c++)for(let r=0;r<rows;r++)pos.push([s*(gap+c*px),rows>1?-py/2+r*py:0,0]);
 const body=b.cutAt(b.box(L,W,T),b.cyl(hd,T+2,0,0,-1),pos);
 return ok(b.done(named(b,body,'Splice plate')),'Splice plate '+fmt(L)+' × '+fmt(W)+' × '+fmt(T),[n+' holes Ø'+fmt(hd)+' in '+rows+' row(s), '+n/2+' each side of the joint line, edge distance '+fmt(e)+' mm.']);
}
function cantilever(t){
 const L=sizeAfter(t,'consol\\w*|cantilever bracket|bracket')??lengthIn(t)??200,n=clamp(get(t,/(\d+)\s*(?:gauri|holes)\b/)??2,1,6),T=thickIn(t)??r3(Math.max(5,L*.04)),W=widthIn(t)??r3(Math.max(30,L*.35)),b=builderFor(t);
 if(L<40||L>2000)return ask('A cantilever bracket here is 40–2000 mm long.');
 const Hp=r3(L*.8),hd=r3(Math.max(6,T*1.3)),e=r3(Math.max(hd*1.6,15));
 let body=b.union(b.box(T,W,Hp,T/2,0,0),b.box(L,W,T,L/2,0,Hp-T));
 body=b.union(body,b.turn(b.extrude(T,[[T-.01,0],[T-.01,Hp-T+.01],[L*.85,Hp-T+.01],[L*.85,Hp-T-Math.max(10,T*2)],[T+Math.max(10,T*2),0]],-T/2),90,1,0,0));
 const zs=n===1?[Hp*.4]:[...Array(n)].map((_,i)=>e+i*(Hp-T-2*e)/(n-1));
 body=named(b,b.cutAt(body,alongX(b,b.cyl(hd,T+2)),zs.map(z=>[-1,0,z])),'Wall plate, arm and brace with '+n+' holes');
 body=b.cut(body,b.cyl(hd,T+2,L-e,0,Hp-T-1));
 return ok(b.done(body),'Cantilever bracket '+fmt(L),['Arm '+fmt(L)+' × '+fmt(W)+' × '+fmt(T)+', wall plate '+fmt(Hp)+' high with '+n+' holes Ø'+fmt(hd)+', triangular brace, 1 load hole at the arm end.']);
}
function weldedFrame(t){
 const x=dims2(t),A=x?x[0]:600,B=x?x[1]:400,tube=t.match(/\bteav\w*\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?(?:\s*x\s*(\d+(?:\.\d+)?))?/),s=tube?+tube[1]:30,wt=tube&&tube[3]?+tube[3]:r3(Math.max(1.5,s*.07)),H=numAfter(t,'cu picioare(?: de)?|picioare(?: de)?|inaltime|legs?')??null,b=builderFor(t);
 if(A<s*4||B<s*4||A>6000||B>6000||s<10||s>200||wt*3>=s)return ask('A frame here is at least 4 tube sizes per side, tube 10–200 mm.');
 const tubeAlongX=len=>b.cut(b.box(len,s,s),b.box(len+2,s-2*wt,s-2*wt,0,0,wt));
 const tubeAlongY=len=>b.cut(b.box(s,len,s),b.box(s-2*wt,len+2,s-2*wt,0,0,wt));
 const lx=tubeAlongX(A),ly=tubeAlongY(B-2*s);
 const parts=[b.move(lx,0,B/2-s/2,0),b.move(lx,0,-B/2+s/2,0),b.move(ly,A/2-s/2,0,0),b.move(ly,-A/2+s/2,0,0)];
 let frame=named(b,b.group(parts),'Rectangular frame of 4 tubes');
 if(H){const leg=b.cut(b.box(s,s,H),b.box(s-2*wt,s-2*wt,H+2,0,0,-1));frame=b.group([b.move(frame,0,0,H),named(b,b.group([[1,1],[1,-1],[-1,1],[-1,-1]].map(([i,j])=>b.move(leg,i*(A/2-s/2),j*(B/2-s/2),0))),'4 legs '+fmt(H))])}
 return ok(b.done(frame),'Welded frame '+fmt(A)+' × '+fmt(B),['Square tube '+fmt(s)+' × '+fmt(s)+' × '+fmt(wt)+', outer size '+fmt(A)+' × '+fmt(B)+(H?', 4 legs '+fmt(H)+' mm':'')+'; butt joints, welds not modelled. Say “cu picioare 400” for legs.']);
}

// transmission extras
function tensioner(t){
 const Dp=diameterIn(t)??sizeAfter(t,'tensionar\\w*|intinzator\\w*|rola de intindere|tensioner|idler')??40,chain=/\blant\w*|chain\b/.test(t);
 if(Dp<15||Dp>200)return ask('Tensioner idlers here are Ø15–200 mm.');
 const W=r3(Dp*.3+4),La=r3(Dp*1.6),Wa=r3(Dp*.55),ta=r3(Math.max(5,Dp*.12)),bore=r3(Dp*.25),b=builderFor(t);
 let arm=b.extrude(ta,shiftPts(stadium(La+Wa,Wa),La/2,0));
 arm=named(b,b.cut(b.union(arm,b.cyl(r3(Wa*.8),ta+8,0,0,-8)),b.cyl(bore,ta+10,0,0,-9)),'Pivot arm with bush');
 const fl=chain?0:r3(Dp*.06);
 const idler=b.move(b.revolve(fl>0?[[bore/2,0],[Dp/2+fl,0],[Dp/2+fl,1.5],[Dp/2,1.5],[Dp/2,W-1.5],[Dp/2+fl,W-1.5],[Dp/2+fl,W],[bore/2,W]]:[[bore/2,0],[Dp/2,0],[Dp/2,W],[bore/2,W]]),La,0,ta+1);
 const axle=b.cyl(bore,W+ta+2,La,0,0);
 return ok(b.done(b.group([arm,named(b,idler,chain?'Idler roller':'Flanged idler pulley'),named(b,axle,'Axle')])),(chain?'Chain':'Belt')+' tensioner',['Arm '+fmt(La)+' mm between pivot and idler, '+(chain?'plain idler roller':'flanged idler')+' Ø'+fmt(Dp)+' × '+fmt(W)+', bore Ø'+fmt(bore)+'. The spring is not modelled.']);
}
function spurGearInto(b,z,m,W,z0=0,hubD=0,hubL=0){
 const d=m*z,ra=d/2+m,c=Math.min(m*.5,W/8),pts=[[0,z0],[ra-c,z0],[ra,z0+c],[ra,z0+W-c],[ra-c,z0+W]];
 if(hubL>0)pts.push([hubD/2,z0+W],[hubD/2,z0+W+hubL],[0,z0+W+hubL]);else pts.push([0,z0+W]);
 const blank=b.revolve(pts);
 return b.cut(blank,ringOf(b,b.extrude(W+2,gapPts(d,m,ra+1),z0-1),z));
}
function hubGear(t){
 const z=teethIn(t)??20,m=moduleIn(t)??2,W=widthIn(t)??thickIn(t)??r3(Math.max(8,m*8));
 if(!Number.isInteger(z)||z<10||z>80||m<.5||m>8)return ask('A spur gear with hub here has 10–80 teeth and module 0.5–8.');
 const d=m*z,rf=d/2-1.25*m,hubD=r3(Math.min(2*rf-4,Math.max(m*8,d*.55))),hubL=r3(Math.max(8,W*.9)),bore=boreIn(t)??r3(Math.max(5,Math.round(hubD*.45))),b=builderFor(t);
 if(bore>=hubD-6)return ask('The bore is too large for this gear hub.');
 let body=named(b,spurGearInto(b,z,m,W,0,hubD,hubL),z+' teeth and hub Ø'+fmt(hubD));
 body=boreKey(b,body,bore,W+hubL);
 const Ms=METRIC[bore<=10?4:bore<=20?5:6];
 body=named(b,b.cut(body,b.move(alongX(b,b.cyl(Ms.tap,hubD/2+1)),0,0,W+hubL/2)),'Radial set-screw hole');
 return ok(b.done(body),'Spur gear with hub, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d)+', tip Ø'+fmt(d+2*m)+', face '+fmt(W)+', hub Ø'+fmt(hubD)+' × '+fmt(hubL)+', bore Ø'+fmt(bore)+' with keyway and set-screw hole.','Involute teeth, 20° pressure angle.']);
}
function doubleGear(t){
 const zs=t.match(/(\d+)\s*(?:si|\/|,|-|\+)\s*(\d+)\s*(?:dinti|teeth|z)\b/),z1=zs?+zs[1]:20,z2=zs?+zs[2]:40,m=moduleIn(t)??2,W=widthIn(t)??r3(Math.max(8,m*7));
 if(z1<10||z2<10||z1>100||z2>100||m<.5||m>6)return ask('A double (cluster) gear here has 10–100 teeth on each gear and module 0.5–6.');
 const b=builderFor(t),d1=m*z1,d2=m*z2,ra1=d1/2+m,ra2=d2/2+m,bore=boreIn(t)??r3(Math.max(6,Math.round(Math.min(d1,d2)*.25)));
 let blank=b.revolve([[0,0],[ra1,0],[ra1,W],[ra2,W],[ra2,2*W],[0,2*W]]);
 blank=b.cut(blank,ringOf(b,b.extrude(W+1,gapPts(d1,m,ra1+1),-1),z1));
 blank=named(b,b.cut(blank,ringOf(b,b.extrude(W+1,gapPts(d2,m,ra2+1),W+.01),z2)),z1+' + '+z2+' teeth');
 const body=boreKey(b,blank,bore,2*W);
 return ok(b.done(body),'Double (cluster) gear '+z1+' / '+z2+' teeth, module '+fmt(m),['Gears Ø'+fmt(d1)+' and Ø'+fmt(d2)+' (pitch), each '+fmt(W)+' mm wide, ratio '+fmt(z2/z1)+', bore Ø'+fmt(bore)+' with keyway.','Involute teeth, 20° pressure angle.']);
}
function herringbone(t){
 const z=teethIn(t)??30,m=moduleIn(t)??2,beta=numAfter(t,'unghi\\w*|beta|helix angle')??25,W=widthIn(t)??thickIn(t)??r3(Math.max(16,m*12));
 if(!Number.isInteger(z)||z<10||z>55||m<.5||m>8)return ask('A herringbone gear here has 10–55 teeth and module 0.5–8.');
 const cb=Math.cos(beta*Math.PI/180),d=r3(m*z/cb),ra=d/2+m,b=builderFor(t),bore=boreIn(t)??r3(Math.max(6,Math.round(d*.25)));
 let blank=b.revolve([[0,0],[ra-m*.5,0],[ra,m*.5],[ra,W-m*.5],[ra-m*.5,W],[0,W]]);
 // RC38: two true helical halves of opposite hand meeting in the middle
 const pts=gapPts(d,m/cb,ra+1,4),tw=r3((W/2+1)*Math.tan(beta*Math.PI/180)/(d/2)*180/Math.PI);
 const gA=b.twist(W/2+1,tw,1,pts,-1),gB=b.twist(W/2+1,-tw,1,rotPts(pts,tw),W/2);
 blank=b.cut(blank,ringOf(b,named(b,b.union(gA,gB),'V-shaped helical gap'),z));
 blank=named(b,b.cut(blank,b.revolve([[d/2-1.4*m,W/2-m*.6],[ra+1,W/2-m*.6],[ra+1,W/2+m*.6],[d/2-1.4*m,W/2+m*.6]])),z+' V-teeth with centre groove');
 return ok(b.done(boreKey(b,blank,bore,W)),'Herringbone gear, '+z+' teeth, module '+fmt(m),['Pitch Ø'+fmt(d)+', helix ±'+fmt(beta)+'°, face '+fmt(W)+' mm with a centre relief groove, bore Ø'+fmt(bore)+' with keyway.','Involute teeth; both halves follow a true helix of opposite hand.']);
}
function gearPump(t){
 const z=clamp(teethIn(t)??12,8,20),m=moduleIn(t)??2.5,W=widthIn(t)??r3(m*8),b=builderFor(t);
 if(m<1||m>6)return ask('Gear pumps here use module 1–6.');
 const d=m*z,ra=d/2+m,a=d,cl=.3,L=r3(a+2*ra+24),Wb=r3(2*ra+24),Hb=r3(W+16);
 let hous=b.box(L,Wb,Hb,a/2,0,-8);
 hous=b.cut(hous,b.add('linearPattern',[2,a,0,0],[b.cyl(2*ra+2*cl,W+.5)]));
 const port=r=>b.move(b.turn(b.cyl(r3(m*5),Wb/2+1),r,1,0,0),a/2,0,W/2);
 hous=named(b,b.cut(hous,b.group([port(-90),port(90)])),'Housing with figure-8 chamber and 2 ports');
 const g1=named(b,b.cut(spurGearInto(b,z,m,W),b.cyl(r3(m*4),W+2,0,0,-1)),'Drive gear');
 const g2=named(b,b.move(b.turn(g1,180/z,0,0,1),a,0,0),'Idler gear');
 return ok(b.done(b.group([hous,g1,g2])),'External gear pump, '+z+' teeth, module '+fmt(m),['Two '+z+'-tooth gears (Ø'+fmt(2*ra)+' tip, '+fmt(W)+' wide) at '+fmt(a)+' mm centres in a housing '+fmt(L)+' × '+fmt(Wb)+' × '+fmt(Hb)+' with inlet and outlet ports.','The housing is shown without its cover plate and seals; straight-flank teeth.']);
}
function gearboxHousing(t){
 const x=dims3(t),L=x?x[0]:240,W=x?x[1]:150,H=x?x[2]:160,tw=thickIn(t)??r3(Math.max(6,Math.min(L,W,H)*.05)),b=builderFor(t);
 if(L<80||W<60||H<60||L>2000||W>1500||H>1500)return ask('A gearbox housing here is at least 80 × 60 × 60 mm.');
 const zs=r3(H*.55),Db=r3(Math.min(W,H)*.42),fl=r3(Math.max(12,tw*2)),ft=r3(Math.max(8,tw*1.4)),dx=r3(L*.48);
 let body=b.cut(b.box(L,W,H),b.box(L-2*tw,W-2*tw,H-2*tw,0,0,tw));
 body=b.union(body,b.box(L+2*fl,W+2*fl,ft,0,0,zs-ft/2));
 const along=dia=>b.add('linearPattern',[2,dx,0,0],[b.move(b.turn(b.cyl(dia,W+20),-90,1,0,0),-dx/2,-W/2-10,zs)]);
 body=b.union(body,along(r3(Db+2*tw)));
 body=named(b,b.cut(body,along(r3(Db*.62))),'Split housing with 2 bearing bosses');
 const hx=L/2+fl/2,hy=W/2+fl/2;
 body=named(b,b.cut(body,b.add('linearPattern',[2,0,2*hy,0],[b.add('linearPattern',[3,hx,0,0],[b.cyl(r3(Math.max(9,fl*.55)),ft+2,-hx,-hy,zs-ft/2-1)])])),'6 split-flange bolt holes');
 body=b.union(body,b.add('linearPattern',[2,0,W+fl*.6,0],[b.box(L+2*fl,r3(fl*1.6),ft,0,-W/2-fl*.3,0)]));
 body=named(b,b.cut(body,b.add('linearPattern',[2,0,W+fl*1.2,0],[b.add('linearPattern',[2,L,0,0],[b.cyl(r3(fl*.6),ft+2,-L/2,-W/2-fl*.6,-1)])])),'2 feet with 4 holes');
 return ok(b.done(body),'Gearbox housing '+fmt(L)+' × '+fmt(W)+' × '+fmt(H),['Closed shell, wall '+fmt(tw)+', split flange at '+fmt(zs)+' mm with 6 bolts, 2 shaft bores Ø'+fmt(Db*.62)+' on bosses '+fmt(dx)+' mm apart (along Y), 2 feet.','One body: the cover is not separated.']);
}
function craneWheel(t){
 const D=diameterIn(t)??sizeAfter(t,'roat\\w* (?:de )?(?:pod rulant|macara|rulare)|crane wheel|rail wheel')??250,W=widthIn(t)??r3(D*.28);
 if(D<80||D>1000)return ask('Crane wheels here are Ø80–1000 mm.');
 const f=r3(D*.06),tf=r3(Math.max(8,D*.05)),bore=boreIn(t)??r3(D*.3),hubL=r3(W+2*tf+10),b=builderFor(t);
 const ri=r3(bore*.3),body=b.revolve([[ri,-5],[D*.28,-5],[D*.28,0],[D/2+f,0],[D/2+f,tf],[D/2,tf+3],[D/2,tf+W-3],[D/2+f,tf+W],[D/2+f,2*tf+W],[D*.28,2*tf+W],[D*.28,hubL-5],[ri,hubL-5]]);
 return ok(b.done(boreKey(b,named(b,b.move(body,0,0,5),'Double-flanged wheel'),bore,hubL)),'Crane wheel Ø'+fmt(D),['Tread Ø'+fmt(D)+' × '+fmt(W)+', 2 flanges '+fmt(f)+' high, hub '+fmt(hubL)+' mm, bore Ø'+fmt(bore)+' with keyway.']);
}

// seals, washers, nuts, small fasteners
function shaftSeal(t){
 const x=dims3(t),d=x?x[0]:boreIn(t)??20,D=x?x[1]:outerIn(t)??d+15,B=x?x[2]:widthIn(t)??7;
 if(D-d<4||B<3||D>400)return ask('Radial shaft seals here: d × D × b, e.g. “simering 20x35x7”.');
 const w=(D-d)/2,b=builderFor(t);
 const body=b.revolve([[D/2,0],[D/2,B],[d/2+w*.55,B],[d/2+w*.55,B*.45],[d/2+w*.2,B*.3],[d/2,B*.12],[d/2+w*.06,0]]);
 const spr=b.revolve(circlePts(r3(Math.max(.4,w*.1)),12,d/2+w*.32,r3(B*.42)));
 return ok(b.done(b.group([named(b,body,'Seal body with lip'),named(b,spr,'Garter spring')])),'Radial shaft seal '+fmt(d)+' × '+fmt(D)+' × '+fmt(B),['Lip seal for a Ø'+fmt(d)+' shaft in a Ø'+fmt(D)+' bore, '+fmt(B)+' mm wide, with garter spring (DIN 3760 type A, simplified section).']);
}
function lockWasher(t){
 const M=metricOr(t,8),d=M.d,d1=r3(d+.2),d2=r3(d*1.8+.6),s=r3(Math.max(.6,d*.25)),g=r3(Math.max(.5,d*.12)),b=builderFor(t);
 const body=b.cut(b.revolve([[d1/2,0],[d2/2,0],[d2/2,s],[d1/2,s]]),b.move(b.turn(b.box(d2,g,s+2,d2/2,0,-1),20,0,0,1),0,0,0));
 return ok(b.done(named(b,body,'Split ring')),'M'+d+' spring lock washer (DIN 127 style)',['Ø'+fmt(d1)+' / Ø'+fmt(d2)+' × '+fmt(s)+' mm with a '+fmt(g)+' mm split; the helical twist is not modelled.']);
}
function toothedWasher(t){
 const M=metricOr(t,8),d=M.d,d1=r3(d+.4),d2=r3(d*1.8+.6),s=r3(Math.max(.4,d*.1)),n=d<=5?8:d<=10?9:11,b=builderFor(t),gw=r3(Math.PI*d2/(2*n));
 const body=b.cut(b.revolve([[d1/2,0],[d2/2,0],[d2/2,s],[d1/2,s]]),ringOf(b,b.box(r3(d2*.2),gw,s+2,d2/2,0,-1),n));
 return ok(b.done(named(b,body,n+' external teeth')),'M'+d+' external tooth lock washer (DIN 6798 A style)',['Ø'+fmt(d1)+' / Ø'+fmt(d2)+' × '+fmt(s)+' mm with '+n+' teeth (flat, not twisted).']);
}
function sealingWasher(t){
 const M=metricOr(t,10),d=M.d,d2=r3(d+(d<=10?4:6)),s=d<=10?1:1.5,b=builderFor(t);
 return ok(b.done(named(b,ringBody(b,d,d2,s),'Sealing ring')),'M'+d+' sealing washer (DIN 7603 A style)',['Ø'+fmt(d)+' / Ø'+fmt(d2)+' × '+s+' mm (copper or aluminium).']);
}
function nutVariant(t,kind){
 const M=metricOf(t);if(!M)return ask('Give the nut size, e.g. “contrapiuliță M10” (M3–M24).');
 const b=builderFor(t),d=M.d;let body,title,note,h;
 if(kind==='jam'){h=r3(d*.5);body=tapped(b,hexNut(b,M,h),M,h);title='M'+d+' thin (jam) nut (ISO 4035)';note='Height '+fmt(h)+' mm, across flats '+M.s+'.'}
 else if(kind==='nylock'){h=r3(M.m);const dh=r3(d*.42);body=b.union(hexNut(b,M,h),b.revolve([[0,h-.01],[M.s*.47,h-.01],[M.s*.47,h+dh*.6],[M.s*.4,h+dh],[0,h+dh]]));body=b.cut(body,b.cyl(r3(d*.86),dh+2,0,0,h));body=tapped(b,body,M,h);title='M'+d+' nylon-insert lock nut (ISO 7040 style)';note='Hex '+M.s+' × '+fmt(h)+' with a '+fmt(dh)+' mm insert dome (insert bore Ø'+fmt(d*.86)+').'}
 else if(kind==='flange'){h=r3(M.m*1.1);const fd=r3(M.s*1.4),ft=r3(Math.max(1,d*.18));body=b.union(b.revolve([[0,0],[fd/2,0],[fd/2,ft*.4],[M.s*.47,ft],[0,ft]]),b.move(hexNut(b,M,h-ft),0,0,ft-.01));body=tapped(b,body,M,h);title='M'+d+' hex flange nut (ISO 4161 style)';note='Flange Ø'+fmt(fd)+', overall height '+fmt(h)+'.'}
 else if(kind==='castle'){h=r3(d*.8);const ch=r3(d*.45),sw=r3(Math.max(1.2,d*.25));body=b.union(hexNut(b,M,h),b.cyl(r3(M.s*.85),ch,0,0,h-.01));body=b.cut(body,b.cyl(r3(d+.4),ch+2,0,0,h));body=b.cut(body,ringOf(b,b.box(M.s+2,sw,ch+1,0,0,h+ch*.3),3));body=tapped(b,body,M,h);title='M'+d+' castle nut (DIN 935 style)';note='Hex '+M.s+' × '+fmt(h)+' with a crown '+fmt(ch)+' mm and 6 slots '+fmt(sw)+' mm for a cotter pin.'}
 else{h=r3(d*.8);const pd=r3(d*1.25),ph=r3(Math.max(.8,d*.15));body=b.union(b.move(hexNut(b,M,h),0,0,ph-.01),b.cyl(pd,ph,0,0,0));body=b.union(body,ringOf(b,b.move(b.add('sphere',[r3(Math.max(1,d*.22))]),r3(M.s*.4),0,ph),3));body=tapped(b,body,M,h+ph);title='M'+d+' hex weld nut (DIN 929 style)';note='Hex '+M.s+' × '+fmt(h)+', pilot Ø'+fmt(pd)+' and 3 weld projections.'}
 return ok(b.done(named(b,body,'Finished nut')),title,[note,wantsThread(t)?'Real internal thread.':'Plain tap-drill bore.']);
}
const SHOULDER={6:[10,4.5,5,9.5,3],8:[13,5.5,6,11,4],10:[16,7,8,13,5],12:[18,8,10,16,6],16:[24,10,12,18,8],20:[30,14,16,22,10]};
function shoulderBolt(t){
 const m=t.match(/(?<![\d.])(\d+)\s*x\s*(\d+(?:\.\d+)?)/),d=m?+m[1]:sizeAfter(t,'surub\\w* cu umar|shoulder (?:bolt|screw)')??8,L=m?+m[2]:lengthIn(t)??20,row=SHOULDER[d];
 if(!row)return ask('Shoulder bolts here (ISO 7379): shoulder Ø'+Object.keys(SHOULDER).join(', ')+' mm.');
 if(L<d*.5||L>d*15)return ask('The shoulder length must be '+fmt(d*.5)+'–'+fmt(d*15)+' mm.');
 const [dk,k,Md,lt,sk]=row,M={d:Md,...METRIC[Md]},b=builderFor(t),c=.4;
 let body=b.revolve([[0,0],[d/2-.5,0],[d/2,.5],[d/2,L],[dk/2-c,L],[dk/2,L+c],[dk/2,L+k],[0,L+k]]);
 body=b.cut(body,b.extrude(k*.7,hexagon(sk),L+k*.3+.01));
 body=b.union(b.move(body,0,0,0),studZ(b,M,lt,-lt+.01));
 return ok(b.done(named(b,body,'Head, shoulder and thread')),'Shoulder bolt Ø'+d+' × '+fmt(L)+' (ISO 7379)',['Shoulder Ø'+d+' × '+fmt(L)+', head Ø'+dk+' × '+k+' with hex socket '+sk+', thread M'+Md+' × '+lt+'.']);
}
const ST={2.9:1.1,3.5:1.3,3.9:1.3,4.2:1.4,4.8:1.6,5.5:1.8,6.3:1.8};
function selfTapping(t){
 const m=t.match(/(?<![\d.])(\d(?:\.\d)?)\s*x\s*(\d+(?:\.\d+)?)/),d0=m?+m[1]:4.2,L=m?+m[2]:lengthIn(t)??20,d=+Object.keys(ST).reduce((a,c)=>Math.abs(c-d0)<Math.abs(a-d0)?c:a);
 if(L<d*2||L>d*25)return ask('A self-tapping screw here is '+fmt(d*2)+'–'+fmt(d*25)+' mm long.');
 const p=r3(Math.min(ST[d],d/3.1)),dk=r3(d*2),k=r3(d*.7),core=r3(d-1.2*p),tip=r3(d*.9),lt=r3(Math.min(L-tip-p,MAX_THREAD_TURNS*p)),b=builderFor(t);
 let body=b.revolve([[0,0],[core/2*.3,0],[core/2,tip],[core/2,L],[dk/2,L],[dk/2,L+k*.6],[dk*.38,L+k],[0,L+k]]);
 body=b.union(body,b.thread(d,p,lt,tip));
 const sw=r3(d*.22),sl=r3(dk*.62);
 body=named(b,b.cut(body,b.group([b.box(sl,sw,k,0,0,L+k*.45),b.box(sw,sl,k,0,0,L+k*.45)])),'Pan head with cross recess');
 return ok(b.done(body),'Self-tapping screw ST'+d+' × '+fmt(L),['Pan head Ø'+fmt(dk)+' × '+fmt(k)+' with cross recess, tapping thread ST'+d+' (pitch '+fmt(p)+') over '+fmt(lt)+' mm, pointed tip; ISO 7049 style.']);
}
function rivet(t){
 const m=t.match(/(?<![\d.])(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/),d=m?+m[1]:4,L=m?+m[2]:lengthIn(t)??12,pop=/\bpop\b|\borb\w*|blind\b|\btubular\w*/.test(t),b=builderFor(t);
 if(d<1.5||d>20||L<d||L>d*12)return ask('Rivets here are Ø1.5–20 mm and 1–12 × Ø long.');
 if(pop){const df=r3(d*2),tf=r3(Math.max(.6,d*.3)),dm=r3(d*.55);
  const bodyR=b.revolve([[dm/2,-L],[d/2,-L],[d/2,0],[df/2,0],[df/2,tf],[dm/2,tf]]);
  const mand=b.revolve([[0,-L-1.2],[dm*.85,-L-1.2],[dm*.85,-L],[dm/2-.05,-L+.5],[dm/2-.05,tf+25],[0,tf+25]]);
  return ok(b.done(b.group([named(b,bodyR,'Rivet body'),named(b,mand,'Mandrel')])),'Blind (pop) rivet Ø'+fmt(d)+' × '+fmt(L),['Body Ø'+fmt(d)+' × '+fmt(L)+', flange Ø'+fmt(df)+' × '+fmt(tf)+', mandrel Ø'+fmt(dm)+' with its head below the body (before setting).'])}
 const dk=r3(d*1.75),k=r3(d*.6),pts=[[0,0],[d/2,0],[d/2,L]];for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;pts.push([r3(dk/2*Math.cos(a)),r3(L+k*Math.sin(a))])}
 return ok(b.done(named(b,b.revolve(pts.filter((p,i,arr)=>i===0||p[0]!==arr[i-1][0]||p[1]!==arr[i-1][1])),'Round-head rivet')),'Solid rivet Ø'+fmt(d)+' × '+fmt(L),['Round head Ø'+fmt(dk)+' × '+fmt(k)+', shank Ø'+fmt(d)+' × '+fmt(L)+' (DIN 660 style). Say “nit pop” for a blind rivet.']);
}
function clevisPin(t){
 const m=t.match(/(?<![\d.])(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/),d=m?+m[1]:10,L=m?+m[2]:lengthIn(t)??r3(d*4);
 if(d<3||d>50||L<d*1.5||L>d*15)return ask('Clevis pins here are Ø3–50 mm and 1.5–15 × Ø long.');
 const dk=r3(d*1.6+2),k=r3(Math.max(1,d*.35)),dh=r3(Math.max(.8,Math.round(d*.32*2)/2)),le=r3(Math.max(dh*1.6,d*.4)),c=Math.min(1,d*.1),b=builderFor(t);
 let body=b.revolve([[0,0],[d/2-c,0],[d/2,c],[d/2,L],[dk/2-c,L],[dk/2,L+c],[dk/2,L+k-c],[dk/2-c,L+k],[0,L+k]]);
 body=b.cut(body,b.move(alongX(b,b.cyl(dh,d+2)),-d/2-1,0,le));
 return ok(b.done(named(b,body,'Pin with head and cross hole')),'Clevis pin Ø'+fmt(d)+' × '+fmt(L)+' (ISO 2341 B)',['Head Ø'+fmt(dk)+' × '+fmt(k)+', cotter-pin hole Ø'+fmt(dh)+' at '+fmt(le)+' mm from the end.']);
}
function cotterPin(t){
 const m=t.match(/(?<![\d.])(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/),d=m?+m[1]:3,L=m?+m[2]:lengthIn(t)??20;
 if(d<1||d>13||L<d*3||L>d*30)return ask('Cotter pins here are 1–13 mm (hole size) and 3–30 × that long.');
 const w=r3(d*.45),R=r3(d*.9),b=builderFor(t);
 const legA=b.cyl(w,L,w/2,0,-L),legB=b.cyl(w,r3(L*.85),-w/2,0,-L*.85);
 const eye=b.move(b.turn(b.revolve(circlePts(w/2,14,R-w/2,0)),90,1,0,0),0,0,R-w*.3);
 return ok(b.done(named(b,b.group([legA,legB,eye]),'Two legs and eye')),'Cotter pin '+fmt(d)+' × '+fmt(L)+' (ISO 1234 style)',['For a Ø'+fmt(d)+' hole, legs '+fmt(L)+' and '+fmt(L*.85)+' mm, eye Ø'+fmt(2*R)+'; round wire Ø'+fmt(w)+' (real cotter pins are half-round).']);
}
function wingScrew(t){
 const M=metricOr(t,6),L=M.len??lengthIn(t)??r3(M.d*4),d=M.d,b=builderFor(t);
 const hub=r3(d*1.8),span=r3(d*4.6),hh=r3(d*2.2);
 let head=b.union(b.cyl(hub,r3(d*1.1)),b.turn(b.extrude(r3(Math.max(1.5,d*.4)),[[-span/2,0],[span/2,0],[span/2,hh*.8],[span/2-d*.6,hh],[-span/2+d*.6,hh],[-span/2,hh*.8]],-d*.2),90,1,0,0));
 const body=b.union(b.move(head,0,0,L-.01),studZ(b,M,L,0));
 return ok(b.done(named(b,body,'Wing head and threaded shank')),'M'+d+' × '+fmt(L)+' wing screw (DIN 316 style)',['Wings '+fmt(span)+' wide, shank M'+d+' × '+fmt(L)+'.']);
}
function ballKnob(t){
 const M=metricOr(t,8),d=M.d,D=r3(Math.max(16,d*4)),b=builderFor(t),neck=r3(D*.5);
 let body=b.union(b.move(b.add('sphere',[D]),0,0,D*.45+neck*.6),b.frustum(r3(D*.55),r3(D*.42),neck,0,0,0));
 body=tapped(b,body,M,r3(d*1.6),0,false);
 return ok(b.done(named(b,body,'Ball knob')),'Ball knob Ø'+fmt(D)+' M'+d+' (DIN 319 style)',['Ball Ø'+fmt(D)+' on a tapered neck, blind M'+d+' thread '+fmt(d*1.6)+' mm deep.']);
}
function spacerRing(t){
 const x=dims3(t),d=x?x[0]:boreIn(t)??20,D=x?x[1]:outerIn(t)??r3(d*1.5),L=x?x[2]:lengthIn(t)??5,b=builderFor(t);
 if(D<=d||L<=0||D>500)return ask('A spacer ring needs d × D × L with D > d.');
 return ok(b.done(named(b,ringBody(b,d,D,L),'Spacer ring')),'Spacer ring '+fmt(d)+' × '+fmt(D)+' × '+fmt(L),['Bore Ø'+fmt(d)+', outer Ø'+fmt(D)+', length '+fmt(L)+' mm.']);
}
function studBolt(t){const r=rod(t);if(r?.notes)r.notes=r.notes.replace('threaded rod','stud bolt');return r}

// lifting and rigging
function carabiner(t){
 const L=lengthIn(t)??sizeAfter(t,'carabin\\w*|carabiner|snap hook')??80,s=r3(Math.max(4,L*.11)),W=r3(L*.55),b=builderFor(t);
 if(L<30||L>300)return ask('Carabiners here are 30–300 mm long.');
 let body=b.cut(b.extrude(s,stadium(L,W)),b.extrude(s+2,stadium(L-2*s,W-2*s),-1));
 body=b.fillet(body,r3(s*.42));
 body=named(b,b.cut(body,b.box(L*.45,s+2,s+2,0,W/2-s/2,-1)),'Body with gate opening');
 const gate=named(b,b.box(L*.47,s*.7,s*.7,0,W/2-s/2,s*.15),'Gate');
 return ok(b.done(b.group([body,gate])),'Carabiner '+fmt(L)+' mm',['Oval '+fmt(L)+' × '+fmt(W)+', rod about Ø'+fmt(s)+', straight gate (no spring or lock). Not a rated climbing or lifting product.']);
}
function shackle(t){
 const M=metricOr(t,12),d=M.d,s=r3(d*1.1),Wi=r3(d*1.7),Hi=r3(d*3.8),R=(Wi+s)/2,b=builderFor(t);
 let bow=b.revolve(circlePts(s/2,20,R,0));
 bow=b.cut(bow,b.box(4*R,4*R,s+2,0,-2*R,-s/2-1));
 const leg=b.move(b.turn(b.cyl(s,Hi-R),90,1,0,0),0,0,0);
 bow=b.union(b.union(bow,b.move(leg,R,0,0)),b.move(leg,-R,0,0));
 const boss=alongX(b,b.cyl(r3(s*1.9),s));
 bow=b.union(bow,b.group([b.move(boss,R-s/2,-(Hi-R),0),b.move(boss,-R-s/2,-(Hi-R),0)]));
 bow=named(b,b.cut(bow,b.move(alongX(b,b.cyl(r3(d*1.05),2*R+2*s)),-R-s,-(Hi-R),0)),'Bow with 2 eyes');
 const pin=named(b,b.union(b.move(alongX(b,b.cyl(d,2*R+s*1.6)),-R-s*.8,-(Hi-R),0),b.move(alongX(b,b.cyl(r3(d*1.7),r3(d*.5))),R+s*.8-.01,-(Hi-R),0)),'Pin with head');
 return ok(b.done(b.turn(b.group([bow,pin]),90,1,0,0)),'D shackle with M'+d+' pin',['Bow Ø'+fmt(s)+', inside width '+fmt(Wi)+', inside length '+fmt(Hi)+', pin Ø'+fmt(d)+'; stands in the XZ plane. Illustrative, not a rated shackle.']);
}
function linkChain(t){
 const n=clamp(get(t,/(\d+)\s*(?:zale|za|verigi|links?)\b/)??10,2,24),d=thickIn(t)??numAfter(t,'sarma|fir|wire|diam\\w*')??6,p=r3(3*d),Wi=r3(1.4*d),b=builderFor(t);
 if(d<2||d>40)return ask('Link chains here use wire Ø2–40 mm.');
 let link=b.cut(b.extrude(d,stadium(p+2*d,Wi+2*d),-d/2),b.extrude(d+2,stadium(p,Wi),-d/2-1));
 link=named(b,b.fillet(link,r3(d*.42)),'Link');
 const nA=Math.ceil(n/2),nB=Math.floor(n/2),A=nA>1?b.add('linearPattern',[nA,2*p,0,0],[link]):link,lB=b.move(b.turn(link,90,1,0,0),p,0,0),B=nB>1?b.add('linearPattern',[nB,2*p,0,0],[lB]):lB;
 return ok(b.done(b.group([A,B])),'Link chain, '+n+' links, wire Ø'+fmt(d),['Short links: pitch '+fmt(p)+', inside width '+fmt(Wi)+', wire Ø'+fmt(d)+' mm, alternate links at 90°. Not a rated lifting chain.']);
}
function rollerChain(t){
 const code=(t.match(/\b(0[4-6]b|08b|1[026]b)\b/)||[])[1]??'08b',[p,d1,b1]=CHAINS[code],n=clamp(get(t,/(\d+)\s*(?:zale|za|verigi|links?|pasi)\b/)??8,2,24),tp=r3(Math.max(.8,p*.13)),hp=r3(p*.92),dpin=r3(d1*.56),b=builderFor(t);
 const plate=(h)=>b.turn(b.extrude(tp,shiftPts(stadium(p+h,h),p/2,0),0),90,1,0,0);
 const pi=plate(hp),po=plate(hp*.95);
 const inner=b.group([b.move(pi,0,b1/2+tp,0),b.move(pi,0,-b1/2,0),b.move(alongY(b,b.cyl(d1,b1)),0,-b1/2,0),b.move(alongY(b,b.cyl(d1,b1)),p,-b1/2,0)]);
 const W=b1+4*tp+2,outer=b.group([b.move(po,p,b1/2+2*tp+.01,0),b.move(po,p,-b1/2-tp-.01,0),b.move(alongY(b,b.cyl(dpin,W)),p,-W/2,0),b.move(alongY(b,b.cyl(dpin,W)),2*p,-W/2,0)]);
 const nA=Math.ceil(n/2),nB=Math.floor(n/2);
 const A=nA>1?b.add('linearPattern',[nA,2*p,0,0],[inner]):inner,B=nB>1?b.add('linearPattern',[nB,2*p,0,0],[outer]):outer;
 return ok(b.done(b.group([named(b,A,'Inner links'),named(b,B,'Outer links')])),'Roller chain '+code.toUpperCase()+', '+n+' links',['Pitch '+p+', roller Ø'+d1+', inner width '+b1+', plates '+fmt(tp)+' mm, pins Ø'+fmt(dpin)+' (ISO 606 sizes, simplified plates).']);
}
function craneHook(t){
 const cap=get(t,/(\d+(?:\.\d+)?)\s*(?:t|tone|tona|to)\b/)??1,Di=r3(Math.max(20,40*Math.pow(cap,.4)));
 const r=hook('carlig deschidere '+Di);if(r?.notes)r.notes=r.notes.replace('Hook, opening','Crane hook for about '+fmt(cap)+' t, opening')+' Opening estimated from the capacity.';return r;
}
function sheave(t){
 const D=diameterIn(t)??sizeAfter(t,'scripet\\w*|rola de cablu|sheave|pulley block|macara\\w*(?: simpla)?|palan\\w*')??100;
 if(D<30||D>800)return ask('Sheaves here are Ø30–800 mm.');
 const dr=r3(D*.1),W=r3(dr*2.2+2),rr=r3(dr*.55),Rg=D/2-dr*1.3,rc=Rg+rr,bore=r3(Math.max(6,D*.2)),b=builderFor(t);
 const arc=[];for(let i=0;i<=10;i++){const a=(240-12*i)*Math.PI/180;arc.push([r3(rc+rr*Math.cos(a)),r3(W/2+rr*Math.sin(a))])}
 const wheel=named(b,b.revolve([[bore/2,0],[D/2-1,0],[D/2,1],[D/2,W/2-dr],...arc,[D/2,W/2+dr],[D/2,W-1],[D/2-1,W],[bore/2,W]]),'Sheave with rope groove for Ø'+fmt(dr));
 if(!/\bmacara\w*|palan\w*|pulley block|block|cu (?:carcasa|cadru|carlig)|cu ochi\b/.test(t))return ok(b.done(wheel),'Rope sheave Ø'+fmt(D),['Outer Ø'+fmt(D)+', rope Ø'+fmt(dr)+', groove root Ø'+fmt(2*Rg)+', width '+fmt(W)+', bore Ø'+fmt(bore)+'.']);
 const pt=r3(Math.max(4,D*.05)),g=1,Hp=r3(D*1.6),xe=r3(Hp-D*.55);
 const plates=b.add('linearPattern',[2,0,0,W+2*g+pt],[b.extrude(pt,shiftPts(stadium(Hp,D*1.1),Hp/2-D*.55,0),-g-pt)]);
 const axle=b.cyl(bore,W+2*g+2*pt+6,0,0,-g-pt-3);
 const eye=b.move(b.turn(b.revolve(circlePts(r3(D*.07),16,r3(D*.2),0)),90,1,0,0),xe,0,W/2);
 const block=b.turn(b.group([wheel,named(b,plates,'2 side plates'),named(b,axle,'Axle'),named(b,eye,'Suspension eye')]),-90,0,1,0);
 return ok(b.done(block),'Single-sheave pulley block Ø'+fmt(D),['Sheave Ø'+fmt(D)+' for Ø'+fmt(dr)+' rope between 2 side plates '+fmt(pt)+' mm, axle Ø'+fmt(bore)+', suspension eye on top. Not a rated lifting product.']);
}
function winch(t){
 const D=diameterIn(t)??sizeAfter(t,'troliu\\w*|winch\\w*|vinci\\w*')??80,Ld=lengthIn(t)??r3(D*1.4),b=builderFor(t);
 if(D<30||D>600)return ask('Winch drums here are Ø30–600 mm.');
 const Df=r3(D*1.7),tf=r3(Math.max(4,D*.06)),ax=r3(Math.max(12,D*.25)),Hc=r3(Df/2+20),pt=r3(Math.max(6,D*.08)),Wb=r3(Ld+2*tf+2*pt+10);
 const drum=named(b,b.move(alongY(b,b.revolve([[ax/2,0],[Df/2,0],[Df/2,tf],[D/2,tf],[D/2,tf+Ld],[Df/2,tf+Ld],[Df/2,2*tf+Ld],[ax/2,2*tf+Ld]])),0,-(Ld/2+tf),Hc),'Flanged drum Ø'+fmt(D)+' × '+fmt(Ld));
 const side=b.cut(b.box(Df*.9,pt,Hc+Df*.25),b.move(alongY(b,b.cyl(ax+1,pt+2)),0,-1-pt/2,Hc));
 let frame=b.union(b.box(Df*1.4,Wb,pt),b.group([b.move(side,0,Ld/2+tf+2+pt/2,pt-.01),b.move(side,0,-Ld/2-tf-2-pt/2,pt-.01)]));
 frame=named(b,b.cutAt(frame,b.cyl(10,pt+2,0,0,-1),[[Df*.6,Wb/2-12,0],[-Df*.6,Wb/2-12,0],[Df*.6,-Wb/2+12,0],[-Df*.6,-Wb/2+12,0]]),'Base frame with 2 side plates');
 const ya=Wb/2+15,axle=b.move(alongY(b,b.cyl(ax,2*ya)),0,-ya,Hc+pt);
 const crank=b.union(b.box(r3(D*1.3),12,8,D*.6,ya,Hc+pt),b.move(alongY(b,b.cyl(20,60)),D*1.2,ya,Hc+pt));
 return ok(b.done(b.group([b.move(drum,0,0,pt),frame,named(b,axle,'Axle'),named(b,crank,'Crank handle')])),'Hand winch, drum Ø'+fmt(D),['Drum Ø'+fmt(D)+' × '+fmt(Ld)+' with flanges Ø'+fmt(Df)+' on a Ø'+fmt(ax)+' axle in a welded frame, crank handle. Brake and ratchet are not modelled.']);
}
function cableGland(t){
 const d=get(t,/\bm\s?(\d{1,2})\b/)??20,p=d<12?1:1.5,s=r3(d+4),hb=r3(Math.max(5,d*.35)),hc=r3(Math.max(8,d*.55)),cable=r3(d*.5),b=builderFor(t);
 if(d<8||d>32)return ask('Cable glands here are M8–M32.');
 const Mf={d,p,tap:r3(d-1.1*p)};
 let body=b.union(hexNut(b,{s},hb),studZ(b,Mf,8,-8+.01));
 body=named(b,b.cut(b.union(body,b.cyl(r3(d*.95),r3(hc*.6),0,0,hb-.01)),b.cyl(cable+1,hb+hc+12,0,0,-9)),'Body with M'+d+' × '+p+' thread');
 const z1=hb+1,hn=r3(hc*.7);
 const cap=named(b,b.cut(b.union(b.move(hexNut(b,{s:r3(s*1.04)},hn),0,0,z1),b.revolve([[0,z1+hn-.01],[s*.5,z1+hn-.01],[s*.42,z1+hc],[0,z1+hc]])),b.cyl(cable,hc+4,0,0,hb)),'Dome cap nut');
 return ok(b.done(b.group([body,cap])),'Cable gland M'+d,['Hex '+fmt(s)+', thread M'+d+' × '+p+' × 8, dome cap, cable range up to Ø'+fmt(cable)+' mm. The seal insert is not modelled.']);
}
function wireRopeClip(t){
 const r=sizeAfter(t,'clem\\w* (?:de |pentru )?cablu|wire rope clip|bride (?:de )?cablu')??diameterIn(t)??8,Md=[5,6,8,10,12,14,16,20].find(m=>m>=r*.8)??20;
 if(r<3||r>30)return ask('Wire rope clips here are for Ø3–30 mm rope.');
 const M={d:Md,...METRIC[Md]},Wi=r3(r*1.15+Md*.2),R=(Wi+Md)/2,ys=-r3(r*.55),Lu=r3(r*.55+1.4*Md+M.m+1.5*Md),sad=r3(Wi+2*Md+6),b=builderFor(t);
 let u=b.cut(b.revolve(circlePts(Md/2,16,R,0)),b.box(4*R,4*R,Md+2,0,-2*R,-Md/2-1));
 const leg=b.turn(b.cyl(Md,Lu),90,1,0,0);
 u=named(b,b.union(u,b.add('linearPattern',[2,2*R,0,0],[b.move(leg,-R,0,0)])),'U-bolt M'+Md);
 let saddle=b.box(sad,r3(Md*1.4),r3(Md*1.4),0,r3(ys-Md*.7),-r3(Md*.7));
 saddle=named(b,b.cut(saddle,b.add('linearPattern',[2,2*R,0,0],[b.move(b.turn(b.cyl(Md+1,3*Md),-90,1,0,0),-R,ys-2*Md,0)])),'Saddle');
 const nuts=named(b,b.add('linearPattern',[2,2*R,0,0],[b.move(b.turn(hexNut(b,M,M.m),90,1,0,0),-R,r3(ys-1.4*Md),0)]),'2 hex nuts');
 return ok(b.done(b.turn(b.group([u,saddle,nuts]),90,1,0,0)),'Wire rope clip for Ø'+fmt(r)+' rope (DIN 741 style)',['U-bolt M'+Md+', inside width '+fmt(Wi)+', saddle and 2 nuts (threads not modelled).']);
}
function busbar(t){
 const x=dims2(t),W=x?Math.max(x[0],x[1]):30,T=x?Math.min(x[0],x[1]):5,L=lengthIn(t)??200,n=clamp(get(t,/(\d+)\s*(?:gauri|holes)\b/)??2,0,12),hd=numAfter(t,'gaur\\w* de|holes? of')??(W>=25?11:9),b=builderFor(t),mat=/\balumin\w*/.test(t)?'aluminium':'copper';
 if(W<5||W>200||T<1||T>30||L<20||L>4000)return ask('A busbar here is 5–200 × 1–30 mm and 20–4000 mm long.');
 let body=b.box(L,W,T);const e=r3(Math.max(hd,W*.6));
 if(n)body=b.cutAt(body,b.cyl(hd,T+2,0,0,-1),n===1?[[0,0,0]]:[...Array(n)].map((_,i)=>[-L/2+e+i*(L-2*e)/(n-1),0,0]));
 return ok(b.done(named(b,body,'Flat bar')),(mat==='copper'?'Copper':'Aluminium')+' busbar '+fmt(W)+' × '+fmt(T)+' × '+fmt(L),[n+' holes Ø'+fmt(hd)+(n>1?' from '+fmt(e)+' mm off each end':'')+'.']);
}
function shockAbsorber(t){
 const D=diameterIn(t)??sizeAfter(t,'amortizor\\w*|shock absorber|damper|amortizare')??30,S=numAfter(t,'cursa|stroke')??r3(D*2.6),coil=/\bcu arc|coilover|with spring\b/.test(t);
 if(D<15||D>120||S<10||S>600)return ask('Shock absorbers here: body Ø15–120, stroke 10–600 mm.');
 const Lb=r3(S*1.25+D),rod=r3(D*.4),eye=r3(Math.max(D*.9,20)),ew=r3(D*.6),pin=r3(Math.max(6,eye*.45)),b=builderFor(t);
 const eyeAt=z=>b.cut(b.move(alongY(b,b.cyl(eye,ew)),0,-ew/2,z),b.move(alongY(b,b.cyl(pin,ew+2)),0,-ew/2-1,z));
 const body=named(b,b.union(b.cyl(D,Lb,0,0,eye/2-1),eyeAt(0)),'Body tube with lower eye');
 const zr=eye/2-1+Lb,Lr=r3(S*1.05);
 const rodB=named(b,b.union(b.cyl(rod,Lr,0,0,zr-.01),eyeAt(zr+Lr+eye/2-1)),'Rod Ø'+fmt(rod)+' with upper eye');
 const parts=[body,rodB];
 if(coil){const sd=r3(D*1.6),w=r3(Math.max(2,D*.15)),len=r3(Lb*.7+Lr*.6),pitch=r3(Math.max(w*1.1,len/9));parts.push(named(b,b.move(b.spring(sd,w,pitch,len),0,0,zr-Lb*.6),'Coil spring'))}
 return ok(b.done(b.group(parts)),(coil?'Coilover ':'')+'Shock absorber Ø'+fmt(D)+', stroke '+fmt(S),['Body Ø'+fmt(D)+' × '+fmt(Lb)+', rod Ø'+fmt(rod)+' extended '+fmt(Lr)+' mm, eyes Ø'+fmt(eye)+' × '+fmt(ew)+' with Ø'+fmt(pin)+' holes.'+(coil?' Coil spring around the body.':' Say “cu arc” for a coilover.')]);
}
function rubberMount(t){
 const x=dims2(t),D=x?x[0]:30,H=x?x[1]:20,M=metricOr(t,8),b=builderFor(t);
 if(D<10||D>200||H<5||H>150||M.d*1.6>D)return ask('Rubber mounts here: D × H with an M thread under 0.6 × D, e.g. “tampon de cauciuc 30x20 M8”.');
 const ls=r3(M.d*2.2),plate=r3(Math.max(1.5,H*.08));
 const rubber=named(b,b.cyl(D,H-2*plate,0,0,plate),'Rubber cylinder');
 const steel=named(b,b.group([b.cyl(D*.92,plate),b.cyl(D*.92,plate,0,0,H-plate),studZ(b,M,ls,H-.01),b.turn(studZ(b,M,ls,-.01),180,1,0,0)]),'Steel plates with 2 M'+M.d+' studs');
 return ok(b.done(b.group([rubber,steel])),'Rubber mount Ø'+fmt(D)+' × '+fmt(H)+' M'+M.d,['Rubber Ø'+fmt(D)+' × '+fmt(H)+' between 2 steel plates, studs M'+M.d+' × '+fmt(ls)+' both ends (male/male).']);
}

// basic solids
function basicSolid(t){
 const b=builderFor(t);let m;
 if((m=t.match(/\b(?:bila|sfera|sphere|ball)\s*(?:de\s*|diam\w*\s*)?(\d+(?:\.\d+)?)/))){const D=+m[1];if(D<.5||D>2000)return ask('Spheres here are Ø0.5–2000 mm.');return ok(b.done(b.move(b.add('sphere',[D]),0,0,D/2)),'Sphere Ø'+fmt(D),['Ø'+fmt(D)+' mm, resting on Z = 0.'])}
 if((m=t.match(/\b(?:con|cone)\s*(?:de\s*)?(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/))){const D=+m[1],H=m[2]?+m[2]:heightIn(t)??D;if(D>2000||H>2000)return ask('Cones here are up to 2000 mm.');return ok(b.done(b.add('cone',[D,H])),'Cone Ø'+fmt(D)+' × '+fmt(H),['Base Ø'+fmt(D)+', height '+fmt(H)+' mm.'])}
 if((m=t.match(/\b(?:tor|torus|inel toroidal)\s*(?:de\s*)?(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/))){const D=+m[1],d=m[2]?+m[2]:r3(D*.2);if(d*2>=D)return ask('A torus needs a tube Ø below half its outer Ø.');return ok(b.done(b.move(b.revolve(circlePts(d/2,32,(D-d)/2,0)),0,0,d/2)),'Torus Ø'+fmt(D)+' × '+fmt(d),['Outer Ø'+fmt(D)+', tube Ø'+fmt(d)+' mm.'])}
 if((m=t.match(/\b(?:piramid\w*|pyramid)\s*(?:de\s*)?(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?(?:\s*x\s*(\d+(?:\.\d+)?))?/))){
  const A=+m[1],B=m[3]?+m[2]:A,H=m[3]?+m[3]:m[2]?+m[2]:A,S=r3(3*Math.max(A,B,H));
  if(Math.max(A,B,H)>2000)return ask('Pyramids here are up to 2000 mm.');
  // half-space whose inner face passes through one base edge and the apex
  const cutter=(half,run)=>b.move(b.turn(b.box(S,S,S,S/2,0,-S/2),-Math.atan(run/H)*180/Math.PI,0,1,0),half,0,0);
  const cx=cutter(A/2,A/2),cy=b.turn(cutter(B/2,B/2),90,0,0,1);
  const body=[b.turn(cx,180,0,0,1),cy,b.turn(cy,180,0,0,1)].reduce((acc,c)=>b.cut(acc,c),b.cut(b.box(A,B,H),cx));
  return ok(b.done(named(b,body,'Pyramid')),'Pyramid '+fmt(A)+' × '+fmt(B)+' × '+fmt(H),['Rectangular base '+fmt(A)+' × '+fmt(B)+', apex '+fmt(H)+' mm above the base centre.'])}
 if((m=t.match(/\bprism\w*\s*(hexagonal\w*|triunghiular\w*|octogonal\w*|triangular)?\s*(?:de\s*)?(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/))){
  const kind=m[1]??'hexagonal',s=+m[2],H=m[3]?+m[3]:heightIn(t)??s,n=/tri/.test(kind)?3:/oct/.test(kind)?8:6,R=n===8?s/2/Math.cos(Math.PI/8):s/Math.sqrt(3);
  const pts=[...Array(n)].map((_,i)=>{const a=2*Math.PI*i/n+(n===3?Math.PI/2:0);return [r3(R*Math.cos(a)),r3(R*Math.sin(a))]});
  return ok(b.done(b.extrude(H,pts)),(n===3?'Triangular':n===8?'Octagonal':'Hexagonal')+' prism '+fmt(s)+' × '+fmt(H),[(n===3?'Side ':'Across flats ')+fmt(s)+', height '+fmt(H)+' mm.'])}
 return null;
}

// tools and workshop
function drillBit(t){
 const d=diameterIn(t)??sizeAfter(t,'burghi\\w*|drill(?: bit)?|spiral\\w*')??8,L=lengthIn(t)??r3(Math.round(d*9+45));
 if(d<1||d>40||L<d*4)return ask('Drill bits here are Ø1–40 mm.');
 const l2=r3(L*.62),tip=r3(d/2/Math.tan(59*Math.PI/180)),b=builderFor(t);
 let body=b.revolve([[0,0],[d/2-.1,0],[d/2,.1],[d/2,L-tip],[0,L]]);
 // RC38: two real helical flutes at a 30° helix angle (a round groove swept along the helix)
 const lead=r3(Math.PI*d/Math.tan(30*Math.PI/180)),hf=r3(Math.max(lead,l2+tip+d)),z0=L-l2-tip,fl=named(b,b.inter(b.move(b.spring(r3(d*.8),r3(d*.56),lead,hf),0,0,z0),b.cyl(d+4,r3(l2+tip+1),0,0,z0)),'Helical flute tool');
 body=named(b,b.cut(body,b.group([fl,b.turn(fl,180,0,0,1)])),'Body with 2 helical flutes and 118° point');
 return ok(b.done(body),'Twist drill Ø'+fmt(d),['Ø'+fmt(d)+' × '+fmt(L)+', flute length '+fmt(l2)+', 118° point (DIN 338 proportions).','2 helical flutes, 30° helix (lead '+fmt(lead)+' mm); the lip relief behind the cutting edges is not modelled.']);
}
function endMill(t){
 const d=diameterIn(t)??sizeAfter(t,'frez\\w*(?: deget| cilindro[- ]?frontala| cu coada)?|end ?mill')??10,n=clamp(get(t,/(\d+)\s*(?:taisuri|dinti|flutes?)\b/)??4,2,6),L=lengthIn(t)??r3(d*3.5+40),b=builderFor(t);
 if(d<1||d>50)return ask('End mills here are Ø1–50 mm.');
 const lc=r3(Math.max(d*2,L*.32));
 let body=b.revolve([[0,0],[d/2-.2,0],[d/2,.2],[d/2,L-.5],[d/2-.5,L],[0,L]]);
 // RC38: helical flutes (30°), each limited to the cutting length
 const lead=r3(Math.PI*d/Math.tan(30*Math.PI/180)),hf=r3(Math.max(lead,lc+2));
 const fl=named(b,b.inter(b.move(b.spring(r3(d*.9),r3(d*.44),lead,hf),0,0,-1),b.cyl(d+4,lc+1,0,0,-1)),'Helical flute tool');
 for(let i=0;i<n;i++)body=b.cut(body,i?b.turn(fl,360*i/n,0,0,1):fl);
 body=named(b,body,n+' helical flutes over '+fmt(lc)+' mm');
 return ok(b.done(body),'End mill Ø'+fmt(d)+', '+n+' flutes',['Ø'+fmt(d)+' × '+fmt(L)+', cutting length '+fmt(lc)+', '+n+' helical flutes (30° helix), flat end.','Cutting-edge relief angles are not modelled.']);
}
function tapTool(t){
 const M=metricOr(t,8),d=M.d,L=r3(d*6+30),lt=r3(Math.min(d*2.2,M.p*55)),sq=r3(d*.6),b=builderFor(t);
 const rm=d/2-.6134*M.p,lead=r3(M.p*3);
 let body=b.revolve([[0,0],[rm-M.p*.6,0],[rm,lead],[rm,lt],[d*.4,lt+2],[d*.4,L],[0,L]]);
 body=b.union(body,b.thread(d,M.p,r3(lt-lead),lead));
 body=b.cut(body,ringOf(b,b.cyl(r3(d*.32),lt+2,d*.42,0,-1),3));
 const flat=b.box(d,d,r3(sq*1.4+1),r3(sq/2+d/2),0,r3(L-sq*1.4));
 body=named(b,b.cut(body,b.circ(flat,4)),'Threaded flutes, shank and square drive');
 return ok(b.done(body),'Hand tap M'+d,['M'+d+' × '+M.p+', thread length '+fmt(lt)+' with '+fmt(lead)+' mm lead chamfer, 3 straight flutes, square drive '+fmt(sq)+' mm.']);
}
function dieTool(t){
 const M=metricOr(t,8),d=M.d,D=r3(d<=6?20:d<=12?25:d<=16?38:45),T=r3(d<=6?7:d<=12?9:d<=16?14:18),b=builderFor(t);
 let body=b.cyl(D,T);
 body=tapped(b,body,M,T);
 body=b.cut(body,ringOf(b,b.cyl(r3(d*.55),T+2,d*.72,0,-1),4));
 body=named(b,b.cut(body,b.box(D/2,1,T+2,D/4+d/2,0,-1)),'Round die with 4 chip holes and slit');
 return ok(b.done(body),'Round die M'+d,['Ø'+fmt(D)+' × '+fmt(T)+' mm with an M'+d+' thread, 4 chip holes and an adjusting slit (DIN EN 22568 sizes).']);
}
function latheTool(t){
 const s=sizeAfter(t,'cutit\\w*(?: de strung)?|lathe tool|tool bit')??firstNum(t)??16,L=lengthIn(t)??r3(s*7),b=builderFor(t);
 if(s<6||s>40)return ask('Lathe tool shanks here are 6–40 mm square.');
 const top=[[0,-s/2],[L-s*1.4,-s/2],[L,-s/2+s*.15],[L,-s/2+s*.45],[L-s*.9,s/2],[0,s/2]].map(p=>p.map(r3));
 return ok(b.done(named(b,b.extrude(s,top),'Shank with ground tip')),'Lathe tool '+fmt(s)+' × '+fmt(s),['Square shank '+fmt(s)+' × '+fmt(L)+' with a 45° right-hand turning tip (clearance angles not modelled).']);
}
function turningInsert(t){
 const m=t.match(/\b([cdstvw])([nbcp])?[a-z]{0,2}\s?(\d{2})(\d{2})(\d{2})?\b/),shape=m?m[1]:'c',size=m?+m[3]:12,th=m?+m[4]:4,b=builderFor(t);
 const IC=shape==='t'?r3(size/Math.sqrt(3)):({6:6.35,9:9.525,11:11,12:12.7,15:15.875,16:15.875,19:19.05,25:25.4})[size]??12.7,T=r3(({2:2.38,3:3.18,4:4.76,6:6.35})[th]??4.76);
 const ang={c:80,d:55,v:35,s:90,t:60,w:80}[shape];let pts;
 if(shape==='t'||shape==='w')pts=[0,120,240].map(a=>[r3(IC*Math.cos((a+90)*Math.PI/180)),r3(IC*Math.sin((a+90)*Math.PI/180))]);
 else{const a=IC/Math.sin(ang*Math.PI/180),hx=a*Math.cos(ang/2*Math.PI/180),hy=a*Math.sin(ang/2*Math.PI/180);pts=[[r3(hx),0],[0,r3(hy)],[r3(-hx),0],[0,r3(-hy)]]}
 const hole=r3(IC*.41);
 const body=b.cut(b.extrude(T,pts),b.cyl(hole,T+2,0,0,-1));
 return ok(b.done(named(b,body,'Insert')),'Turning insert '+shape.toUpperCase()+'NMG '+String(size).padStart(2,'0')+String(th).padStart(2,'0'),['Shape '+shape.toUpperCase()+' ('+ang+'°), inscribed circle Ø'+fmt(IC)+', thickness '+fmt(T)+', centre hole Ø'+fmt(hole)+'; sharp corners, no chip breaker.']);
}
function chuck(t){
 const D=diameterIn(t)??sizeAfter(t,'mandrin\\w*(?: de strung| cu 3 bacuri| strung)?|universal\\w*|chuck')??160,n=/\b4 bacuri|four jaw|4-jaw\b/.test(t)?4:3,b=builderFor(t);
 if(D<50||D>500)return ask('Lathe chucks here are Ø50–500 mm.');
 const H=r3(D*.42),bore=r3(D*.25),jw=r3(D*.12),jl=r3(D*.33);
 let body=b.revolve([[bore/2,0],[D/2-1,0],[D/2,1],[D/2,H-1],[D/2-1,H],[bore/2,H]]);
 body=b.cut(body,ringOf(b,b.box(D/2-bore/2,jw+1,6,D/4+bore/4,0,H-5),n));
 body=named(b,b.cut(body,ringOf(b,b.move(alongX(b,b.cyl(r3(D*.06),D*.2)),D/2-D*.18,0,H*.45),n)),'Body with '+n+' jaw guides and key holes');
 const jaw=b.union(b.union(b.box(jl,jw,10,D/4+jl*.1,0,H-5),b.box(jl*.66,jw,12,D/4+jl*.27,0,H+5-.01)),b.box(jl*.33,jw,12,D/4+jl*.44,0,H+17-.02));
 return ok(b.done(b.group([body,named(b,ringOf(b,jaw,n),n+' stepped jaws')])),n+'-jaw lathe chuck Ø'+fmt(D),['Body Ø'+fmt(D)+' × '+fmt(H)+', through bore Ø'+fmt(bore)+', '+n+' stepped jaws; scroll and pinions are not modelled.']);
}
const MORSE={1:[12.065,65],2:[17.78,80],3:[23.825,99],4:[31.267,124],5:[44.399,156]};
function lathecentre(t){
 const mt=get(t,/\b(?:mt|con morse|morse)\s?(\d)\b/)??2,[D1,Lm]=MORSE[mt]??MORSE[2],taper=1/20,d2=r3(D1-Lm*taper),rot=/\brotativ\w*|live\b/.test(t),b=builderFor(t);
 const tipL=r3(D1*.9/2/Math.tan(30*Math.PI/180));
 const pts=rot?[[0,0],[d2/2,0],[D1/2,Lm],[D1*.9,Lm],[D1*.9,Lm+D1*1.2],[D1*.35,Lm+D1*1.2],[D1*.35,Lm+D1*1.2+6],[0,Lm+D1*1.2+6+tipL*.778]]:[[0,0],[d2/2,0],[D1/2,Lm],[D1*.45,Lm+4],[0,Lm+4+tipL]];
 return ok(b.done(named(b,b.revolve(pts),rot?'Morse taper, bearing housing and point':'Morse taper and 60° point')),(rot?'Live':'Dead')+' centre MT'+mt,['Morse taper MT'+mt+' (Ø'+fmt(D1)+' tapering 1:20 over '+fmt(Lm)+' mm) with a 60° point'+(rot?' in a bearing housing':'')+'.']);
}
function vise(t){
 const W=widthIn(t)??sizeAfter(t,'menghin\\w*|vise|vice|menghina de banc')??100,b=builderFor(t);
 if(W<40||W>300)return ask('Vises here have jaws 40–300 mm wide.');
 const L=r3(W*2.4),Hb=r3(W*.28),jh=r3(W*.45),jt=r3(W*.28),open=r3(W*.6),sd=r3(W*.2);
 let base=b.box(L,r3(W*.8),Hb,0,0,0);
 base=b.union(base,b.box(jt,W,jh,-L/2+jt/2,0,Hb-.01));
 base=named(b,b.cutAt(base,b.cyl(12,Hb+2,0,0,-1),[[L*.35,W*.3,0],[L*.35,-W*.3,0],[-L*.25,W*.3,0],[-L*.25,-W*.3,0]]),'Base with fixed jaw');
 const mov=named(b,b.box(jt,W,jh,-L/2+jt+open+jt/2,0,Hb),'Moving jaw');
 const screw=named(b,b.move(alongX(b,b.cyl(sd,L*.75)),-L/2+jt+open,0,Hb+jh*.45),'Lead screw');
 const handle=named(b,b.move(alongY(b,b.cyl(r3(sd*.6),W*1.6)),-L/2+jt+open+L*.75-sd,-W*.8,Hb+jh*.45),'Handle bar');
 const plates=named(b,b.group([b.box(4,W,jh*.55,-L/2+jt+2,0,Hb+jh*.45),b.box(4,W,jh*.55,-L/2+jt+open-2,0,Hb+jh*.45)]),'Jaw plates');
 return ok(b.done(b.group([base,mov,screw,handle,plates])),'Bench vise, '+fmt(W)+' mm jaws',['Jaws '+fmt(W)+' wide × '+fmt(jh)+' high, opened '+fmt(open)+' mm, base '+fmt(L)+' mm with 4 bolt holes, Ø'+fmt(sd)+' screw and handle bar.']);
}
function hammer(t){
 const g=get(t,/(\d+)\s*(?:g|grame|grams)\b/)??500,s=r3(Math.cbrt(g/7.85*1000/4.2)),Lh=r3(s*4.2),Lhandle=r3(Math.max(250,s*12)),b=builderFor(t);
 if(g<50||g>3000)return ask('Hammers here are 50–3000 g.');
 let head=b.chamfer(b.box(Lh,s,s),r3(s*.08));
 head=named(b,b.cut(head,b.extrude(s+2,stadium(r3(s*.75),r3(s*.45)),-1)),'Head with eye');
 const handle=named(b,b.extrude(Lhandle,stadium(r3(s*.7),r3(s*.42)),-4),'Handle');
 return ok(b.done(b.group([head,handle])),'Hammer '+g+' g',['Steel head '+fmt(Lh)+' × '+fmt(s)+' × '+fmt(s)+' mm with chamfered faces and an oval eye, handle '+fmt(Lhandle)+' mm.']);
}
function screwdriver(t){
 const ph=/\b(?:cruce|ph\s?\d?|phillips|pz\s?\d?)\b/.test(t),w=numAfter(t,'lat\\w*|plat\\w*|flat|ph|pz')??(ph?2:6),L=lengthIn(t)??r3(ph?100:w*16+30),b=builderFor(t);
 if(w<0||w>16||L<20||L>400)return ask('Screwdrivers here: flat up to 16 mm or PH0–PH3, blade 20–400 mm.');
 const ds=r3(ph?[3,4.5,6,8][clamp(Math.round(w),0,3)]:Math.max(3,w*.8)),Hl=r3(Math.max(70,ds*14)),Dh=r3(Math.max(22,ds*4.5));
 let handle=b.revolve([[0,0],[Dh*.38,0],[Dh/2,Hl*.15],[Dh/2,Hl*.8],[Dh*.42,Hl],[0,Hl]]);
 handle=named(b,b.cut(handle,ringOf(b,b.cyl(r3(Dh*.2),Hl*.6,Dh*.55,0,Hl*.18),6)),'Fluted handle');
 let blade=b.cyl(ds,L+5,0,0,-L);
 const tk=r3(Math.max(.6,w*.15));
 if(ph){blade=b.inter(blade,b.revolve([[0,-L],[ds*.18,-L],[ds/2,-L+ds*1.1],[ds/2,6],[0,6]]));blade=b.cut(b.cut(blade,b.box(ds*2,r3(ds*.22),r3(ds*1.2),0,0,-L-.01)),b.box(r3(ds*.22),ds*2,r3(ds*1.2),0,0,-L-.01))}
 else{const hl=r3(w*2.2);blade=b.cut(blade,b.group([b.box(ds+2,ds,hl+1,0,ds/2+tk/2,-L-1),b.box(ds+2,ds,hl+1,0,-ds/2-tk/2,-L-1)]))}
 return ok(b.done(b.group([handle,named(b,blade,ph?'Shaft with PH tip':'Shaft with flat tip')])),ph?'Phillips screwdriver PH'+fmt(w):'Flat screwdriver '+fmt(w)+' mm',['Shaft Ø'+fmt(ds)+' × '+fmt(L)+', handle Ø'+fmt(Dh)+' × '+fmt(Hl)+' with 6 flutes'+(ph?', cross tip (simplified).':', flat tip '+fmt(tk)+' mm thick, as wide as the shaft.')]);
}
function socketTool(t){
 const s=sizeAfter(t,'cheie\\w* tubular\\w*|tubulara|socket\\w*|cheie tub')??firstNum(t)??13,dr=/\b3\/8\b/.test(t)?9.525:/\b1\/4\b/.test(t)?6.35:12.7,b=builderFor(t);
 if(s<4||s>60)return ask('Sockets here are 4–60 mm across flats.');
 const D=r3(Math.max(s*1.45+4,dr*1.5)),L=r3(Math.max(38,s*1.3+20)),dh=r3(s*.85);
 let body=b.revolve([[0,0],[D/2-.8,0],[D/2,.8],[D/2,L-.8],[D/2-.8,L],[0,L]]);
 body=b.cut(body,b.extrude(dh+.01,hexagon(s),L-dh));
 body=named(b,b.cut(body,b.box(dr,dr,r3(dr*1.1)+1,0,0,-1)),'Socket with hex and square drive');
 return ok(b.done(body),'Socket '+fmt(s)+' mm, '+(dr===12.7?'1/2':dr===9.525?'3/8':'1/4')+'" drive',['Ø'+fmt(D)+' × '+fmt(L)+', hex '+fmt(s)+' × '+fmt(dh)+' deep, square drive '+fmt(dr)+' mm.']);
}
function engSquare(t){
 const x=dims2(t),L=x?x[0]:sizeAfter(t,'echer\\w*(?: de tamplarie| 90 grade| de lacatus)?|try square|engineer\\w* square')??150,H=x?x[1]:r3(L*.65),b=builderFor(t);
 if(L<50||L>1000||H<30||H>1000)return ask('Squares here are 50–1000 mm.');
 const bt=r3(Math.max(1.5,L*.012)),sw=r3(Math.max(12,L*.13)),st=r3(Math.max(8,L*.06)),bw=r3(Math.max(10,L*.1));
 const stock=b.box(st,H,sw),blade=b.box(r3(L+st/2),bw,bt,r3((L+st/2)/2),r3(H/2-bw/2),r3((sw-bt)/2));
 return ok(b.done(named(b,b.union(stock,blade),'Stock and blade')),'Engineer\'s square '+fmt(L)+' × '+fmt(H),['Blade '+fmt(L)+' × '+fmt(bw)+' × '+fmt(bt)+' mm, stock '+fmt(H)+' × '+fmt(st)+' × '+fmt(sw)+' mm, 90°, lying flat.']);
}
function drift(t){
 const d=diameterIn(t)??sizeAfter(t,'dorn\\w*|dorn de centrare|drift|punch|priboi\\w*|pin punch')??5,L=lengthIn(t)??r3(Math.max(100,d*14)),b=builderFor(t);
 if(d<1||d>30)return ask('Drift punches here have a tip Ø1–30 mm.');
 const Dh=r3(Math.max(8,d*2)),tipL=r3(Math.max(20,d*6));
 return ok(b.done(named(b,b.revolve([[0,0],[d/2,0],[d/2,tipL],[Dh/2,tipL+Dh],[Dh/2,L-2],[Dh/2-1.5,L],[0,L]]),'Punch')),'Pin punch Ø'+fmt(d),['Tip Ø'+fmt(d)+' × '+fmt(tipL)+', body Ø'+fmt(Dh)+', overall '+fmt(L)+' mm.']);
}

// hydro
function pelton(t){
 const D=diameterIn(t)??sizeAfter(t,'rotor\\w* pelton|turbin\\w* pelton|pelton\\w*')??300,n=clamp(bladesIn(t,get(t,/(\d+)\s*(?:cupe|buckets?)\b/)??18),12,24),b=builderFor(t);
 if(D<80||D>1500)return ask('Pelton runners here are Ø80–1500 mm.');
 const T=r3(D*.06),dB=r3(D*.2),Rb=D/2+dB*.25,hub=r3(D*.3),bore=r3(D*.12);
 let disc=b.revolve([[bore/2,-T],[hub/2,-T],[hub/2,-T/2],[D/2+1,-T/2],[D/2+1,T/2],[hub/2,T/2],[hub/2,T],[bore/2,T]]);
 const cup=b.cut(b.inter(b.add('sphere',[dB]),b.box(dB,dB,dB/2,0,0,0)),b.add('sphere',[r3(dB*.82)]));
 const placed=b.move(b.turn(cup,90,1,0,0),Rb,0,0);
 return ok(b.done(b.group([named(b,disc,'Runner disc with hub'),named(b,ringOf(b,placed,n),n+' buckets')])),'Pelton runner Ø'+fmt(D),['Disc Ø'+fmt(D)+' with '+n+' cup buckets Ø'+fmt(dB)+' on Ø'+fmt(2*Rb)+', hub Ø'+fmt(hub)+', bore Ø'+fmt(bore)+'.','Single-cup buckets: the splitter ridge and notch are not modelled.']);
}
function waterWheel(t){
 const D=diameterIn(t)??sizeAfter(t,'roat\\w* hidraulic\\w*|roat\\w* de apa|moar\\w* de apa|water ?wheel')??600,n=clamp(bladesIn(t,get(t,/(\d+)\s*(?:palete|paleti|cupe|scanduri)\b/)??16),6,24),W=widthIn(t)??r3(D*.3),b=builderFor(t);
 if(D<100||D>6000)return ask('Water wheels here are Ø100–6000 mm.');
 const rt=r3(Math.max(4,D*.015)),rw=r3(D*.07),ax=r3(Math.max(10,D*.06)),pd=r3(D*.17);
 const ring=b.revolve([[D/2-rw,0],[D/2,0],[D/2,rt],[D/2-rw,rt]]);
 const rings=b.group([ring,b.move(ring,0,0,W-rt)]);
 const paddle=b.box(pd,r3(Math.max(3,D*.008)),W-2*rt+.02,D/2-pd/2,0,rt-.01);
 const spoke=b.box(D-rw,r3(Math.max(6,D*.025)),rt,0,0,0);
 const spokes=b.group([ringOf(b,spoke,3),b.move(ringOf(b,spoke,3),0,0,W-rt)]);
 const shaft=b.cyl(ax,W+D*.2,0,0,-D*.1),hubs=b.group([b.cyl(ax*2.2,rt*2,0,0,-rt/2),b.cyl(ax*2.2,rt*2,0,0,W-rt*1.5)]);
 const all=b.turn(b.group([named(b,rings,'2 rims'),named(b,ringOf(b,paddle,n),n+' paddles'),named(b,spokes,'12 spokes'),named(b,b.union(shaft,hubs),'Shaft and hubs')]),90,1,0,0);
 return ok(b.done(b.move(all,0,W/2,0)),'Water wheel Ø'+fmt(D),['Ø'+fmt(D)+' × '+fmt(W)+' with '+n+' radial paddles '+fmt(pd)+' deep, 2 rims, 6 spokes per side, shaft Ø'+fmt(ax)+'; axis along Y.']);
}

const PARTS37=[
 [/\b(?:arc\w* (?:lamelar\w*|cu foi|cu lamele|in foi)|leaf spring\w*|foi de arc)\b/,leafSpring],
 [/\b(?:arc\w* (?:disc|taler|belleville|conic\w*)|disc spring|belleville\w*|saib\w* (?:belleville|conica|elastica conica))\b/,belleville],
 [/\b(?:arc\w* (?:de )?torsiune|torsion spring)\b/,torsionSpring],
 [/\b(?:rulment\w* axia\w*|rulment\w* de presiune|thrust (?:ball )?bearing|51[12]\d\d)\b/,thrustBearing],
 [/\b(?:rulment\w* (?:cu role )?conic\w*|rulment\w* cu role conice|tapered (?:roller )?bearing|30[23]\d\d)\b/,taperedBearing],
 [/\b(?:rulment\w* cu ace|colivie cu ace|needle (?:roller )?bearing|hk\s?\d{4})\b/,needleBearing],
 [/\b(?:lagar\w* de alunecare|cuzinet\w*|bucs\w* de alunecare|plain bearing|sleeve bearing|journal bearing)\b/,plainBearing],
 [/\b(?:bucs\w* cu flans\w*|flanged bush\w*|flange bush\w*)\b/,flangedBushing],
 [/\b(?:inel\w* (?:distantier|distantor|de distantare)\w*|bucs\w* (?:distantier\w*|de distantare)|spacer ring)\b/,spacerRing],
 [/\b(?:ucp|ucf|ucfl|uct|ucpa|uc)\s?2\d\d\b/,t=>bearingHousing(t.replace(/\b(uc[a-z]*)\s?2(\d\d)\b/,'$1 62$2'))],
 [/\b(?:pinion\w*|roat\w*|steluta) (?:cu |de |pentru )?lant\w* (?:dublu|duplex|triplu|triplex)\b|\b(?:duplex|triplex) sprocket\b|\bsprocket (?:duplex|triplex)\b/,t=>sprocket(t)],
 [/\b(?:cuplaj\w* cardanic\w*|articulati\w* cardanic\w*|cardan\w*|cruce\w* cardanic\w*|universal joint|u-?joint)\b/,cardan],
 [/\b(?:cuplaj\w* oldham|oldham\w*)\b/,oldham],
 [/\b(?:cuplaj\w* (?:elastic )?cu bolt\w*|cuplaj\w* cu bolturi|pin (?:and )?bush coupling)\b/,pinCoupling],
 [/\b(?:disc\w* de frana|brake disc|rotor de frana)\b/,brakeDisc],
 [/\b(?:etrier\w*(?: de frana)?|brake caliper|caliper de frana)\b/,brakeCaliper],
 [/\b(?:sabot\w*(?: de frana)?|tambur\w* de frana|brake shoes?|brake drum|frana cu tambur)\b/,brakeShoes],
 [/\b(?:ambreiaj\w*|disc\w* de ambreiaj|clutch\w*)\b/,clutchDisc],
 [/\b(?:butuc\w* canelat\w*|bucs\w* canelat\w*|splined hub|spline hub)\b/,splineHub],
 [/\b(?:arbore\w* canelat\w*|ax\w* canelat\w*|spline shaft|splined shaft)\b/,splineShaft],
 [/\b(?:geneva|roat\w* malte\w*|cruce\w* de malta|maltese\w*|mecanism\w* (?:de )?(?:geneva|cruce de malta))\b/,geneva],
 [/\b(?:piulit\w* cu bil\w*|ball nut)\b/,t=>ballNut(t)],
 [/\b(?:surub\w* cu bil\w*|ball ?screw\w*|sfu\s?\d{4})\b/,ballScrew],
 [/\b(?:ghidaj\w* liniar\w*|sin\w* liniar\w*|linear (?:guide|rail)|hgr\s?\d\d|hgh\s?\d\d|sanie liniar\w*|carucior liniar\w*|patin\w* liniar\w*|linear carriage)\b/,linearGuide],
 [/\b(?:cilindr\w* pneumatic\w*|pneumatic cylinder|piston pneumatic)\b/,pneumaticCylinder],
 [/\b(?:cilindr\w* hidraulic\w*|hydraulic cylinder|piston hidraulic|cric hidraulic)\b/,hydraulicCylinder],
 [/\b(?:tij\w* (?:de |pentru )?piston\w*|piston rod)\b/,pistonRod],
 [/\b(?:valv\w* fluture|clapet\w* fluture|robinet\w* fluture|butterfly valve)\b/,butterflyValve],
 [/\b(?:robinet\w* (?:cu )?(?:bila|sfera)|ball valve)\b/,ballValve],
 [/\b(?:racord\w* rapid\w*|cupl\w* rapid\w*|push[- ]?in fitting|quick (?:coupling|connector))\b/,quickCoupling],
 [/\b(?:duz\w*|ajutaj\w*|nozzle\w*)\b/,nozzle],
 [/\b(?:filtr\w* (?:in )?y|filtru de impuritati|y[- ]?strainer|strainer)\b/,yStrainer],
 [/\b(?:schimbator\w* de caldura|schimbator\w* (?:tubular|multitubular)|heat exchanger|fascicul tubular)\b/,heatExchanger],
 [/\b(?:rezervor\w*|vas\w* (?:sub presiune|de presiune|tampon)|butelie|recipient\w* (?:sub presiune|de aer)|pressure vessel|tank)\b/,pressureTank],
 [/\b(?:teav\w* cu flans\w*|cot\w* cu flans\w*|tronson\w* cu flans\w*|flanged (?:pipe|elbow|spool))\b/,flangedPipe],
 [/\b(?:profil\w* (?:in )?z|z[- ]?(?:profile|purlin|section)|pana z)\b/,zProfile],
 [/\b(?:profil\w* omega|omega profile|hat (?:profile|section)|profil\w* (?:tip )?palarie)\b/,omegaProfile],
 [/\b(?:plac\w* de baza|talp\w* (?:de )?stalp|base plate|column base|placa de ancorare)\b/,basePlate],
 [/\b(?:guse\w*|gusset\w*|placa triunghiulara|rigidizare triunghiulara)\b/,gusset],
 [/\b(?:ferm(?:a|e|ei|ele)|grind\w* cu zabrele|zabrele|truss\w*|capriori metalici)\b/,truss],
 [/\b(?:eclis\w*|splice plate|placa de imbinare|placa de innadire)\b/,splicePlate],
 [/\b(?:consol\w*|cantilever bracket|brat de perete)\b/,cantilever],
 [/\b(?:cadru\w* sudat\w*|cadru\w* din teava|cadru\w* metalic\w*|welded frame|sasiu\w* din teava|masa sudata)\b/,weldedFrame],
 [/\b(?:tensionar\w*|intinzator\w* (?:de )?(?:curea|lant)|rola de intindere|belt tensioner|chain tensioner|idler)\b/,tensioner],
 [/\b(?:roat\w* dintat\w* dubl\w*|pinion\w* dublu|bloc de roti|cluster gear|double gear|roti dintate duble)\b/,doubleGear],
 [/\b(?:dinti in v|in v|chevron|herringbone|in spic|dinti in spic)\b(?=.*\b(?:roat\w*|gear|pinion\w*)\b)|\b(?:roat\w*|gear|pinion\w*)\b.*\b(?:dinti in v|chevron|herringbone|in spic)\b/,herringbone],
 [/\b(?:(?:pinion\w*|roat\w* dintat\w*|roata) cu butuc|(?:pinion\w*|roat\w*) (?:cu )?dinti drepti (?:si|cu) butuc|gear with hub|hub gear)\b/,hubGear],
 [/\b(?:pomp\w* cu (?:roti|angrenaje) dintate|pomp\w* (?:cu )?angrenaj\w*|gear pump|pompa hidraulica cu roti)\b/,gearPump],
 [/\b(?:carcas\w* (?:de )?reductor\w*|cutie de viteze|carcas\w* cutie|gearbox (?:housing|case)|reductor\w* (?:carcasa|corp))\b/,gearboxHousing],
 [/\b(?:roat\w* (?:de )?(?:pod rulant|macara|rulare pe sina)|crane wheel|rail wheel)\b/,craneWheel],
 [/\b(?:simering\w*|semering\w*|inel\w* de etansare (?:radial|rotativ)\w*|garnitur\w* (?:de )?(?:arbore|ax|simering)|shaft seal|oil seal|lip seal)\b/,shaftSeal],
 [/\b(?:saib\w* (?:grower|elastic\w*|de siguranta|resort)|spring (?:lock )?washer|lock washer|split washer)\b/,lockWasher],
 [/\b(?:saib\w* (?:dintat\w*|cu dinti|zimtat\w*|evantai|crestat\w*)|tooth(?:ed)? (?:lock )?washer)\b/,toothedWasher],
 [/\b(?:saib\w* (?:de etansare|cupru|aluminiu|din cupru)|sealing washer|copper washer|crush washer)\b/,sealingWasher],
 [/\b(?:contrapiulit\w*|piulit\w* (?:subtir\w*|joasa|plata)|jam nut|thin nut)\b/,t=>nutVariant(t,'jam')],
 [/\b(?:piulit\w* (?:autoblocant\w*|cu (?:inel de )?(?:nylon|nailon|plastic|teflon)|cu insert)|nylo[ck]\w*|lock ?nut)\b/,t=>nutVariant(t,'nylock')],
 [/\b(?:piulit\w* (?:crenelat\w*|canelat\w*|cu crenel\w*|castel)|castle nut|slotted nut)\b/,t=>nutVariant(t,'castle')],
 [/\b(?:piulit\w* (?:sudabil\w*|de sudura|sudura|pentru sudura)|weld nut)\b/,t=>nutVariant(t,'weld')],
 [/\b(?:piulit\w* (?:cu flansa|cu guler|cu saiba|flansata)|flange nut)\b/,t=>nutVariant(t,'flange')],
 [/\b(?:surub\w* cu umar|shoulder (?:bolt|screw))\b/,shoulderBolt],
 [/\b(?:surub\w* (?:autofiletant\w*|pentru tabla|autoforant\w*)|self[- ]?tapping|tapping screw|st\s?\d(?:\.\d)?\s?x)\b/,selfTapping],
 [/\b(?:nit\w*|rivet\w*|pop rivet)\b/,rivet],
 [/\b(?:bolt\w* (?:cu cap|cu gaur\w*|cilindric|pentru furca|de articulatie|cu splint)|clevis pin|stift cu cap)\b/,clevisPin],
 [/\b(?:splint\w*|cui spintecat|cotter pin|split pin)\b/,cotterPin],
 [/\b(?:surub\w* (?:fluture|cu aripioare|cu cap fluture)|wing screw|thumb screw)\b/,wingScrew],
 [/\b(?:surub\w* prizonier|prizonier\w*|stud bolt)\b/,studBolt],
 [/\b(?:maner\w* (?:cu )?bila|buton\w* (?:cu )?bila|ball knob)\b/,ballKnob],
 [/\b(?:carabin\w*|carabiner|snap hook|mousqueton)\b/,carabiner],
 [/\b(?:cheie de tachelaj|cheie (?:lira|omega|in d|tip d)|shackle\w*|cheie de ridicare)\b/,shackle],
 [/^(?!.*\b(?:pinion\w*|roat\w*|steluta|sprocket|tensionar\w*|intinzator\w*)\b).*\b(?:lant\w* (?:cu role|de transmisie|de distributie)|za\w* de lant|roller chain)\b/,rollerChain],
 [/^(?!.*\b(?:pinion\w*|roat\w*|steluta|sprocket|tensionar\w*|intinzator\w*|role|lagar\w*|carlig\w*)\b).*\b(?:lant\w*|link chain|chain)\b/,linkChain],
 [/\b(?:carlig\w* de (?:macara|ridicare)|crane hook|lifting hook)\b/,craneHook],
 [/\b(?:scripet\w*|rola de cablu|sheave|pulley block|macara\w* simpl\w*|palan\w*)\b/,sheave],
 [/\b(?:troli\w*|winch\w*|vinci\w*)\b/,winch],
 [/\b(?:presetup\w*|presa ?etupa|cable gland|gland\w* de cablu)\b/,cableGland],
 [/\b(?:clem\w* (?:de |pentru )?cablu|wire rope clip|bride (?:de )?cablu)\b/,wireRopeClip],
 [/\b(?:bar\w* (?:de |din )?(?:cupru|aluminiu|alama)|busbar\w*|bara colectoare|bara plata)\b/,busbar],
 [/\b(?:amortizor\w*|shock absorber|damper|coilover)\b/,shockAbsorber],
 [/\b(?:tampon\w* (?:de )?cauciuc|silentbloc\w* (?:cu |cilindric)|rubber mount|antivibrati\w*|tampon antivibratii)\b/,rubberMount],
 [/\b(?:burghi\w*|drill bit|twist drill|spiral\w* (?:hss|de metal))\b/,drillBit],
 [/\b(?:frez\w*|end ?mill)\b/,endMill],
 [/\b(?:tarod\w*|tap (?:m\d|tool)|hand tap)\b/,tapTool],
 [/\b(?:filier\w*|round die|threading die)\b/,dieTool],
 [/\b(?:cutit\w* (?:de )?strung|lathe tool|tool bit|cutit de rabotat)\b/,latheTool],
 [/\b(?:placut\w* (?:de )?(?:strunjire|frezare|amovibil\w*)|turning insert|cnmg|dnmg|vnmg|snmg|tnmg|wnmg|ccmt|dcmt|scmt|tcmt|vcmt)\b/,turningInsert],
 [/\b(?:mandrin\w*|chuck)\b/,chuck],
 [/\b(?:varf\w* (?:de )?(?:centrare|strung|rotativ|fix)|live centre|live center|dead cent(?:re|er)|lathe cent(?:re|er))\b/,lathecentre],
 [/\b(?:menghin\w*|bench vi[sc]e|vi[sc]e)\b/,vise],
 [/\b(?:cioc\w*n|hammer)\b/,hammer],
 [/\b(?:surubelnit\w*|screwdriver)\b/,screwdriver],
 [/\b(?:cheie\w* tubular\w*|socket (?:wrench)?|tubulara)\b/,socketTool],
 [/\b(?:echer\w*|try square|engineer\w*s? square)\b/,engSquare],
 [/\b(?:dorn\w*|priboi\w*|pin punch|drift punch)\b/,drift],
 [/\b(?:pelton\w*)\b/,pelton],
 [/\b(?:roat\w* hidraulic\w*|roat\w* de apa|moar\w* de apa|water ?wheel)\b/,waterWheel],
 [/\b(?:ventilator\w* centrifugal\w*|suflant\w*|radial fan|blower wheel)\b/,t=>impeller(t+' deschis')],
 [/\b(?:bila|sfera|sphere)\s*(?:de\s*)?\d|\b(?:con|cone)\s*(?:de\s*)?\d+(?:\.\d+)?x\d|\b(?:tor|torus|piramid\w*|pyramid|prism\w*)\s*(?:de\s*|hexagonal\w*\s*|triunghiular\w*\s*|octogonal\w*\s*)?\d/,basicSolid]
];

// ───────────────────────── router ─────────────────────────

const STANDARD=[
 ...PARTS37,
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
 [/\b(?:sertar\w*|drawers?)\b/,drawer],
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
export const industrialNames=['thrust / tapered / needle bearing','plain bearing, flanged bushing','universal joint, Oldham and pin couplings','brake disc, caliper, shoes, clutch disc','splined shaft and hub','Geneva mechanism','ball screw and nut','linear guide rail and carriage','pneumatic / hydraulic cylinder','ball and butterfly valves, push-in fitting, nozzle, Y strainer','heat exchanger, pressure vessel, flanged pipe and elbow','Z / omega profile, base plate, gusset, truss, splice plate, bracket, welded frame','gear pump, gearbox housing, cluster / herringbone / hub gears','leaf, disc and torsion springs','lock, toothed and sealing washers, jam / nylock / castle / weld / flange nuts','shoulder, self-tapping and wing screws, rivets, clevis and cotter pins','carabiner, shackle, chains, crane hook, sheave, pulley block, winch','shock absorber, rubber mount, cable gland, wire rope clip, busbar','sphere, cone, torus, pyramid, prism','drill, end mill, tap, die, lathe tool, insert, chuck, centre, vise, hammer, screwdriver, socket, square, punch','Pelton runner, water wheel','flange (round, square, blind, weld-neck, DN15–DN200)','chain sprocket','gear rack','worm','parallel key','pin','circlip','pipe elbow / tee / reducer','coupling (sleeve, flange, jaw)','pillow block / flanged bearing housing','bar handle','hinge','pipe clamp','end cap','handwheel','wheel','disc','cam / eccentric','piston','connecting rod','hex / socket / countersunk bolt M3–M24','nut','washer','ball bearing (608, 6000–6304)','bushing','L bracket','L/U/T/I profile, rectangular tube','V-belt and GT2 pulley','enclosure','stepped shaft with keyway','compression / extension spring'];
/** RC36: ready-made briefs for the “Example parts” picker in the Text tab, grouped for the dropdown. */
export const examplePrompts=[
 ['Gears and transmission',['roată dințată 24 dinți modul 2','roată dințată elicoidală 20 dinți modul 2','pinion conic 20 dinți modul 2','roată melcată 30 dinți modul 2','melc modul 2','roată dințată interioară 60 dinți modul 1','reductor planetar modul 1.5','cremalieră modul 2 lungime 100','roată de lanț 20 dinți','fulie GT2 20 dinți alezaj 5','roată cu clichet 24 dinți']],
 ['Shafts, bearings, couplings',['arbore în trepte 20x30, 30x50, 25x40 cu canal de pană','arbore cotit 4 cilindri','rulment 6204','lagăr 6205','lagăr cu flanșă','lagăr liniar LM8UU','cuplaj elastic 25','cuplaj cu flanșe 30','cuplaj flexibil 5 x 8','guler de arbore 20 cu strângere','pană paralelă 8x7x40']],
 ['Fasteners',['șurub M8 x 40','șurub imbus M6x20','piuliță M10','piuliță fluture M6','piuliță înfundată M8','piuliță T pentru canal 8','șurub cu ochi M10','tijă filetată M8 x 50','distanțier hexagonal M3 x 20','insert filetat M5','știft cilindric 6x30','inel de siguranță 20','dop filetat M16']],
 ['Pipes and seals',['flanșă cu bază circulară și 4 găuri','flanșă DN50','flanșă ovală interax 60','cot de țeavă 90 grade','teu 50','racord în Y','reducție 50 la 25','niplu 1/2','garnitură DN50','o-ring 20x2','colier 40']],
 ['Rotors and fans',['elice cu 3 pale','ventilator 120 mm','rotor de pompă închis','turbină']],
 ['Mechanisms',['camă','piston','bielă','supapă','furcă M10','cap de bară M8','balama','manivelă','levier 100','volant','arc de compresie diametru 20 sârmă 2 pas 5 lungime 40']],
 ['Frames and mounts',['profil aluminiu 2020 lungime 200','profil 4080 lungime 150','colțar 60x60x4 cu nervură și 4 găuri de 5','profil U 50x30x3 lungime 200','suport motor NEMA 17','suport servo','șină DIN 100','radiator cu aripioare 60x60','carcasă 120x80x50 perete 2 rotunjită cu capac și stâlpi']],
 ['Tools and everyday parts',['cheie fixă 13-17','cheie combinată 13','cheie imbus 5','buton stea M8','mâner','cârlig','cuier','suport telefon','picior reglabil M10','butuc roată 5x112','sertar 500 lățime, 450 lungime, 150 înălțime']],
 ['Bearings, brakes and motion (RC37)',['rulment axial 51105','rulment cu role conice 30205','rulment cu ace 8x12x10','lagăr de alunecare 20x25x20','bucșă cu flanșă 12x18x15','cuplaj cardanic 20','cuplaj Oldham 20','cuplaj cu bolțuri 40','disc de frână 280','etrier de frână','ambreiaj','arbore canelat 25','mecanism Geneva 4 sloturi','șurub cu bile SFU1605 lungime 300 cu piuliță','ghidaj liniar 15','pinion cu lanț dublu 15 dinți','roată dințată cu dinți în V 30','roată dințată dublă 20 și 40 dinți','pompă cu roți dințate','carcasă reductor 200x150x120']],
 ['Fluid power, structures and lifting (RC37)',['cilindru pneumatic 32 cursă 100','cilindru hidraulic 50 cursă 200','robinet cu bilă 1/2','valvă fluture DN50','cot cu flanșe DN50','filtru Y DN25','schimbător de căldură','rezervor 400x800 orizontal','placă de bază stâlp 300x300x20','fermă 1000x300','cadru sudat 500x300 țeavă 30x30','profil Z 60x40x3 lungime 300','arc lamelar 600x50x6','arc de torsiune 15 sârmă 2','amortizor 30 cursă 80 cu arc','cârlig de macara 1t','macara simplă','troliu','lanț 10 zale','rotor Pelton']],
 ['Workshop tools and fasteners (RC37)',['menghină','ciocan','burghiu 8','freză deget 10','tarod M8','plăcuță de strunjire CNMG 120408','mandrină','vârf de centrare MT3','cheie tubulară 13','piuliță autoblocantă M8','piuliță crenelată M12','șaibă grower M8','șurub autofiletant 4.2x20','nit pop 4x12','splint 3x20','simering 20x35x7','piramidă 60x60x80']],
 ['Parts described in words',['bloc 80x50x20 cu 4 găuri de 6 la colțuri, un buzunar 40x20 adânc 5 și teșituri de 1 mm','placă 120x80x6 cu grilă 4x3 găuri de 5 pas 20','disc diametru 100 grosime 10 cu 6 găuri de 8 pe un cerc de 80 și alezaj 20','piesă în L 80x60x10 braț 20 cu 2 găuri de 6']]
];
