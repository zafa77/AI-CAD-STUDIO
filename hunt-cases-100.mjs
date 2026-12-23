import {compileParts,partsBounds} from './parts-100.mjs';
// RC44 student lab: the parts to inspect. Data only, no DOM.
//  origin 'ai'       – the parts list is exactly what the AI returned for the platform's own request (`request`, the text sent). Nothing in it
//                      was edited; as for every pasted plan, the object is only lifted so that it stands on z=0. The requirement is based on the
//                      request but was made more precise afterwards: from where a size is measured, what may not overlap, for the hook also the
//                      material and the safety factor. The AI never saw these additions, so the lab shows the request next to the result.
//  origin 'authored' – part and error were made for teaching; the errors are typical ones, but no AI made them.
//  reference:true    – the correct version shown after an answer (`fixed`). It is never asked (hunt-100.mjs skips it).
//  truth.errors[0] is the main error. An error counts as found where a click falls within r mm of `at` or of a point in `also`;
//  `accept` lists other types that describe the same fact equally well. Each faulty part of the test forms has exactly one error.
//  remark            – something worth knowing about the part that is not an error against the requirement and is never scored.
//  Forms A and B are balanced in number and type of errors, origin and correct parts. Equal difficulty has NOT been tested with students.
//  load.dir is a direction in model axes; the stresses in the explanations are the results of fea-100.mjs, a simplified estimate.
export const CASE_SET='rc45-1';
export const ERROR_TYPES=['dimension','missing','edge','thin','fit'];
export const TYPE_TEXT={
 dimension:{ro:['Dimensiune greșită','O cotă (lungime, diametru, adâncime) diferă de cerință.'],en:['Wrong dimension','A size (length, diameter, depth) differs from the requirement.']},
 missing:{ro:['Element lipsă sau în plus','Lipsește ceva cerut, există ceva în plus sau numărul este greșit.'],en:['Missing or extra feature','Something required is absent, something is extra, or the count is wrong.']},
 edge:{ro:['Prea aproape de margine','O gaură este prea aproape de o margine sau de alt element.'],en:['Too close to an edge','A hole is too close to an edge or to another feature.']},
 thin:{ro:['Perete prea subțire','Un perete sau o secțiune este sub grosimea minimă cerută.'],en:['Too thin','A wall or a section is below the required minimum thickness.']},
 fit:{ro:['Piesele nu se potrivesc','Piesele se suprapun, nu au jocul cerut sau nu se îmbină.'],en:['Parts do not fit','Parts overlap, lack the required clearance or do not join.']}};
const SOURCE="Claude, answer to the platform's own request, 2026-12-23, geometry unchanged";
// The requests sent and the parts lists returned (two models; the second answer to a request is named …2).
export const ASKED={
 // asked and stored in hunt-ai-raw-100.json, but not used as a lab part
 motor_plate:"NEMA 17 motor mounting plate 60 x 60 x 5 mm: centre hole 23 mm diameter, four 3.4 mm screw holes on a 31 x 31 mm square pattern, and four 5 mm mounting holes 7 mm from the edges in the corners.",
 box_lid:"Electronics box with a separate lid placed next to it: outside 100 x 60 x 30, walls 2 mm, floor 2 mm. The lid is 100 x 60 x 2 with an inner lip that fits inside the box opening with 0.2 mm clearance on each side, lip 3 mm high.",
 shaft:"Stepped shaft along X, total length 120: left journal 15 diameter x 25 long, middle section 25 diameter x 60 long, right journal 15 diameter x 35 long, with a 5 wide x 3 deep keyway 30 long cut in the top of the middle section.",
 heat_sink:"Heat sink: base 60 x 60 x 6, 10 straight fins along Y, each 1.5 thick and 24 high, equally spaced with the outer fins flush with the base edges, four 3.2 mm mounting holes in the corners 4 mm from the edges between fins.",
 wall_bracket:"L-shaped wall bracket: vertical plate 80 wide x 100 high x 6 thick, horizontal shelf plate 80 wide x 70 deep x 6 thick, two triangular gussets 5 thick, four 6.5 mm screw holes in the vertical plate with at least 13 mm from hole centre to every edge.",
 bearing_block:"Pillow block for a 608 bearing (outer diameter 22, width 7): base 70 x 24 x 10, housing outer diameter 34, bearing pocket 22.1 diameter and 7 deep from the front, shaft hole 12 through the back wall, shaft axis 30 mm above the ground, two 6.5 mm base holes 54 mm apart.",
 pipe_flange:"Pipe flange: disc 120 diameter x 12 thick, bore 50, raised hub 70 outside diameter and 20 high above the disc, six 11 mm bolt holes equally spaced on a 95 mm bolt circle.",
 hinge:"Two-leaf door hinge laid flat open: each leaf 60 long x 30 wide x 3 thick, barrel outside diameter 9 split in 5 knuckles (3 on one leaf, 2 on the other), pin 5 diameter through all knuckles, three 4.5 mm screw holes per leaf.",
 phone_stand:"Phone stand 80 wide: back support leaning back 20 degrees from vertical, 110 long, 5 thick; base 80 x 90 x 5; front lip 12 high with a slot 12 mm deep for the phone and a 14 mm wide cable opening in the middle of the lip.",
 clamp:"Pipe clamp for a 40 mm pipe: two half rings, 20 wide, wall 5 thick, inner diameter 40, with ears 20 long x 6 thick on both sides, a gap of 2 mm between the two halves, and one 6.5 mm bolt hole through each pair of ears.",
 pulley:"Flat-belt pulley: rim outside diameter 100, width 30, rim 5 thick, five spokes 10 wide and 8 thick, hub 30 diameter and 36 wide, bore 12 with a 4 x 2 mm keyway.",
 hook:"Wall hook: back plate 40 x 80 x 5 with two 5 mm holes 60 mm apart vertically, arm 12 diameter sticking out 45 mm from the lower half, tip bent up 20 mm; it must hold 5 kg."};
