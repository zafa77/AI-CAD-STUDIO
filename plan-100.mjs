import {compileParts,partsBounds,partBoxes,PART_SHAPES} from './parts-100.mjs';
import {OBJECTS,normalObject,objectHead,findObject} from './objects-100.mjs';
import {OBJECTS as HOME} from './objects-home-100.mjs';
import {OBJECTS as KITCHEN} from './objects-kitchen-100.mjs';
import {OBJECTS as VEHICLES} from './objects-vehicles-100.mjs';
import {decodeTextPlan} from './text-plan-096.mjs';
import {decodeFlatPlan} from './flat-plan-097.mjs';
// RC43: plans written by a language model (a free chat the user pastes from, the local WebLLM models, the optional cloud).
//  planGuide(prompt) – the parts language explained, a worked example and the closest library objects as examples
//  planRequest(prompt) – guide + brief, the text copied into a chat · correctionRequest(prompt, error) – the follow-up when the answer cannot be built
//  planSchema – JSON schema for constrained decoding · decodePlan(raw) – tolerant reader · checkPlan(prompt, parts) – sizes and floating parts
//  unknownName, similarObjects, suggestions – the “I don't have … yet” card. All matching here is word rules, not AI.

const GUIDE=`You are a CAD designer. Describe the requested object as a list of simple solid parts. Reply with ONE JSON object and nothing else:
{"title":"...","parts":[...],"notes":"short assumptions"}
UNITS mm. AXES: X = width (right), Y = depth (front is -Y), Z = up. The object is centred on x=0, y=0 and stands on z=0.
PART: {"n":"unique name","s":"shape","d":[sizes],"at":[x,y,z]}
"at" = centre of the part in X and Y, but its BOTTOM in Z (never its middle). A part that sits on a 40 high one has z=40.
SHAPES
box d:[sizeX,sizeY,sizeZ]
cyl d:[diameter,length], "ax":"x"|"y"|"z" = direction of its length (default z). Wheels of a car: "ax":"x"
cone d:[diameter,height] | frustum d:[bottomDiameter,topDiameter,height] | sphere d:[diameter]
lathe "pts":[[radius,z],...] closed outline turned round the vertical axis, for bowls, bottles, vases. A hollow bowl: [[0,0],[30,0],[60,50],[56,50],[28,4],[0,4]]
prism "pts":[[u,v],...], "h":thickness = flat outline made thick. "ax":"z" outline seen from above (u=X, v=Y, thickness goes up from at z); "ax":"y" seen from the front (u=X, v=Z); "ax":"x" seen from the side (u=Y, v=Z)
For lathe and prism "at" is where the outline point [0,0] goes; a prism on x or y is centred on "at" along its thickness.
OPTIONAL FIELDS
"rot":[rx,ry,rz] degrees, turned about X, then Y, then Z. box, cyl, cone, frustum, sphere turn about their own middle; lathe and prism turn about "at" (outline point [0,0]). [0,90,0] lays an upright part towards +X, [90,0,0] towards the front (-Y), [0,0,90] turns +X to +Y
"mir":"x" adds the true mirror image at -x (its "rot" and "rep" mirrored too); "y" the same for y; "xy" makes 4 copies (table legs, wheels)
"rep":[count,dx,dy,dz] copies in a row, count 2-12
"ring":count copies round the Z axis, 2-12 (spokes, petals)
"op":"cut" removes this part from the previous part, or from the part named in "of" (holes, hollow insides). "op":"join" fuses it.
RULES: 6-25 parts. Real proportions, and every part that makes the object recognisable. Every part touches or slightly overlaps a neighbour, nothing floats. Use the sizes from the request exactly, choose usual ones for the rest. Plain numbers only, no formulas, no comments.`;
const WORKED={ask:'bird house 160 wide',plan:{title:'Bird house',parts:[
 {n:'Pole',s:'cyl',d:[30,400],at:[0,0,0]},{n:'Floor',s:'box',d:[160,140,12],at:[0,0,400]},{n:'Body',s:'box',d:[140,120,150],at:[0,0,412]},
 {n:'Inside',s:'box',d:[120,100,140],at:[0,0,422],op:'cut'},{n:'Entrance',s:'cyl',d:[40,30],ax:'y',at:[0,-55,480],op:'cut',of:'Body'},
 {n:'Perch',s:'cyl',d:[8,50],ax:'y',at:[0,-80,455]},{n:'Roof',s:'prism',ax:'y',h:150,pts:[[-80,0],[80,0],[0,70]],at:[0,0,562]}],
 notes:'Usual size chosen for the height.'}};
/** Tokens of a mixed text/JSON string for the Qwen tokenizer (each digit is one token); within about 10 % of the real count. */
export const planTokens=t=>{const s=String(t),d=(s.match(/\d/g)||[]).length;return Math.ceil(d+(s.length-d)/2.7)};

