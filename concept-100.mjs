import {step,validateProgram} from './program-090.mjs';
import {geometricCar} from './concept-092.mjs';
// RC28: conceptual models built from simple CAD shapes (boxes, cylinders, spheres, cones), chosen by keywords
// in the brief. Rule-based, not neural generation: every model is an editable CAD program of at most 40 steps.
// Coordinates: X right, Y depth (front = -Y), Z up; box and cylinder start at z = 0, spheres are centred.

function builder(k){
 const steps=[];let n=0;
 const S=v=>Math.round(v*k*100)/100;
 const add=(op,args,refs=[],points=[])=>{const id='s'+(++n);steps.push(step(id,op,args,refs,points));return id};
 const move=(ref,x,y,z)=>x||y||z?add('translate',[S(x),S(y),S(z)],[ref]):ref;
 const turn=(ref,angle,ax,ay,az)=>add('rotate',[angle,0,0,0,ax,ay,az],[ref]);
 return {
  steps,
  box:(l,w,h,x=0,y=0,z=0)=>move(add('box',[S(l),S(w),S(h)]),x,y,z),
  cylZ:(d,h,x=0,y=0,z=0)=>move(add('cylinder',[S(d),S(h)]),x,y,z),
  // cylinders lying along X or Y, centred on (x, y, z)
  cylX:(d,len,x,y,z)=>move(turn(add('cylinder',[S(d),S(len)]),90,0,1,0),x-len/2,y,z),
  cylY:(d,len,x,y,z)=>move(turn(add('cylinder',[S(d),S(len)]),-90,1,0,0),x,y-len/2,z),
  sphere:(d,x=0,y=0,z=0)=>move(add('sphere',[S(d)]),x,y,z),
  cone:(d,h,x=0,y=0,z=0)=>move(add('cone',[S(d),S(h)]),x,y,z),
  // a cone tilted by `angle` degrees about Y (ears, arms), base placed at (x, y, z)
  tiltedCone:(d,h,angle,x,y,z)=>move(turn(add('cone',[S(d),S(h)]),angle,0,1,0),x,y,z),
  tiltedCyl:(d,h,angle,x,y,z)=>move(turn(add('cylinder',[S(d),S(h)]),angle,0,1,0),x,y,z),
  // a cylinder tilted about X: angle -60 points backwards (+Y) and up (tails)
  backCyl:(d,h,angle,x,y,z)=>move(turn(add('cylinder',[S(d),S(h)]),angle,1,0,0),x,y,z),
  // a thin plate tilted about Y (wings)
  plate:(l,w,h,angle,x,y,z)=>move(turn(add('box',[S(l),S(w),S(h)]),angle,0,1,0),x,y,z),
  count:()=>steps.length,
  // RC38: a readable name on a part, shown as a selectable component
  name:(id,label)=>{const st=steps.find(x=>x.id===id);if(st&&!st.name)st.name=String(label).slice(0,60);return id},
  cut:(a,b)=>add('cut',[],[a,b]),
  union:(a,b)=>add('add',[],[a,b]),
  extrude:(h,pts)=>add('extrude',[S(h)],[],pts.map(p=>p.map(S))),
  turn,move,
  group(refs){
   let list=[...refs];
   while(list.length>12){const head=add('compound',[],list.slice(0,12));list=[head,...list.slice(12)]}
   return list.length===1?list[0]:add('compound',[],list);
  },
  done(result){return validateProgram({type:'program',params:{},steps,result})}
 };
}