const AI={
 wall_bracket:[{"n":"Vertical plate","s":"box","d":[80,6,100],"at":[0,3,0]},{"n":"Shelf plate","s":"box","d":[80,70,6],"at":[0,-32,0]},{"n":"Gussets","s":"prism","ax":"x","h":5,"pts":[[0,6],[-30,6],[0,36]],"at":[30,0,0],"mir":"x"},{"n":"Screw holes","s":"cyl","d":[6.5,10],"ax":"y","at":[27,3,21.75],"rep":[2,0,0,50],"mir":"x","op":"cut","of":"Vertical plate"}],
 pipe_flange:[{"n":"Disc","s":"cyl","d":[120,12],"at":[0,0,0]},{"n":"Hub","s":"cyl","d":[70,20],"at":[0,0,12]},{"n":"Bore disc","s":"cyl","d":[50,50],"at":[0,0,-5],"op":"cut","of":"Disc"},{"n":"Bore hub","s":"cyl","d":[50,50],"at":[0,0,-5],"op":"cut","of":"Hub"},{"n":"Bolt holes","s":"cyl","d":[11,14],"at":[47.5,0,-1],"ring":6,"op":"cut","of":"Disc"}],
 hinge:[{"n":"Leaf A","s":"box","d":[60,30,3],"at":[-30,0,0]},{"n":"Leaf B","s":"box","d":[60,30,3],"at":[30,0,0]},{"n":"Knuckles A","s":"cyl","d":[9,6],"ax":"y","at":[0,-12,0],"rep":[3,0,12,0]},{"n":"Knuckles B","s":"cyl","d":[9,6],"ax":"y","at":[0,-6,0],"rep":[2,0,12,0]},{"n":"Pin","s":"cyl","d":[5,30],"ax":"y","at":[0,0,2]},{"n":"Screw holes A","s":"cyl","d":[4.5,5],"at":[-50,0,-1],"rep":[3,10,0,0],"op":"cut","of":"Leaf A"},{"n":"Screw holes B","s":"cyl","d":[4.5,5],"at":[20,0,-1],"rep":[3,10,0,0],"op":"cut","of":"Leaf B"}],
 pulley:[{"n":"Rim","s":"cyl","d":[100,30],"at":[0,0,0]},{"n":"Rim bore","s":"cyl","d":[90,30],"at":[0,0,-1],"op":"cut","of":"Rim"},{"n":"Spokes","s":"box","d":[30,10,8],"at":[30,0,11],"ring":5},{"n":"Hub","s":"cyl","d":[30,36],"at":[0,0,-3]},{"n":"Bore","s":"cyl","d":[12,42],"at":[0,0,-4],"op":"cut","of":"Hub"},{"n":"Keyway","s":"box","d":[2,4,36],"at":[7,0,-3],"op":"cut","of":"Hub"}],
 wall_bracket2:[{"n":"Vertical plate","s":"box","d":[80,6,100],"at":[0,32,0]},{"n":"Shelf plate","s":"box","d":[80,70,6],"at":[0,0,94],"op":"join"},{"n":"Lower screw holes","s":"cyl","ax":"y","d":[6.5,8],"at":[27,32,9.75],"mir":"x","op":"cut","of":"Vertical plate"},{"n":"Upper screw holes","s":"cyl","ax":"y","d":[6.5,8],"at":[27,32,71.75],"mir":"x","op":"cut","of":"Vertical plate"},{"n":"Left gusset","s":"prism","ax":"x","h":5,"pts":[[30,95],[-31,95],[30,34]],"at":[-37.5,0,0]},{"n":"Right gusset","s":"prism","ax":"x","h":5,"pts":[[30,95],[-31,95],[30,34]],"at":[37.5,0,0]}],
 hinge2:[{"n":"Leaf A","s":"box","d":[60,25.2,3],"at":[0,-17.4,0]},{"n":"Leaf A tabs","s":"box","d":[11.8,5.2,3],"at":[-24,-2.4,0],"rep":[3,24,0,0],"op":"join"},{"n":"Leaf A knuckles","s":"cyl","ax":"x","d":[9,11.8],"at":[-24,0,0],"rep":[3,24,0,0],"op":"join"},{"n":"Leaf A bore","s":"cyl","ax":"x","d":[5,62],"at":[0,0,2],"op":"cut","of":"Leaf A"},{"n":"Leaf A screw holes","s":"cyl","d":[4.5,5],"at":[-21,-18,-1],"rep":[3,21,0,0],"op":"cut","of":"Leaf A"},{"n":"Leaf B","s":"box","d":[60,25.2,3],"at":[0,17.4,0]},{"n":"Leaf B tabs","s":"box","d":[11.8,5.2,3],"at":[-12,2.4,0],"rep":[2,24,0,0],"op":"join"},{"n":"Leaf B knuckles","s":"cyl","ax":"x","d":[9,11.8],"at":[-12,0,0],"rep":[2,24,0,0],"op":"join"},{"n":"Leaf B bore","s":"cyl","ax":"x","d":[5,62],"at":[0,0,2],"op":"cut","of":"Leaf B"},{"n":"Leaf B screw holes","s":"cyl","d":[4.5,5],"at":[-21,18,-1],"rep":[3,21,0,0],"op":"cut","of":"Leaf B"},{"n":"Pin","s":"cyl","ax":"x","d":[5,60],"at":[0,0,2]}],
 bearing_block2:[{"n":"Base","s":"box","d":[70,24,10],"at":[0,0,0]},{"n":"Base holes","s":"cyl","d":[6.5,12],"at":[27,0,-1],"op":"cut","of":"Base","mir":"x"},{"n":"Housing","s":"cyl","ax":"y","d":[34,24],"at":[0,0,13]},{"n":"Pedestal","s":"box","d":[34,24,21],"at":[0,0,9],"op":"join"},{"n":"Bearing pocket","s":"cyl","ax":"y","d":[22.1,7],"at":[0,-8.5,18.95],"op":"cut","of":"Housing"},{"n":"Shaft hole","s":"cyl","ax":"y","d":[12,19],"at":[0,3.5,24],"op":"cut","of":"Housing"}],
 clamp2:[{"n":"Lower half ring","s":"prism","ax":"y","h":20,"pts":[[-24.98,-1],[-23.49,-8.55],[-19.15,-16.07],[-12.5,-21.65],[-6.47,-24.15],[0,-25],[6.47,-24.15],[12.5,-21.65],[19.15,-16.07],[23.49,-8.55],[24.98,-1],[19.97,-1],[18.79,-6.84],[15.32,-12.86],[10,-17.32],[5.18,-19.32],[0,-20],[-5.18,-19.32],[-10,-17.32],[-15.32,-12.86],[-18.79,-6.84],[-19.97,-1]],"at":[0,0,25]},{"n":"Lower ears","s":"box","d":[21.5,20,6],"at":[34.25,0,18],"mir":"x","op":"join"},{"n":"Lower bolt holes","s":"cyl","d":[6.5,8],"at":[35,0,17],"mir":"x","op":"cut","of":"Lower half ring"},{"n":"Upper half ring","s":"prism","ax":"y","h":20,"pts":[[-24.98,1],[-23.49,8.55],[-19.15,16.07],[-12.5,21.65],[-6.47,24.15],[0,25],[6.47,24.15],[12.5,21.65],[19.15,16.07],[23.49,8.55],[24.98,1],[19.97,1],[18.79,6.84],[15.32,12.86],[10,17.32],[5.18,19.32],[0,20],[-5.18,19.32],[-10,17.32],[-15.32,12.86],[-18.79,6.84],[-19.97,1]],"at":[0,0,25]},{"n":"Upper ears","s":"box","d":[21.5,20,6],"at":[34.25,0,26],"mir":"x","op":"join"},{"n":"Upper bolt holes","s":"cyl","d":[6.5,8],"at":[35,0,25],"mir":"x","op":"cut","of":"Upper half ring"}],
 pulley2:[{"n":"Rim","s":"cyl","d":[100,30],"at":[0,0,3]},{"n":"Rim inside","s":"cyl","d":[90,32],"at":[0,0,2],"op":"cut","of":"Rim"},{"n":"Spokes","s":"box","d":[31.5,10,8],"at":[29.75,0,14],"ring":5,"op":"join"},{"n":"Hub","s":"cyl","d":[30,36],"at":[0,0,0],"op":"join"},{"n":"Bore","s":"cyl","d":[12,38],"at":[0,0,-1],"op":"cut","of":"Rim"},{"n":"Keyway","s":"box","d":[4,4,38],"at":[6,0,-1],"op":"cut","of":"Rim"}],
 phone_stand2:[{"n":"Base","s":"box","d":[80,90,5],"at":[0,0,0]},{"n":"Front lip","s":"box","d":[80,5,12],"at":[0,-42.5,5]},{"n":"Cable opening","s":"box","d":[14,7,13],"at":[0,-42.5,5],"op":"cut","of":"Front lip"},{"n":"Back support","s":"prism","ax":"x","h":80,"pts":[[-28,5],[9.62,108.37],[14.32,106.66],[-23.3,3.29]],"at":[0,0,0]},{"n":"Left brace","s":"prism","ax":"x","h":5,"pts":[[-23,4],[-10,40],[22,4]],"at":[-30,0,0]},{"n":"Right brace","s":"prism","ax":"x","h":5,"pts":[[-23,4],[-10,40],[22,4]],"at":[30,0,0]}],
 hook2:[{"n":"Back plate","s":"box","d":[40,5,80],"at":[0,22.5,0]},{"n":"Screw holes","s":"cyl","ax":"y","d":[5,9],"at":[0,22.5,7.5],"rep":[2,0,0,60],"op":"cut","of":"Back plate"},{"n":"Arm","s":"cyl","ax":"y","d":[12,40],"at":[0,1,22]},{"n":"Root collar","s":"cyl","ax":"y","d":[18,4],"at":[0,18.5,19]},{"n":"Elbow","s":"sphere","d":[12],"at":[0,-19,22]},{"n":"Tip","s":"cyl","d":[12,20],"at":[0,-19,28]},{"n":"Tip end","s":"sphere","d":[12],"at":[0,-19,42]},{"n":"Gusset","s":"prism","ax":"x","h":6,"pts":[[21,24],[21,15],[11,24]],"at":[0,0,0]}]};
