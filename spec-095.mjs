import {objectRequest,buildObject,matchObject,findObject,normalObject,objectHead,correctTypo,OBJECTS} from './objects-100.mjs';
import {planarRequest} from './profiles-095.mjs';
import {conceptualRequest} from './concept-100.mjs';
import {industrialRequest,featureRequest,lastPartRequest} from './industrial-100.mjs';
import {validateProgram,checkProgramIntent,examples} from './program-090.mjs';
export const schema={
  "gear": {
    "label": "Spur gear",
    "fields": {
      "teeth": [
        24,
        12,
        80,
        1,
        "Teeth"
      ],
      "module": [
        2,
        0.5,
        20,
        0.1,
        "Module (mm)"
      ],
      "pressure": [
        20,
        15,
        30,
        1,
        "Pressure angle (°)"
      ],
      "height": [
        12,
        1,
        200,
        0.5,
        "Thickness (mm)"
      ],
      "bore": [
        12,
        0,
        500,
        0.5,
        "Bore Ø (mm)"
      ]
    }
  },
  "plate": {
    "label": "Mounting plate",
    "fields": {
      "length": [
        100,
        2,
        1000,
        1,
        "Length (mm)"
      ],
      "width": [
        60,
        2,
        1000,
        1,
        "Width (mm)"
      ],
      "height": [
        10,
        0.5,
        200,
        0.5,
        "Thickness (mm)"
      ],
      "hole": [
        8,
        0,
        100,
        0.5,
        "Hole Ø (mm)"
      ],
      "margin": [
        12,
        0,
        500,
        0.5,
        "Hole centre inset (mm)"
      ]
    }
  },
  "cylinder": {
    "label": "Cylinder / shaft",
    "fields": {
      "diameter": [
        40,
        1,
        1000,
        0.5,
        "Diameter (mm)"
      ],
      "height": [
        60,
        0.5,
        1000,
        0.5,
        "Height (mm)"
      ]
    }
  },
  "washer": {
    "label": "Ring / washer",
    "fields": {
      "diameter": [
        50,
        2,
        1000,
        0.5,
        "Outer Ø (mm)"
      ],
      "bore": [
        25,
        0.5,
        999,
        0.5,
        "Bore Ø (mm)"
      ],
      "height": [
        8,
        0.5,
        200,
        0.5,
        "Thickness (mm)"
      ]
    }
  },
  "flange": {
    "label": "Bolt flange",
    "fields": {
      "diameter": [
        90,
        5,
        1000,
        1,
        "Outer Ø (mm)"
      ],
      "bore": [
        25,
        0,
        900,
        0.5,
        "Bore Ø (mm)"
      ],
      "height": [
        12,
        0.5,
        200,
        0.5,
        "Thickness (mm)"
      ],
      "holes": [
        6,
        3,
        16,
        1,
        "Bolt count"
      ],
      "hole": [
        8,
        0.5,
        100,
        0.5,
        "Bolt hole Ø (mm)"
      ],
      "pcd": [
        65,
        1,
        900,
        0.5,
        "Pitch circle Ø (mm)"
      ]
    }
  },
  "block": {
    "label": "Rectangular block",
    "fields": {
      "length": [
        70,
        1,
        1000,
        1,
        "Length (mm)"
      ],
      "width": [
        40,
        1,
        1000,
        1,
        "Width (mm)"
      ],
      "height": [
        25,
        0.5,
        1000,
        0.5,
        "Height (mm)"
      ]
    }
  }
};
Object.assign(schema,{
 cone:{label:"Cone",fields:{diameter:[50,1,1000,0.5,"Base Ø (mm)"],height:[60,0.5,1000,0.5,"Height (mm)"]}},
 frustum:{label:"Truncated cone",fields:{diameter:[60,1,1000,0.5,"Base Ø (mm)"],top:[30,0.5,1000,0.5,"Top Ø (mm)"],height:[40,0.5,1000,0.5,"Height (mm)"]}},
 sphere:{label:"Sphere",fields:{diameter:[50,1,1000,0.5,"Diameter (mm)"]}},
 egg:{label:"Egg / ovoid",fields:{diameter:[44,1,1000,0.5,"Maximum Ø (mm)"],height:[60,1,1000,0.5,"Height (mm)"],fullness:[0.40,0.20,0.80,0.05,"Widest height fraction"]}},
 ellipsoid:{label:"Ellipsoid",fields:{diameter:[50,1,1000,0.5,"Equatorial Ø (mm)"],height:[70,1,1000,0.5,"Polar height (mm)"]}},
 cube:{label:"Cube",fields:{side:[50,1,1000,0.5,"Edge length (mm)"]}},
 program:{label:"Generative CAD plan",fields:{}},
 custom:{label:"Feature model",fields:{}}
});
export const primitiveFields={
 box:{length:[1,1000],width:[1,1000],height:[0.5,1000]},
 cube:{side:[1,1000]},
 cylinder:{diameter:[1,1000],height:[0.5,1000]},
 cone:{diameter:[1,1000],height:[0.5,1000]},
 frustum:{diameter:[1,1000],top:[0.5,1000],height:[0.5,1000]},
 sphere:{diameter:[1,1000]},
 egg:{diameter:[1,1000],height:[1,1000],fullness:[0.20,0.80]},
 ellipsoid:{diameter:[1,1000],height:[1,1000]}
};
export function validateFeatures(spec){
 if(!Array.isArray(spec.ops)||spec.ops.length<1||spec.ops.length>24)throw Error("Feature model requires 1–24 operations");
 const ops=spec.ops.map((o,i)=>{
  if(!o||!Object.hasOwn(primitiveFields,o.shape)||!["base","body","add","cut","intersect"].includes(o.op)||(i===0?o.op!=="base":o.op==="base"))throw Error("Invalid operation "+(i+1));
  if(Object.keys(o).some(k=>!["op","shape","params","x","y","z"].includes(k)))throw Error("Unknown operation field");
  const fields=primitiveFields[o.shape],p={};
  if(!o.params||Object.keys(o.params).some(k=>!Object.hasOwn(fields,k)))throw Error("Invalid primitive parameters");
  for(const [k,[min,max]] of Object.entries(fields)){const v=o.params[k];if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Invalid "+k+" at feature "+(i+1));p[k]=v}
  const out={op:o.op,shape:o.shape,params:p};
  for(const k of ["x","y","z"]){const v=o[k]??0;if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>2000)throw Error("Invalid translation");out[k]=v}
  return out;
 });
 if(ops.some(o=>o.op==="body")&&ops.some(o=>["add","cut","intersect"].includes(o.op)))throw Error("Independent body groups cannot yet mix with boolean features.");
 return {type:"custom",params:{},ops};
}
export function ovoidProfile(p){
 const r=p.diameter/2,h=p.height,z=h*(p.fullness??0.5),k=0.5522847498307936;
 return {start:[0,0],segments:[{end:[r,z],c1:[k*r,0],c2:[r,z*(1-k)]},{end:[0,h],c1:[r,z+(h-z)*k],c2:[k*r,h]}]};
}
export function defaults(type){if(!Object.hasOwn(schema,type))throw Error("Unsupported part type");if(type==="program")return structuredClone(examples.bracket.spec);if(type==="custom")return {type,params:{},ops:[{op:"base",shape:"box",params:{length:80,width:50,height:12},x:0,y:0,z:0},{op:"cut",shape:"cylinder",params:{diameter:15,height:14},x:0,y:0,z:-1}]};return {type,params:Object.fromEntries(Object.entries(schema[type].fields).map(([k,v])=>[k,v[0]]))}}
export function validate(spec){if(!spec||!Object.hasOwn(schema,spec.type)||!spec.params||typeof spec.params!=="object")throw Error("Unknown or incomplete part specification");if(spec.type==="program")return validateProgram(spec);if(spec.type==="custom")return validateFeatures(spec);const p={},fields=schema[spec.type].fields;for(const [k,v] of Object.entries(fields)){const n=spec.params[k];if(typeof n!=="number"||!Number.isFinite(n)||n<v[1]||n>v[2]||(["teeth","holes"].includes(k)&&!Number.isInteger(n)))throw Error(v[4]+" must be "+v[1]+"–"+v[2]);p[k]=n}if(Object.keys(spec.params).some(k=>!Object.hasOwn(fields,k)))throw Error("Unsupported parameter");if(spec.type==="gear"&&p.bore>=p.module*(p.teeth-2.5))throw Error("Bore must be smaller than the root diameter");if(["washer","flange"].includes(spec.type)&&p.bore>=p.diameter)throw Error("Bore must be smaller than outer diameter");if(spec.type==="plate"&&p.hole>0&&(p.margin<=p.hole/2||Math.min(p.length,p.width)-2*p.margin<=p.hole))throw Error("Plate holes overlap or cross the edge");if(spec.type==="flange"&&(p.pcd+p.hole>=p.diameter||p.pcd-p.hole<=p.bore||p.pcd*Math.sin(Math.PI/p.holes)<=p.hole))throw Error("Bolt holes overlap the bore, rim or one another");return {type:spec.type,params:p}}
export function gearPoints(p){const z=p.teeth,m=p.module,a=p.pressure*Math.PI/180,r=m*z/2,rb=r*Math.cos(a),rf=r-1.25*m,ra=r+m,rs=Math.max(rb,rf),pitch=2*Math.PI/z,inv=x=>Math.tan(x)-x,half=x=>Math.PI/(2*z)+inv(a)-inv(Math.acos(Math.min(1,rb/x))),lo=half(rs),hi=half(ra);if(!(hi>0&&lo<pitch/2))throw Error("Unsupported involute geometry");const pts=[],add=(radius,angle)=>pts.push([radius*Math.cos(angle),radius*Math.sin(angle)]);for(let i=0;i<z;i++){const c=i*pitch;add(rf,c-lo);if(rs>rf+1e-8)add(rs,c-lo);for(let j=1;j<=6;j++){const v=rs+(ra-rs)*j/6;add(v,c-half(v))}add(ra,c);add(ra,c+hi);for(let j=5;j>=0;j--){const v=rs+(ra-rs)*j/6;add(v,c+half(v))}if(rs>rf+1e-8)add(rf,c+lo);add(rf,c+pitch/2)}return pts}
function parseLegacy(input,current){const s=input.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/(\d),(\d)/g,"$1.$2");if(/-\s*\d/.test(s))return {question:"Negative dimensions are not supported."};if(/fillet|chamfer|keyway|thread|rotunj|tesit|filet|canal de pana|elicoidal|helical/.test(s))return {question:"This feature is outside the current parametric library. Use a supported part without that feature."};const patterns=[["egg",/\b(?:ou|egg|ovoid|ovoidal|forma de ou)\b/],["ellipsoid",/\b(?:ellipsoid|elipsoid|elipsoida|oval)\b/],["frustum",/\b(?:truncated cone|frustum|con trunchiat|trunchi de con)\b/],["cone",/\b(?:cone|con)\b/],["sphere",/\b(?:sphere|sfera|bila)\b/],["gear",/gear|roata dintata|roti dintate/],["flange",/flange|flansa/],["washer",/washer|ring|saiba|inel/],["plate",/plate|placa/],["cylinder",/cylinder|cilindru|shaft|arbore/],["block",/block|bloc|cub/]];const matches=patterns.filter(x=>x[1].test(s));const selected=matches[0]?.[0];const compound=matches.filter(x=>!(selected==="frustum"&&x[0]==="cone")).length>1||/\b(?:union|subtract|intersect|fuse|combina|combina[țt]ie|decupaj|suprapus|adaug[ae]|taie|scobeste|hollow|cut out)\b/.test(s)||(["cone","frustum","sphere","egg","ellipsoid","cylinder","block"].includes(selected||current?.type)&&/\b(?:hole|holes|bore|gaura|gauri|alezaj)\b/.test(s));if(compound&&selected==="block"&&matches.length===1&&/\b(?:gaura|hole)\b/.test(s)&&/\b(?:centru|centrala|center|centre|central)\b/.test(s)){
 const d=s.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/);
 const hole=s.match(/(?:gaura|hole)(?:\s+(?:cilindrica|circulara|circular|centrala|central|cu|de|diametrul?|diameter|of|with|a|ø))*\s*(\d+(?:\.\d+)?)/);
 if(d&&hole){const [l,w,h]=d.slice(1).map(Number),diameter=+hole[1];if(diameter>=Math.min(l,w))return {question:"The hole must fit inside the block."};return {spec:validate({type:"custom",params:{},ops:[{op:"base",shape:"box",params:{length:l,width:w,height:h}},{op:"cut",shape:"cylinder",params:{diameter,height:h+2},z:-1}]}),notes:"Centered through-hole assumed; verify feature depth."}}
}
if(compound)return {question:"This request combines features. Use local AI for a complete feature proposal."};const type=selected||current?.type;if(type==="custom")return {question:"Use Local AI or edit the feature parameters."};if(!type)return {question:"Choose a supported part: gear, plate, cylinder, washer, flange or block."};const fields=schema[type].fields;const p={};let recognized=0;if(current?.type===type&&!patterns.some(x=>x[1].test(s)))Object.assign(p,current.params);const read=(k,re)=>{if(!Object.hasOwn(fields,k))return;const a=s.match(re);if(a){p[k]=Number(a[1]);recognized++}};const n="([0-9]+(?:\\.[0-9]+)?)";const after=(w)=>new RegExp("(?:"+w+")\\s*(?:de|la|to|of|=|:|ø)?\\s*"+n);read("teeth",new RegExp(n+"\\s*(?:teeth|dinti)"));read("teeth",after("teeth|dinti|numar de dinti"));read("module",after("module|modul"));read("pressure",after("pressure angle|unghi de presiune"));read("height",after("thickness|grosimea?|height|inaltimea?"));read("length",after("length|lungime"));read("width",after("width|latime"));read("diameter",after("outer diameter|diametrul? exterior|diameter|diametrul?"));read("fullness",after("fullness|proportie"));read("top",after("top diameter|diametru superior|diametru mic|top"));read("bore",after("bore|alezaj|gaura centrala"));read("hole",after("hole diameter|bolt hole diameter|diametrul gaurilor|diametru gauri"));read("margin",after("margin|inset|margine"));read("holes",new RegExp(n+"\\s*(?:bolt holes|gauri)"));read("pcd",after("pcd|pitch circle|cerc de dispunere"));const dims=s.match(new RegExp(n+"\\s*[x×]\\s*"+n+"\\s*[x×]\\s*"+n));if(dims&&["plate","block"].includes(type)){p.length=+dims[1];p.width=+dims[2];p.height=+dims[3];recognized++}if(type==="gear"&&p.teeth){const outer=s.match(after("outer diameter|diametru exterior")),pitch=s.match(after("pitch diameter|diametru de divizare"));if(outer||pitch){const d=Number((outer||pitch)[1]),m=d/(p.teeth+(outer?2:0));if(p.module!==undefined&&Math.abs(p.module-m)>1e-6)return {question:"Diameter and module are inconsistent."};p.module=m}if(!outer&&!pitch&&/diameter|diametru/.test(s)&&p.module===undefined)return {question:"Specify outer diameter or pitch diameter, not just diameter."}}if(type==="plate"){const count=s.match(new RegExp(n+"\\s*(?:holes|gauri)"));if(count&&+count[1]!==4&&+count[1]!==0)return {question:"Plate supports four holes or no holes."};if(count&&+count[1]===0){p.hole=0;recognized++}}if(!recognized&&!patterns.some(x=>x[1].test(s)))return {question:"No supported parameter change recognized. Specify a dimension or choose a template."};if(["cone","sphere","frustum","egg","ellipsoid"].includes(type)&&patterns.some(x=>x[0]===type&&x[1].test(s))){const missing=Object.keys(fields).filter(k=>p[k]===undefined);for(const k of missing)p[k]=fields[k][0];return {spec:validate({type,params:p}),notes:missing.length?"Example dimensions assumed: "+missing.map(k=>fields[k][4]+" = "+p[k]).join(", ")+". Edit them on the right.":""}}const missing=Object.keys(fields).filter(k=>p[k]===undefined);if(missing.length){for(const k of missing)p[k]=fields[k][0];return {spec:validate({type,params:p}),notes:"Demo values used: "+missing.map(k=>fields[k][4]+" = "+p[k]).join(", ")+". Edit them in Parameters."}}return {spec:validate({type,params:p})}}
export function normalizeBrief(input){return String(input).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/(\d),(\d)/g,"$1.$2")}
export function classifyIntent(input){
 const t=normalizeBrief(input);
 const rules=[["frustum",/\b(?:truncated cone|frustum|con trunchiat|trunchi de con)\b/],["cube",/\b(?:cub|cubul|cube)\b/],["cone",/\b(?:con|conul|cone)\b/],["egg",/\b(?:ou|oul|egg|ovoid|ovoidal)\b/],["ellipsoid",/\b(?:elipsoid|elipsoida|ellipsoid|oval)\b/],["sphere",/\b(?:sfera|sphere|bila)\b/],["gear",/\b(?:roata dintata|roti dintate|gear|cogwheel)\b/],["flange",/\b(?:flansa|flange)\b/],["washer",/\b(?:saiba|inel|washer|ring)\b/],["plate",/\b(?:placa|plate)\b/],["cylinder",/\b(?:cilindru|cilindrul|cylinder|arbore|shaft)\b/],["block",/\b(?:bloc|paralelipiped|block|rectangular box)\b/]];
 let hits=rules.filter(x=>x[1].test(t)).map(x=>x[0]);if(hits.includes("frustum"))hits=hits.filter(x=>x!=="cone");
 const newRequest=/\b(?:vreau|vreu|creaza|creeaza|genereaza|deseneaza|fa-mi|fa mi|create|generate|make|build|want|new|nou)\b/.test(t);
 const edit=!newRequest&&(/\b(?:modifica|schimba|mareste|micsoreaza|set|change|edit|increase|decrease)\b/.test(t)||/^(?:grosimea?|inaltimea?|diametrul?|lungimea?|latimea?|latura|muchia|thickness|height|diameter|length|width|side|edge)\b/.test(t));
 const compound=hits.length>1||/\b(?:gaura|gauri|hole|holes|bore|alezaj|decupaj|cut|subtract|union|intersect|adauga|taie|scobeste|hollow|fillet|chamfer|filet|rotunjire|tesitura)\b/.test(t);
 return {type:hits.length===1?hits[0]:null,hits,newRequest,edit,compound,text:t};
}
function parseSingle(input,current){
 const i=classifyIntent(input),t=i.text;
 if(/\b(?:cm|inch|inches|feet|ft|metri)\b/.test(t))return {question:"Please specify dimensions in millimetres (mm).",blocked:true};
 if(/-\s*\d/.test(t))return {question:"Dimensions must be positive.",blocked:true};
 if((i.type==="cube"||(!i.type&&i.edit&&current?.type==="cube"))&&!i.compound){
  const n="(\\d+(?:\\.\\d+)?)",m=t.match(new RegExp("(?:latura|muchia|side|edge)(?:\\s+(?:de|la|to|of))?\\s*"+n))||t.match(new RegExp("(?:cub|cubul|cube)\\s*(?:de|of)?\\s*"+n+"\\s*(?:mm)?\\s*$"));
  const dims=t.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/);
  let side;
  if(dims){if(+dims[1]!==+dims[2]||+dims[2]!==+dims[3])return {question:"A cube must have three equal edges. Did you mean a rectangular block?",blocked:true};side=+dims[1]}
  else if(m)side=+m[1];else if(/\d/.test(t))return {question:"Specify a single cube edge, for example: cub cu latura de 30 mm.",blocked:true};else if(i.edit)return {question:"What edge length should the cube have?",blocked:true};else side=50;
  if(/\b(?:gaura|hole|rotunj|fillet|chamfer|filet)\b/.test(t))return {question:"That feature needs a compound model."};
  return {spec:validate({type:"cube",params:{side}}),notes:!m&&!dims?"Example edge: 50 mm. Edit it in Parameters.":""};
 }
 if(i.type&&!i.compound&&["block","cylinder"].includes(i.type)&&! /\d/.test(t)&&!i.edit){
  return {spec:validate(defaults(i.type)),notes:"Example dimensions assumed. Edit them in Parameters."};
 }
 if(!i.type&&!i.hits.length&&!i.edit)return {question:"This is a new or unrecognized object. Describe its geometry or use AI for a feature proposal."};
 if(i.type==="cube"&&i.compound)return {question:"A cube with additional features requires a feature proposal."};
 return parseLegacy(input,i.edit?current:null);
}
export function validateIntent(prompt,proposal,current=null){
 const spec=validate(proposal),i=classifyIntent(prompt),r=repeatIntent(prompt);
 if(spec.type==="program"){const expected=parseLocal(prompt,current);if(expected?.blocked&&!expected.offerAI)throw Error(expected.question);if(expected?.spec)throw Error("Use the deterministic interpretation for this explicit request.");return checkProgramIntent(prompt,spec)}
 if(r){if(spec.type!=="custom"||spec.ops.length!==r.count||spec.ops.some((o,j)=>o.op!==(j?"body":"base")||o.shape!==(r.type==="block"?"box":r.type)))throw Error("Requested "+r.count+" independent "+r.type+" bodies. AI proposal rejected.");}
 if(i.type&&!r){
  const base=spec.type==="custom"?spec.ops[0].shape:spec.type;
  const allowed=i.type==="block"?["block","box"]:i.type==="cube"?["cube","box","block"]:[i.type];
  if(!allowed.includes(base))throw Error("Requested "+i.type+" but AI proposed "+base+". Design rejected.");
  if(i.type==="cube"&&base!=="cube"){
   const p=spec.type==="custom"?spec.ops[0].params:spec.params;
   if(p.length!==p.width||p.width!==p.height)throw Error("A cube must have equal edges.");
  }
 }
 if(i.edit&&!i.type&&current&&spec.type!==current.type)throw Error("An edit cannot replace the existing part type.");
 if(i.compound&&i.hits.length>1&&spec.type!=="custom")throw Error("A multi-shape request needs a feature model.");
 if(i.compound&&/\b(?:gaura|gauri|hole|holes|cut|decupaj)\b/.test(i.text)&&!["plate","flange","washer","gear"].includes(spec.type)&&(spec.type!=="custom"||!spec.ops.some(o=>o.op==="cut")))throw Error("The requested hole or cut is absent.");
 let expected;try{expected=parseLocal(prompt,current)}catch(e){throw Error("Invalid requested dimensions: "+e.message)}
 if(expected?.blocked)throw Error(expected.question);
 if(expected?.spec&&JSON.stringify(validate(expected.spec))!==JSON.stringify(spec))throw Error("The AI proposal conflicts with the explicit design parameters.");
 return spec;
}