const MODELS={
 robot:{title:'Robot',height:152,size:'82 × 34 × 152 mm',build(b){
  const p=[];
  for(const s of [-1,1]){
   p.push(b.name(b.box(22,30,8,s*14,-3,0),'Foot'+(s<0?' (left)':' (right)')));                 // foot
   p.push(b.name(b.box(14,14,40,s*14,0,8),'Leg'+(s<0?' (left)':' (right)')));                 // leg
   p.push(b.name(b.box(12,12,44,s*34,0,52),'Arm'+(s<0?' (left)':' (right)')));                // arm
   p.push(b.name(b.sphere(14,s*34,0,48),'Hand'+(s<0?' (left)':' (right)')));                   // hand
   p.push(b.name(b.cylY(8,4,s*9,-16,121),'Eye'+(s<0?' (left)':' (right)')));                  // eye
  }
  p.push(b.name(b.box(54,34,50,0,0,48),'Torso'));                    // torso
  p.push(b.name(b.cylZ(12,6,0,0,98),'Neck'));                       // neck
  p.push(b.name(b.box(40,32,30,0,0,104),'Head'));                   // head
  p.push(b.name(b.cylZ(3,12,0,0,134),'Antenna'));                      // antenna
  p.push(b.name(b.sphere(8,0,0,148),'Antenna ball'));                       // antenna ball
  return b.group(p);
 }},
 arm:{title:'Robot arm',height:165,size:'80 × 152 × 165 mm',build(b){
  const p=[];
  p.push(b.name(b.cylZ(80,15),'Base'));                             // base
  p.push(b.name(b.cylZ(56,20,0,0,15),'Turntable'));                      // turntable
  p.push(b.name(b.cylX(36,44,0,0,52),'Shoulder joint'));                      // shoulder joint
  p.push(b.name(b.box(24,24,100,0,0,52),'Lower arm'));                   // lower arm
  p.push(b.name(b.cylX(30,36,0,0,152),'Elbow joint'));                     // elbow joint
  p.push(b.name(b.box(22,100,22,0,50,141),'Upper arm'));                 // upper arm
  p.push(b.name(b.cylY(24,16,0,108,152),'Wrist'));                   // wrist
  p.push(b.name(b.box(44,10,24,0,121,140),'Gripper palm'));                 // gripper palm
  for(const s of [-1,1])p.push(b.name(b.box(6,30,14,s*16,141,145),'Fingers'+(s<0?' (left)':' (right)'))); // fingers
  return b.group(p);
 }},
 gripper:{title:'Parallel robot gripper',height:104,size:'100 × 50 × 104 mm',build(b){
  const p=[];
  p.push(b.name(b.cylZ(50,8),'Mounting flange'));                              // mounting flange
  p.push(b.name(b.box(70,36,34,0,0,8),'Actuator body'));                     // actuator body
  p.push(b.name(b.box(100,14,8,0,0,42),'Linear rail'));                    // linear rail
  for(const s of [-1,1]){
   p.push(b.name(b.box(16,26,12,s*30,0,42),'Jaw carriage'+(s<0?' (left)':' (right)')));                // jaw carriage
   p.push(b.name(b.box(10,18,50,s*30,0,54),'Finger'+(s<0?' (left)':' (right)')));                // finger
   p.push(b.name(b.box(3,16,30,s*23.5,0,70),'Grip pad (inner face)'+(s<0?' (left)':' (right)')));               // grip pad (inner face)
  }
  return b.group(p);
 }},
 chair:{title:'Chair',height:850,size:'420 × 420 × 850 mm',build(b){
  const p=[];
  for(const x of [-1,1])for(const y of [-1,1])p.push(b.box(35,35,430,x*185,y*185,0));   // legs
  p.push(b.name(b.box(420,420,30,0,0,430),'Seat'));                 // seat
  for(const x of [-1,1])p.push(b.name(b.box(35,35,390,x*185,185,460),'Back posts'));                         // back posts
  p.push(b.name(b.box(420,30,120,0,185,730),'Backrest'));               // backrest
  return b.group(p);
 }},
 table:{title:'Table',height:750,size:'1000 × 600 × 750 mm',build(b){
  const p=[];
  for(const x of [-1,1])for(const y of [-1,1])p.push(b.box(50,50,720,x*460,y*260,0));
  p.push(b.box(1000,600,30,0,0,720));
  for(const y of [-1,1])p.push(b.name(b.box(870,25,80,0,y*260,630),'Aprons'));                           // aprons
  return b.group(p);
 }},
 mug:{title:'Mug',height:95,size:'Ø80 × 95 mm plus handle',build(b){
  const outer=b.cylZ(80,95),inner=b.cylZ(72,95,0,0,6);
  const cup=b.cut(outer,inner);
  const grip=b.box(12,14,62,52,0,16);
  const top=b.box(20,14,10,43,0,68),bottom=b.box(20,14,10,43,0,16);
  return b.union(b.union(b.union(cup,grip),top),bottom);
 }},
 house:{title:'House',height:140,size:'120 × 100 × 140 mm',build(b){
  const walls=b.box(120,100,80);
  const door=b.box(24,12,42,0,-50,0);
  const w1=b.box(22,12,20,-36,-50,40),w2=b.box(22,12,20,36,-50,40);
  const body=b.cut(b.cut(b.cut(walls,door),w1),w2);
  // roof: triangle in XY (apex +Y) extruded along Z, turned so the apex points up, then placed on the walls
  const roof=b.move(b.turn(b.extrude(110,[[-66,0],[66,0],[0,48]]),90,1,0,0),0,55,80);
  const chimney=b.box(16,16,30,30,10,110);
  return b.group([body,roof,chimney]);
 }},
 rocket:{title:'Rocket',height:165,size:'Ø40 × 165 mm with fins',build(b){
  const p=[b.cylZ(40,120,0,0,5),b.cone(40,40,0,0,125),b.cone(26,8,0,0,0),b.cylZ(30,6,0,0,0)];
  p.push(b.box(56,4,40,25,0,5),b.box(56,4,40,-25,0,5),b.box(4,56,40,0,25,5),b.box(4,56,40,0,-25,5));
  return b.group(p);
 }},
 tree:{title:'Tree',height:140,size:'Ø80 × 140 mm',build(b){
  return b.group([b.cylZ(16,40),b.cone(80,60,0,0,35),b.cone(64,50,0,0,68),b.cone(44,40,0,0,100)]);
 }}
};

