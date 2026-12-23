import {compileParts,partsBounds} from './parts-100.mjs';
import {validateProgram} from './program-090.mjs';
import {OBJECTS as HOME} from './objects-home-100.mjs';
import {OBJECTS as KITCHEN} from './objects-kitchen-100.mjs';
import {OBJECTS as VEHICLES} from './objects-vehicles-100.mjs';
import {OBJECTS as MISC} from './objects-misc-100.mjs';
import {OBJECTS as MORE} from './objects-more-100.mjs';
// RC43: library of everyday objects written in the parts language (parts-100.mjs). Rule-based, not neural: the first
// words of the brief choose the object, sizes and counts are read from the text, everything else is a stated default.
// Entry: {id, title, names (regex source of Romanian without diacritics | English names), not? (regex: leave to other parsers),
//  size:[W,D,H] defaults, two? 'WD'|'WH'|'DH' meaning of “AxB”, one? 'W'|'D'|'H'|'dia' meaning of a single bare number,
//  keep? true = missing sizes stay default (furniture) instead of scaling with the given ones, min?/max? size limits per axis,
//  counts? {key:{re, def, min, max, label?}}, fit?(sizes) -> corrected sizes for the note, build({W,D,H,…counts, has(regexSource)}) -> parts }
// A name followed by a word that makes it another thing (“masă de călcat”, “horse shoe”) is not taken: see otherThing().
export const OBJECTS=[...HOME,...KITCHEN,...VEHICLES,...MISC,...MORE];
const N='(\\d+(?:\\.\\d+)?)';
const WORDNUM={un:1,o:1,una:1,one:1,doua:2,doi:2,two:2,trei:3,three:3,patru:4,four:4,cinci:5,five:5,sase:6,six:6,sapte:7,seven:7,opt:8,eight:8,noua:9,nine:9,zece:10,ten:10,unsprezece:11,eleven:11,doisprezece:12,douasprezece:12,twelve:12,douazeci:20,twenty:20};
const NUMBERS=Object.keys(WORDNUM).join('|');
const mm=(v,u)=>+(v*(u[0]==='c'?10:/^mm|^mi/.test(u)?1:/^m/.test(u)?1000:25.4)).toFixed(2);
const UNIT='(?:mm|milimetri|cm|centimetri|metri|metru|meters?|m|inch(?:es)?|inci|toli)(?![a-z])';
export function normalObject(input){
 // “L=120 l=80 h=75”: the letters are told apart before everything becomes lower case
 const letters=/(?<![A-Za-z])[Ww]\s*[=:]/.test(input);
 let t=String(input).replace(/(?<![\p{L}\d])([LlHhWwDdAa])\s*[=:]\s*(?=\d)/gu,(m,k)=>({L:'lungime ',l:'latime ',h:'inaltime ',w:'latime ',a:'adancime ',d:letters?'adancime ':'diametru '})[k==='L'?k:k.toLowerCase()])
  .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[„”"“'’!?]/g,' ').replace(/(\d),(\d)/g,'$1.$2').replace(/[×*]/g,'x');
 // lengths in words: “doi metri”, “un metru și jumătate”, “jumătate de metru”, “1m80”
 t=t.replace(new RegExp('(?<![a-z])('+NUMBERS+')(?=\\s+(?:de\\s+)?(?:metr[iu]|centimetri|milimetri|meters?)(?![a-z]))','g'),m=>WORDNUM[m]).replace(/(\d)\s+de\s+(?=(?:centimetri|milimetri|metri|cm|mm)(?![a-z]))/g,'$1 ')
  .replace(/(\d+)\s*(?:metri|metru|m)\s+(?:si\s+)?(?:jumatate|jumate|un sfert)(?![a-z])/g,(m,v)=>(+v+(/sfert/.test(m)?.25:.5))+' m').replace(/(?<![a-z])(?:o\s+)?jumatate\s+de\s+metru(?![a-z])/g,'0.5 m').replace(/(?<![\d.])(\d)\s*m\s?(\d\d)(?!\s*[\dxa-z.])/g,(m,a,b)=>a+'.'+b+' m')
  .replace(/(?<![\d.])(\d)\s*(?:m|metri|metru)\s+si\s+(\d\d?)\s*(?:cm|centimetri)(?!\s*(?:lat|inalt|adanc|lung|wid|deep|high|tall))(?![a-z])/g,(m,a,b)=>(+a+b/100)+' m');
 // sizes joined by x, /, “pe”, “cu”, “by”: one group, with the unit of the last number for those that have none
 t=t.replace(/(?<![\d./])(\d{2,4})\s*\/\s*(\d{2,4})(?:\s*\/\s*(\d{1,4}))?(?![\d/])/g,(m,a,b,c)=>a+'x'+b+(c?'x'+c:'')).replace(new RegExp('(\\d\\d)(\\s*'+UNIT+')?\\s+(?:pe|by)\\s+(?=\\d\\d)','g'),(m,a,u)=>a+(u||'')+'x').replace(/(?<=(?<![\d.x])\d{2,4}) cu (?=\d{2,4}(?:\s*(?:cm|mm))?\s*$)/g,'x');
 t=t.replace(new RegExp('\\d+(?:\\.\\d+)?\\s*(?:'+UNIT+')?(?:\\s*x\\s*\\d+(?:\\.\\d+)?\\s*(?:'+UNIT+')?)+','g'),m=>{const q=[...m.matchAll(new RegExp('(\\d+(?:\\.\\d+)?)\\s*('+UNIT+')?','g'))],us=q.map(k=>k[2]);if(!us.some(Boolean))return q.map(k=>k[1]).join('x')+' ';
  const o=us.map((u,i)=>u||us.slice(i).find(Boolean)||us.slice(0,i).reverse().find(Boolean));return q.map((k,i)=>mm(+k[1],o[i])).join('x')+' mm '});
 // “120, 80 h 75 cm”: named sizes that share the one unit written at the end
 if((t.match(new RegExp('\\d\\s*'+UNIT,'g'))||[]).length===1&&/(?:cm|centimetri)[\s.]*$/.test(t))t=t.replace(/((?:latime|lungime|inaltime|adancime|diametru|lat|lung|inalt)[a-z]*\s+(?:de\s+)?)(\d+(?:\.\d+)?)(?=[\s,;]+(?:si\s+|pe\s+|cu\s+)?(?:latime|lungime|inaltime|adancime|diametru|lat|lung|inalt))/g,(m,a,b)=>a+b+' cm');
 t=t.replace(new RegExp(N+'\\s*('+UNIT+')','g'),(m,v,u)=>mm(+v,u)+' mm');
 return t.replace(/[.,;:]+(?=\s|$)/g,m=>m.includes(',')?',':' ').replace(/\s+/g,' ').replace(/^[ ,]+|[ ,]+$/g,'');
}
// openers of a request, in any order: “bună, aș vrea să îmi desenezi și mie, te rog, o …”
const LEAD=new RegExp('^(?:(?:'+('te va rog frumos buna ziua seara dimineata salut salutare hello hi hey as am ai ar avea nevoie vrea vreau vreu vrem dori doresc dorim imi iti mi mie si-mi trebuie trebui ar-trebui placea place fa fa-mi fami faceti face fac faci facem facut sa sa-mi sa-l genereaza genereaza-mi generezi genera creeaza creaza creeaza-mi creaza-mi creezi crea construieste construieste-mi construiesti construi deseneaza deseneaza-mi desenezi desena modeleaza modeleaza-mi modelezi modela proiecteaza proiectezi poti puteti putea se please could would i id we want need like make create build design generate draw model me us can you give show un o a an the niste unei unui modelul modelat piesa obiect obiectul 3d de pentru mine un-model some acum mic mica micut micuta mare simplu simpla frumos frumoasa modern moderna small big large simple nice little'.split(' ').join('|'))+')[ ,]+)+');
export const objectHead=t=>(t+' ').replace(LEAD,'').trim();
const compiled=OBJECTS.map(o=>({o,head:new RegExp('^(?:'+o.names+')(?![a-z])'),any:new RegExp('(?<![a-z])(?:'+o.names+')(?![a-z])'),not:o.not&&new RegExp(o.not)}));
const words=s=>new Set(s.split(/\s+/));
// what may follow “de / din / pentru / for” without changing the object: materials, people, places, occasions, sizes
const SAFE=words(`lemn lemnul stejar brad pin nuc fag bambus metal fier otel inox aluminiu fonta plastic sticla piatra marmura granit ceramica portelan lut argila beton caramida hartie carton piele panza textil textila cauciuc aur argint cupru bronz alama pal mdf osb rachita nuiele
 wood oak pine metal steel iron plastic glass stone marble ceramic concrete paper leather fabric gold silver rubber wicker
 copii copil copilul copiii bebe bebelus bebelusi mine tine noi mama tata mami tati bunica bunicul fiul fiica fata baiat baiatul baieti fete sotie sotia sot sotul prieten prietena familie familia oameni adulti nepot nepoata frate frati sora
 kids child children baby me us my mom dad son daughter family adults boys girls friend home
 casa birou bucatarie living sufragerie dormitor baie hol camera balcon terasa gradina parc curte exterior interior scoala gradinita munte mare plaja vara iarna craciun paste apartament atelier garaj perete tavan podea colt oras tara
 garden kitchen office outdoor indoor bedroom bathroom school christmas summer winter wall floor corner desk table room
 masa scaun cadou jucarie joaca decor decoratiune decorat imprimat imprimare printat printare printing decoration display toy play gift 3d uz lucru zi noapte
 inaltime latime lungime adancime diametru grosime inalt lat lung inch mm culoare aproximativ circa vreo minim maxim cel cea forma tip tipul stil marime dimensiune dimensiuni gabarit
 height width length depth diameter size about around style shape
 persoana persoane locuri people persons un o a an the doi doua trei patru cinci sase sapte opt noua zece`);
const DESCRIBE=words(`mare mari mic mica mici micut micuta inalt inalta inalte scund scunda jos joasa lung lunga lungi scurt scurta lat lata late ingust ingusta gros groasa subtire subtiri rotund rotunda rotunde patrat patrata patrate oval ovala dreptunghiular dreptunghiulara hexagonal hexagonala triunghiular simplu simpla simple dublu dubla triplu tripla
 frumos frumoasa modern moderna moderne clasic clasica rustic rustica vechi veche nou noua vintage elegant eleganta minimalist minimalista solid solida pliabil pliabila pliant pliante extensibil extensibila modular modulara portabil portabila decorativ decorativa electric electrica plin plina gol goala inchis inchisa deschis deschisa dormind asezat sezand urias uriasa urias normal normala standard realist realista
 rosu rosie alb alba negru neagra verde albastru albastra galben galbena gri maro roz mov portocaliu auriu argintiu colorat colorata red blue green white black yellow grey gray brown pink purple orange golden
 big small large little tall short long wide narrow thick thin round square oval rectangular simple plain modern classic old new antique cute nice beautiful open closed empty full realistic standing sitting sleeping lying flying folding hanging wooden metallic plastic double single high low mini maxi xl medieval sport viu metalic metalica
 cu fara si sau din in pe la with without and or in on at having avand care that which made facut facuta using ca like exact fix inspre x`);
const PREP=/^(?:de|din|pentru|pt|for|of|la|pe|from|to)$/;
// household and technical words that make a different thing after “de / pentru / for”, and nouns that do so directly
const FOREIGN=new RegExp('^(?:'+`tenis|fileu|biliard|ping|pong|snooker|darts|sudura|sudare|operatie|operatii|chirurg\\w*|masaj|calcat|cusut|brodat|toaleta|wc|flori|flowers?|supap\\w*|valv\\w*|clapet\\w*|robinet\\w*|pomp[aei]\\w*|ventil\\w*|rezervor\\w*|vizitare|rulment\\w*|motor\\w*|filtr\\w*|cnc|strung\\w*|frez\\w*|presa|cablu\\w*|teava|tevi|conduct\\w*|date|calcul|gheata|scris-tipar|inbus|imbus|allen|torx|hex|contact|bujii|bujie|roti|roata|rotile|biela|auto|vaccum|vacuum|aluat|carne|rasnit|cafea-rasnita|adunat|biciclet\\w*|motociclet\\w*|tramvai\\w*|animale|iluminat|semnalizare|control|comanda|acces|vibrant\\w*|vibrat\\w*|vibrator\\w*|rotativ\\w*|indexare|divizor|magnetic\\w*|sinus|pneumatic\\w*|hidraulic\\w*|balansoar|marin|electric[ae]? de|valves?|engine|pump|tennis|pool|surgery|operating|ironing|welding|sewing|massage`+')$');
const SECOND=new RegExp('^(?:'+`shoes?|booths?|sticks?|pins?|stands?|holders?|racks?|boxe?s?|cases?|covers?|keys?|locks?|doors?|houses?|trees?|dogs?|boards?|brush(?:es)?|cutters?|openers?|grinders?|machines?|makers?|mills?|cones?|clips?|pegs?|hooks?|hangers?|stoppers?|mats?|bags?|straps?|belts?|chains?|wheels?|tires?|tyres?|seats?|legs?|handles?|knobs?|hinges?|brackets?|posts?|poles?|rails?|bars?|nets?|traps?|feeders?|bowls?|collars?|leash|saddles?|whip|toys?|soap|cream|bread|peel|split|juice|pie|cake|soup|food|farm|race|fly|crossing|paddle|pump|light|lamps?|shades?|switch(?:es)?|plugs?|chargers?|cables?|batter(?:y|ies)|screens?|mounts?|adapters?|tops?|caps?|lids?|heads?|tails?|wings?|horns?|bones?|costume|masks?|hats?|jack|wash|engine|part|parts|tennis|tournament|tray|frame|spring|sheets?|spread|bug|side|pan|room|clock|alarm|tower|gun|coil|cube|slot|guide|puller|bit|press|saw|plane|knife|vise|clamp|roller|valve|gear|bearing|shaft|bolt|screw|nut|washer|joint|gasket|seal`+')$');
/** Reads the words after a name. Returns the text that makes it another object (“de calcat”, “shoe”), or '' when the name stands for itself. */
function otherThing(rest,o){
 const w=rest.replace(/^[ ]+/,'').split(/[ ]+/).filter(Boolean);
 for(let i=0;i<w.length;i++){const k=w[i].replace(/[,.;:()]+$/,''),end=w[i]!==k;if(!k||/^\d/.test(k))return '';
  if(/^(?:cu|fara|with|without|si|and|sau|or|care|that|which|avand|having|x)$/.test(k)||WORDNUM[k])return '';
  if(PREP.test(k)){let j=i+1;while(j<w.length&&/^(?:un|o|a|an|the|my|meu|mea|cei|cel|cea|al|ale|unui|unei|toata|de)$/.test(w[j]))j++;const x=(w[j]||'').replace(/[,.;:()]+$/,'');if(!x||/^\d/.test(x)||SAFE.has(x)||DESCRIBE.has(x)||WORDNUM[x]){i=j;if(end)return '';continue}
   if(/^(?:de|pentru|pt|for|of)$/.test(k)&&(FOREIGN.test(x)||isName(x,o)||/^de$/.test(k)&&/^[a-z]{3,}(?:at|it|ut|ns)$/.test(x)))return k+' '+x;return ''}
  if(DESCRIBE.has(k)||SAFE.has(k)){if(end)return '';continue}
  if(FOREIGN.test(k)||SECOND.test(k)||isName(k,o))return k;
  return ''}   // an unknown word: most likely an adjective; the note says that it changed nothing
 return ''}
const nameCache=new Map();
function isName(w,own){if(!nameCache.has(w))nameCache.set(w,w.length>2?compiled.filter(c=>{const m=w.match(c.head);return m&&m[0].length===w.length}).map(c=>c.o):[]);const l=nameCache.get(w);return l.length>0&&!l.includes(own)}
const COUNT=new RegExp('^(\\d{1,2}|'+NUMBERS+')\\s+(?:de\\s+|x\\s+)?(?=[a-z])');
/** {o, name, rest, amount} of the entry whose name starts the brief (longest name wins) or {other} when the name is part of another thing. */
export function matchObject(input,anywhere=false){
 const t=normalObject(input);let h=objectHead(t),best=null,amount=1;const n=h.match(COUNT);
 if(n&&!/^(?:un|o|una|one)$/.test(n[1])){amount=WORDNUM[n[1]]??+n[1];h=objectHead(h.slice(n[0].length))}
 const src=anywhere?t:h;
 for(const c of compiled){if(c.not?.test(t))continue;const m=src.match(anywhere?c.any:c.head);if(!m||!m[0])continue;
  // inside the brief a name counts only after an article (“ceva ca un scaun”), not as the end of another name (“hot dog”)
  if(anywhere&&!/(?:^|\s)(?:un|o|a|an|the|niste|some)\s+$/.test(src.slice(0,m.index)))continue;
  if(m[0].length>(best?.name.length??0))best={o:c.o,name:m[0],rest:src.slice(m.index+m[0].length),amount:anywhere?1:amount}}
 // “wooden table”, “a small plastic box”: material and look before an English name
 if(!best&&!anywhere){const lead=h.match(/^([a-z]+)\s+(?=[a-z])/)?.[1];if(lead&&(SAFE.has(lead)||DESCRIBE.has(lead))&&!/^(?:steel|brass|aluminium|aluminum|iron|copper|bronze|with|for|the|and)$/.test(lead)){const m=matchObject(h.slice(lead.length+1));if(m)return m.o?{...m,amount:amount*m.amount}:m}}
 if(!best)return null;const other=otherThing(best.rest,best.o);return other?{other,name:best.name,near:best.o}:best;
}
/** The entry whose name starts the brief, or null; anywhere=true also accepts the name inside the brief. */
export function findObject(input,anywhere=false){return matchObject(input,anywhere)?.o??null}
const AX={W:'latimea?|lat|width|wide|larg\\w*',D:'adancimea?|adanc|depth|deep',H:'inaltimea?|inalt\\w*|height|high|tall',L:'lungimea?|lugimea?|lung\\w*|length|long',dia:'diametrul?|diam|diameter|fi|ø'};
const ALL=Object.values(AX).join('|');
function sizeWord(t,words){
 const first=t.match(new RegExp('(?<![a-z])(?:'+ALL+')(?![a-z])')),numberFirst=first&&new RegExp(N+'\\s*(?:mm)?\\s*(?:de|in|la)?\\s*$').test(t.slice(0,first.index));
 const get=re=>{const m=t.match(new RegExp(re));return m?+m[1]:null};
 const after=()=>get('(?<![a-z])(?:'+words+')\\s*(?:de|=|:|of)?\\s*'+N+'(?!x)'),before=()=>get('(?<![\\dx.])'+N+'\\s*(?:mm)?\\s*(?:de|in|la)?\\s*(?:'+words+')(?![a-z])');
 return numberFirst?before()??after():after()??before();
}
/** Width, depth, height of an entry from the brief; `given` lists the axes the user really specified. */
export function readSize(o,input){
 let t=normalObject(input).replace(/ø/g,' diametru ');
 const S={W:null,D:null,H:null};
 for(const c of Object.values(o.counts||{}))t=t.replace(new RegExp('(?:\\d+|'+Object.keys(WORDNUM).join('|')+')\\s*(?:'+c.re+')','g'),' ');
 const m3=t.match(new RegExp('(?<![\\d.x])'+N+'x'+N+'x'+N+'(?![\\dx])')),m2=!m3&&t.match(new RegExp('(?<![\\d.x])'+N+'x'+N+'(?![\\dx])'));
 const round=o.size[0]===o.size[1];
 if(m3)[S.W,S.D,S.H]=m3.slice(1).map(Number);
 else if(m2){const k=o.two||'WD';S[k[0]]=+m2[1];S[k[1]]=+m2[2];if(round&&k!=='WD')S.W=S.D=S.W??S.D}
 const w=sizeWord(t,AX.W),d=sizeWord(t,AX.D),h=sizeWord(t,AX.H),l=sizeWord(t,AX.L),dia=sizeWord(t,AX.dia);
 if(dia!=null){S.W=dia;if(round)S.D=dia}
 if(h!=null)S.H=h;if(d!=null)S.D=d;
 // “lungime” is the longer horizontal side of the object; then “lățime” is the other one
 if(l!=null){const long=o.long||(o.size[0]>=o.size[1]?'W':'D'),other=long==='W'?'D':'W';if(o.size[2]>o.size[0]&&o.size[2]>o.size[1]&&h==null&&w==null&&d==null)S.H=l;else{S[long]=l;if(w!=null)S[other]=w}}
 else if(w!=null){S.W=w;if(round&&d==null)S.D=w}
 if(S.W==null&&S.D==null&&S.H==null){const m=t.match(new RegExp('(?<![\\d.x])'+N+'\\s*mm\\b'))||t.match(new RegExp('\\bde\\s+'+N+'(?![\\dx%])\\b'))||o.keep&&t.match(new RegExp('^[^\\d]+ '+N+'$'));if(m){const k=o.one||(o.size[2]>=Math.max(o.size[0],o.size[1])?'H':!o.keep&&o.size[1]>o.size[0]?'D':'W');   // one number is the longest side of a free shape (nose to tail), the width of furniture
   if(k==='dia')S.W=S.D=+m[1];else{S[k]=+m[1];if(round&&k!=='H')S.W=S.D=+m[1]}}}
 const given=Object.keys(S).filter(k=>S[k]!=null),i={W:0,D:1,H:2};
 const f=given.length?given.reduce((a,k)=>a*S[k]/o.size[i[k]],1)**(1/given.length):1;
 for(const k in S)if(S[k]==null)S[k]=o.keep?o.size[i[k]]:Math.round(o.size[i[k]]*f*100)/100;
 return {...S,given};
}
export function readCounts(o,input){
 const t=normalObject(input),out={};
 for(const [k,c] of Object.entries(o.counts||{}))out[k]=countOf(t,c).v;
 return out;
}
function countOf(t,c){const m=t.match(new RegExp('(?<![\\dx.a-z])(\\d+|'+NUMBERS+')\\s*(?:de\\s+|singur[ae]?\\s+|single\\s+)?(?:'+c.re+')(?![a-z])')),none=!m&&t.match(new RegExp('(?:fara|without|no)\\s+(?:'+c.re+')')),asked=m?(WORDNUM[m[1]]??+m[1]):none?0:null;
 return {asked,v:Math.min(Math.max(asked??c.def,c.min??0),c.max??12),text:(m||none||t.match(new RegExp('(?<![a-z])(?:'+c.re+')(?![a-z])')))?.[0]||''}}
const fmt=v=>String(Math.round(v*100)/100);
// Romanian words for things a model may have, against the English names of its parts
const PARTWORD=[['spatar\\w*','back'],['abajur\\w*','shade'],['acoperis\\w*','roof'],['toart\\w*|maner\\w*','handle|grip|knob|pull'],['capac\\w*','lid|cap|cover'],['picio[ar]\\w*','leg|foot|feet|post|stem'],['roti|roat\\w*','wheel'],['us[aei]\\w*','door'],['sertar\\w*','drawer|front'],['geam\\w*|ferestr\\w*|fereastr\\w*','window|glass|pane'],['stea\\w*|stel\\w*','star'],['rafturi|raft|polit\\w*','shel'],['buto[an]\\w*|tast\\w*','button|key'],['ochi|ochisori','eye|burner'],['urech\\w*','ear'],['coad\\w*','tail|handle|shaft'],['arip\\w*','wing'],['elic\\w*|palet\\w*|pale','blade|prop|rotor|vane'],['cos|horn','chimney|funnel|basket'],['brat\\w*','arm'],['cioc|nas','beak|nose|bill'],['pan[az]\\w*|vel[ae]\\w*','sail'],['trept\\w*','step|tread'],['turn\\w*','tower|turret'],['balustrad\\w*','rail|balust'],['lumanar\\w*','candle'],['ancor\\w*','anchor'],['carling\\w*|carlig\\w*','hook'],['pern\\w*','cushion|pillow'],['saltea\\w*','mattress'],['oglin\\w*','mirror'],['dop\\w*','cork|cap|stopper'],['lam[ae]\\w*','blade'],['ecran\\w*','screen'],['anten\\w*','antenna'],['plas\\w*','net'],['frunz\\w*','lea'],['petal\\w*','petal'],['fund\\w*|baz\\w*','base|bottom|foot'],['inim\\w*','heart'],['diamant\\w*|piatr\\w*','diamond|stone|gem'],['blat\\w*','top'],['corn\\w*|coarn\\w*','horn'],['ghivec\\w*','pot'],['bec\\w*','bulb'],['cutie|inauntru|interior\\w*','box|inside']].map(([a,b])=>[new RegExp('^(?:'+a+')$'),new RegExp('(?:^|[^a-z])(?:'+b+')','i')]);
/** “fără mânere”, “without lid”: the parts with that name are left out if the rest still is a model; otherwise the note says that they stayed. */
function withoutParts(t,used,parts,notes){
 for(const m of t.matchAll(/(?<![a-z])(?:fara|without|no)\s+(?:nici un\s+|nicio\s+|niciun\s+|any\s+|a\s+|the\s+)?([a-z]+)/g)){const w=m[1];if(used.some(u=>u.includes(w)))continue;
  const re=PARTWORD.find(([a])=>a.test(w))?.[1]??(w.length>3?new RegExp('(?:^|[^a-z])'+w.replace(/s$/,''),'i'):null);used.push(m[0]);if(!re)continue;const gone=new Set(parts.filter(p=>!p.op&&re.test(p.n)).map(p=>p.n));if(!gone.size)continue;
  const list=[];let body='';for(const p of parts){if(!p.op)body=p.n;if(!gone.has(p.op?p.of??body:p.n))list.push(p)}
  const keep=list.filter(p=>!p.op).length;if(keep>=2&&keep>=parts.filter(p=>!p.op).length*.5&&/handle|knob|pull|chimney|window|door|cushion|pillow|star|antenna|net|mirror|collar|ear|tail|lid|wheel/i.test([...gone].join(' '))){parts=list;notes.push('Left out: '+[...gone].slice(0,4).join(', ').toLowerCase()+'.')}
  else notes.push('“'+m[0]+'” is not possible in this model: the part stayed.')}
 return parts}
/** Words of the brief that nothing in the build used, so that the note can say it. */
function unusedWords(t,name,used,parts){
 let r=' '+objectHead(t).replace(name,' ')+' ';for(const u of used)if(u)r=r.split(u).join(' ');
 const names=parts.map(p=>p.n).join(' | '),SIZE=new RegExp('^(?:'+ALL+'|milimetri|dimensiuni?\\w*|marim\\w*|grosim\\w*)$'),out=[];
 for(const w of r.replace(/[^a-z ]+/g,' ').split(' ')){if(w.length<3||DESCRIBE.has(w)&&!/^(?:dormind|sleeping|sitting|sezand|asezat|flying|lying|pliant\w*|pliabil\w*|folding|extensibil\w*|triunghiular|hexagonal\w*|medieval|plin\w*|full)$/.test(w)||SAFE.has(w)||WORDNUM[w]||SIZE.test(w)||LEAD.test(w+' ')||/^(?:mai|foarte|very|its|are|fie|aiba|cate|toate|fiecare|unul|una|lui|meu|mea|este|has|have|each|per|but|dar|also|frumos|plus|set|bucat\w*|clasa|gen|ceva|asa|doar|only|usor|dintre|intre|from|sus|jos|top|bottom|stanga|dreapta|left|right|fata|spate|front)$/.test(w))continue;
  const en=PARTWORD.find(([a])=>a.test(w));if(en?en[1].test(names):new RegExp('(?:^|[^a-z])'+w.slice(0,Math.max(4,w.length-2)),'i').test(names))continue;if(!out.includes(w))out.push(w)}
 return out.slice(0,5)}
export function buildObject(o,input,match=null){
 const t=normalObject(input),s=readSize(o,input),n=readCounts(o,input),used=[],label=k=>o.counts[k].label||k;
 const has=re=>{const m=t.match(new RegExp('(?<![a-z])(?:'+re+')(?![a-z])'));if(m)used.push(m[0].trim());return !!m};
 // the sizes the entry really builds (a bed “90x200” is in centimetres); the same correction build() applies
 const S={...s,...(o.fit?.({...s,...n,has})||{})},lim=[S.W,S.D,S.H],lo=o.keep?.5:o.min??2,hi=o.max??3000;
 if(lim.some(v=>!(v>=lo&&v<=hi)))return {question:o.title+(s.given.length<3?' with this size would be '+lim.map(v=>fmt(v)).join(' × ')+' mm (width × depth × height; sides not given are scaled or usual ones)':' '+lim.map(v=>fmt(v)).join(' × ')+' mm')+'. Every side must be between '+fmt(lo)+' and '+fmt(hi)+' mm.',blocked:true};
 const notes=[];let spec,parts;try{parts=withoutParts(t,used,o.build({...s,...n,has}),notes);spec=compileParts(parts)}
 catch(e){return {question:o.title+' cannot be built '+lim.map(v=>fmt(v)).join(' × ')+' mm: a part becomes too thin or folds over itself at these proportions. Try sizes closer to '+o.size.map(v=>fmt(v)).join(' × ')+' mm.',blocked:true}}
 const cutOff=new Set();let body='';for(const p of parts){if(p.op)cutOff.add(p.of??body);else body=p.n}
 // what the parts really measure: a side is certain when it shows without the bodies that are cut later
 const most=partsBounds(parts).size,sure=parts.filter(p=>!p.op&&!cutOff.has(p.n)),least=sure.length?partsBounds(sure).size:[0,0,0],real=['W','D','H'].map((k,i)=>least[i]>S[k]*1.02+.1?least[i]:most[i]<S[k]*.98-.1?most[i]:S[k]),[,plain,about]=o.title.match(/^([^(]*[^ (])(?: *\((.*)\))?/);
 if(['W','D','H'].some((k,i)=>Math.abs(real[i]-S[k])>S[k]*.02+.1))notes.push((real.some((v,i)=>v>S['WDH'[i]]*1.02+.1)?'Over everything that stands out (handles, feet, spouts) it measures ':'The parts measure ')+real.map(fmt).join(' × ')+' mm.');
 for(const [k,c] of Object.entries(o.counts||{})){const a=countOf(t,c);used.push(a.text);if(a.asked!==null&&a.asked!==n[k])notes.push('You asked for '+a.asked+' '+label(k)+'; this model has '+(a.asked>n[k]?'at most ':'at least ')+n[k]+'.')}
 // several copies side by side
 let many='';const amount=match?.amount??1;
 if(amount>1){const step=Math.ceil(real[0]*1.15*100)/100,c=Math.min(amount,12);let done=false;
  if(real[0]+step*(c-1)<=9000)try{const id='s'+(spec.steps.length+1);if(spec.steps.length<99){spec=validateProgram({...spec,steps:[...spec.steps,{id,op:'linearPattern',args:[c,step,0,0],refs:[spec.result],points:[],name:c+' × '+o.title}],result:id});done=true}}catch{}
  many=done?' '+c+' copies in a row, '+fmt(step)+' mm apart'+(c<amount?' (at most 12)':'')+'; sizes are of one.':'';if(!done)notes.push('One piece is shown; '+amount+' copies would be too large or too detailed together.')}
 const second=t.match(/(?:\s(?:si|and|plus)|\+)\s+(?:\d+ |un |o |a |an )?([a-z]{3,})/);if(second&&!used.some(u=>u.includes(second[1]))&&isName(second[1],o))notes.push('Only this object was built; ask for “'+second[1]+'” in a separate request.');
 const free=unusedWords(t,match?.name||'',used,parts);if(free.length)notes.push('Did not change the model: '+free.map(w=>'“'+w+'”').join(', ')+'.');
 const said=s.given.length===3?'':s.given.length?' Sizes not given were '+(o.keep&&['W','D','H'].every((k,i)=>s.given.includes(k)||S[k]===o.size[i]||S[k]>o.size[i]*.4)?'taken from a usual '+o.title.toLowerCase():'scaled to match')+'.':' No size given: usual dimensions used.';
 const counts=Object.keys(n).map(k=>(S[k]??n[k])+' '+((S[k]??n[k])===1?label(k).replace(/lves$/,'lf').replace(/s$/,''):label(k))).join(', ');
 return {spec,route:'smart',object:o.id,notes:plain+' built from the object library: '+(about?about+'; ':'')+'simplified model, rules, no AI. Width '+fmt(S.W)+', depth '+fmt(S.D)+', height '+fmt(S.H)+' mm'+(counts?'; '+counts:'')+'.'+many+said+(notes.length?' '+notes.join(' '):'')+' Each part is an editable component.'};
}
/** Brief that starts with the name of a library object, or null. */
export function objectRequest(input,anywhere=false){const m=matchObject(input,anywhere);return m?.o?buildObject(m.o,input,m):null}
// words that look like a misspelt name but are words of their own
const REAL=words('aer apa arma arici aripa asfalt ata avere bac bala bani banda baraj baston bilet birt boala bomba brici buchet buda bufet burta buton cablu cadou cafea calc camin canal capat cardan carma carne cazan ceafa cearta cercel cerc cizma clipa cloc coada coaja coasa cod colac colet colier copca copil corn corp costum creier creta cruce cui curba curea cutit dig dop dud duba dune etaj fard farmec fata fasole felie ferma fila filtru floare foaie foc folie forma foto frana frunte fular fum fund furtun gara garaj geam gheata ghimpe ghinda glob gluga graur grau grinda grup haina hala ham hambar holda insula lac lada lampas lant lapte lavita limba linie lipici litera lopata macaz magnet maneca manta mar mazare mina miere miner mis moneda mosor motor munte murg nas nava nor nuca oras orga os osie palma pamant pantof papion par pasare pasta pat patina patrat perie perete perla piele pieton piper plic ploaie pod podea poza praf praz prosop punga punte rac rai ramura rana raza roi rochie rosie rola ruj rufa sac sacosa salam salata sange sapca sapun scai schema scoica senila serie sertar sirena soare soclu somn sort spate spatar spic spin stalp stanca stiuca strada sul suc sunca surub tabara tablou tablet taler tampon tapet teaca teava tigaie tija timbru tipar toc topor tren tub tufa turta ulei unghie umbra unda urcior val varf varza vasla veste vesta viata vie vierme vin viscol vita voal vopsea vulcan zahar zar zid ziar zmeu zmeura apron arch army badge bait bake band bank barn base bath bead beard bench berry bike bill blade block blood blow bone booth brick bridge brush bubble bullet bunk cable cage calf candy canoe cast cave chain chalk charm cheese chess chip cigar claw clay cliff cloth coal coat cone cook cork corn cover cream crown curl curve dart deck desk dice disc dish dome dress drill dust eagle earth fence field file finger fire flute fold food foot frame fruit fuel fuse gate gift glove glue grape grass grave grid grill hair hawk head heart heel hinge ice ink jacket jewel joint juice kite knee knot lake lamp lane lawn lead lever light log loop map meal meat medal mine moss mouth mud needle net note nut ocean pack page pail pant park path pearl pedal pepper pick pin pint pit plane plant plum pocket pond post purse rack rail rain rake razor reed rice room rose ruler scale scarf screen seat shell shelf shirt shoe shop shore skin skirt slide smoke snow soap soil sole spoon spray staple steel step storm street stripe suit sun surf swing sword tank tea thorn throne thumb tide toast tomb tongue towel toy tray tree valve watch wax web weed well whip wig wind wood wool wrist yarn zip harta harti hartie hartia cadru cadre cadrul presa presele tun turn turnu radiu spool casca cascada stitch lupi lup leu soba perna priza steag rama card cort cor carte caseta caset masca marca mana mama masor maro mere pere cale cala cara ceara ceapa sarma scama scala scana barca banca bara borna cana cama capa capra camera camara cupa cusca pana pala pila pita planta plata plasa piatra poarta pompa ponta rata roata roaba sala sapa sita sticla sticlo stema talpa tabla tava toba torta troaca vaca vana vaza zana zara lama lampa lana luna lupa furca flansa freza fibra spring string bread bean beam bell belt boot book boat bowl ball bold bolt bulb camp cart cane cape coin cord core crab dock door dove drum face farm film fish fist flag flat foam fork frog game gear goat gold hall hammer hand harp heat hill hole hook horn hose keel king knob lace lamb land lens lime line link lion lock mask mast milk mill mint moon nail neck nest nose palm peak pear peel pill pine pipe plan plug pole pool pump ramp ring road rock roof root rope sail salt sand seal seed ship sign silk sink slab snail snake sock soup spade spear spike spine spoke stage stair stamp star steam stem stone stove straw swan tail tape tent tile toad tool tooth torch tower track trunk tube vase vest wall wand wave whale wheel wing wire wolf worm couch coach clamp crane crate clock cloak cloud');
let firstWords=null;
/** One typing mistake in the first word (“scuan”, “canaa”, “mssa”): {input, from, to} with the word put right, or null. Used only when nothing else understood the brief. */
export function correctTypo(input){
 const t=normalObject(input);let h=objectHead(t);const n=h.match(COUNT);if(n)h=h.slice(n[0].length);const w=h.match(/^[a-z]+/)?.[0];if(!w||w.length<3||REAL.has(w)||DESCRIBE.has(w)||SAFE.has(w))return null;
 firstWords??=[...words(OBJECTS.map(o=>o.names).join('|').replace(/\(\?[!=<][^)]*\)/g,' ').replace(/[^a-z?]+/g,' ')+' masa scaun scaune cana sticla biblioteca dulap canapea')].filter(k=>k.length>3&&!k.includes('?')).filter(k=>{const m=matchObject(k);return m?.o&&m.name===k});
 const twist=(a,b)=>{let i=0;while(i<a.length&&a[i]===b[i])i++;let e=0;while(e<Math.min(a.length,b.length)-i&&a[a.length-1-e]===b[b.length-1-e])e++;const x=a.length-i-e,y=b.length-i-e;
  if(x===2&&y===2&&a[i]===b[i+1]&&a[i+1]===b[i])return 1;                       // two letters swapped
  if(x+y===1&&(w.length>3||y===1&&!e))return 1.2;                              // a letter too many or missing
  return x===1&&y===1&&i>0&&a.length>=4?1.5:9};
 const hits=firstWords.map(k=>[twist(w,k),k]).filter(k=>k[0]<9&&k[1][0]===w[0]).sort((a,b)=>a[0]-b[0]||a[1].length-b[1].length);
 if(!hits.length)return null;const to=hits[0][1];return {input:t.replace(new RegExp('(?<![a-z])'+w+'(?![a-z])'),to),from:w,to}}
