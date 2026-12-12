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
   p.push(b.box(22,30,8,s*14,-3,0));                 // foot
   p.push(b.box(14,14,40,s*14,0,8));                 // leg
   p.push(b.box(12,12,44,s*34,0,52));                // arm
   p.push(b.sphere(14,s*34,0,48));                   // hand
   p.push(b.cylY(8,4,s*9,-16,121));                  // eye
  }
  p.push(b.box(54,34,50,0,0,48));                    // torso
  p.push(b.cylZ(12,6,0,0,98));                       // neck
  p.push(b.box(40,32,30,0,0,104));                   // head
  p.push(b.cylZ(3,12,0,0,134));                      // antenna
  p.push(b.sphere(8,0,0,148));                       // antenna ball
  return b.group(p);
 }},
 arm:{title:'Robot arm',height:165,size:'80 × 152 × 165 mm',build(b){
  const p=[];
  p.push(b.cylZ(80,15));                             // base
  p.push(b.cylZ(56,20,0,0,15));                      // turntable
  p.push(b.cylX(36,44,0,0,52));                      // shoulder joint
  p.push(b.box(24,24,100,0,0,52));                   // lower arm
  p.push(b.cylX(30,36,0,0,152));                     // elbow joint
  p.push(b.box(22,100,22,0,50,141));                 // upper arm
  p.push(b.cylY(24,16,0,108,152));                   // wrist
  p.push(b.box(44,10,24,0,121,140));                 // gripper palm
  for(const s of [-1,1])p.push(b.box(6,30,14,s*16,141,145)); // fingers
  return b.group(p);
 }},
 gripper:{title:'Parallel robot gripper',height:104,size:'100 × 50 × 104 mm',build(b){
  const p=[];
  p.push(b.cylZ(50,8));                              // mounting flange
  p.push(b.box(70,36,34,0,0,8));                     // actuator body
  p.push(b.box(100,14,8,0,0,42));                    // linear rail
  for(const s of [-1,1]){
   p.push(b.box(16,26,12,s*30,0,42));                // jaw carriage
   p.push(b.box(10,18,50,s*30,0,54));                // finger
   p.push(b.box(3,16,30,s*23.5,0,70));               // grip pad (inner face)
  }
  return b.group(p);
 }},
 figurine:{title:'Figurine',height:140,size:'about 120 × 70 × 140 mm',build(b){
  const p=[];
  for(const s of [-1,1]){
   p.push(b.sphere(22,s*16,-4,11));                  // foot
   p.push(b.tiltedCone(30,48,s*62,s*26,0,112));      // big ear
   p.push(b.sphere(16,s*13,-27,110));                // eye
   p.push(b.tiltedCyl(12,34,s*125,s*24,0,66));       // arm
  }
  p.push(b.sphere(60,0,0,48));                       // body
  p.push(b.sphere(40,0,-13,44));                     // belly
  p.push(b.sphere(64,0,0,104));                      // head
  p.push(b.sphere(12,0,-31,97));                     // nose
  return b.group(p);
 }},
 chair:{title:'Chair',height:850,size:'420 × 420 × 850 mm',build(b){
  const p=[];
  for(const x of [-1,1])for(const y of [-1,1])p.push(b.box(35,35,430,x*185,y*185,0));   // legs
  p.push(b.box(420,420,30,0,0,430));                 // seat
  for(const x of [-1,1])p.push(b.box(35,35,390,x*185,185,460));                         // back posts
  p.push(b.box(420,30,120,0,185,730));               // backrest
  return b.group(p);
 }},
 table:{title:'Table',height:750,size:'1000 × 600 × 750 mm',build(b){
  const p=[];
  for(const x of [-1,1])for(const y of [-1,1])p.push(b.box(50,50,720,x*460,y*260,0));
  p.push(b.box(1000,600,30,0,0,720));
  for(const y of [-1,1])p.push(b.box(870,25,80,0,y*260,630));                           // aprons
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

const RULES=[
 ['arm',/\b(?:brat(?:ul)?\s+(?:de\s+)?robot\w*|robot\w*\s+arm|robot arm|manipulator|brat\s+industrial|industrial arm)\b/],
 ['gripper',/\b(?:gripper\w*|grippe|graifer|apucator|cleste\s+(?:de\s+)?robot|end[- ]?effector|effector|prehensor|robot(?:ic)? (?:hand|claw)|mana\s+de\s+robot|gheara\s+de\s+robot)\b/],
 ['robot',/\b(?:robot\w*|android|droid|humanoid|umanoid)\b/],
 ['figurine',/\b(?:figurin\w*|figur(?:e|ine)|personaj\w*|character|jucari\w*|toy|mascot\w*|creatur\w*|creature|monst(?:ru|ri|er)\w*|alien\w*|extraterestru\w*|papusa|doll|catel\w*|pisic\w*|ursulet\w*|teddy|animal\w*|pokemon)\b/],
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
 const m=MODELS[key];
 const want=conceptSize(t);
 let k=want?want/m.height:1;
 // keep every dimension inside the CAD limits
 const big=key==='chair'||key==='table';
 k=Math.min(Math.max(k,big?0.05:0.2),big?1.3:5);
 let spec;
 try{const b=builder(k);spec=b.done(m.build(b))}catch{return null}   // outside the CAD limits: leave it to the other parsers
 const size=want?'scaled to about '+Math.round(m.height*k)+' mm high':'assumed size '+m.size;
 const who=named?' There is no design for “'+named+'”: this is a generic figurine (big head, big ears) to edit, not that character.':'';
 return {spec,route:'smart',notes:m.title+' built from simple CAD shapes (rule-based, not AI), '+size+'.'+who+' Each part is an editable operation; add “de 200 mm” to the brief to change the size.'};
}

export const conceptNames=Object.keys(MODELS).concat('car');