const repeatNames={
 cube:/\b(?:cuburi|cubes|cub|cube)\b/, block:/\b(?:blocuri|blocks|bloc|block)\b/,
 cylinder:/\b(?:cilindri|cilindre|cylinders|cilindru|cylinder)\b/, cone:/\b(?:conuri|cones|con|cone)\b/,
 sphere:/\b(?:sfere|spheres|sfera|sphere|bile)\b/, egg:/\b(?:oua|eggs|ou|egg)\b/,
 ellipsoid:/\b(?:elipsoide|ellipsoids|elipsoid|ellipsoid)\b/, frustum:/\b(?:trunchiuri de con|truncated cones|frustums|frustum)\b/
};
const countWords={doi:2,doua:2,two:2,trei:3,three:3,patru:4,four:4,cinci:5,five:5,sase:6,six:6,sapte:7,seven:7,opt:8,eight:8,noua:9,nine:9,zece:10,ten:10};
export function repeatIntent(input){
 const t=normalizeBrief(input),hits=Object.entries(repeatNames).filter(([k,re])=>re.test(t));
 const filtered=hits.filter(([k])=>!(k==="cone"&&hits.some(([j])=>j==="frustum")));
 if(filtered.length!==1)return null;
 const [type,re]=filtered[0],name=t.match(re);
 const before=t.slice(0,name.index);
 const count=before.match(/(?:^|\s)(\d+|doi|doua|two|trei|three|patru|four|cinci|five|sase|six|sapte|seven|opt|eight|noua|nine|zece|ten)\s+(?:de\s+)?$/);
 if(!count)return null;
 return {type,count:Number(countWords[count[1]]??count[1]),text:t,rest:t.slice(name.index+name[0].length).trim()};
}
function parsePrevious(input,current){
 const repeat=repeatIntent(input);
 if(!repeat){
  const t=normalizeBrief(input);
  if(/\b(?:cuburi|cubes|conuri|cones|cilindri|cilindre|cylinders|sfere|spheres|oua|eggs|blocuri|blocks|elipsoide|ellipsoids)\b/.test(t))return {question:"How many bodies? Specify a quantity, for example: doua cuburi.",blocked:true};
  if(current?.type==="program"&&classifyIntent(input).edit)return {question:"Edit the CAD plan directly or request an AI plan revision."};return parseSingle(input,current);
 }
 const {type,count,text,rest}=repeat;
 if(!Number.isInteger(count)||count<1||count>12)return {question:"Choose between 1 and 12 independent bodies.",blocked:true};
 if(/\b(?:cm|inch|inches|feet|ft|metri)\b/.test(text)||/-\s*\d/.test(text))return {question:"Use positive dimensions in millimetres.",blocked:true};
 if(/\b(?:gaura|gauri|hole|holes|cut|fillet|chamfer|rotunj|filet|deasupra|suprapus|inside|stacked|above|diferite|different|respectiv|respectively|unul|una|fiecare cu alta)\b/.test(rest))return {question:"This arrangement needs explicit individual body dimensions and positions."};
 const gapMatch=rest.match(/(?:distanta(?: dintre ele)?|spatiu|gap|spacing)\s*(?:de|la|of|=)?\s*(\d+(?:\.\d+)?)\s*(?:mm)?/);
 const gap=gapMatch?+gapMatch[1]:10;
 if(gap<=0||gap>1000)return {question:"The gap must be greater than zero and at most 1000 mm.",blocked:true};
 const cleanRest=(gapMatch?rest.replace(gapMatch[0],""):rest).trim();
 const words={cube:"cub",block:"bloc",cylinder:"cilindru",cone:"con",sphere:"sfera",egg:"ou",ellipsoid:"elipsoid",frustum:"trunchi de con"};
 const one=parseSingle(words[type]+" "+cleanRest,null);
 if(!one.spec)return one;
 const shape=type==="block"?"box":type,p=one.spec.params;
 const width=type==="cube"?p.side:type==="block"?p.length:Math.max(p.diameter||0,p.top||0);
 const ops=Array.from({length:count},(_,i)=>({op:i===0?"base":"body",shape,params:{...p},x:(i-(count-1)/2)*(width+gap),y:0,z:0}));
 try{return {spec:validate({type:"custom",params:{},ops}),notes:count+" independent "+type+" bodies. "+(gapMatch?"":"Example gap: 10 mm. ")+(one.notes||"")+" Edit dimensions and positions independently."}}catch(e){return {question:e.message,blocked:true}}
}