// ---------- closest library objects
const CATS=[
 ['seat','scaun|wheelchair|fotoli|banc[ai]|canape|taburet|sofa|chair|bench|stool|couch|seat|tron|throne|hamac|hammock|leagan|swing|sezlong|lounge|sa\\b|saddle'],
 ['furniture','mas[ae]\\b|masut|birou|dulap|raft|etajer|bibliotec|comod|noptier|table|desk|cabinet|shel(?:f|ves)|wardrobe|closet|bed\\b|pat\\b|patut|crib|cuier|cufar|chest|dresser|rack|stand|suport|tejghea|counter|vitrin'],
 ['light','lamp|bec\\b|lustr|felinar|lantern|light|candle|lumanar|sfesnic|candel|torch|lantern|far\\b|semafor|veioz|chandelier'],
 ['vessel','vaz[ae]|van\\b|cana\\b|cani\\b|ulcior|sticl|borcan|bol\\b|castron|oal[ae]|cratit|ibric|ceai|cesc|pahar|farfuri|galeat|cos\\b|butoi|vase|cup\\b|mug|bowl|bottle|jar|jug|pitcher|pot\\b|pan\\b|kettle|teapot|glass|plate\\b|bucket|barrel|basket|ghiveci|planter|urn|amfor|amphor|tigai|cazan|cauldron|basin|chiuvet|sink|flask|termos|thermos|can\\b|tub\\b|cad[ai]\\b|bath'],
 ['kitchen','bucatar|kitchen|cutit|knife|lingur|spoon|furculit|fork|tel\\b|whisk|spatul|razatoar|grater|toaster|prajitor|blender|mixer|cuptor|oven|aragaz|stove|frigider|fridge|espres|coffee|cafea|tocator|solnit|shaker|strecur|colander|sucitor|rolling'],
 ['vehicle','masin|autotur|camion|autobuz|tren\\b|tramvai|biciclet|triciclet|trotinet|motocicl|tractor|car\\b|truck|bus\\b|train|tram|bike|bicycle|scooter|motor|tank|tanc|rulot|van\\b|jeep|kart|caruc|carut|cart\\b|wagon|vagon|sanie|sled|roab|wheelbarrow|excavator|buldo|skateboard|locomotiv|ambulan'],
 ['craft','avion|elicopter|racheta|dron[ae]|nav[ae]\\b|barc|corabi|vapor|submarin|plane|airplane|helicopter|rocket|drone|ship|boat|yacht|sail|satelit|satellite|balon|balloon|zmeu|kite|ozn|ufo|canoe|caiac|kayak|nacel|parasut|parachut|glider|planor|ancor|anchor'],
 ['building','cas[ae]\\b|casut|bloc|castel|turn|biseric|moar|far\\b|pod\\b|house|castle|tower|church|mill|bridge|lighthouse|cort|tent|garaj|garage|gard|fence|poart|gate|usa\\b|door|fereastr|window|scar[ai]\\b|stair|ladder|fantan|well\\b|fountain|igloo|templu|temple|piramid|statu|monument|foisor|gazebo|hambar|barn|cusc|kennel|birdhouse|sera\\b|greenhouse|coloan|column|arc de|arch'],
 ['animal','pisic|caine|catel|cal\\b|vac[ai]|porc|oaie|iepur|urs\\b|leu\\b|tigr|elefant|giraf|camil|dinoz|dragon|balaur|peste|pasar|bufnit|pui\\b|gain|rat[ae]\\b|broasc|testoas|sarpe|fluture|albin|paianj|melc\\b|delfin|balen|rechin|maimut|cat\\b|dog\\b|horse|cow\\b|pig\\b|sheep|rabbit|bear\\b|lion|tiger|elephant|giraffe|camel|dinosaur|fish|bird|owl|duck|chicken|frog|turtle|snake|butterfly|bee\\b|spider|snail|dolphin|whale|shark|monkey|fox\\b|vulp|lup\\b|wolf|cerb|deer|animal|octopus|caracatit|crab|pinguin|penguin|unicorn'],
 ['figure','om\\b|figurin|papus|soldat|erou|zana|vrajitor|cavaler|robot|person|doll|soldier|hero|knight|wizard|angel|inger|figur|statuet|snowman|zapad|sperietoare|scarecrow|astronaut|alien|extraterestr|monstr|monster|cap\\b|head|mascot'],
 ['plant','copac|pom\\b|brad|floare|trandafir|cactus|ciuperc|planta|tree|flower|rose|mushroom|plant|leaf|frunz|palmier|palm|bonsai|lalea|tulip|fruct|mar\\b|para\\b|banan|fruit|apple|pear|dovleac|pumpkin|ananas|pineapple|morcov|carrot'],
 ['device','telefon|laptop|calculator|computer|monitor|televizor|tastatur|keyboard|mouse\\b|camera|aparat|radio|boxa|boxe|speaker|casti|headphone|ceas|clock|watch|microfon|microphone|phone|printer|imprimant|router|consol|gamepad|joystick|proiector|projector|telescop|binoclu|binocular|microscop|baterie|battery|ventilator|fan\\b|telecomand|remote|drone|tv\\b|gramofon|robot'],
 ['tool','ciocan|topor|ferastrau|surubelnit|cleste|lopat|sapa\\b|grebl|matur|perie|hammer|axe\\b|saw\\b|screwdriver|plier|shovel|rake|broom|brush|foarfec|scissor|cheie|wrench|key\\b|burghiu|drill|bormasin|rul[ae]ta|umbrel|cuter|pensul|creion|pencil|pix\\b|pen\\b|stilou|lacat|padlock|lup[ae]\\b|magnifier|trowel|mistrie|undit|fishing|stropit|watering'],
 ['music','chitar|vioar|pian|tob[ae]|trompet|flaut|guitar|violin|piano|drum|trumpet|flute|saxofon|harp|acordeon|accordion|clopot|bell\\b|ukulele|contrabas|cello|microfon|xilofon|xylophone'],
 ['sport','minge|ball\\b|racheta de|paleta|gantera|haltera|dumbbell|barbell|barbel|poart[ae] de|goal|cos de baschet|hoop|tobogan|slide|trambulin|bowling|popic|golf|ski|schi|patin|skate|snowboard|cupa|trofeu|trophy|medali|medal|sah\\b|chess|zar\\b|dice|bicicleta|bat\\b|crosa|tinta|target|arc\\b|bow\\b'],
 ['weapon','sabi|spad|sword|scut|shield|tun\\b|cannon|lance|sulit|spear|catapult|coif|casca|helmet|armur|armor|pusc|gun\\b|pistol'],
 ['wear','palari|caciul|hat\\b|cap\\b|coroan|crown|ghet|pantof|cizm|shoe|boot|ochelar|glasses|inel|bratar|bracelet|geant|rucsac|backpack|bag\\b|valiz|suitcase|curea|belt|masc[ae]\\b|mask|papuc|sandal|cravat|umbrel|portofel|wallet']
].map(([k,r])=>[k,new RegExp('(?<![a-z])(?:'+r+')')]);
const catsOf=t=>new Set(CATS.filter(([,r])=>r.test(t)).map(([k])=>k));
const STOP=new Set('cu de din pe la si sau pentru fara care mic mica mare mari un o niste the a an of for with and or to in on from without small big large old new vechi veche nou noua lemn wood wooden metal plastic rosu red alb white negru black mm cm model simplu simpla simple frumos copii kids inaltime inaltimea inalt inalta latime latimea lat lata lungime lungimea lung lunga adancime diametru diametrul grosime height high tall width wide length long depth deep diameter size overall gabarit'.split(' '));
const wordsOf=t=>normalObject(t).replace(/[^a-z ]+/g,' ').split(' ').filter(w=>w.length>2&&!STOP.has(w));
/** The plain names inside a small names regex: optional groups dropped, alternatives listed. */
export function plainNames(src){
 let i=0;const cap=a=>a.slice(0,24);
 function alt(){let out=[],cur=[''];
  while(i<src.length&&src[i]!==')'){const c=src[i];
   if(c==='|'){out.push(...cur);cur=[''];i++;continue}
   let opts;
   if(c==='('){i++;let look=false;if(src[i]==='?'){look=src[i+1]!==':';i+=src[i+1]==='<'?3:2}opts=alt();i++;if(look)opts=['']}
   else if(c==='['){const e=src.indexOf(']',i);opts=[src[i+1]==='^'?'':src[i+1]];i=e+1}
   else if(c==='\\'){const k=src[i+1];opts=[/[wdbB]/.test(k)?'':k==='s'?' ':k];i+=2}
   else if('^$'.includes(c)){opts=[''];i++}
   else{opts=[c==='.'?'':c];i++}
   if(src[i]==='?'||src[i]==='*'){i++;if(src[i]==='?')i++;if(c==='('||c==='\\'||c==='['||c==='.')opts=[''];else if(src[i-1]==='*')opts=['']}
   else if(src[i]==='+')i++;
   else if(src[i]==='{'){i=src.indexOf('}',i)+1}
   cur=cap(cur.flatMap(a=>opts.map(b=>a+b)))}
  return cap([...out,...cur])}
 return [...new Set(alt().map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean))]}