// Figurines follow the description, not a character name (the app has no knowledge of characters):
// four body types and optional features. Each body returns the parts plus where features attach.
const FIGURINES={
 humanoid:{title:'Humanoid figurine',height:148,size:'about 95 × 40 × 148 mm',body(b){
  const p=[];
  for(const s of [-1,1]){
   p.push(b.name(b.cylZ(16,62,s*11,0,0),'Leg'+(s<0?' (left)':' (right)')));                   // leg
   p.push(b.name(b.box(20,30,8,s*11,-6,0),'Foot'+(s<0?' (left)':' (right)')));                 // foot
   p.push(b.name(b.tiltedCyl(12,52,s*160,s*29,0,110),'Arm'+(s<0?' (left)':' (right)')));      // arm
   p.push(b.name(b.sphere(16,s*47,0,61),'Hand'+(s<0?' (left)':' (right)')));                   // hand
   p.push(b.name(b.sphere(6,s*7,-16,134),'Eye'+(s<0?' (left)':' (right)')));                  // eye
  }
  p.push(b.name(b.box(48,26,54,0,0,58),'Torso'));                    // torso
  p.push(b.name(b.sphere(36,0,0,130),'Head'));                      // head
  return {p,head:[0,0,130,18],hip:[0,13,62],back:[0,13,95]};
 }},
 muscular:{title:'Muscular figurine',height:131,size:'about 135 × 45 × 131 mm',body(b){
  const p=[];
  for(const s of [-1,1]){
   p.push(b.name(b.cylZ(24,56,s*15,0,0),'Thick leg'+(s<0?' (left)':' (right)')));                   // thick leg
   p.push(b.name(b.box(28,36,10,s*15,-6,0),'Big foot'+(s<0?' (left)':' (right)')));                // big foot
   p.push(b.name(b.sphere(30,s*38,0,92),'Shoulder'+(s<0?' (left)':' (right)')));                   // shoulder
   p.push(b.name(b.tiltedCyl(24,50,s*165,s*42,0,92),'Big arm'+(s<0?' (left)':' (right)')));       // big arm
   p.push(b.name(b.sphere(28,s*55,0,44),'Fist'+(s<0?' (left)':' (right)')));                   // fist
  }
  p.push(b.name(b.box(72,38,44,0,0,54),'Chest'));                    // chest
  p.push(b.name(b.cylZ(18,10,0,0,96),'Neck'));                      // neck
  p.push(b.name(b.sphere(30,0,0,116),'Small head'));                      // small head
  return {p,head:[0,0,116,15],hip:[0,19,56],back:[0,19,80]};
 }},
 round:{title:'Round mascot figurine',height:112,size:'about 110 × 95 × 112 mm',body(b){
  const p=[];
  for(const s of [-1,1]){
   p.push(b.name(b.sphere(28,s*22,-8,12),'Foot'+(s<0?' (left)':' (right)')));                  // foot
   p.push(b.name(b.sphere(20,s*17,-40,72),'Big eye'+(s<0?' (left)':' (right)')));                 // big eye
   p.push(b.name(b.tiltedCyl(12,26,s*110,s*44,0,58),'Short arm'+(s<0?' (left)':' (right)')));       // short arm
  }
  p.push(b.name(b.sphere(96,0,0,58),'Round body'));                       // round body
  p.push(b.name(b.sphere(10,0,-48,58),'Nose'));                     // nose
  return {p,head:[0,0,58,48],hip:[0,46,30],back:[0,40,70]};
 }},
 animal:{title:'Animal figurine',height:140,size:'about 120 × 70 × 140 mm',body(b){
  const p=[];
  for(const s of [-1,1]){
   p.push(b.name(b.sphere(22,s*16,-4,11),'Foot'+(s<0?' (left)':' (right)')));                  // foot
   p.push(b.name(b.sphere(16,s*13,-27,110),'Eye'+(s<0?' (left)':' (right)')));                // eye
   p.push(b.name(b.tiltedCyl(12,34,s*125,s*24,0,66),'Arm'+(s<0?' (left)':' (right)')));       // arm
  }
  p.push(b.name(b.sphere(60,0,0,48),'Body'));                       // body
  p.push(b.name(b.sphere(40,0,-13,44),'Belly'));                     // belly
  p.push(b.name(b.sphere(64,0,0,104),'Head'));                      // head
  p.push(b.name(b.sphere(12,0,-31,97),'Nose'));                     // nose
  return {p,head:[0,0,104,32],hip:[0,28,40],back:[0,26,60],ears:true};
 }}
};
const FIG_BODY=[
 ['muscular',/\b(?:muscul\w*|puternic\w*|voinic\w*|strong|muscular|buff|uria\w*|giant|gigant\w*|lat in umeri|culturist\w*)\b/],
 ['round',/\b(?:rotund\w*|round|minge|ball|bila|gras\w*|chubby|pufos\w*|blob|ou|egg)\b/],
 ['animal',/\b(?:animal\w*|creatur\w*|creature|monst(?:ru|ri|er)\w*|alien\w*|extraterestru\w*|pisic\w*|cat|catel\w*|caine|dog|iepur\w*|bunny|rabbit|ursulet\w*|urs|bear|teddy|vulpe|fox|soarece|mouse|koala|panda|urechi mari|big ears|pokemon)\b/],
 ['humanoid',/./]
];
const FIG_FEATURES={
 ears:/\b(?:urechi|ears?)\b/,tail:/\b(?:coada|tail)\b/,wings:/\b(?:aripi|aripa|wings?)\b/,
 horns:/\b(?:coarne|corn|horns?)\b/,antennae:/\b(?:antene|antena|antenn\w*)\b/
};
const FIG_WORDS=/\b(?:figurin\w*|figur(?:e|ine)|personaj\w*|character|jucari\w*|toy|mascot\w*|papusa|doll|cu|si|and|with|de|un|o|a|an|the|mare|mari|mic|mica|big|small|vreau|fa|make)\b/g;