const stand=parts=>{const low=partsBounds(parts).min[2];return low?parts.map(p=>({...p,at:[p.at[0],p.at[1],p.at[2]-low]})):parts};
const both=([x,y,z])=>[[-x,y,z]],ring=(n,r,z)=>Array.from({length:n-1},(_,i)=>{const a=(i+1)*2*Math.PI/n;return [Math.round(r*Math.cos(a)*100)/100,Math.round(r*Math.sin(a)*100)/100,z]});

/** Points along the four sides of a rectangle (half sizes hx, hy) round (cx, 0). */
const around=(cx,hx,hy,z,n=6)=>Array.from({length:4*n},(_,i)=>{const t=(i%n)/n*2-1;return [[cx+hx*t,-hy,z],[cx+hx,hy*t,z],[cx-hx*t,hy,z],[cx-hx,-hy*t,z]][Math.floor(i/n)]});
/** Points on a circle of radius r round Z. */
const circle=(n,r,z)=>[[r,0,z],...ring(n,r,z)];

// ---------- authored parts: one function per part, the argument is the size that is wrong in the faulty version
const boxLid=lip=>[
 {n:'Box',s:'box',d:[100,60,30],at:[0,0,0]},{n:'Box inside',s:'box',d:[96,56,29],at:[0,0,2],op:'cut'},
 {n:'Lid',s:'box',d:[100,60,2],at:[130,0,0]},{n:'Lip',s:'box',d:[96-2*lip,56-2*lip,4],at:[130,0,1],op:'join',of:'Lid'},
 {n:'Lip inside',s:'box',d:[92-2*lip,52-2*lip,4],at:[130,0,2],op:'cut',of:'Lid'}];
const shaft=right=>[
 {n:'Shaft',s:'cyl',ax:'x',d:[25,60],at:[-5,0,0]},{n:'Left journal',s:'cyl',ax:'x',d:[15,26],at:[-47,0,5],op:'join'},
 {n:'Right journal',s:'cyl',ax:'x',d:[right,36],at:[42,0,12.5-right/2],op:'join'},{n:'Keyway',s:'box',d:[30,8,5],at:[-5,0,21],op:'cut'}];
const adapter=depth=>[{n:'Adapter',s:'lathe',pts:[[17,0],[20,0],[20,30],[13,30],[13,60],[10,60],[10,depth],[17,depth]],at:[0,0,0]}];
const lug=z=>[
 {n:'Anchor lug',s:'box',d:[80,40,10],at:[0,0,0]},{n:'Eye plate',s:'box',d:[48,12,61],at:[0,0,9],op:'join'},{n:'Bolt hole',s:'cyl',ax:'y',d:[18,14],at:[0,0,z-9],op:'cut'}];
const coupling=upper=>[
 {n:'Coupling',s:'cyl',d:[32,50],at:[0,0,0]},{n:'Lower bore',s:'cyl',d:[12,26],at:[0,0,-1],op:'cut'},{n:'Upper bore',s:'cyl',d:[upper,27],at:[0,0,24],op:'cut'},
 {n:'Set screw holes',s:'cyl',ax:'x',d:[4.2,14],at:[10,0,10.4],rep:[2,0,0,25],op:'cut'}];
const manifold=depth=>[
 {n:'Manifold',s:'box',d:[80,40,40],at:[0,0,0]},{n:'Main channel',s:'cyl',ax:'x',d:[10,82],at:[0,0,21],op:'cut'},
 {n:'Ports',s:'cyl',d:[8,15],at:[25,0,26],mir:'x',op:'cut'},{n:'Mounting holes',s:'cyl',d:[6.8,depth+1],at:[15,0,-1],mir:'x',op:'cut'}];
const cover=groove=>[
 {n:'Bearing cover',s:'cyl',d:[90,10],at:[0,0,5]},{n:'Spigot',s:'cyl',d:[47,6],at:[0,0,0],op:'join'},{n:'Bore',s:'cyl',d:[26,17],at:[0,0,-1],op:'cut'},
 {n:'Screw holes',s:'cyl',d:[6.6,12],at:[37,0,4],ring:4,op:'cut'},...(groove?[{n:'O-ring groove',s:'lathe',pts:[[27,4],[29.6,4],[29.6,6.5],[27,6.5]],at:[0,0,0],op:'cut'}]:[])];
const cableArm=left=>[
 {n:'Cable arm',s:'box',d:[5,24,30],at:[-2.5,0,0]},{n:'Arm',s:'box',d:[71,16,10],at:[34.5,0,10],op:'join'},{n:'Cable channel',s:'box',d:[8,18,11-left],at:[14,0,9],op:'cut'}];
const splice=y=>[{n:'Splice plate',s:'box',d:[140,60,8],at:[0,0,0]},{n:'Bolt holes',s:'cyl',d:[18,10],at:[40,y,-1],mir:'x',op:'cut'}];
const basePlate=all=>[
 {n:'Base plate',s:'box',d:[120,80,20],at:[0,0,0]},{n:'Centre hole',s:'cyl',d:[30,22],at:[0,0,-1],op:'cut'},{n:'Screw holes',s:'cyl',d:[9,22],at:[45,25,-1],mir:'xy',op:'cut'},
 {n:'Counterbores front',s:'cyl',d:[15,10],at:[45,-25,11],mir:'x',op:'cut'},{n:'Counterbore rear',s:'cyl',d:[15,10],at:[45,25,11],...(all?{mir:'x'}:{}),op:'cut'}];
const rail=all=>[
 {n:'Guide rail',s:'box',d:[160,30,24],at:[0,0,0]},{n:'Side grooves',s:'box',d:[162,5,6],at:[0,13.5,9],mir:'y',op:'cut'},{n:'Screw holes',s:'cyl',d:[7,26],at:[-60,0,-1],rep:[4,40,0,0],op:'cut'},
 {n:'Counterbores left',s:'cyl',d:[12,9],at:[-60,0,16],rep:[2,40,0,0],op:'cut'},{n:'Counterbores right',s:'cyl',d:[12,9],at:[all?20:60,0,16],...(all?{rep:[2,40,0,0]}:{}),op:'cut'}];
const clevis=[
 {n:'Clevis',s:'box',d:[70,40,12],at:[0,0,0]},{n:'Ears',s:'box',d:[10,40,46],at:[15,0,11],mir:'x',op:'join'},{n:'Pin hole',s:'cyl',ax:'x',d:[12,60],at:[0,0,33],op:'cut'},{n:'Base hole',s:'cyl',d:[9,14],at:[0,0,-1],op:'cut'}];
const veeBlock=[
 {n:'V-block',s:'box',d:[80,50,40],at:[0,0,0]},{n:'V groove',s:'prism',ax:'x',h:82,pts:[[-16,41],[0,25],[16,41]],at:[0,0,0],op:'cut'},{n:'Relief slot',s:'box',d:[82,3,21],at:[0,0,20],op:'cut'},
 {n:'Side slots',s:'box',d:[82,9,8],at:[0,21.5,8],mir:'y',op:'cut'}];
const slotPlate=[
 {n:'Adjusting plate',s:'box',d:[110,60,8],at:[0,0,0]},{n:'Slots',s:'box',d:[21,9,10],at:[30,0,-1],mir:'x',op:'cut'},{n:'Slot ends',s:'cyl',d:[9,10],at:[19.5,0,-1],rep:[2,21,0,0],mir:'x',op:'cut'},{n:'Centre hole',s:'cyl',d:[16,10],at:[0,0,-1],op:'cut'}];