const CONCEPTS=[['Robot','robot','robot android figure'],['Robot arm','robot arm','brat robotic arm crane macara'],['Figurine','figurina','om figurina papusa person doll figure'],['Animal figurine','figurina animal','animal pisica caine figurina cat dog'],['House','casa','casa house'],['Rocket','racheta','racheta rocket'],['Tree','copac','copac tree'],['Car','masina','masina car'],['Mug','cana','cana mug cup'],['Chair','scaun','scaun chair'],['Table','masa','masa table']];
let catalog=null;
function library(){if(catalog)return catalog;
 catalog=OBJECTS.map(o=>{const names=plainNames(o.names),text=(names.join(' ')+' '+o.title+' '+o.id).toLowerCase(),heads=names.map(n=>n.split(' ')[0]).join(' ')+' '+o.title.toLowerCase().replace(/\(.*/,''),group=HOME.includes(o)?'home':KITCHEN.includes(o)?'kitchen':VEHICLES.includes(o)?'vehicles':'misc';
  // the brief a suggestion writes: the title if the library recognises it, else the first name that finds this entry
  const brief=[o.title.replace(/\s*\(.*?\)/g,''),o.title,...names].find(n=>!/\d/.test(n)&&findObject(n)===o);return {o,title:o.title,brief,words:new Set(wordsOf(text)),cats:catsOf(heads),group}}).filter(e=>e.brief);
 const have=new Set(catalog.map(e=>e.title.toLowerCase()));
 for(const [title,brief,text] of CONCEPTS)if(!have.has(title.toLowerCase())&&!findObject(brief))catalog.push({title,brief,words:new Set(wordsOf(text)),cats:catsOf(text),group:'concept'});
 return catalog}
const stem=w=>w.length>4?w.replace(/[aeiu]$/,''):w;
const near=(a,b)=>a===b?5:stem(a)===stem(b)?4.5:Math.max(alike(a,b),alike(stem(a),stem(b)));
function alike(a,b){const n=Math.min(a.length,b.length);let p=0;while(p<n&&a[p]===b[p])p++;if(p>=4&&p>=Math.max(a.length,b.length)*(p===n?.7:.75))return 3.5;
 if(n<5||Math.abs(a.length-b.length)>1)return 0;
 // one typing mistake: a letter changed, missing, added or two swapped
 let e=0;while(e<n-p&&a[a.length-1-e]===b[b.length-1-e])e++;const x=a.length-p-e,y=b.length-p-e;return x<=1&&y<=1||x===2&&y===2&&a[p]===b[p+1]&&a[p+1]===b[p]?4:0}
/** Library entries ranked by shared words (typing mistakes allowed) and by the kind of object; score 0 = nothing in common. */
export function similarObjects(prompt){
 const t=normalObject(prompt),words=wordsOf(objectHead(t)),cats=catsOf(words.join(' ')),first=words[0];
 return library().map((e,i)=>{let s=0;for(const w of words){let b=0;for(const k of e.words)b=Math.max(b,near(w,k));if(b<4.5&&catsOf(w).size)b*=.3;s+=b*(w===first?1:.6)}   // a word of a known kind (camel: animal) is hardly a misspelt other word
  let shared=0;for(const c of cats)if(e.cats.has(c))shared++;return {...e,score:s+(shared?1.5+shared*.5:0),i}}).sort((a,b)=>b.score-a.score||a.i-b.i)}
/** Up to n buttons for the card: {similar, items:[{title,brief}]}; similar=false when nothing in the library is close and a mixed selection is shown. */
export function suggestions(prompt,n=6){
 const all=similarObjects(prompt),good=all.filter(e=>e.score>0),pick=[];
 if(good.length)pick.push(...good.slice(0,n));
 else for(let k=0;pick.length<n&&k<all.length;k++)for(const g of ['home','kitchen','vehicles','misc','concept']){const e=all.filter(x=>x.group===g)[k];if(e&&pick.length<n)pick.push(e)}
 return {similar:good.length>0,items:pick.map(({title,brief})=>({title,brief}))}}
/** What the user asked for, as typed: “vreau o cămilă mare de 200 mm cu șa” → “cămilă mare”. */
export function unknownName(prompt){
 const skip=new Set('te rog as vrea vreau vreu doresc imi mi trebuie fa fami fa-mi faci fac face sa sa-mi sa-l genereaza genereaza-mi creeaza creaza construieste deseneaza modeleaza proiecteaza poti please i want need make create build design generate draw give me can you un o niste a an the model modelul pentru mine custom'.split(' '));
 const flat=w=>w.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9-]/g,'');
 const ws=String(prompt).trim().split(/\s+/);let i=0;while(i<ws.length-1&&(skip.has(flat(ws[i]))||/^\d+(?:[.,x×*]\d+)*(?:mm|cm|m)?$/i.test(ws[i])||i&&/\d/.test(ws[i-1]+ws[Math.max(0,i-2)])&&/^(?:mm|cm|m|metri|metru|tall|high|wide|long|big|large|de|x|by)$/.test(flat(ws[i]))))i++;
 const out=[];for(;i<ws.length&&out.length<5;i++){const f=flat(ws[i]);if(!f)break;if(out.length&&(/^\d/.test(f)||/^(?:cu|with|avand|having|din|from|made|care|that|which|lat|lata|inalt|inalta|lung|lunga|latime|inaltime|lungime|diametru|width|height|length|wide|tall|long|of)$/.test(f)))break;out.push(ws[i]);if(/[,.;:!?]$/.test(ws[i]))break}
 while(out.length>1&&/^(?:de|la|in|pe|si|and|of|for|pentru|a|the)$/.test(flat(out.at(-1))))out.pop();
 return out.join(' ').replace(/^[„”“"'«(]+|[„”“"'»).,;:!?]+$/g,'').slice(0,50)||'this object'}

// ---------- request text
const tidy=v=>typeof v==='number'?Math.round(v*10)/10:Array.isArray(v)?v.map(tidy):v;
const compact=p=>JSON.stringify(Object.fromEntries(Object.entries(p).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>[k,tidy(v)])));
function exampleOf(e){
 const o=e.o,n={};for(const [k,c] of Object.entries(o.counts||{}))n[k]=c.def;
 const parts=o.build({W:o.size[0],D:o.size[1],H:o.size[2],...n,given:[],has:()=>false}).map(p=>{const q={...p},l=(p.rep?Array.isArray(p.rep[0])?p.rep:[p.rep]:[]).filter(v=>v[0]>1);delete q.rep;if(l.length)q.rep=l.length===1?l[0]:l;return q});compileParts(parts);
 return 'Request: '+o.title.toLowerCase()+' '+o.size.join(' x ')+' mm (width x depth x height)\n{"title":'+JSON.stringify(o.title)+',"parts":['+parts.map(compact).join(',')+'],"notes":""}'}
const TEACH=['mushroom','flower','tulip'];   // shown when nothing is similar: turned, tilted and ring-copied parts, which plain boxes do not teach
/** The parts language and one unrelated worked example, without library objects: for requests whose sizes must be the AI's own choice (RC47). */
export const plainGuide=()=>GUIDE+'\nEXAMPLE. Request: '+WORKED.ask+'\n{"title":"'+WORKED.plan.title+'","parts":['+WORKED.plan.parts.map(compact).join(',')+'],"notes":"'+WORKED.plan.notes+'"}';
/** System text for a language model. budget = most tokens it may take (the local models have a 4096-token window for request and answer). */
export function planGuide(prompt,{budget=2400,examples=2}={}){
 let text=GUIDE+'\nEXAMPLE. Request: '+WORKED.ask+'\n{"title":"'+WORKED.plan.title+'","parts":['+WORKED.plan.parts.map(compact).join(',')+'],"notes":"'+WORKED.plan.notes+'"}',n=0;
 const ranked=similarObjects(prompt).filter(e=>e.o),near=ranked.filter(e=>e.score>0),tried=near.length?near.slice(0,12):TEACH.map(id=>ranked.find(e=>e.o.id===id)).filter(Boolean);
 for(const e of tried){if(n>=examples)break;let ex;try{ex=exampleOf(e)}catch{continue}
  const next=text+'\n'+(n?'':near.length?'SIMILAR OBJECTS FROM THE LIBRARY, for the way of working, not to be copied. ':'OTHER OBJECTS FROM THE LIBRARY, only for the way of working (lathe, rot, ring). ')+ex;if(planTokens(next)>budget)continue;text=next;n++}
 return text}
export const MARK='THE OBJECT TO DESIGN NOW:';
/** Everything to paste into an AI chat. */
export function planRequest(prompt){const p=String(prompt).trim();if(!p)throw Error('Enter a design brief first.');return planGuide(p)+'\n\nAnswer with the JSON object only, in one code block.\n'+MARK+' '+p}
export function correctionRequest(prompt,problem){return 'Your JSON plan for “'+String(prompt).trim().slice(0,300)+'” cannot be used as it is. Problems found:\n- '+[].concat(problem).map(String).join('\n- ').slice(0,1500)+'\nCorrect these and send the COMPLETE JSON object again, same format ({"title","parts","notes"}), JSON only. Remember: "at" is the centre in X and Y but the BOTTOM in Z, sizes in mm, every part touches a neighbour.'}

// ---------- schema for constrained decoding: one variant per kind of shape, so sizes always have the right count
const numbers=n=>({type:'array',items:{type:'number'},minItems:n,maxItems:n});
const extra={rot:numbers(3),mir:{type:'string',enum:['x','y','xy']},rep:numbers(4),ring:{type:'integer'},op:{type:'string',enum:['cut','join']},of:{type:'string'}};
const variant=(shapes,own,need)=>({type:'object',properties:{n:{type:'string'},s:{type:'string',enum:shapes},...own,at:numbers(3),...extra},required:['n','s',...need,'at'],additionalProperties:false});
const axis={type:'string',enum:['x','y','z']},outline={type:'array',minItems:3,maxItems:24,items:numbers(2)};
export const planSchema={type:'object',properties:{title:{type:'string'},parts:{type:'array',minItems:1,maxItems:30,items:{anyOf:[
 variant(['box','frustum'],{d:numbers(3)},['d']),variant(['cyl'],{d:numbers(2),ax:axis},['d']),variant(['cone'],{d:numbers(2)},['d']),variant(['sphere'],{d:numbers(1)},['d']),
 variant(['lathe'],{pts:outline},['pts']),variant(['prism'],{ax:axis,h:{type:'number'},pts:outline},['ax','h','pts'])]}},notes:{type:'string'}},required:['title','parts','notes'],additionalProperties:false};

// ---------- tolerant JSON: comments, single or curly quotes, bare keys, trailing or missing commas, “10mm”, 120/2
const QUOTE={'"':'"',"'":"'",'“':'”„“"','”':'”"','„':'”“"','‘':'’\'','’':'’\'','`':'`','«':'»'};
class Cut extends Error{}
function readLoose(s,i){let depth=0;
 const cut=()=>{throw new Cut('the answer stops before its end (it was cut off)')};
 const ws=()=>{for(;;){while(i<s.length&&/[\s\u200b\ufeff\u00a0]/.test(s[i]))i++;if(s.startsWith('//',i)||s[i]==='#'){while(i<s.length&&s[i]!=='\n')i++}else if(s.startsWith('/*',i)){const e=s.indexOf('*/',i);if(e<0)cut();i=e+2}else if(/^(?:\.{3}|…)/.test(s.slice(i,i+3)))i+=s[i]==='…'?1:3;else return}};
 const str=()=>{const ends=QUOTE[s[i++]];let o='';for(;;){if(i>=s.length)cut();const c=s[i++];if(c==='\\'){const k=s[i++];if(k==='u'&&/^[\da-f]{4}/i.test(s.slice(i,i+4))){o+=String.fromCharCode(parseInt(s.slice(i,i+4),16));i+=4}else o+=k==='n'?'\n':k==='t'?' ':k}
  else if(ends.includes(c)){ // a quote inside the text, e.g. 5" or the "big" one, is not the end
   const after=s.slice(i).match(/^\s*(.?)/)[1];if(!after||',:}]/#'.includes(after)||/^\s*\n/.test(s.slice(i)))return o;o+=c}else o+=c}};
 const single=()=>{ws();if(s[i]==='('){i++;const v=sum();ws();if(s[i]===')')i++;return v}const m=/^[+\-−–]?\s*(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i,i+40));if(!m)throw Error('a number was expected near “'+s.slice(i,i+20).replace(/\s+/g,' ')+'”');i+=m[0].length;const u=/^\s*(?:mm|°|deg(?:rees)?)(?![a-z])/i.exec(s.slice(i,i+12));if(u)i+=u[0].length;return parseFloat(m[0].replace(/[−–]/,'-').replace(/\s/g,''))};
 const product=()=>{let v=single();for(;;){ws();if(s[i]==='*'||s[i]==='/'){const o=s[i++];const w=single();v=o==='*'?v*w:v/w}else return v}};
 const sum=()=>{let v=product();for(;;){ws();if('+-−'.includes(s[i]??'~')){const o=s[i++];const w=product();v=o==='+'?v+w:v-w}else return v}};
 const value=()=>{if(++depth>40)throw Error('too many brackets inside each other');const v=inner();depth--;return v};
 const inner=()=>{ws();if(i>=s.length)cut();const c=s[i];
  if(c==='{'){i++;const o={};for(;;){ws();if(i>=s.length)cut();if(s[i]===','){i++;continue}if(s[i]==='}'){i++;return o}
    let k;if(s[i] in QUOTE)k=str();else{const m=/^[\p{L}_$][\p{L}\w$-]*/u.exec(s.slice(i,i+40));if(!m)throw Error('unexpected text near “'+s.slice(i,i+20).replace(/\s+/g,' ')+'”');k=m[0];i+=k.length}
    ws();if(s[i]===':'||s[i]==='=')i++;else throw Error('“:” missing after “'+k.slice(0,20)+'”');o[k]=value()}}
  if(c==='['){i++;const a=[];for(;;){ws();if(i>=s.length)cut();if(s[i]===','){i++;continue}if(s[i]===']'){i++;return a}a.push(value())}}
  if(c in QUOTE)return str();
  if(/[\d.+\-−–(]/.test(c))return sum();
  const m=/^[\p{L}_][\p{L}\w.]*/u.exec(s.slice(i,i+40));if(!m)throw Error('unexpected text near “'+s.slice(i,i+20).replace(/\s+/g,' ')+'”');i+=m[0].length;const w=m[0].toLowerCase();return w==='true'?true:w==='false'?false:['null','none','undefined','nan'].includes(w)?null:m[0]};
 const v=value();return [v,i]}
const lower=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s_-]/g,''),v]));
const field=(o,...names)=>{for(const n of names)if(o[n]!==undefined&&o[n]!==null&&o[n]!=='')return o[n]};
const LIST=['parts','piese','components','componente','elements','shapes','objects','bodies','items','part'];
function planIn(v,depth=0){ // the object that holds the list of parts, however it is wrapped
 if(!v||typeof v!=='object'||depth>3)return null;
 if(Array.isArray(v))return v.length&&v.every(x=>x&&typeof x==='object'&&!Array.isArray(x))&&v.some(x=>field(lower(x),'s','shape','type','forma'))?{parts:v}:null;
 const o=lower(v);for(const k of LIST)if(Array.isArray(o[k])&&(!o[k].length||typeof o[k][0]==='object'))return {...o,parts:o[k]};
 if(Array.isArray(v.s))return {old:v};
 if(field(o,'s','shape')&&(o.d||o.pts||o.at))return {single:v};
 for(const x of Object.values(v)){const f=planIn(x,depth+1);if(f&&!f.single)return f}
 return null}