function figurine(b,t){
 const kind=FIG_BODY.find(([,re])=>re.test(t))[0];
 const F=FIGURINES[kind];
 const {p,head,hip,back,ears}=F.body(b);
 const [hx,hy,hz,hr]=head;const added=[];
 const room=n=>b.count()+n<=37;
 if((ears||FIG_FEATURES.ears.test(t))&&kind!=='animal'&&room(6)){for(const s of [-1,1])p.push(b.tiltedCone(hr*0.55,hr*0.75,s*32,s*hr*0.62,hy,hz+hr*0.6));added.push('ears')}
 if(ears&&kind==='animal'){for(const s of [-1,1])p.push(b.tiltedCone(22,28,s*30,s*19,0,124))}
 if(FIG_FEATURES.horns.test(t)&&room(6)){for(const s of [-1,1])p.push(b.tiltedCone(hr*0.35,hr*0.8,s*25,s*hr*0.45,hy,hz+hr*0.8));added.push('horns')}
 if(FIG_FEATURES.antennae.test(t)&&room(6)){for(const s of [-1,1])p.push(b.tiltedCyl(3,hr*1.2,s*20,s*hr*0.4,hy,hz+hr*0.85));added.push('antennae')}
 if(FIG_FEATURES.tail.test(t)&&room(3)){p.push(b.backCyl(10,hr*2.2,-65,hip[0],hip[1],hip[2]));added.push('tail')}
 if(FIG_FEATURES.wings.test(t)&&room(6)){for(const s of [-1,1])p.push(b.plate(4,hr*1.6,hr*2.4,s*35,s*8,back[1],back[2]-hr));added.push('wings')}
 return {result:b.group(p),F,added};
}