// RC34: uniform scaling of the model on screen ("scaleaza 150%", "de 2 ori mai mare", "fa-l lung de 120 mm").
// A whole-message command only: anything else in the sentence falls through to the normal parsers.
const SCALE_FILL=/\b(?:te rog|please|modelul|model|piesa|obiectul|object|part|it|the|il|l|o|uniform|proportional|pastrand proportiile|keeping proportions|tot|totul|sa fie|sa aiba|fa|make|vreau|want|de|la|cu|to|by|at|mm|si|and)\b/g;
const NOSCALE=['teeth','holes','pressure','fullness'];
const r4=x=>Math.round(x*1e4)/1e4;
export function scaleRequest(input,current,bounds){
 const t=normalizeBrief(input).replace(/[-–]/g,' ').replace(/\s+/g,' ').trim();
 const N='(\\d+(?:\\.\\d+)?)';let f=null,rest=t,target=null,m;
 const take=re=>{const x=rest.match(re);if(x)rest=rest.replace(x[0],' ');return x};
 if(m=take(new RegExp('\\b(?:scale|scaleaza|scalare|scalat|rescale|resize|redimensioneaza)\\s*(?:la|cu|to|by|at)?\\s*(?:x|×|=)?\\s*'+N+'\\s*(%|x|×)?')))f=m[2]==='%'||!m[2]&&+m[1]>20?+m[1]/100:+m[1];
 else if(m=take(new RegExp('(?:\\b(?:mareste|micsoreaza|fa)\\w*\\s+(?:(?:l|il|o|modelul|piesa|obiectul)\\s+)?)?de\\s+'+N+'\\s+ori(?:\\s+mai\\s+(mare|mic|mica))?')))f=/\bmicsoreaz/.test(m[0])||/^mic/.test(m[2]||'')?1/+m[1]:(/\bmarest/.test(m[0])||m[2]?+m[1]:null);
 else if(m=take(new RegExp('\\b'+N+'\\s*(?:x|times)\\s+(bigger|larger|smaller)')))f=m[2]==='smaller'?1/+m[1]:+m[1];
 else if(m=take(new RegExp('\\b(mareste|micsoreaza|increase|enlarge|shrink|reduce)\\w*\\s+(?:(?:l|il|o|it|modelul|piesa|obiectul)\\s+)?(?:cu|by)\\s+'+N+'\\s*%')))f=/^(?:mic|shr|red)/.test(m[1])?1-+m[2]/100:1+m[2]/100;
 else if(take(/\b(?:dubleaza\w*|double(?: the)? size|twice as (?:big|large))\b/))f=2;
 else if(take(/\b(?:injumatateste\w*|half(?: the)? size|halve)\b/))f=.5;
 else if(/\b(?:scale|scaleaza|scalare|rescale|resize|redimensioneaza|fa l|fa o|make it|pastrand proportiile|proportional)\b/.test(t)&&(m=take(new RegExp('\\b(lung\\w*|long|length|inalt\\w*|tall|high|height|lat|latime\\w*|wide|width)\\s*(?:de|of|=|la)?\\s*'+N)))){
  target={axis:/^(?:lung|long|length)/.test(m[1])?'long':/^(?:inalt|tall|high|height)/.test(m[1])?'z':'y',value:+m[2]};take(/\b(?:scale|scaleaza|scalare|rescale|resize|redimensioneaza)\b/);
 }
 if(f===null&&!target)return null;
 if(/[a-z]/.test(rest.replace(SCALE_FILL,' ')))return null;
 if(!current)return {question:'Build a model first, then scale it (for example: “scalează 150%” or “de 2 ori mai mare”).',blocked:true};
 if(current.drawing)return {question:'A model made from a drawing is sized with its own scale field (Apply scale), not with a scale command.',blocked:true};
 let how='';
 if(target){
  const b=Array.isArray(bounds)&&bounds.length===3&&bounds.every(x=>Number.isFinite(x)&&x>0)?bounds:null;
  if(!b)return {question:'The current size is not known yet. Rebuild the model, or give a factor such as “scalează 150%”.',blocked:true};
  const now=target.axis==='long'?Math.max(...b):target.axis==='z'?b[2]:b[1],label=target.axis==='long'?'longest size':target.axis==='z'?'height (Z)':'width (Y)';
  f=target.value/now;how=' The '+label+' was '+r4(now)+' mm and becomes '+r4(target.value)+' mm.';
 }
 if(!Number.isFinite(f)||f<.05||f>20)return {question:'The scale factor must be between 0.05 and 20 (5% to 2000%).',blocked:true};
 if(Math.abs(f-1)<1e-6)return {question:'That is the current size already (factor 1).',blocked:true};
 f=Math.round(f*1e6)/1e6;
 const pct=r4(f*100)+'%';
 try{
  if(current.type==='program'){
   const steps=current.steps.map(x=>({...x})),last=steps.find(x=>x.id===current.result);
   let total=f,result=current.result;
   if(last.op==='scale'){total=Math.round(last.args[0]*f*1e6)/1e6;if(Math.abs(total-1)<1e-6){const kept=steps.filter(x=>x!==last);return {spec:validate({type:'program',params:{},steps:kept,result:last.refs[0]}),notes:'Back to the original size (scale step removed).'+how,route:'smart'}}last.args=[total];last.name='Scaled ×'+r4(total)}
   else{const n=Math.max(...steps.map(x=>+x.id.slice(1)))+1;if(n>99||steps.length>=99)return {question:'This plan is at the step limit, so a scale step cannot be added. Rebuild the part with other dimensions.',blocked:true};result='s'+n;steps.push({id:result,op:'scale',args:[f],refs:[current.result],points:[],name:'Scaled ×'+r4(f)})}
   const std=steps.some(x=>x.op==='thread'||/bolt|nut|rod|bearing/i.test(x.name||''));
   return {spec:validate({type:'program',params:{},steps,result}),notes:'Scaled uniformly to '+pct+' about the origin'+(total!==f?' (total factor ×'+r4(total)+')':'')+'.'+how+' The scale is one editable step at the end of the plan.'+(std?' A scaled standard part no longer matches its standard sizes.':''),route:'smart'};
  }
  if(current.type==='custom'){
   const ops=current.ops.map(o=>({...o,params:Object.fromEntries(Object.entries(o.params).map(([k,v])=>[k,NOSCALE.includes(k)?v:r4(v*f)])),x:r4((o.x||0)*f),y:r4((o.y||0)*f),z:r4((o.z||0)*f)}));
   return {spec:validate({type:'custom',params:{},ops}),notes:'Scaled uniformly to '+pct+': every dimension and position multiplied by '+f+'.'+how,route:'smart'};
  }
  const params=Object.fromEntries(Object.entries(current.params).map(([k,v])=>[k,NOSCALE.includes(k)||typeof v!=='number'?v:r4(v*f)]));
  return {spec:validate({type:current.type,params}),notes:'Scaled uniformly to '+pct+': every length parameter multiplied by '+f+' (counts and angles unchanged).'+how,route:'fast'};
 }catch(e){return {question:'That scale gives a dimension outside the allowed range ('+e.message+'). Use a smaller change.',blocked:true}}
}