const SHAPE={box:'box',cube:'box',cub:'box',cuboid:'box',block:'box',bloc:'box',cutie:'box',paralelipiped:'box',parallelepiped:'box',rectangle:'box',plate:'box',placa:'box',roundedbox:'box',
 cyl:'cyl',cylinder:'cyl',cilindru:'cyl',rod:'cyl',disc:'cyl',disk:'cyl',tija:'cyl',cone:'cone',con:'cone',frustum:'frustum',truncatedcone:'frustum',conefrustum:'frustum',trunchi:'frustum',trunchidecon:'frustum',contrunchiat:'frustum',taperedcylinder:'frustum',
 sphere:'sphere',sfera:'sphere',ball:'sphere',bila:'sphere',lathe:'lathe',revolve:'lathe',revolution:'lathe',revolved:'lathe',strung:'lathe',rotatie:'lathe',revolutie:'lathe',prism:'prism',prisma:'prism',extrude:'prism',extrusion:'prism',extrudare:'prism',polygon:'prism',poligon:'prism',wedge:'prism',
 tube:'tube',pipe:'tube',teava:'tube',tub:'tube',hollowcylinder:'tube',torus:'torus',tor:'torus',ring:'torus',hemisphere:'dome',halfsphere:'dome',semisphere:'dome',emisfera:'dome',semisfera:'dome',dome:'dome',cupola:'dome'};