const RULES=[
 ['arm',/\b(?:brat(?:ul)?\s+(?:de\s+)?robot\w*|robot\w*\s+arm|robot arm|manipulator|brat\s+industrial|industrial arm)\b/],
 ['gripper',/\b(?:gripper\w*|grippe|graifer|apucator|cleste\s+(?:de\s+)?robot|end[- ]?effector|effector|prehensor|robot(?:ic)? (?:hand|claw)|mana\s+de\s+robot|gheara\s+de\s+robot)\b/],
 ['robot',/\b(?:robot\w*|android|droid|humanoid|umanoid)\b/],
 ['figurine',/\b(?:omulet\w*|erou|eroi|hero|supererou\w*|superhero|luptator\w*|warrior|figurin\w*|figur(?:e|ine)|personaj\w*|character|jucari\w*|toy|mascot\w*|creatur\w*|creature|monst(?:ru|ri|er)\w*|alien\w*|extraterestru\w*|papusa|doll|catel\w*|pisic\w*|ursulet\w*|teddy|animal\w*|pokemon)\b/],
 ['car',/\b(?:masina|masinuta|automobil|car|vehicle|vehicul)\b/],
 ['chair',/\b(?:scaun\w*|chair)\b/],
 ['table',/\b(?:masa|masuta|table|birou|desk)\b/],
 ['mug',/\b(?:cana|ceasca|mug|cup)\b/],
 ['house',/\b(?:casa|casuta|house|cabana|cottage)\b/],
 ['rocket',/\b(?:racheta|rocket)\b/],
 ['tree',/\b(?:copac\w*|brad\w*|tree|pom)\b/]
];
// requests that describe a mechanical part stay with the part parser
const TECHNICAL=/\b(?:gaur\w*|hole\w*|filet\w*|thread\w*|flans\w*|flange|roat\w*|gear\w*|tub|teava|tube|pipe|saib\w*|washer|placa|plate|suport|bracket|carcasa|housing|ax|shaft|bucsa|bushing|modul|module|teeth|dinti|pas|pitch|chamfer|fillet|tesitur\w*|racordare)\b/;