const clampRing=[
 {n:'Pipe clamp',s:'cyl',ax:'y',d:[50,20],at:[0,0,0]},{n:'Ears',s:'box',d:[22,20,14],at:[34,0,18],mir:'x',op:'join'},{n:'Bore',s:'cyl',ax:'y',d:[40,22],at:[0,0,5],op:'cut'},
 {n:'Gap',s:'box',d:[92,22,2],at:[0,0,24],op:'cut'},{n:'Bolt holes',s:'cyl',d:[6.5,16],at:[35,0,17],mir:'x',op:'cut'}];

// ---------- requirements, one per family
const REQ={
 bracket:{title:{ro:'Consolă de perete în L',en:'L-shaped wall bracket'},ro:[
  'Placă verticală 80 × 100 × 6 mm (lățime × înălțime × grosime), cu spatele lipit de perete.',
  'Raft orizontal lat de 80 mm și gros de 6 mm, care iese cel puțin 60 mm din fața plăcii verticale.',
  'Două nervuri triunghiulare groase de 5 mm unesc raftul cu placa.',
  'Patru găuri Ø6,5 mm pentru șuruburi în placa verticală, cu centrul la cel puțin 13 mm de orice margine a plăcii.',
  'Șuruburile se introduc din față: nicio parte a piesei nu acoperă găurile.'],en:[
  'Vertical plate 80 × 100 × 6 mm (width × height × thickness), its back against the wall.',
  'Horizontal shelf 80 mm wide and 6 mm thick, sticking out at least 60 mm from the front face of the vertical plate.',
  'Two triangular gussets, 5 mm thick, join the shelf to the plate.',
  'Four Ø6.5 mm screw holes in the vertical plate, centres at least 13 mm from every edge of the plate.',
  'The screws go in from the front: no part of the bracket covers the holes.']},
 flange:{title:{ro:'Flanșă de țeavă',en:'Pipe flange'},ro:[
  'Disc Ø120 mm, gros de 12 mm.','Butuc Ø70 mm, înalt de 20 mm deasupra discului.','Alezaj Ø50 mm, străpuns prin disc și butuc.','Șase găuri Ø11 mm, la distanțe egale, pe un cerc de Ø95 mm.'],en:[
  'Disc Ø120 mm, 12 mm thick.','Hub Ø70 mm, 20 mm high above the disc.','Bore Ø50 mm, through disc and hub.','Six Ø11 mm holes, equally spaced on a Ø95 mm circle.']},
 box:{title:{ro:'Cutie cu capac separat',en:'Box with a separate lid'},ro:[
  'Cutie 100 × 60 × 30 mm la exterior, cu pereți și fund de 2 mm, deschisă sus.','Capac 100 × 60 × 2 mm, așezat lângă cutie, cu fața interioară în sus.','Pe capac, o ramă înaltă de 3 mm și groasă de 2 mm, care intră în deschiderea cutiei.',
  'Joc de 0,2 mm pe fiecare latură între ramă și peretele cutiei.'],en:[
  'Box 100 × 60 × 30 mm outside, walls and floor 2 mm, open at the top.','Lid 100 × 60 × 2 mm, lying next to the box, inner side up.','On the lid, a lip 3 mm high and 2 mm thick that goes into the box opening.',
  'Clearance of 0.2 mm on each side between the lip and the box wall.']},
 shaft:{title:{ro:'Arbore în trepte',en:'Stepped shaft'},ro:[
  'Lungime totală 120 mm.','Fus stânga Ø15 × 25 mm și fus dreapta Ø15 × 35 mm, ambele pentru rulmenți cu alezajul de 15 mm.','Tronson central Ø25 × 60 mm.','Canal de pană lat de 8 mm, adânc de 4 mm și lung de 30 mm, la mijlocul tronsonului central.'],en:[
  'Total length 120 mm.','Left journal Ø15 × 25 mm and right journal Ø15 × 35 mm, both for bearings with a 15 mm bore.','Middle section Ø25 × 60 mm.','Keyway 8 mm wide, 4 mm deep and 30 mm long, in the middle of the centre section.']},
 adapter:{title:{ro:'Reducție de furtun',en:'Hose adapter'},ro:[
  'Mufă de jos: Ø40 mm la exterior, Ø34 mm la interior, înaltă de 30 mm.','Ștuț de sus: Ø26 mm la exterior, Ø20 mm la interior; înălțimea totală este 60 mm.','Alezajul mufei este adânc de cel puțin 25 mm.',
  'Orice perete, inclusiv umărul dintre cele două alezaje, are cel puțin 2,5 mm.'],en:[
  'Lower socket: Ø40 mm outside, Ø34 mm inside, 30 mm high.','Upper spigot: Ø26 mm outside, Ø20 mm inside; the total height is 60 mm.','The socket bore is at least 25 mm deep.',
  'Every wall, including the shoulder between the two bores, is at least 2.5 mm thick.']},
 hinge:{title:{ro:'Balama cu două foi',en:'Two-leaf hinge'},ro:[
  'Două foi de 60 × 30 × 3 mm, măsurate până la axa bolțului, așezate deschis; de-a lungul bolțului poate fi oricare dintre laturi.','Cilindrul balamalei are Ø9 mm și este împărțit în 5 inele: 3 pe o foaie, 2 pe cealaltă.','Un bolț separat Ø5 mm trece prin toate inelele.',
  'Foile se rotesc în jurul bolțului: nicio foaie nu intră în inelele celeilalte.','Trei găuri Ø4,5 mm pentru șuruburi în fiecare foaie.','Cotele sunt nominale; jocul dintre bolț și gaură se dă prin toleranțe.'],en:[
  'Two leaves of 60 × 30 × 3 mm, measured up to the pin axis, laid open; either side may run along the pin.','The barrel is Ø9 mm and split into 5 knuckles: 3 on one leaf, 2 on the other.','A separate Ø5 mm pin passes through all knuckles.',
  'The leaves turn about the pin: neither leaf reaches into the knuckles of the other.','Three Ø4.5 mm screw holes in each leaf.','Sizes are nominal; the play between pin and hole is set by tolerances.']},
 bearing:{title:{ro:'Lagăr pentru rulment 608',en:'Pillow block for a 608 bearing'},ro:[
  'Talpă 70 × 24 × 10 mm.','Corp cu exteriorul Ø34 mm; axa arborelui este la 30 mm de sol.','Locaș pentru rulment Ø22,1 mm, adânc de 7 mm, din față.','Gaură Ø12 mm pentru arbore, prin peretele din spate.','Două găuri Ø6,5 mm în talpă, la 54 mm una de alta.'],en:[
  'Base 70 × 24 × 10 mm.','Housing Ø34 mm outside; the shaft axis is 30 mm above the ground.','Bearing pocket Ø22.1 mm, 7 mm deep, from the front.','Shaft hole Ø12 mm through the back wall.','Two Ø6.5 mm holes in the base, 54 mm apart.']},
 base:{title:{ro:'Placă de bază',en:'Base plate'},ro:[
  'Placă 120 × 80 × 20 mm.','Gaură centrală Ø30 mm, străpunsă.','Patru găuri de trecere Ø9 mm pentru șuruburi M8, într-un dreptunghi de 90 × 50 mm.','Fiecare dintre cele patru găuri are de sus o lamare (lărgire) Ø15 mm, adâncă de 9 mm, în care intră capul șurubului.'],en:[
  'Plate 120 × 80 × 20 mm.','Centre hole Ø30 mm, through.','Four Ø9 mm through holes for M8 screws, on a 90 × 50 mm rectangle.','Each of the four holes has a counterbore from the top, Ø15 mm and 9 mm deep, that takes the screw head.']},
 rail:{title:{ro:'Șină de ghidare',en:'Guide rail'},ro:[
  'Bară 160 × 30 × 24 mm.','Pe fiecare față laterală, un canal pe toată lungimea, lat de 6 mm și adânc de 4 mm, la mijlocul înălțimii.','Patru găuri de trecere Ø7 mm pentru șuruburi M6, pe axa barei, la câte 40 mm una de alta.','Fiecare dintre cele patru găuri are de sus o lamare (lărgire) Ø12 mm, adâncă de 8 mm, în care intră capul șurubului.'],en:[
  'Bar 160 × 30 × 24 mm.','In each side face, a groove along the whole length, 6 mm wide and 4 mm deep, at mid height.','Four Ø7 mm through holes for M6 screws, on the centre line of the bar, 40 mm apart.','Each of the four holes has a counterbore from the top, Ø12 mm and 8 mm deep, that takes the screw head.']},
 clevis:{title:{ro:'Furcă de articulație',en:'Clevis'},ro:[
  'Talpă 70 × 40 × 12 mm, cu o gaură Ø9 mm la mijloc.','Două urechi groase de 10 mm și late de 40 mm, înalte de 45 mm deasupra tălpii, cu un spațiu de 20 mm între ele.','Gaură Ø12 mm pentru bolț prin ambele urechi, pe aceeași axă, cu centrul la 27 mm deasupra tălpii.','Centrul găurii este la cel puțin 16 mm de marginea de sus și de cele laterale ale urechilor.'],en:[
  'Base 70 × 40 × 12 mm, with a Ø9 mm hole in the middle.','Two ears 10 mm thick and 40 mm wide, 45 mm high above the base, with a gap of 20 mm between them.','Ø12 mm pin hole through both ears, on one axis, centre 27 mm above the base.','The hole centre is at least 16 mm from the top edge and from the side edges of the ears.']},
 vee:{title:{ro:'Prismă de așezare în V',en:'V-block'},ro:[
  'Bloc 80 × 50 × 40 mm.','Pe fața de sus, un canal în V de 90°, pe toată lungimea de 80 mm, lat de 30 mm la suprafață.','La fundul canalului în V, o degajare lată de 3 mm; fundul ei este la 20 mm sub fața de sus.','Pe fiecare față laterală, un canal pe toată lungimea, înalt de 8 mm și adânc de 8 mm, care începe la 8 mm de bază.','Sub degajare rămân cel puțin 15 mm de material.'],en:[
  'Block 80 × 50 × 40 mm.','In the top face, a 90° V groove along the whole 80 mm length, 30 mm wide at the surface.','At the bottom of the V groove, a relief slot 3 mm wide; its floor is 20 mm below the top face.','In each side face, a slot along the whole length, 8 mm high and 8 mm deep, starting 8 mm above the bottom.','At least 15 mm of material remains below the relief slot.']},
 slots:{title:{ro:'Placă de reglaj cu fante',en:'Slotted adjusting plate'},ro:[
  'Placă 110 × 60 × 8 mm.','Gaură centrală Ø16 mm.','Două fante cu capete rotunjite, late de 9 mm și lungi de 30 mm în total, de-a lungul plăcii, cu centrele la 60 mm unul de altul.','Cel puțin 5 mm de material între gaura centrală și fante și cel puțin 8 mm între fante și marginile plăcii.'],en:[
  'Plate 110 × 60 × 8 mm.','Centre hole Ø16 mm.','Two slots with rounded ends, 9 mm wide and 30 mm long overall, along the plate, their centres 60 mm apart.','At least 5 mm of material between the centre hole and the slots, and at least 8 mm between the slots and the edges of the plate.']},
 lug:{title:{ro:'Ureche de ancorare',en:'Anchor lug'},ro:[
  'Talpă 80 × 40 × 10 mm.','Placă verticală lată de 48 mm și groasă de 12 mm, înaltă de 60 mm deasupra tălpii.','Gaură Ø18 mm pentru un șurub M16 prin placa verticală, cu centrul la cel puțin 30 mm deasupra tălpii.',
  'Centrul găurii este la cel puțin 22 mm de marginea de sus și de cele laterale ale plăcii verticale.'],en:[
  'Base 80 × 40 × 10 mm.','Upright plate 48 mm wide and 12 mm thick, 60 mm high above the base.','Ø18 mm hole for an M16 bolt through the upright plate, centre at least 30 mm above the base.',
  'The hole centre is at least 22 mm from the top edge and from the side edges of the upright plate.']},
 coupling:{title:{ro:'Cuplaj rigid pentru doi arbori',en:'Rigid coupling for two shafts'},ro:[
  'Cilindru Ø32 mm, lung de 50 mm.','Alezaj de jos Ø12 mm, adânc de 25 mm.','Alezaj de sus Ø10 mm, adânc de 25 mm, pe aceeași axă; cele două alezaje comunică.','Două găuri radiale Ø4,2 mm (burghiu pentru filet M5), la 12,5 mm de fiecare capăt.'],en:[
  'Cylinder Ø32 mm, 50 mm long.','Lower bore Ø12 mm, 25 mm deep.','Upper bore Ø10 mm, 25 mm deep, on the same axis; the two bores meet.','Two Ø4.2 mm radial holes (tap drill for M5), 12.5 mm from each end.']},
 manifold:{title:{ro:'Bloc hidraulic cu canale',en:'Hydraulic manifold block'},ro:[
  'Bloc 80 × 40 × 40 mm.','Canal principal Ø10 mm, străpuns pe lungime, cu axa la 26 mm de fața de jos.','Două racorduri Ø8 mm de sus, la 50 mm unul de altul, care ajung în canal.','Două găuri înfundate Ø6,8 mm, cu fund plat, de jos, la 30 mm una de alta, adânci de cel puțin 15 mm.',
  'Cel puțin 4 mm de material între canal și găurile de prindere.'],en:[
  'Block 80 × 40 × 40 mm.','Main channel Ø10 mm, through the whole length, axis 26 mm above the bottom face.','Two Ø8 mm ports from the top, 50 mm apart, that reach the channel.','Two Ø6.8 mm flat-bottomed blind holes from below, 30 mm apart, at least 15 mm deep.',
  'At least 4 mm of material between the channel and the mounting holes.']},
 clamp:{title:{ro:'Colier pentru țeavă de 40 mm',en:'Clamp for a 40 mm pipe'},ro:[
  'Două jumătăți de inel late de 20 mm, cu peretele de circa 5 mm și interiorul Ø40 mm.','Țeava Ø40 mm trece prin colier: nimic din colier nu intră în spațiul ei, pe toată lățimea de 20 mm.','Între cele două jumătăți rămâne un spațiu de 2 mm.',
  'Pe ambele părți, urechi groase de 6 mm care ies 20 mm în afara inelului.','Câte o gaură Ø6,5 mm pentru șurub prin fiecare pereche de urechi.'],en:[
  'Two half rings, 20 mm wide, wall about 5 mm, inside Ø40 mm.','The Ø40 mm pipe passes through the clamp: nothing of the clamp enters its space, over the full 20 mm width.','A gap of 2 mm remains between the two halves.',
  'On both sides, ears 6 mm thick that stick out 20 mm from the ring.','One Ø6.5 mm bolt hole through each pair of ears.']},
 pulley:{title:{ro:'Roată de curea lată',en:'Flat-belt pulley'},ro:[
  'Obadă Ø100 mm, lată de 30 mm, cu peretele de 5 mm, deschisă pe ambele părți între spițe.','Cinci spițe late de 10 mm și groase de 8 mm, unite cu butucul și cu obada pe toată lățimea lor.','Butuc Ø30 mm, lung de 36 mm.','Alezaj Ø12 mm, străpuns.',
  'Canal de pană lat de 4 mm și adânc de 2 mm, deschis spre alezaj pe toată lățimea.'],en:[
  'Rim Ø100 mm, 30 mm wide, wall 5 mm, open on both sides between the spokes.','Five spokes 10 mm wide and 8 mm thick, joined to hub and rim over their full width.','Hub Ø30 mm, 36 mm long.','Bore Ø12 mm, through.',
  'Keyway 4 mm wide and 2 mm deep, open to the bore over its full width.']},
 cover:{title:{ro:'Capac de lagăr',en:'Bearing cover'},ro:[
  'Flanșă Ø90 mm, groasă de 10 mm, cu o gaură centrală Ø26 mm.','Pe fața de jos, un guler de centrare Ø47 mm, înalt de 5 mm.','Patru găuri Ø6,6 mm pe un cerc de Ø74 mm.','Pe fața de etanșare, în jurul gulerului, un canal pentru inel O: Ø54 mm la interior, lat de 2,6 mm, adânc de 1,5 mm.'],en:[
  'Flange Ø90 mm, 10 mm thick, with a Ø26 mm centre hole.','On the lower face, a centring spigot Ø47 mm, 5 mm high.','Four Ø6.6 mm holes on a Ø74 mm circle.','In the sealing face, around the spigot, an O-ring groove: Ø54 mm inside, 2.6 mm wide, 1.5 mm deep.']},
 arm:{title:{ro:'Braț pentru cablu',en:'Cable arm'},ro:[
  'Placă de prindere 24 × 30 × 5 mm (lățime × înălțime × grosime).','Braț lung de 70 mm de la placă, lat de 16 mm și gros de 10 mm.','Pe fața de jos a brațului, la 10 mm de placă, un canal transversal pentru cablu lat de 8 mm și adânc de cel puțin 3 mm.','Deasupra canalului rămân cel puțin 6 mm de material.'],en:[
  'Mounting plate 24 × 30 × 5 mm (width × height × thickness).','Arm 70 mm long from the plate, 16 mm wide and 10 mm thick.','In the underside of the arm, 10 mm from the plate, a cable channel across the arm, 8 mm wide and at least 3 mm deep.','At least 6 mm of material remains above the channel.']},
 splice:{title:{ro:'Eclisă de oțel cu două găuri',en:'Steel splice plate with two holes'},ro:[
  'Placă 140 × 60 × 8 mm din oțel S235.','Două găuri Ø18 mm pentru șuruburi M16, la 80 mm una de alta pe lungime.','Centrul fiecărei găuri este la cel puțin 22 mm de orice margine (minimul din EN 1993-1-8 este 1,2 · d₀ = 21,6 mm).'],en:[
  'Plate 140 × 60 × 8 mm of S235 steel.','Two Ø18 mm holes for M16 bolts, 80 mm apart along the plate.','Each hole centre is at least 22 mm from every edge (the EN 1993-1-8 minimum is 1.2 · d₀ = 21.6 mm).']},
 phone:{title:{ro:'Suport de telefon',en:'Phone stand'},ro:[
  'Talpă 80 × 90 × 5 mm.','Spătar lat de 80 mm, lung de 110 mm, gros de 5 mm, înclinat spre spate cu 20° față de verticală.','Buză în față, înaltă de 12 mm deasupra tălpii; între ea și spătar rămâne un locaș adânc de 12 mm pentru telefon.','Deschidere pentru cablu lată de 14 mm, la mijlocul buzei.','Sunt permise nervuri de întărire.'],en:[
  'Base 80 × 90 × 5 mm.','Back support 80 mm wide, 110 mm long, 5 mm thick, leaning back 20° from vertical.','Front lip 12 mm high above the base; between it and the back support there is a 12 mm deep slot for the phone.','Cable opening 14 mm wide in the middle of the lip.','Stiffening ribs are allowed.']},
 hook:{title:{ro:'Cârlig de perete',en:'Wall hook'},ro:[
  'Placă 40 × 80 × 5 mm.','Două găuri Ø5 mm una deasupra alteia, la 60 mm; nimic nu le acoperă.','Braț Ø12 mm în jumătatea de jos, care iese 45 mm din placă.','Vârful se ridică 20 mm deasupra brațului.','Ține 5 kg la vârf; materialul este PETG cu limita de curgere 45 MPa, coeficientul de siguranță cerut este 3.','Sunt permise întărituri la baza brațului.'],en:[
  'Plate 40 × 80 × 5 mm.','Two Ø5 mm holes one above the other, 60 mm apart; nothing covers them.','Arm Ø12 mm in the lower half, sticking out 45 mm from the plate.','The tip rises 20 mm above the arm.','It holds 5 kg at the tip; the material is PETG with a yield strength of 45 MPa, the required safety factor is 3.','Reinforcement at the root of the arm is allowed.']}};