const sizeText={box:'[sizeX,sizeY,sizeZ]',cyl:'[diameter,length]',cone:'[diameter,height]',frustum:'[bottomDiameter,topDiameter,height]',sphere:'[diameter]',tube:'[outerDiameter,innerDiameter,length]',torus:'[ringDiameter,tubeDiameter]',dome:'[diameter]'};
const toNum=v=>{if(typeof v==='number')return v;if(typeof v==='string'&&v.trim()&&/\d/.test(v)){try{const [n]=readLoose(v.trim().replace(/(\d),(\d)/g,'$1.$2'),0);if(typeof n==='number')return n}catch{}}return NaN};
const pick=(o,...k)=>toNum(field(o,...k));
function vector(v,keys){if(v===undefined||v===null)return undefined;
 if(Array.isArray(v))return v.map(toNum);if(typeof v==='object'){const o=lower(v);return keys.map(k=>{const n=pick(o,...k);return Number.isNaN(n)&&field(o,...k)===undefined?0:n})}
 if(typeof v==='string'&&/[,;x ]/.test(v.trim()))return v.replace(/[\[\]()]/g,'').split(/\s*[,;x]\s*|\s+/).filter(Boolean).map(toNum);return [toNum(v)]}
/** One part of an AI plan in the exact form compileParts reads; throws a sentence that says what to change. */
function readPart(raw,i,scale,names){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('is not an object like {"n","s","d","at"}');
 const p=lower(raw),key=String(field(p,'s','shape','type','forma','primitive','tip','geometry')??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s_-]/g,'');
 if(!key)throw Error('has no shape: add "s" with one of '+PART_SHAPES.join(', '));
 let s=Object.hasOwn(SHAPE,key)?SHAPE[key]:null;if(!s)throw Error('has the unknown shape “'+key.slice(0,24)+'”: use one of '+PART_SHAPES.join(', '));
 const q={n:raw.n!==undefined?String(raw.n):names[i],s},K=v=>v*scale;
 let at=vector(field(p,'at','pos','position','pozitie','origin','location','xyz','center','centre','centru','translate'),[['x'],['y'],['z']])??[pick(p,'x')||0,pick(p,'y')||0,pick(p,'z')||0];
 if(at.length===2)at.push(0);if(at.length!==3||at.some(Number.isNaN))throw Error('"at" must be three numbers [x,y,z]');q.at=at.map(K);
 const rot=field(p,'rot','rotation','rotate','rotatie','angle');if(rot!==undefined){let r=vector(rot,[['x','rx'],['y','ry'],['z','rz']]);if(r.length===1)r=[0,0,r[0]];if(r.length!==3||r.some(Number.isNaN))throw Error('"rot" must be three angles [rx,ry,rz]');if(r.some(v=>v))q.rot=r.map(v=>v%360)}
 const ax=field(p,'ax','axis','axa','dir','direction','plane');if(ax!==undefined){const a=String(ax).toLowerCase().replace(/[^xyz]/g,'');q.ax=a==='xy'?'z':a==='xz'?'y':a==='yz'?'x':a[0];if(!q.ax)throw Error('"ax" must be "x", "y" or "z"')}
 // sizes: a list, an object, or separate named fields
 let d=field(p,'d','dims','dim','dimensions','dimensiuni','size','sizes','marime');const o={...p,...(d&&typeof d==='object'&&!Array.isArray(d)?lower(d):{})};
 const dia=(...k)=>{const n=pick(o,...k);return n};
 if(d!==undefined&&(Array.isArray(d)||typeof d!=='object'))d=vector(d);
 else if(sizeText[s]){const D=dia('dia','diameter','diametru','diam')||2*dia('r','radius','raza'),L=pick(o,'len','length','lungime','h','height','inaltime','l');
  d=s==='box'?[pick(o,'x','w','width','latime','sizex','length'),pick(o,'y','depth','adancime','sizey','width'),pick(o,'z','h','height','inaltime','sizez')]:s==='sphere'||s==='dome'?[D]:s==='cyl'||s==='cone'?[D,L]:s==='tube'?[dia('od','outer','outerdiameter')||D,dia('id','inner','innerdiameter'),L]:s==='torus'?[D||dia('ringdiameter'),dia('tube','tubediameter')]:[dia('d1','bottom','bottomdiameter')||2*dia('r1'),dia('d2','top','topdiameter')||2*(dia('r2')||0),L]}
 if(d){d=d.map(v=>K(Math.abs(v)));
  if(s==='box'&&d.length===1)d=[d[0],d[0],d[0]];
  if((s==='sphere'||s==='dome')&&d.length===3&&d[0]===d[1])d=d.slice(0,1);
  if((s==='cyl'||s==='cone')&&d.length===3){if(d[0]===d[1])d=[d[0],d[2]];else if(s==='cone')s=q.s='frustum'}
  if(s==='frustum'){if(d.length===2)d=[d[0],0,d[1]];if(d.length===3&&d[1]<.1){s=q.s='cone';d=[d[0],d[2]]}else if(d.length===3&&d[0]<.1)throw Error('frustum needs a bottom diameter above 0; for a point down turn a cone with "rot":[180,0,0]');else if(d[0]===d[1]){s=q.s='cyl';d=[d[0],d[2]]}}
  if(s==='tube'&&d.length===2)throw Error('tube needs [outerDiameter,innerDiameter,length]')}
 const need=sizeText[s];
 if(need){const n=need.split(',').length;if(d?.length===n&&d.some(v=>!Number.isFinite(v)))throw Error('"d" has a value that is not a number: '+s+' needs '+need);if(!d||d.length!==n)throw Error(s+' needs "d":'+need+(d?', it has '+d.length+' value'+(d.length===1?'':'s'):''));const small=d.find(v=>v<.1);if(small!==undefined)throw Error('sizes must be at least 0.1 mm');if(d.some(v=>v>3000))throw Error('sizes must be at most 3000 mm')}
 if(s==='lathe'||s==='prism'){let pts=field(p,'pts','points','profile','puncte','profil','outline','polygon','vertices')??(Array.isArray(d)?d:undefined);
  if(typeof pts==='string')pts=vector(pts);if(!Array.isArray(pts))throw Error(s+' needs "pts":[['+(s==='lathe'?'radius,z':'u,v')+'],...]');
  if(pts.every(v=>typeof v==='number'))pts=pts.flatMap((v,k)=>k%2?[]:[[v,pts[k+1]]]);
  pts=pts.map(v=>vector(v,s==='lathe'?[['r','radius','x','u'],['z','h','y','v']]:[['u','x',...(q.ax==='x'?['y']:[])],['v',...(q.ax==='x'||q.ax==='y'?['z','y']:['y','z'])]])).map(v=>v.slice(0,2).map(K));
  if(pts.some(v=>v.length!==2||v.some(n=>!Number.isFinite(n))))throw Error('every point of "pts" must be two numbers');
  if(s==='lathe'&&pts.every(v=>v[0]<=0))pts=pts.map(v=>[-v[0],v[1]]);
  if(s==='lathe'&&pts.some(v=>v[0]<-.01))throw Error('lathe radii cannot be negative: draw only the right half of the section');
  pts=pts.map(v=>s==='lathe'?[Math.max(0,v[0]),v[1]]:v).filter((v,k,a)=>!k||Math.hypot(v[0]-a[k-1][0],v[1]-a[k-1][1])>.02);
  while(pts.length>3&&Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<=.02)pts.pop();
  if(pts.length<3)throw Error(s+' needs at least 3 different points');if(pts.length>60)throw Error(s+' can have at most 60 points');q.pts=pts;
  if(s==='prism'){let h=field(p,'h','height','thickness','grosime','depth','len','length','t');if(h===undefined&&Array.isArray(d)&&d.length===1)h=d[0]/scale;q.h=K(Math.abs(toNum(h)));if(!(q.h>=.1&&q.h<=3000))throw Error('prism needs "h", its thickness in mm');q.ax??='z'}}
 else q.d=d;
 // shapes models like to use that the parts language writes as a turned outline
 if(['tube','torus','dome'].includes(s)){const turn=(cy,h)=>{ // stand it on its bottom at `at`, axis along ax; lathe turns about its origin
   if(q.ax==='x'||q.ax==='y'){q.rot=q.ax==='x'?[0,90,0]:[90,0,0];q.at[2]+=cy}else if(q.rot)q.at[2]+=h/2;else return 0;return h/2};
  let c;if(s==='tube'){if(d[1]>=d[0])throw Error('the inner diameter of the tube must be smaller than the outer one');c=turn(d[0]/2,d[2]);q.pts=[[d[1]/2,-c],[d[0]/2,-c],[d[0]/2,d[2]-c],[d[1]/2,d[2]-c]]}
  else if(s==='torus'){const R=d[0]/2,r=Math.min(d[1]/2,R*.98);c=turn(R+r,2*r);q.pts=Array.from({length:14},(_,k)=>{const a=k*Math.PI/7;return [Math.max(0,R+r*Math.cos(a)),r+r*Math.sin(a)-c]})}
  else{const r=d[0]/2;c=turn(r,r);q.pts=[[0,-c],...Array.from({length:9},(_,k)=>[r*Math.cos(k*Math.PI/16),r*Math.sin(k*Math.PI/16)-c])]}
  q.s='lathe';delete q.d;delete q.ax}
 // copies
 let mir=field(p,'mir','mirror','oglinda','symmetry');if(mir!==undefined&&mir!==false){mir=mir===true?'x':String(mir).toLowerCase();mir=(mir.includes('x')?'x':'')+(mir.includes('y')?'y':'');
  const plain=!q.rot&&q.s!=='prism';if(plain&&Math.abs(q.at[0])<.01)mir=mir.replace('x','');if(plain&&Math.abs(q.at[1])<.01)mir=mir.replace('y','');if(mir)q.mir=mir}
 let rep=field(p,'rep','repeat','pattern','copies','array');if(rep!==undefined&&rep!==false&&!(Array.isArray(rep)&&!rep.length)){let list;if(typeof rep!=='object'){if(!(toNum(rep)<=1))throw Error('"rep" must be [count,dx,dy,dz], for example [3,40,0,0]; for copies round the axis use "ring"');rep=[]}
  if(Array.isArray(rep))list=rep.some(v=>Array.isArray(v))&&typeof rep[0]!=='number'?rep:[rep.flat()];else if(typeof rep==='object'){const r=lower(rep);const st=vector(field(r,'step','offset','delta','spacing'),[['x','dx'],['y','dy'],['z','dz']]);list=[[pick(r,'count','n','number'),...(st?.length===3?st:[pick(r,'dx','x')||0,pick(r,'dy','y')||0,pick(r,'dz','z')||0])]]}else list=[];if(Array.isArray(rep)&&!rep.length)list=[];
  const out=[];for(const r0 of list){const r=vector(r0);if(r.length!==4||r.some(Number.isNaN))throw Error('"rep" must be [count,dx,dy,dz]');const n=Math.round(r[0]),st=r.slice(1).map(K);if(n<2)continue;if(Math.hypot(...st)<.1)throw Error('"rep" needs a distance between the copies');
    if(n<=12)out.push([n,...st]);else{const a=[12,11,10,9,8,7,6,5,4,3,2].find(k=>n%k===0&&n/k<=12);if(!a)throw Error('"rep" can make at most 12 copies in a row');out.push([a,...st],[n/a,...st.map(v=>v*a)])}}
  if(out.length)q.rep=out.length===1?out[0]:out}
 let turns=[q];const ring=field(p,'ring','circular','radial','inel');if(ring!==undefined&&ring!==false){const n=Math.round(toNum(typeof ring==='object'?field(lower(ring),'count','n'):ring));if(Number.isNaN(n)||n>36)throw Error('"ring" must be a number of copies, 2–12');
  if(n>=2){const k=[1,2,3].find(k=>n%k===0&&n/k<=12);if(!k)throw Error('"ring" can make at most 12 copies');q.ring=n/k;
   if(q.ring<2){delete q.ring}
   for(let j=1;j<k;j++){const a=j*2*Math.PI/n,[x,y,z]=q.at,r=q.rot||[0,0,0];turns.push({...q,n:q.n+' '+(j+1),at:[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z],rot:[r[0],r[1],r[2]+j*360/n]})}}}
 let op=field(p,'op','operation','operatie','mode','boolean');if(op!==undefined){op=String(op).toLowerCase();const m=/cut|subtract|differ|remove|hole|minus|taie|scade|gaura/.test(op)?'cut':/join|union|fuse|merge|uneste|lipeste/.test(op)?'join':null;if(m)for(const t of turns)t.op=m}else if(p.cut===true||p.hole===true)for(const t of turns)t.op='cut';
 const of=field(p,'of','target','din','parent','base');if(of!==undefined&&q.op)for(const t of turns)t.of=String(of);
 return turns}