/** RC43: the text the part parsers read: “20x15x10 cm”, “30 cm x 20 cm x 10 cm” in millimetres, and no lid when the brief says so. */
/** Short ways of writing standard parts, put into the words the part rules read: “țeavă 40x3 lungime 200”, “arbore 30x200”, “șaibă 10”, “robinet DN25”. Anything longer or unclear stays as typed. */
function shorthand(t){
 const n='(\\d+(?:[.,]\\d+)?)',x='\\s*[x×*]\\s*',mm='(?:\\s*mm)?',end='\\s*[.!]?\\s*$',R=(re,f)=>{t=t.replace(new RegExp(re,'iu'),f)},f=v=>+String(v).replace(',','.');
 t=t.replace(/(?<!\p{L})inbus(?!\p{L})/giu,'imbus');
 R('(?<!\\p{L})(?:[sșş]aib[aă]|washer)\\s+(\\d{1,2})'+mm+end,'șaibă M$1');
 R('(?<!\\p{L})(?:[sșş]aib[aă]|washer|inel|ring)\\s+'+n+x+n+x+n+mm+end,(m,a,b,c)=>f(b)<f(a)?'șaibă diametru exterior '+a+' alezaj '+b+' grosime '+c:m);
 R('(?<!\\p{L})(arbore|ax|shaft)\\s+'+n+x+n+mm+end,(m,w,a,b)=>w+' diametru '+Math.min(f(a),f(b))+' înălțime '+Math.max(f(a),f(b)));
 R('(?<!\\p{L})(?:[tțţ]eav[aă]|tub|pipe|tube)(?:\\s+rotund[aă]?)?\\s+'+n+x+n+'(?:'+x+n+')?'+mm+'(?:,?\\s*(?:lungime[a]?|lung[aă]?|length)\\s*(?:de\\s+)?'+n+mm+')?'+end,(m,a,b,c,l)=>f(b)<f(a)&&!(c&&l)?'țeavă diametru exterior '+a+' diametru interior '+(f(b)<f(a)*.4?f(a)-2*f(b):b)+(c||l?' lungime '+(c||l):''):m);
 R('(?<!\\p{L})(arc(?:\\s+(?:de|elicoidal|elicoidal\\s+de)\\s+(?:compresi(?:e|une)))?|compression spring)\\s+'+n+x+n+mm+end,(m,w,a,b)=>w+' diametru '+a+' lungime '+b);
 R('(?<!\\p{L})piston\\s+'+n+'\\s*mm'+end,'piston diametru $1');
 R('(?<!\\p{L})(colier\\p{L}*)\\s+(?:de\\s+|pentru\\s+)?(?:[tțţ]eav[aă]|conduct[aă]|furtun)\\s+(?:de\\s+)?'+n+'(?:\\s*mm)'+end,'$1 $2');
 R('(?<!\\p{L})(robinet\\p{L}*[^\\d]*?|(?:ball )?valve\\s+)DN\\s*(15|20|25|32|40|50)(?!\\d)',(m,w,d)=>w+{15:'1/2',20:'3/4',25:'1',32:'1 1/4',40:'1 1/2',50:'2'}[d]);
 R('(?<!\\p{L})(m[aâ]ner(?:\\s+(?:de|pentru)\\s+(?:sertar|dulap|mobil[aă]))?)\\s+(?:de\\s+)?(96|128|160|192|224|256|320)\\s*mm'+end,'$1 interax $2');
 return t}