const OK={ok:true,errors:[]},bad=(...errors)=>({ok:false,errors});
const ai=(id,family,key,form,truth,more)=>{const {title,...requirement}=REQ[family];return {id,family,form,title,requirement,parts:stand(AI[key]),spec:compileParts(stand(AI[key])),origin:'ai',source:SOURCE,request:ASKED[key.replace('2','')],truth,...more}};
const made=(id,family,parts,form,truth,more)=>{const {title,...requirement}=REQ[family];return {id,family,form,title,requirement,parts,spec:compileParts(parts),origin:'authored',truth,...more}};
const REF={reference:true};
const ARM_LOAD={material:'pla',force:30,dir:[0,0,-1],held:[-1,0,0],loaded:[0,0,1]};
export const CASES=[
 // ---------- test form A: one error of each type, two correct parts
 ai('wall-bracket','bracket','wall_bracket','A',bad(
  {type:'edge',accept:['fit'],at:[27,-1,25],also:[...both([27,-1,25]),...[[30,-6,22],[30,-13,16],[30,-20,10],[30,-26,7]].flatMap(p=>[p,...both(p)])],r:12,required:{ro:'gaură liberă (0 mm acoperiți)',en:'hole free (0 mm covered)'},actual:{ro:'2,75 mm acoperiți de nervură',en:'2.75 mm covered by the gusset'},explain:{
   ro:'Nervurile încep la 27,5 mm de mijlocul plăcii, iar găurile de jos se întind până la 30,25 mm. Fiecare nervură acoperă 2,75 mm din gaură, deci șurubul nu poate fi introdus din față. Distanța de 13 mm până la margini este respectată; problema este distanța până la nervuri.',
   en:'The gussets start 27.5 mm from the middle of the plate, and the lower holes reach out to 30.25 mm. Each gusset covers 2.75 mm of a hole, so the screw cannot be put in from the front. The 13 mm to the edges are kept; the problem is the distance to the gussets.'}}),{fixed:'wall-bracket-ref',remark:{
   ro:'Cererea către AI spunea că raftul este adânc de 70 mm, fără să spună de unde se măsoară. Bucata are 70 mm, dar 3 mm din ea sunt în placa verticală: iese 67 mm din fața plăcii, adică 73 mm de la perete.',
   en:'The request to the AI said that the shelf is 70 mm deep, but not from where it is measured. The piece is 70 mm long, but 3 mm of it are inside the vertical plate: it sticks out 67 mm from the face of the plate, which is 73 mm from the wall.'}}),
 made('box-lid','box',boxLid(.1),'A',bad(
  {type:'fit',accept:['dimension'],at:[82.1,0,4],also:[...around(130,46.9,26.9,3.5,8),...around(0,48,28,27,8)],r:8,required:{ro:'0,2 mm pe fiecare latură',en:'0.2 mm on each side'},actual:{ro:'0,1 mm pe fiecare latură',en:'0.1 mm on each side'},explain:{
   ro:'Deschiderea cutiei are 96 × 56 mm, iar rama are 95,8 × 55,8 mm. Diferența de 0,2 mm este jocul total, deci pe fiecare latură rămân doar 0,1 mm. Pentru 0,2 mm pe fiecare latură rama trebuie să aibă 95,6 × 55,6 mm. O piesă imprimată iese adesea cu abateri de ordinul zecimilor de milimetru, așa că acest capac se poate bloca.',
   en:'The box opening is 96 × 56 mm and the lip is 95.8 × 55.8 mm. The 0.2 mm difference is the total clearance, so only 0.1 mm remains on each side. For 0.2 mm on each side the lip must be 95.6 × 55.6 mm. Printed parts often deviate by tenths of a millimetre, so this lid may jam.'}}),{fixed:'box-lid-ref'}),
 made('stepped-shaft','shaft',shaft(14),'A',bad(
  {type:'dimension',accept:['fit'],at:[42.5,0,12.5],r:20,required:'Ø15 mm',actual:'Ø14 mm',explain:{
   ro:'Fusul din dreapta are Ø14 mm în loc de Ø15 mm. Inelul interior al rulmentului ar avea un joc de 1 mm pe diametru: arborele nu este centrat, are bătaie la rotire, iar fusul se uzează. Un ajustaj pentru rulment lucrează cu micrometri, nu cu milimetri.',
   en:'The right journal is Ø14 mm instead of Ø15 mm. The inner ring of the bearing would have 1 mm of play on the diameter: the shaft is not centred, it runs out and the journal wears. A bearing fit works in micrometres, not millimetres.'}}),{fixed:'stepped-shaft-ref'}),
 made('hose-adapter','adapter',adapter(29),'A',bad(
  {type:'thin',at:[15,0,29.5],also:ring(8,15,29.5),r:9,required:'≥ 2.5 mm',actual:'1 mm',explain:{
   ro:'Alezajul mufei urcă până la 29 mm, iar umărul exterior este la 30 mm: între ele rămâne un inel de numai 1 mm. Din afară pereții par corecți; se vede doar în secțiune. Presiunea și tragerea furtunului încovoaie exact acest inel, deci acolo piesa se poate rupe.',
   en:'The socket bore reaches up to 29 mm and the outer shoulder is at 30 mm: only a 1 mm ring remains between them. From outside the walls look right; only a section shows it. Pressure and the pull of the hose bend exactly this ring, so the part can break there.'}}),{fixed:'hose-adapter-ref'}),
 made('base-plate','base',basePlate(false),'A',bad(
  {type:'missing',at:[-45,25,20],also:[[-45,25,11],[-45,25,2]],r:13,required:{ro:'4 lamări Ø15 mm',en:'4 counterbores Ø15 mm'},actual:{ro:'3 lamări',en:'3 counterbores'},explain:{
   ro:'Una dintre cele patru găuri nu are lamarea Ø15 mm: este doar găurită Ø9 mm. Toate celelalte cote sunt corecte, deci greșeala se vede numai dacă verifici fiecare gaură pe rând. Capul șurubului M8 rămâne deasupra plăcii și împiedică așezarea piesei de deasupra.',
   en:'One of the four holes has no Ø15 mm counterbore: it is only drilled Ø9 mm. All other sizes are right, so the error shows only if you check each hole in turn. The head of the M8 screw stays above the plate and keeps the part on top from sitting flat.'}}),{fixed:'base-plate-ref'}),
 ai('pipe-flange','flange','pipe_flange','A',OK),
 made('clevis','clevis',clevis,'A',OK),
 // ---------- test form B: the same mix
 made('anchor-lug','lug',lug(55),'B',bad(
  {type:'edge',at:[0,0,60],r:17,required:'≥ 22 mm',actual:'15 mm',explain:{
   ro:'Centrul găurii este la 15 mm de marginea de sus, deci deasupra șurubului rămân doar 6 mm de material. Marginile laterale sunt la 24 mm, corect. La tracțiune, șurubul poate smulge această fâșie; de aceea EN 1993-1-8 cere la îmbinările cu șuruburi cel puțin 1,2 · d₀ până la margine, adică 21,6 mm aici.',
   en:'The hole centre is 15 mm from the top edge, so only 6 mm of material remain above the bolt. The side edges are at 24 mm, which is right. Under tension the bolt can tear out this strip; that is why EN 1993-1-8 asks for at least 1.2 · d₀ to the edge in bolted joints, which is 21.6 mm here.'}}),{fixed:'anchor-lug-ref'}),
 ai('pipe-clamp','clamp','clamp2','B',bad(
  {type:'fit',accept:['dimension'],at:[12.66,-8,9.91],also:[-8,0,8].flatMap(y=>circle(24,19.5,0).map(([x,z])=>[x,y,25+z])),r:5,required:'≥ 40 mm',actual:'39.4 mm',explain:{
   ro:'Interiorul nu este un cilindru, ci un poligon cu colțurile pe Ø40 mm. La mijlocul laturilor distanța de la o parte la alta este de numai 39,4 mm, deci țeava de 40 mm se lovește de fețele plane. Un cerc aproximat cu segmente trebuie desenat în jurul diametrului cerut, nu în interiorul lui.',
   en:'The inside is not a cylinder but a polygon with its corners on Ø40 mm. At the middle of the flats the distance across is only 39.4 mm, so the 40 mm pipe hits the flat faces. A circle approximated by segments must be drawn around the required diameter, not inside it.'}}),{fixed:'pipe-clamp-ref'}),
 made('shaft-coupling','coupling',coupling(9),'B',bad(
  {type:'dimension',accept:['fit'],at:[0,0,48],also:[28,33,38,43,51].map(z=>[0,0,z]),r:9,required:'Ø10 mm',actual:'Ø9 mm',explain:{
   ro:'Alezajul de sus are Ø9 mm în loc de Ø10 mm. Arborele de 10 mm nu intră deloc. Alezajul de jos, găurile radiale și lungimile sunt corecte, așa că eroarea apare doar dacă măsori fiecare diametru.',
   en:'The upper bore is Ø9 mm instead of Ø10 mm. The 10 mm shaft does not go in at all. The lower bore, the radial holes and the lengths are right, so the error shows only if you measure every diameter.'}}),{fixed:'shaft-coupling-ref'}),
 made('manifold-block','manifold',manifold(20),'B',bad(
  {type:'thin',accept:['edge'],at:[15,0,20.5],also:[[-15,0,20.5],[15,0,1],[-15,0,1]],r:9,required:'≥ 4 mm',actual:'1 mm',explain:{
   ro:'Găurile de prindere sunt adânci de 20 mm, iar canalul începe la 21 mm de fața de jos: între ele rămâne 1 mm. Din afară nu se vede nimic, doar o secțiune prin mijloc arată peretele. Sub presiune acest perete subțire poate ceda, iar uleiul ajunge în gaura de prindere.',
   en:'The mounting holes are 20 mm deep and the channel starts 21 mm above the bottom face: 1 mm remains between them. Nothing shows from outside, only a section through the middle reveals the wall. This thin wall can fail under pressure, and the oil then gets into the mounting hole.'}}),{fixed:'manifold-block-ref'}),
 made('guide-rail','rail',rail(false),'B',bad(
  {type:'missing',at:[20,0,24],also:[[20,0,16],[20,0,8],[20,0,1]],r:11,required:{ro:'4 lamări Ø12 mm',en:'4 counterbores Ø12 mm'},actual:{ro:'3 lamări',en:'3 counterbores'},explain:{
   ro:'Una dintre cele patru găuri nu are lamarea Ø12 mm: este doar găurită Ø7 mm. Toate celelalte cote sunt corecte, deci greșeala se vede numai dacă verifici fiecare gaură pe rând. Capul șurubului M6 rămâne deasupra șinei și lovește căruciorul care alunecă pe ea.',
   en:'One of the four holes has no Ø12 mm counterbore: it is only drilled Ø7 mm. All other sizes are right, so the error shows only if you check each hole in turn. The head of the M6 screw stays above the rail and hits the carriage that slides on it.'}}),{fixed:'guide-rail-ref'}),
 ai('bearing-block','bearing','bearing_block2','B',OK),
 made('v-block','vee',veeBlock,'B',OK),
 // ---------- practice
 ai('door-hinge','hinge','hinge',null,bad(
  {type:'fit',accept:['missing'],at:[0,0,4],also:[5,10,15].flatMap(y=>[[0,y,4],[0,-y,4]]),r:11,required:{ro:'marginea foii la cel puțin 4,5 mm de axa bolțului, în dreptul inelelor celeilalte foi',en:'leaf edge at least 4.5 mm from the pin axis, next to the knuckles of the other leaf'},actual:{ro:'0 mm: marginea este pe axă',en:'0 mm: the edge lies on the axis'},explain:{
   ro:'Ambele foi ajung până la axa bolțului, pe toată lungimea. Inelul are raza de 4,5 mm, deci fiecare foaie intră în inelele celeilalte. Lipsesc decupajele dintre inele: balamaua nu se poate roti, iar dacă este imprimată iese un singur bloc.',
   en:'Both leaves reach the pin axis along the whole length. A knuckle has a radius of 4.5 mm, so each leaf runs into the knuckles of the other one. The notches between the knuckles are absent: the hinge cannot turn, and if it is printed it comes out as one block.'}}),{fixed:'door-hinge-ref',remark:{
   ro:'Mai este ceva, ce nu se vede în unelte: inelele sunt modelate ca cilindri plini, fără gaura Ø5 mm, iar bolțul ocupă același loc cu ele. În secțiune, ambele apar hașurate la fel.',
   en:'There is one more thing, which the tools do not show: the knuckles are modelled as solid cylinders without the Ø5 mm hole, and the pin occupies the same space. In a section both are hatched alike.'}}),
 ai('belt-pulley','pulley','pulley',null,bad(
  {type:'dimension',accept:['missing','fit'],at:[30,0,33],also:[[0,0,32.5],...circle(12,21,32.5),...circle(24,37,32.5)],r:9,required:{ro:'gol pe toată lățimea de 30 mm',en:'open over the full 30 mm width'},actual:{ro:'gol adânc de 29 mm',en:'hollow 29 mm deep'},explain:{
   ro:'Golul din obadă este adânc de 29 mm în loc de 30 mm. Rămâne un disc de 1 mm care închide o parte a roții și astupă și alezajul Ø12 mm: arborele nu poate trece.',
   en:'The hollow of the rim is 29 mm deep instead of 30 mm. A 1 mm disc remains; it closes one side of the pulley and also blocks the Ø12 mm bore: the shaft cannot pass.'}},
  {type:'fit',at:[15,0,18],also:ring(5,15,18),r:7,required:{ro:'0 mm între spiță și butuc',en:'0 mm between spoke and hub'},actual:{ro:'până la 0,86 mm la colțurile spiței',en:'up to 0.86 mm at the corners of the spoke'},explain:{
   ro:'Spițele încep exact la raza de 15 mm, iar butucul este rotund: ele îl ating doar pe o linie, iar la colțuri rămân 0,86 mm. Spițele trebuie să intre puțin în butuc, altfel nu există o îmbinare.',
   en:'The spokes start exactly at a radius of 15 mm, but the hub is round: they touch it only along a line, and 0.86 mm remain open at the corners. The spokes must reach slightly into the hub, otherwise there is no joint.'}},
  {type:'dimension',accept:['missing','fit'],at:[6,0,1],also:[[6,0,18],[6,0,35]],r:5,required:{ro:'canal deschis spre alezaj pe 4 mm',en:'keyway open to the bore over 4 mm'},actual:{ro:'0 mm: se ating doar pe o linie',en:'0 mm: they touch only along a line'},explain:{
   ro:'Canalul de pană începe la 6 mm de axă, exact pe cercul alezajului, deci îl atinge doar pe o linie. La marginile canalului rămân fâșii de până la 0,34 mm între canal și alezaj; canalul trebuia tăiat începând din interiorul alezajului.',
   en:'The keyway starts 6 mm from the axis, exactly on the bore circle, so it touches the bore only along a line. At the sides of the keyway, slivers of up to 0.34 mm remain between keyway and bore; the cut should have started inside the bore.'}}),{fixed:'belt-pulley-ref'}),
 made('bearing-cover','cover',cover(false),null,bad(
  {type:'missing',at:[28.3,0,5],also:ring(12,28.3,5),r:9,required:{ro:'un canal de 2,6 × 1,5 mm',en:'one groove of 2.6 × 1.5 mm'},actual:{ro:'niciun canal',en:'no groove'},explain:{
   ro:'Pe fața de etanșare lipsește canalul pentru inelul O. Toate celelalte cote sunt corecte, deci eroarea se găsește doar dacă întorci piesa și verifici cerința rând cu rând. Fără canal, inelul nu are unde sta și lubrifiantul curge pe lângă capac.',
   en:'The O-ring groove in the sealing face is absent. All other sizes are right, so you find the error only by turning the part over and checking the requirement line by line. Without the groove the ring has no seat and the lubricant leaks past the cover.'}}),{fixed:'bearing-cover-ref'}),
 made('cable-arm','arm',cableArm(3),null,bad(
  {type:'thin',at:[14,0,18.5],r:12,required:'≥ 6 mm',actual:'3 mm',explain:{ro:'Deasupra canalului rămân doar 3 mm din cei 10 mm ai brațului. La încovoiere rezistența scade cu pătratul grosimii, deci exact lângă placă, unde momentul este mare, brațul este cel mai slab. Cu 30 N apăsați uniform pe braț, estimarea platformei pentru PLA dă o tensiune maximă de circa 31 MPa și o săgeată de 3,3 mm; în varianta corectă, cu 7 mm rămași, circa 8 MPa și 0,5 mm.',en:'Only 3 mm of the 10 mm thick arm remain above the channel. In bending, strength falls with the square of the thickness, so the arm is weakest close to the plate, exactly where the bending moment is large. With 30 N pressed evenly on the arm, the estimate of the platform for PLA gives a maximum stress of about 31 MPa and a deflection of 3.3 mm; in the correct version, with 7 mm left, about 8 MPa and 0.5 mm.'}}),{fixed:'cable-arm-ref',load:ARM_LOAD}),
 made('splice-plate','splice',splice(13),null,bad(
  {type:'edge',at:[40,17,4],also:both([40,17,4]),r:15,required:'≥ 22 mm',actual:'17 mm',explain:{ro:'Ambele găuri sunt deplasate cu 13 mm față de mijlocul plăcii: centrul lor este la 17 mm de margine, deci între gaură și margine rămân 8 mm. Distanța dintre găuri este corectă, de aceea greșeala trece ușor neobservată. O gaură prea aproape de margine lasă o fâșie îngustă, care se poate deforma sau rupe când îmbinarea este încărcată.',en:'Both holes are shifted 13 mm from the middle of the plate: their centres are 17 mm from the edge, so 8 mm remain between hole and edge. The distance between the holes is right, which makes the error easy to overlook. A hole too close to the edge leaves a narrow strip that can deform or tear when the joint is loaded.'}}),{fixed:'splice-plate-ref'}),
 made('slotted-plate','slots',slotPlate,null,OK),
 ai('phone-stand','phone','phone_stand2',null,OK),
 ai('wall-hook','hook','hook2',null,OK),
 // ---------- correct versions, shown after an answer
 ai('wall-bracket-ref','bracket','wall_bracket2',null,OK,REF),
 made('box-lid-ref','box',boxLid(.2),null,OK,REF),
 made('stepped-shaft-ref','shaft',shaft(15),null,OK,REF),
 made('hose-adapter-ref','adapter',adapter(27),null,OK,REF),
 ai('door-hinge-ref','hinge','hinge2',null,OK,REF),
 made('anchor-lug-ref','lug',lug(46),null,OK,REF),
 made('shaft-coupling-ref','coupling',coupling(10),null,OK,REF),
 made('base-plate-ref','base',basePlate(true),null,OK,REF),
 made('guide-rail-ref','rail',rail(true),null,OK,REF),
 made('manifold-block-ref','manifold',manifold(16),null,OK,REF),
 made('pipe-clamp-ref','clamp',clampRing,null,OK,REF),
 ai('belt-pulley-ref','pulley','pulley2',null,OK,REF),
 made('bearing-cover-ref','cover',cover(true),null,OK,REF),
 made('cable-arm-ref','arm',cableArm(7),null,OK,{...REF,load:ARM_LOAD}),
 made('splice-plate-ref','splice',splice(0),null,OK,REF)];
/** The 22 cases that are asked, without the reference versions. */
export const PLAYABLE=CASES.filter(c=>!c.reference);
export const caseById=id=>CASES.find(c=>c.id===id)||null;