function normal(s){return String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim()}

/** Target size from the brief ("de 20 cm", "200 mm inalt", "height 150 mm"), in mm, or null. */
export function conceptSize(t){
 const m=t.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/);if(!m)return null;
 const v=+m[1].replace(',','.')*(m[2]==='cm'?10:m[2]==='m'?1000:1);
 return v>0?v:null;
}

export function conceptualRequest(input){
 const t=normal(input);
 if(!t)return null;
 let key=null;
 for(const [k,re] of RULES)if(re.test(t)){key=k;break}
 // "vreau sa-l faci pe Stitch": a named character we have no design for -> a generic figurine
 let named=null;
 if(!key){const m=t.match(/\b(?:faci|fa|facem|creezi|modelezi|construiesti|generezi|desenezi)\b.*?\bpe\s+([a-z][a-z0-9-]{1,30})/);if(m){key='figurine';named=m[1]}}
 if(!key)return null;
 if(TECHNICAL.test(t)&&!['arm','gripper','robot'].includes(key))return null;
 if(key==='car'){
  if(/\d/.test(t))return null;   // a car brief with numbers (size, wheel count) is left to the other parsers, as before
  return {spec:geometricCar(),route:'smart',notes:'Conceptual car, not AI output. Assumed dimensions: 120 × 82 × 58 mm overall; 4 wheels Ø30 × 10 mm; simplified body and cabin. Edit CAD operations to customize.'};
 }
 const want=conceptSize(t);
 const clamp=(k,big)=>Math.min(Math.max(k,big?0.05:0.2),big?1.3:5);
 if(key==='figurine'){
  // a name left after the figurine words and the description ("figurina hulk", "vreau sa-l faci pe Stitch")
  if(!named){
   let rest=t.replace(/\d+(?:[.,]\d+)?\s*(?:mm|cm|m)\b/g,' ');
   for(const [,re] of FIG_BODY.slice(0,-1))rest=rest.replace(new RegExp(re.source,'g'),' ');
   for(const re of Object.values(FIG_FEATURES))rest=rest.replace(new RegExp(re.source,'g'),' ');
   rest=rest.replace(FIG_WORDS,' ').replace(/\s+/g,' ').trim();
   if(rest&&rest.length>=3&&rest.split(' ').length<=3)named=rest;
  }
  const kind=FIG_BODY.find(([,re])=>re.test(t))[0];
  const F=FIGURINES[kind];
  const k=clamp(want?want/F.height:1,false);
  let spec,added=[];
  try{const b=builder(k);const r=figurine(b,t);added=r.added;spec=b.done(r.result)}catch{return null}
  const size=want?'scaled to about '+Math.round(F.height*k)+' mm high':'assumed size '+F.size;
  const extra=added.length?' With '+added.join(', ')+'.':'';
  const who=named?' The app does not know what “'+named+'” looks like: this is a generic figurine built from your description, not that character. Describe it to change it (muscular, round, animal; with ears, tail, wings, horns, antennae) or import a plan from an external AI.':' Describe it to change it: muscular, round, animal; with ears, tail, wings, horns, antennae.';
  return {spec,route:'smart',notes:F.title+' built from simple CAD shapes (rule-based, not AI), '+size+'.'+extra+who+' Each part is an editable operation.'};
 }
 const m=MODELS[key];
 const k=clamp(want?want/m.height:1,key==='chair'||key==='table');
 let spec;
 try{const b=builder(k);spec=b.done(m.build(b))}catch{return null}   // outside the CAD limits: leave it to the other parsers
 const size=want?'scaled to about '+Math.round(m.height*k)+' mm high':'assumed size '+m.size;
 return {spec,route:'smart',notes:m.title+' built from simple CAD shapes (rule-based, not AI), '+size+'. Each part is an editable operation; add “de 200 mm” to the brief to change the size.'};
}

export const conceptNames=Object.keys(MODELS).concat('figurine','car');