const nameKey=s=>String(s).replace(/[<>\n\r]/g,' ').trim().slice(0,50).toLowerCase();
const strip=raw=>raw.replace(/<think>[\s\S]*?<\/think>/gi,' ').replace(/^[\s\S]*<\/think>/i,' ');
/** Reads an AI answer. Returns {spec, parts, title, notes, format}; the error text names the part and the fix, so it can be sent back as it is. */
export function decodePlan(raw){
 if(typeof raw!=='string'||!raw.trim())throw Error('Paste the AI answer first.');if(raw.length>200000)throw Error('The answer is too long to be a plan.');
 let text=strip(raw);
 // the request itself (it holds example plans) may have been copied together with the answer
 if(text.includes(MARK)){text=text.slice(text.lastIndexOf(MARK)+MARK.length);if(!/[{[]/.test(text))throw Error('This is the request, not the answer. Send it in the AI chat, then copy the reply and paste it here.')}
 let plan=null,old=null,first=null,cutOff=false,singles=[],cuts=0;
 for(let i=text.search(/[{[]/);i>=0&&i<text.length;){let v,end;
  try{[v,end]=readLoose(text,i)}catch(e){first??=e.message;if(e instanceof Cut){cutOff=true;if(++cuts>30||/"?(?:parts|piese|steps|s)["”]?\s*:/i.test(text.slice(i,i+400)))break}else if(/too many brackets/.test(e.message)&&++cuts>30)break;const n=text.slice(i+1).search(/[{[]/);if(n<0)break;i+=1+n;continue}
  const f=planIn(v);if(f?.parts?.length){if(!plan||f.parts.length>=plan.parts.length||field(f,'title','titlu','name','nume'))plan=f}else if(f?.old)old=f.old;else if(f?.single)singles.push(f.single);else if(f?.parts)first??='the list of parts is empty';
  const n=text.slice(end).search(/[{[]/);if(n<0)break;i=end+n}
 if(!plan&&singles.length>1&&!cutOff)plan={parts:singles};
 if(!plan&&old){const flat=old.s.some(x=>Array.isArray(x?.v)),clean=JSON.stringify({s:old.s,n:typeof old.n==='string'?old.n:String(old.notes??'')});return {...(flat?decodeFlatPlan(clean):decodeTextPlan(clean)),title:'',format:flat?'flat':'steps'}}
 if(!plan){if(!/[{[]/.test(text))throw Error('No plan found: the answer has no JSON object {"title","parts","notes"}. Copy the whole reply of the AI, including the code block.');throw Error('The plan could not be read: '+(first||'there is no "parts" list in the JSON')+'. '+(cutOff?'Copy the whole answer, or ask for a shorter plan with fewer parts.':'Ask for the complete JSON object again.'))}
 const unit=String(field(plan,'unit','units','unitati')??'mm').toLowerCase(),scale=/^cm|centi/.test(unit)?10:/^m$|^met/.test(unit)?1000:/^in/.test(unit)?25.4:1;
 if(plan.parts.length>40)throw Error('The plan has '+plan.parts.length+' parts, the limit is 40. Merge small ones or use "rep", "mir" and "ring".');
 const names=plan.parts.map((x,i)=>{const p=x&&typeof x==='object'?lower(x):{};return String(field(p,'n','name','nume','label','part','id','title')??'Part '+(i+1)).slice(0,50)}),errors=[],parts=[],bodies=new Map();let body='';
 plan.parts.forEach((x,i)=>{const who='Part '+(i+1)+' “'+names[i]+'” ';let list;
  try{list=[readPart(x,i,scale,names)].flat()}catch(e){errors.push(who+e.message);bodies.set(nameKey(names[i]),names[i]);return}
  for(const p of list){p.n=names[i]+(p===list[0]?'':' '+(list.indexOf(p)+1));
   if(p.op){if(!body){if(p.op==='cut'){errors.push(who+'cuts, but there is no solid part before it');continue}delete p.op;delete p.of}
    else if(p.of!==undefined){const t=bodies.get(nameKey(p.of));if(!t){errors.push(who+'refers to “'+p.of.slice(0,40)+'” in "of", but no earlier part has that name');continue}p.of=t}}
   if(!p.op){let n=p.n,k=2;while([...bodies.values()].includes(n))n=p.n+' '+k++;p.n=n;body=n;bodies.set(nameKey(names[i]),n);bodies.set(nameKey(n),n)}
   else if(p.op==='join')bodies.set(nameKey(p.n),p.of??body);
   try{compileParts([{...p,op:undefined,of:undefined}])}catch(e){errors.push(who+String(e.message).replace(/^Part 1 “[^”]*”:? ?/,'').replace(/^s\d+: /,''));continue}
   parts.push(p)}});
 if(errors.length)throw Error(errors.slice(0,6).join('. ')+(errors.length>6?'. And '+(errors.length-6)+' more':'')+'.');
 const low=partsBounds(parts).min[2];if(Math.abs(low)>.01&&Math.abs(low)<1e8)for(const p of parts)p.at[2]-=low;   // stand it on z=0
 let spec;try{spec=compileParts(parts)}catch(e){throw Error(/complex|budget|steps/i.test(e.message)?'The plan is too complex ('+e.message.replace(/^TOO_COMPLEX: /,'')+'). Use fewer parts or fewer copies.':e.message)}
 const say=v=>typeof v==='string'?v:Array.isArray(v)?v.filter(x=>typeof x==='string').join(' '):'';
 return {spec,parts,title:say(field(plan,'title','titlu','name','nume','object')).replace(/[<>\n\r]/g,' ').trim().slice(0,60),notes:say(field(plan,'notes','note','n','assumptions','observatii','description')).slice(0,1000),format:'parts'}}

// ---------- checks used for one repair round
/** Overall sizes asked for in the brief, in mm: a “300x200x100” group and sizes named width/height/length/diameter of the object itself (not of its details). */
export function requestedSizes(prompt){
 const t=normalObject(prompt).replace(/ø/g,' diametru '),N='(\\d+(?:\\.\\d+)?)',group=t.match(new RegExp('(?<![\\d.x])'+N+'x'+N+'(?:x'+N+')?(?![\\dx])'));
 const LABEL='latime\\w*|lat[ai]?|width|wide|adanc\\w*|depth|deep|inaltime\\w*|inalt[ai]?|height|high|tall|lungime\\w*|lung[ai]?|length|long|diamet\\w*|diam',out=[];
 // “cu / with” starts a detail unless a size word follows it at once
 for(const [i,part] of t.split(/(?:^|\s|,|;)(?:cu|with|avand|having|and|si)\s+|[,;]\s*/).entries()){
  if(i&&!new RegExp('^(?:o |a |an )?(?:'+LABEL+'|'+N+'\\s*(?:mm)?\\s*(?:'+LABEL+'))').test(part))continue;
  for(const m of part.matchAll(new RegExp('(?<![a-z])(?:'+LABEL+')\\s*(?:de|=|:|of)?\\s*'+N+'(?!x)|(?<![\\dx.])'+N+'\\s*(?:mm)?\\s*(?:de |in )?(?:'+LABEL+')(?![a-z])','g')))out.push(+(m[1]??m[2]));
  if(!i&&!out.length&&!group){const m=part.match(new RegExp('(?<![\\dx.])'+N+' mm\\b'));if(m)out.push(+m[1])}}
 // two numbers after “with” (“a bore with a 4 x 2 mm keyway”) are the size of that detail, not of the object
 const own=group&&(group[3]||!/(?:^|\s)(?:cu|with|avand|having)\s/.test(t.slice(0,group.index)));if(own)out.unshift(...group.slice(1).filter(Boolean).map(Number));
 const want=out.filter(v=>v>=1&&v<=3000).slice(0,3);
 // `group`: the sizes stand together, so they belong to one thing. `detailed`: the request also gives the sizes of single parts, so a size may be one of theirs.
 const numbers=(t.match(/\d+(?:\.\d+)?/g)||[]).map(Number);want.largest=Math.max(0,...numbers);want.group=!!own;want.detailed=numbers.length-want.length>=4;return want}
const boxes=p=>partBoxes(p);
/** Problems a repair round can fix, as sentences (it does not prove a part right): a size of the request more than 10 % off, parts that float, cuts that miss. Empty = nothing found. */
export function checkPlan(prompt,parts){
 const out=[],all=partsBounds(parts),want=requestedSizes(prompt),r=v=>Math.round(v*10)/10;
 const missing=size=>{const left=[...size];return want.filter(w=>{const k=left.map((v,i)=>[Math.abs(v-w)/w,i]).filter(v=>v[0]<=.1).sort((a,b)=>a[0]-b[0])[0];if(!k)return true;left.splice(k[1],1);return false})};
 // “base 60 x 60 x 6 with fins”, “a box and its lid”: three sizes may be those of one part; in a detailed request a size may also be
 // measured to an axis or belong to a hole, so there only a plan in which no size fits, or one of a quite different scale, is reported
 const big=Math.max(...all.size);
 const missed=missing(all.size),single=parts.filter(p=>p.op!=='cut').flatMap(boxes).map(b=>b[1].map((v,k)=>v-b[0][k])),fits=want.group&&single.some(z=>!missing(z).length)||want.detailed&&want.some(w=>[all.size,...single].some(z=>z.some(v=>Math.abs(v-w)/w<=.1)))&&big>=.6*Math.max(...want);
 if(want.detailed&&big>4*want.largest)out.push('The parts together measure '+all.size.map(r).join(' x ')+' mm, but the largest number in the request is '+r(want.largest)+'. Check the scale: all sizes are in mm');
 else if(missed.length&&!fits)out.push('The request asks for '+want.map(r).join(' x ')+' mm, but the parts together measure '+all.size.map(r).join(' x ')+' mm (X x Y x Z). Change the sizes so that '+missed.map(r).join(' and ')+' mm is one of the overall sizes');
 const solid=[];parts.forEach(p=>{if(p.op!=='cut')for(const b of boxes(p))solid.push({n:p.n,b,root:-1})});
 const apart=/(?<![a-z])(?:gap|clearance|halves|separate|spatiu|joc|jumatati|separat[aei]?)(?![a-z])/.test(normalObject(prompt)),gap=Math.max(apart?3:.5,Math.max(...all.size)*.004),touch=(a,b,g)=>a[0].every((v,k)=>v<=b[1][k]+g&&b[0][k]<=a[1][k]+g);
 if(solid.length<=400){const groups=[];solid.forEach((s,i)=>{if(s.root>=0)return;const g=[i];s.root=groups.length;for(let j=0;j<g.length;j++)solid.forEach((t,k)=>{if(t.root<0&&touch(solid[g[j]].b,t.b,gap)){t.root=groups.length;g.push(k)}});groups.push(g)});
  // a separate piece that stands on the ground (a pair of shoes) is fine, one in the air is not
  const floating=new Set();if(groups.length>1)for(const g of groups)if(Math.min(...g.map(k=>solid[k].b[0][2]))>all.min[2]+gap)for(const k of g)floating.add(solid[k].n);
  if(floating.size)out.push('Floating in the air, touching no part that reaches the ground: '+[...floating].slice(0,6).map(n=>'“'+n+'”').join(', ')+'. Move '+(floating.size===1?'it':'them')+' (“at” z is the bottom of the part) or add the part that carries '+(floating.size===1?'it':'them'))}
 let body='';const host=parts.map(p=>{if(!p.op)body=p.n;return p.op?p.of??body:p.n});body='';for(const p of parts){if(p.op==='cut'){const t=p.of??body,target=parts.filter((q,i)=>q.op!=='cut'&&host[i]===t).flatMap(boxes);if(target.length&&!boxes(p).some(b=>target.some(q=>touch(b,q,-.01))))out.push('The cut “'+p.n+'” does not reach “'+t+'”, so it removes nothing')}else if(!p.op)body=p.n}
 if(/(?<![a-z])(?:gauri?|gaura|holes?|bore|alezaj|decupaj)(?![a-z])/.test(normalObject(prompt))&&!parts.some(p=>p.op==='cut'||p.s==='lathe'))out.push('The request asks for a hole, but no part has "op":"cut"');
 return out}