function forParts(input){
 let t=String(input);
 if(/\d\s*(?:cm|m)?\s*[x×*]\s*\d[\d.,\s]*(?:(?:cm|m)?\s*[x×*]\s*[\d.,]+\s*)?(?:cm|m)(?![a-zA-Z\d])/.test(t))t=t.replace(/(\d+(?:[.,]\d+)?)\s*(cm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(cm|m)?(?:\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(cm|m)?)?(?![a-zA-Z\d])/g,(m,a,ua,b,ub,c,uc)=>{
  const last=uc||(!c&&ub)||null,k=(v,u)=>Math.round(+v.replace(',','.')*((u||last||ub||ua)==='cm'?10:(u||last||ub||ua)==='m'?1000:1)*1000)/1000;return ua||ub||uc?[k(a,ua),k(b,ub),...(c?[k(c,uc)]:[])].join('x')+' mm':m});
 t=shorthand(t);
 return t.replace(/(?:,\s*)?(?<!\p{L})(?:f[aă]r[aă]|without(?: a)?|no)\s+(?:capac\p{L}*|lid|cover)(?!\p{L})/giu,' ').replace(/^(.*?m[aâ]ner\p{L}*)\s+(?:de|pentru)\s+(?:sertar|dulap|mobil[aă])(?!\p{L})/iu,'$1')}
/** RC43: a sentence that changes the model on screen (“fă-l mai lat”, “add a handle”) or only talks (“da”), not the name of an object. */
export function notAnObject(input){
 const t=normalizeBrief(input).replace(/[-–?!.,]+/g,' ').replace(/^(?:(?:te rog|please|acum|now|ok|si|and|poti sa|can you|vreau sa|as vrea sa|hai)\s+)+/,'').replace(/\s+/g,' ').trim();
 if(/^(?:da|nu|ok|okay|yes|no|bine|super|gata|multumesc|mersi|merci|thanks|thank you|salut|buna|hello|hi|hey|test|ajutor|help|continua|mai departe|next|(?:ce|cum|cine|unde|de ce|cat (?:de|costa|e|este|dureaza)) .*|(?:what|how|who|why|where) .*)$/.test(t)&&!/\d/.test(t))return 'talk';
 const ADJ='(?:mai\\s+(?:mare|mari|mic|mica|mici|lat|lata|late|ingust|ingusta|lung|lunga|lungi|scurt|scurta|inalt|inalta|inalte|scund|scunda|gros|groasa|subtire|subtiri|adanc|adanca|rotund|rotunda|jos|sus|putin|mult)|bigger|larger|smaller|wider|narrower|longer|shorter|taller|higher|lower|thicker|thinner|deeper|rounder)';
 if(/^(?:pune|puneti|adauga|sterge|scoate|elimina|muta|roteste|intoarce|rotunjeste|coloreaza|vopseste|taie|gaureste|ingroasa|subtiaza|lateste|lungeste|scurteaza|inalta|coboara|ridica|goleste|remove|delete|add|move|rotate|(?:turn|paint|color|colour|round|cut|put)(?= (?:it|the|its|a|an|on|off|up)(?:\s|$))|shorten|lengthen|widen|thicken|undo|redo)(?:\s+(?:l|il|i|ii|o|le|it)(?=\s|$)|\s|$)/.test(t))return 'edit';
 if(/^(?:fa|faci|fac)\s+(?:l|il|le)(?:\s|$)(?!pe )/.test(t)||/^(?:make|turn)\s+it(?:\s|$)/.test(t)||new RegExp('^(?:fa|faci|make)\\s.*(?<![a-z])'+ADJ+'(?![a-z])(?!\\s+(?:de\\s+)?\\w+\\s+cu)').test(t)&&t.split(' ').length<=8||new RegExp('^(?:o\\s+)?'+ADJ+'(?:\\s|$)').test(t))return 'edit';
 return null}
const EDITS={edit:'This reads as a change to the model on screen, and that change is not understood; nothing was changed. What works by text: “scalează 150%”, “de 2 ori mai mare”, “make it 2 times bigger”, “fă-l lung de 120 mm”. Other changes: select a part and use Move, Rotate, Color or Delete, or type new numbers in Parameters. You can also write the whole object again, with the change in it.',
 talk:'Write the name of an object or part, with sizes if you have them, for example “masă rotundă 100 cm”, “bicicletă”, “șurub M8 x 40”.'};
/** The simple concept models (RC28) are for robots, grippers and figurines; furniture, cars, cups and houses come from the library, and a compound (“mașină de cusut”, “robot de bucătărie”) is none of them. */
function conceptFits(input){
 const t=normalObject(input),h=objectHead(t);if(/forme (?:geometrice|simple)|primitiv|geometric/.test(t))return true;
 if(/(?<![a-z])robot\w* (?:(?:de|pentru) )?(?:bucatari\w*|tuns|gazon|cos\w*|piscin\w*|geam\w*|aluat|kitchen)|(?<![a-z])(?:kitchen|lawn|pool) robot/.test(t))return false;
 if(/(?<![a-z])(?:robot\w*|android|droid|h?umanoid\w*|manipulator|gripper\w*|graifer|apucator|prehensor|effector|brat industrial|industrial arm|figurin\w*|omulet\w*|super ?ero\w*|superhero|personaj\w*|mascot\w*)(?![a-z])/.test(t)||/ pe [a-z]/.test(t)&&/(?:faci|fa|facem|creezi|modelezi|construiesti|generezi|desenezi)/.test(t))return true;
 if(/^(?:vehicul|vehicle)(?![a-z])/.test(h))return true;
 return /^(?:erou\w*|eroi|hero|luptator\w*|warrior|figur(?:e|ine)|character|jucari\w*|toy|creatur\w*|creature|monst(?:ru|ri|er)\w*|alien\w*|extraterestru\w*|papusa|doll|catel\w*|pisic\w*|ursulet\w*|teddy|animal\w*|pokemon)(?: [a-z]+)?$/.test(h)}
export function parseLocal(input,current,bounds){
 const scaled=scaleRequest(String(input).replace(/(mai\s+(?:mare|mic[aă]?))\s+(de\s+\d+(?:[.,]\d+)?\s+ori)/i,'$2 $1'),current,bounds);if(scaled)return scaled;
 const planar=planarRequest(input);if(planar)return planar;
 const talk=classifyIntent(input).edit?null:notAnObject(input);if(talk)return {question:EDITS[talk],blocked:true};
 // RC43: everyday objects from the library, when the brief starts with their name
 const object=objectRequest(input);if(object)return object;
 const parts=forParts(input),big=/^(?:cutie|cutii|cutia)(?![a-z])/.test(objectHead(normalObject(input)))&&(parts.match(/\d+(?:\.\d+)?(?=x|\s*mm)/g)||[]).some(v=>+v>600);
 if(big)return buildObject(OBJECTS.find(o=>o.id==='box'),input);   // a box above 600 mm is furniture, not an enclosure
 // RC30: standard industrial parts (bolts, nuts, bearings, profiles…) and parts composed from named features
 const standard=industrialRequest(parts);if(standard)return standard;
 const featured=featureRequest(parts);if(featured?.advanced||featured?.question)return featured;
 const concept=conceptFits(input)?conceptualRequest(input):null;if(concept)return concept;
 const lastPart=lastPartRequest(parts);if(lastPart)return lastPart;
 const brief=shorthand(String(input)),t=normalizeBrief(brief),i=classifyIntent(t);
 // Explicit bare part names are educational examples, not LLM requests.
 const bare=t.replace(/^(?:(?:vreau|vreu|genereaza|creeaza|creaza|create|generate|make|build)\s+)?(?:(?:un|o|a|an)\s+)?/,'').trim().replace(/[.!?]+$/,'');
 const aliases={'roata dintata':'gear','gear':'gear','spur gear':'gear','flansa':'flange','flange':'flange','saiba':'washer','washer':'washer','inel':'washer','ring':'washer','placa':'plate','mounting plate':'plate','plate':'plate'};
 if(Object.hasOwn(aliases,bare)){const type=aliases[bare];return {spec:validate(defaults(type)),notes:'Example dimensions (not specified by user). Edit the parameters before use.',route:'fast'}}
 if(/\b(?:tub|teava|tube|pipe)\b/.test(t)&&! /\b(?:cot|elbow|curb|bend|filet|thread|fillet|racord|gauri|holes)\b/.test(t)){
  if(/\b(?:cm|inch|metri)\b/.test(t)||/-\s*\d/.test(t))return {question:'Use positive dimensions in millimetres.',blocked:true};
  const get=re=>{const m=t.match(re);return m?+m[1]:null};
  let d=get(/(?:diametrul? exterior|outer diameter|od)\s*(?:de|of|=)?\s*(\d+(?:\.\d+)?)/),b=get(/(?:diametrul? interior|inner diameter|id)\s*(?:de|of|=)?\s*(\d+(?:\.\d+)?)/),h=get(/(?:lungimea?|inaltimea?|length|height)\s*(?:de|of|=)?\s*(\d+(?:\.\d+)?)/);
  const assumed=d===null||b===null||h===null; if(d===null)d=b===null?50:Math.min(1000,b+20);if(b===null)b=d*.6;if(h===null)h=60;
  if(b>=d||b<=0||d>1000||h<=0||h>1000)return {question:'Tube needs 0 < inner diameter < outer diameter and positive length.',blocked:true};
  return {spec:validate({type:'program',params:{},steps:[{id:'s1',op:'cylinder',args:[d,h],refs:[],points:[]},{id:'s2',op:'cylinder',args:[b,h+2],refs:[],points:[]},{id:'s3',op:'translate',args:[0,0,-1],refs:['s2'],points:[]},{id:'s4',op:'cut',args:[],refs:['s1','s3'],points:[]}],result:'s4'}),notes:assumed?'Demo tube dimensions: outer Ø '+d+', inner Ø '+b+', length '+h+' mm. Edit in Parameters.':'Through bore along Z. All three dimensions taken from the brief.',route:'smart'};
 }
 const res=parsePrevious(brief,current);
 const holeD=res.spec?.type==='plate'&&t.match(/(?:gauri|gaura|holes?)\s+(?:(?:de|cu|diametrul?|diameter|of|with)\s+|[øo]\s*)*(\d+(?:\.\d+)?)/);   // “4 găuri de 6 mm”
 if(holeD&&+holeD[1]>0&&+holeD[1]!==res.spec.params.hole)try{res.spec=validate({...res.spec,params:{...res.spec.params,hole:+holeD[1]}});res.notes=String(res.notes||'').replace(/Hole Ø \(mm\) = [\d.]+(?:, )?/,'')}catch{}
 if(res.spec)return {...res,route:res.spec.type==='program'||res.spec.type==='custom'?'smart':'fast'};
 if(featured)return featured;
 // A recognized single template with incomplete dimensions must not trigger AI.
 if(i.type&&!i.compound&&/^Missing:|^Specify outer diameter|^Diameter and module are inconsistent/i.test(res.question||''))return {...res,blocked:true};
 // RC43: a library object named later in the brief, when nothing else understood it
 const inside=!i.edit&&!i.type&&!isDetail(input)&&objectRequest(input,true);if(inside)return inside;
 // RC29: a short request for an object we have no model for ("vreau un stitch") does not start the large local
 // AI by itself (it downloads a big model and can crash some graphics drivers): say what exists, offer the AI.
 // RC43: one typing mistake in the name (“scuan”, “mssa”)
 const typo=i.type||i.edit?null:correctTypo(input);if(typo){const r=objectRequest(typo.input);if(r)return {...r,...(r.notes?{notes:'“'+typo.from+'” was read as “'+typo.to+'”. '+r.notes}:{})}}
 const unknown=unknownObject(input);
 if(unknown&&!i.type&&!i.edit)return {question:unknownMessage(unknown),blocked:true,offerAI:true};
 return res;
}
/** True when the library object in the brief only says what the thing belongs to: “volan de mașină” is not a car. */
function isDetail(input){const o=findObject(input,true),t=normalObject(input),m=o&&t.match(new RegExp('(?<![a-z])(?:'+o.names+')(?![a-z])'));return !!m&&/(?<![a-z])(?:de|din|pentru|la|pe|in|cu|for|of|from|with|on)\s+(?:(?:un|o|a|an|the|niste|\d+|doua|doi|trei|patru|cinci|sase|two|three|four|five|six)\s+)?$/.test(t.slice(0,m.index))}
/** Text for an object no rule or library entry recognises; the app shows the ways to get it in a card. */
export function unknownMessage(name){return 'No ready model for “'+name+'”; nothing was built and the model on screen is the previous one. The card above gives three free ways: ask an AI chat and paste its answer, use the AI on this computer, or pick a close model. Ready from text: everyday objects from the library, industrial parts (bolts, nuts, bearings, flanges, gears, pulleys, brackets, profiles, enclosures…), any block, plate or cylinder with holes, pockets, slots and chamfers, and conceptual models (robot, robot arm, gripper, figurine, house, rocket, tree).'}
/** The object named by a short brief without numbers ("vreau un stitch" -> "stitch"), or null. */
export function unknownObject(input){
 const t=String(input).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
 if(!t||/\d/.test(t))return null;
 const rest=t.replace(/^(?:(?:vreau|vreu|as vrea|fa-mi|fa|faci|genereaza|creeaza|creaza|deseneaza|modeleaza|construieste|create|generate|make|build|draw|model|i want|give me)\s+)?(?:(?:sa|mi|imi)\s+)?(?:(?:faci|fac|desenezi|modelezi|creezi|generezi|construiesti)\s+)?(?:(?:un|o|niste|a|an|the|me a|me an)\s+)?/,'').trim();
 const words=rest.split(' ').filter(Boolean);
 return words.length>=1&&words.length<=3&&rest.length<=40?rest:null;
}
