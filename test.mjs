import {lineWeightLayer,materialIoU,semanticScan,chooseSemanticCandidate} from './semantic-scanner-100.mjs';
import {semanticFixture} from './semantic-fixture-100.mjs';
import {nestedAnnotatedFixture} from './nested-annotated-fixture-100.mjs';
import {removeNecks} from './drawing-geometry-100.mjs';
import {recordRevision,serializeProject,HISTORY_LIMIT,LIVE_MERGE_MS,PROJECT_MAX_BYTES} from './history-100.mjs';
import {RELEASE,LABEL} from './version-100.mjs';
import {CODES,MARKERS,matSVG,detectMarkers,toGray,viewHomography,estimateFocal,poseFromH,reconstruct as photoReconstruct} from './photo-scan-100.mjs';
import {cylinder as psCylinder,box as psBox,orbit as psOrbit,renderPhoto as psRender} from './photo-scan-fixture-100.mjs';
import {parseOBJ,parseSTL,parsePLY,parseScan,meshStats,scaleFromPoints,transformScan,writeSTL} from './scan-mesh-100.mjs';
import {readFileSync} from 'node:fs';
import {fitEngineeringProfile,tangentize,junctionKinks} from './engineering-fit-100.mjs';
import {simpleLoop,traceDrawing as traceRC4} from './drawing-geometry-100.mjs';
import {preflightCandidates} from './drawing-progressive-100.mjs';
import {repairLineJunctions,repairArcJunctions,contourEvidence} from './drawing-geometry-100.mjs';
import {openingContained} from './drawing-model-100.mjs';
import {vectorTrace} from './drawing-vector-100.mjs';
import {progressiveTrace as trace100} from './drawing-progressive-100.mjs';
import {createDrawing as create100,compileDrawing as compile100,parseDimensions as dimensions100} from './drawing-model-100.mjs';
import {verifyCutVolume} from './drawing-cut-audit-100.mjs';
import {reliabilityFixture} from './drawing-reliability-fixture-100.mjs';
import {processingSize,imageType,qualityStats,stretchContrast} from './drawing-input-0914.mjs';
import {progressiveTrace} from './drawing-progressive-0914.mjs';
import {nestedFixture} from './nested-fixture-0913.mjs';
import {inside} from './drawing-geometry-0913.mjs';
import {annotationFixture} from './annotation-fixture-0912.mjs';
import {chamferEdges} from './curve-fit-0912.mjs';
import {fitSlot,slotPoints,fitProfile} from './profile-primitives-0912.mjs';
import {fitCurvePath,fitFullCircle,sampleCurve} from './curve-fit-0912.mjs';
import {traceDrawing} from './drawing-geometry-0913.mjs';
import {createDrawing,compileDrawing,calibrationWidth,parseDimensions} from './drawing-model-0913.mjs';
import {flatSchema,decodeFlatPlan,decodeFlatCompletion} from './flat-plan-097.mjs';
import {evaluateCandidate,rankCandidates,overallDimensions} from './ensemble-097.mjs';
import {textSchema,decodeTextPlan,decodeTextCompletion,externalBrief} from './text-plan-096.mjs';
import {specialFields,editSpecial} from './dimensions-095.mjs';
import {removeSelected,projectSpec} from './delete-094.mjs';
import {planarRequest,profileTitle,meaningfulQuestion} from './profiles-095.mjs';
import {geometricCar,conceptualRequest} from './concept-092.mjs';
import {decodeCompletion,completionBudget} from './compact-095.mjs';
import {validatePlaced,defaultPose,poses,cleanPose,transformPoint,axisAngle} from './placement-091.mjs';
import {examples,validateProgram,step,checkProgramIntent,parseProgramOutput} from './program-090.mjs';
const reject=fn=>{try{fn();return false}catch{return true}};
import {schema,defaults,validate,gearPoints,parseLocal,ovoidProfile,classifyIntent,validateIntent,repeatIntent} from './spec-095.mjs';
const checks=[];
function check(name,fn){try{if(!fn())throw Error("assertion failed");checks.push([name,true])}catch(e){checks.push([name,false,String(e)])}}
for(const type of Object.keys(schema))check("defaults "+type,()=>validate(defaults(type)).type===type);
check("bad bore",()=>{try{validate({type:"washer",params:{diameter:10,bore:12,height:2}});return false}catch{return true}});
check("unknown parameter",()=>{try{validate({type:"block",params:{length:2,width:2,height:2,evil:1}});return false}catch{return true}});
check("gear points",()=>gearPoints(defaults("gear").params).every(p=>p.every(Number.isFinite)));
check("Romanian prompt",()=>parseLocal("roata dintata 24 dinti modul 2 unghi de presiune 20 grosime 12 alezaj 10").spec.params.bore===10);
check("missing gear params use defaults",()=>parseLocal("gear 24 teeth").spec.params.module===2);
check("edit",()=>parseLocal("grosime la 20",defaults("gear")).spec.params.height===20);
check("flange overlaps",()=>{try{validate({type:"flange",params:{...defaults("flange").params,pcd:87}});return false}catch{return true}});
check("gear diameter",()=>parseLocal("gear 24 teeth outer diameter 52 pressure angle 20 thickness 12 bore 10").spec.params.module===2);
check("negative dimensions",()=>!!parseLocal("grosime -20",defaults("gear")).question);
check("unsupported feature",()=>!!parseLocal("adauga un canal de pana",defaults("gear")).question);
check("unsupported edit",()=>!!parseLocal("make it stronger",defaults("gear")).question);
check("unsupported hole count",()=>!!parseLocal("placa 100x60x10 5 gauri diametru gauri 8 margine 12").question);
check("gear polygon radii",()=>{const p=defaults("gear").params,r=gearPoints(p).map(q=>Math.hypot(...q));return Math.abs(Math.max(...r)-p.module*(p.teeth+2)/2)<1e-8&&Math.abs(Math.min(...r)-p.module*(p.teeth-2.5)/2)<1e-8});
check("Romanian cone defaults",()=>parseLocal("vreu un con",defaults("gear")).spec.type==="cone");
check("cone explicit dimensions",()=>parseLocal("con diametru 80 inaltime 120",defaults("gear")).spec.params.height===120);
check("cone missing dimensions labeled",()=>!!parseLocal("vreau un con").notes);
check("sphere",()=>parseLocal("sfera diametru 30").spec.params.diameter===30);
check("frustum",()=>parseLocal("trunchi de con diametru 60 diametru superior 30 inaltime 40").spec.type==="frustum");
check("custom two operations",()=>validate(defaults("custom")).ops.length===2);
check("bad operation rejected",()=>{try{validate({type:"custom",params:{},ops:[{op:"cut",shape:"box",params:{length:1,width:1,height:1}}]});return false}catch{return true}});
check("unknown shape rejected",()=>{try{validate({type:"custom",params:{},ops:[{op:"base",shape:"javascript",params:{}}]});return false}catch{return true}});
check("out of range translation rejected",()=>{try{const d=defaults("custom");d.ops[0].z=2001;validate(d);return false}catch{return true}});
check("cone with hole routes to AI",()=>!!parseLocal("con diametru 50 inaltime 60 cu gaura 10").question);
check("compound routes to AI",()=>!!parseLocal("bloc 80x40x10 si cilindru diametru 10").question);
check("Romanian egg",()=>parseLocal("vreau un ou",defaults("cone")).spec.type==="egg");
check("egg exact diametrul and inaltimea",()=>{const p=parseLocal("vreau un ou cu diametrul de 45 mm si inaltimea de 62 mm").spec.params;return p.diameter===45&&p.height===62});
check("ellipsoid",()=>parseLocal("elipsoid diametru 50 inaltime 80").spec.type==="ellipsoid");
check("ovoid profile extent",()=>{const p=defaults("egg").params,q=ovoidProfile(p);return q.start[0]===0&&q.segments[0].end[0]===p.diameter/2&&q.segments[1].end[1]===p.height});
check("ovoid profile controls finite",()=>ovoidProfile(defaults("egg").params).segments.every(s=>[...s.end,...s.c1,...s.c2].every(Number.isFinite)));
check("centered hole via operations",()=>parseLocal("bloc 80x40x10 cu gaura 12 in centru").spec.ops[1].params.diameter===12);

check("cube new request after cone",()=>{const p=parseLocal("vreu un cub",defaults("cone")).spec;return p.type==="cube"&&p.params.side===50});
check("cube exact edge",()=>parseLocal("vreau un cub cu latura de 30 mm",defaults("cone")).spec.params.side===30);
check("cube xyz equal",()=>parseLocal("cub 25x25x25").spec.params.side===25);
check("cube unequal rejected",()=>parseLocal("cub 25x20x25").blocked===true);
check("cube edit",()=>parseLocal("latura la 40",defaults("cube")).spec.params.side===40);
check("new unsupported object never edits old",()=>!parseLocal("vreau un avion cu inaltime 20",defaults("cone")).spec);
check("cube AI cone rejection",()=>{try{validateIntent("vreau un cub",{type:"cone",params:{diameter:3,height:4}},defaults("cone"));return false}catch{return true}});
check("cube AI wrong edge rejected",()=>{try{validateIntent("cub cu latura 30",{type:"cube",params:{side:3}});return false}catch{return true}});
check("cube intent accepts correct",()=>validateIntent("cub cu latura 30",{type:"cube",params:{side:30}}).type==="cube");
check("new cube recognized despite typo",()=>classifyIntent("vreu un cub").type==="cube");
check("unknown new request has no edit context",()=>!classifyIntent("vreau un avion").edit);
check("unit ambiguity blocked",()=>parseLocal("cub cu latura 5 cm").blocked);
check("cone explicit rejected as cube",()=>{try{validateIntent("vreau un con",defaults("cube"));return false}catch{return true}});
check("missing cut rejected",()=>{try{validateIntent("cub cu gaura",defaults("cube"));return false}catch{return true}});

check("exact screenshot two cubes",()=>{const r=parseLocal("vreau doua cuburi",defaults("cube"));return r.spec.ops.length===2&&r.spec.ops.every(o=>o.shape==="cube"&&o.params.side===50)&&r.spec.ops[1].op==="body"});
check("Romanian diacritics and explicit edge",()=>{const r=parseLocal("vreau două cuburi cu latura de 30 mm");return r.spec.ops.every(o=>o.params.side===30)&&r.spec.ops[1].x-r.spec.ops[0].x===40});
check("three spheres",()=>parseLocal("trei sfere cu diametrul de 20 mm").spec.ops.length===3);
check("English repeated cones",()=>parseLocal("two cones diameter 25 height 40").spec.ops.length===2);
check("explicit gap",()=>{const p=parseLocal("2 cuburi latura 20 mm distanta 5 mm").spec.ops;return p[1].x-p[0].x===25});
check("plural without quantity requests clarification",()=>parseLocal("vreau cuburi").blocked);
check("unsupported count",()=>parseLocal("20 cuburi").blocked);
check("wrong count rejected",()=>{try{validateIntent("vreau doua cuburi",defaults("cube"));return false}catch{return true}});
check("correct count accepted",()=>validateIntent("vreau doua cuburi",parseLocal("vreau doua cuburi").spec).ops.length===2);
check("independent positions differ",()=>parseLocal("4 cuburi").spec.ops.map(o=>o.x).join(",")==="-90,-30,30,90");
check("unsupported different sizes",()=>!!parseLocal("doua cuburi diferite").question);
check("negative gap rejected",()=>parseLocal("doua cuburi distanta -5").blocked);

for(const [name,e] of Object.entries(examples))check("valid program "+name,()=>validateProgram(e.spec).steps.length>0);
check("arbitrary sketch",()=>validateProgram({type:'program',steps:[step('s1','extrude',[12],[],[[0,0],[20,0],[20,10],[5,18],[0,10]])],result:'s1'}).steps.length===1);
check("invalid self intersection",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','extrude',[10],[],[[0,0],[10,10],[0,10],[10,0]])],result:'s1'})));
check("invalid reference",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','cut',[],['s2','s3'])],result:'s1'})));
check("invalid operation",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','eval')],result:'s1'})));
check("unused operation",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','cube',[10]),step('s2','cube',[20])],result:'s2'})));
check("negative extrusion rejected",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','extrude',[-10],[],[[0,0],[10,0],[10,10]])],result:'s1'})));
check("invalid loft ordering",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','loft',[],[],[[20,30,0,0],[15,0,0,0]])],result:'s1'})));
check("invalid rotation axis",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','cube',[10]),step('s2','rotate',[90,0,0,0,0,0,0],['s1'])],result:'s2'})));
check("linear pattern",()=>validateProgram({type:'program',steps:[step('s1','cube',[10]),step('s2','linearPattern',[3,20,0,0],['s1'])],result:'s2'}).steps.length===2);
check("pattern count bounds",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','cube',[10]),step('s2','linearPattern',[100,20,0,0],['s1'])],result:'s2'})));
check("program JSON output",()=>parseProgramOutput(JSON.stringify({question:'',steps:examples.bracket.spec.steps,result:'s9',notes:'test'})).spec.type==='program');
check("program clarification",()=>parseProgramOutput('{"question":"Specify thickness","steps":[],"result":"","notes":""}').question==='Specify thickness');
check("requested fillet cannot be silently omitted",()=>reject(()=>checkProgramIntent('bracket with fillet',examples.bracket.spec)));
check("known cube cannot be replaced by program",()=>reject(()=>validateIntent('vreau un cub',examples.bracket.spec)));

check("bare gear screenshot route",()=>parseLocal("roata dintata",{type:"program",params:{}}).spec.type==="gear");
check("bare Romanian gear diacritics",()=>parseLocal("vreau o roată dințată").spec.params.teeth===24);
check("partial gear no AI",()=>parseLocal("gear 24 teeth").route==="fast");
check("bare flange no AI",()=>{const r=parseLocal("flansa");return r.route==='smart'&&/^Flange with hub/.test(r.notes)&&r.spec.steps.some(s=>s.op==='circularPattern')});
check("tube generic plan",()=>{const r=parseLocal("tub diametru exterior 50 diametru interior 30 lungime 60");return r.route==="smart"&&r.spec.steps[1].args[0]===30});
check("tube invalid bore rejected",()=>parseLocal("tub diametru exterior 50 diametru interior 60 lungime 60").blocked===true);
check("tube missing dimensions use demo",()=>parseLocal("vreau un tub").spec.steps[0].args.join(",")==="50,60");
check("expanded nested patterns rejected",()=>reject(()=>validateProgram({type:'program',steps:[step('s1','cube',[10]),step('s2','linearPattern',[12,20,0,0],['s1']),step('s3','linearPattern',[12,0,20,0],['s2'])],result:'s3'})));
check("old projects remain valid",()=>!validatePlaced(defaults('cube')).placements);
check("pose persists",()=>validatePlaced({...defaults('cube'),placements:[{...defaultPose(),offset:[20,-5,2],color:'#ff3355'}]}).placements[0].offset[0]===20);
check("invalid color rejected",()=>reject(()=>validatePlaced({...defaults('cube'),placements:[{...defaultPose(),color:'url(x)'}]})));
check("invalid quaternion rejected",()=>reject(()=>cleanPose({...defaultPose(),rotation:[0,0,0,0]})));
check("wrong pose count rejected",()=>reject(()=>validatePlaced({...defaults('cube'),placements:[]})));
check("independent body poses",()=>poses(parseLocal('doua cuburi').spec).length===2);
check("rotation and translation agree",()=>{const p=transformPoint([10,0,0],[0,0,Math.SQRT1_2,Math.SQRT1_2],[4,2,0]);return Math.abs(p[0]-4)<1e-9&&Math.abs(p[1]-12)<1e-9});
check("axis angle",()=>Math.abs(axisAngle([0,0,Math.SQRT1_2,Math.SQRT1_2]).angle-90)<1e-9);
check("exact car screenshot",()=>parseLocal("genereaza o masina din forme geometrice",defaults('cube')).spec.steps.at(-1).op==='compound');
check("car diacritics",()=>parseLocal("Generează o mașină din forme geometrice").route==='smart');
{const P=await import('./spec-095.mjs');
 const built=(p,re)=>{const r=P.parseLocal(p,null);return !!r.spec&&r.spec.type==='program'&&(!re||re.test(r.notes))};
 check("RC30 standard parts: bolts, nuts, washers, bearings, bushings, brackets, profiles, pulleys, enclosures, shafts build as valid CAD programs",()=>[['surub M8 x 40',/M8 × 40 hex bolt/],['surub imbus M6x20',/socket head/],['surub cap inecat M5 x 16',/countersunk/],['piulita M10',/across flats 16/i],['saiba M8',/8\.4 \/ Ø16 × 1\.6/],['rulment 608',/d 8 × D 22 × B 7/],['bucsa cu diametrul exterior 30 mm interior 20 mm lungime 40 mm',/Outer Ø30, bore Ø20, length 40/],['bucsa cu guler exterior 20 interior 12 lungime 25',/Collar Ø28/],['suport in L 80x40x5 mm cu 2 gauri de 6 mm',/2 × Ø6/],['coltar 60x60x4 cu nervura si 4 gauri de 5',/rib/],['profil U 50x30x3 lungime 200',/U channel/],['teava rectangulara 40x20x2 lungime 250',/Rectangular tube/],['roata de curea 60 mm',/V-belt pulley/],['fulie gt2 20 dinti alezaj 5',/20 teeth/],['carcasa 120x80x50 perete 2 rotunjita cu capac si stalpi',/lid.*|screw posts/],['arbore in trepte 20x30, 30x50, 25x40 cu canal de pana',/Keyway 8 × 4/]].every(([p,re])=>built(p,re)));
 check("RC30 feature composition: holes with placement, pockets, slots, bosses, chamfers, fillets, threaded and counterbored holes",()=>[['bloc 80x50x20 cu 4 gauri de 6 la colturi, un buzunar 40x20 adanc 5 si tesituri de 1 mm',/chamfered 1 mm; 4 × Ø6 through holes at the corners.*pocket 40 × 20 × 5 deep/],['placa 120x80x10 cu 4 gauri M6 filetate la colturi si un canal 40x8',/M6 threaded.*through slot 40 × 8/],['disc diametru 100 grosime 10 cu 6 gauri de 8 pe un cerc de 80 si alezaj 20',/6 × Ø8 through holes on a Ø80 circle; 1 × Ø20/],['bloc 50x30x20 mm cu un cilindru de 10 mm deasupra',/boss Ø10/],['cilindru 40 mm inaltime 60 mm cu gaura de 10 mm',/1 × Ø10 through hole/],['bloc 60x40x30 cu gaura de 8 adanca 15 in centru si rotunjiri de 3',/rounded R3; 1 × Ø8 blind 15 deep/],['placa 100x60x10 cu 4 gauri de 6 lamate la colturi',/counterbored/]].every(([p,re])=>built(p,re)));
 check("RC30 holes: an unclear placement is asked, a named one is built",()=>/Where should the 5 holes go/.test(P.parseLocal('bloc 100x60x10 cu 5 gauri de 6',null).question)&&built('placa 100x60x10 cu 5 gauri de 6 in linie',/5 × Ø6/)&&built('placa 100x100x10 cu 6 gauri de 6 pe un cerc de 60',/on a Ø60 circle/));
 check("RC31 helix: springs and real threads are valid programs with the new spring / thread operations",()=>{const ops=p=>P.parseLocal(p,null).spec.steps.map(s=>s.op);return ops('arc elicoidal').includes('spring')&&built('arc de compresie diametru 20 sarma 2 pas 5 lungime 40',/Outer Ø20, wire Ø2, pitch 5, free length 42 mm, 8 coils. Open ends[^A]*Each/)&&ops('surub M8 x 40 cu filet').includes('thread')&&ops('piulita M10 cu filet').includes('thread')&&!ops('surub M8 x 40 fara filet').includes('thread')&&/60 coils/.test(P.parseLocal('arc de compresie diametru 20 sarma 1 pas 1 lungime 200',null).question||'')});
 check("RC31 helix: the validator rejects impossible springs and threads",()=>{const bad=(op,args)=>{try{validateProgram({type:'program',params:{},steps:[{id:'s1',op,args,refs:[],points:[]}],result:'s1'});return false}catch{return true}};return bad('spring',[10,12,14,40])&&bad('spring',[20,2,1,40])&&bad('spring',[20,2,2,400])&&bad('thread',[8,4,20])&&!bad('spring',[18,2,5,40])&&!bad('thread',[8,1.25,30])});
 check("RC33 threads are modelled by default on bolts, nuts, rods and threaded holes; “fără filet” opts out",()=>{const ops=p=>P.parseLocal(p,null).spec.steps.filter(s=>s.op==='thread').length;return ops('surub M8 x 40')===1&&ops('surub imbus M6x20')===1&&ops('piulita M10')===1&&ops('piulita M10 fara filet')===0&&ops('tija filetata M8 x 50')===1&&ops('tija filetata M8 x 100')===2&&ops('placa 120x80x10 cu 4 gauri M6 filetate la colturi')===1&&ops('bloc 60x40x30 cu gaura M8 adanca 15 in centru')===1&&ops('placa 80x50x10 cu 2 gauri M6 fara filet')===0&&built('surub M12 x 120',/30 mm long \(standard length, plain shank above\)/)&&built('placa 100x100x8 cu 6 gauri M5 pe un cerc de 70',/Thread not modelled on these holes \(more than 4/)&&built('tija filetata M8 x 100',/both ends/)});
 check("RC33 step names: programs may label steps, labels survive validation and bad labels are rejected",()=>{const s=P.parseLocal('surub M8 x 40',null).spec.steps;const ok=s.some(x=>x.name==='Head')&&s.at(-1).name==='Finished bolt';let bad=false;try{validateProgram({type:'program',params:{},steps:[{id:'s1',op:'box',args:[10,10,10],refs:[],points:[],name:'<b>x'}],result:'s1'})}catch{bad=true}const plain=validateProgram({type:'program',params:{},steps:[{id:'s1',op:'box',args:[10,10,10],refs:[],points:[]}],result:'s1'});return ok&&bad&&!('name' in plain.steps[0])});
 check("RC34 scale: a whole-message command scales the model on screen; programs get one scale step, parametric parts get scaled lengths",()=>{const bolt=P.parseLocal('surub M8 x 40 fara filet',null).spec,f=(q,c=bolt,b)=>P.parseLocal(q,c,b),last=q=>f(q).spec.steps.at(-1);const gear=P.validate(P.defaults('gear')),g2=f('scale 2',gear).spec.params;const twice=f('scale 2').spec,back=f('scale 0.5',twice),more=f('scalează 150%',twice).spec.steps.at(-1);return last('scale 2').op==='scale'&&last('scale 2').args[0]===2&&last('scalează 150%').args[0]===1.5&&last('scale 150').args[0]===1.5&&last('de 2 ori mai mare').args[0]===2&&last('fă-l de 2 ori mai mic').args[0]===.5&&last('micșorează cu 20%').args[0]===.8&&last('dublează').args[0]===2&&twice.steps.length===bolt.steps.length+1&&twice.steps.at(-1).refs[0]===bolt.result&&back.spec.steps.length===bolt.steps.length&&back.spec.result===bolt.result&&more.args[0]===3&&twice.steps.length===f('scalează 150%',twice).spec.steps.length&&g2.module===gear.params.module*2&&g2.teeth===gear.params.teeth&&g2.pressure===gear.params.pressure&&g2.height===gear.params.height*2&&Math.abs(f('fă-l lung de 120 mm',bolt,[15,13,45.3]).spec.steps.at(-1).args[0]-120/45.3)<1e-5&&Math.abs(f('scalează la înălțimea 100',bolt,[60,13,45.3]).spec.steps.at(-1).args[0]-100/45.3)<1e-5});
 check("RC34 scale limits: no model, drawings, out-of-range factors and unknown size are asked, mixed sentences are not treated as a scale",()=>{const bolt=P.parseLocal('surub M8 x 40 fara filet',null).spec,q=(s,c,b)=>P.parseLocal(s,c,b);const mixed=q('bloc 80x50x20 cu 4 gauri de 6 la colturi',bolt).spec;return /Build a model first/.test(q('scale 2',null).question)&&q('scale 2',null).blocked&&/between 0\.05 and 20/.test(q('scale 50x',bolt).question)&&/already/.test(q('scale 100%',bolt).question)&&/size is not known/.test(q('fă-l lung de 120 mm',bolt).question)&&/drawing/.test(q('scale 2',{...bolt,drawing:{}}).question)&&/outside the allowed range/.test(q('scale 20',P.validate(P.defaults('gear'))).question)&&mixed.steps.at(-1).op!=='scale'&&!mixed.steps.some(s=>s.op==='scale')&&reject(()=>validateProgram({type:'program',steps:[step('s1','box',[10,10,10]),step('s2','scale',[1],['s1'])],result:'s2'}))&&reject(()=>validateProgram({type:'program',steps:[step('s1','box',[10,10,10]),step('s2','scale',[50],['s1'])],result:'s2'}))&&validateProgram({type:'program',steps:[step('s1','box',[10,10,10]),step('s2','scale',[2.5],['s1'])],result:'s2'}).steps[1].args[0]===2.5});
 check("RC35 flange: a real flange (hub, bore, bolt circle) instead of a disc; sizes, DN table, kinds and fit checks",()=>{const q=s=>P.parseLocal(s,null),ops=s=>q(s).spec.steps.map(x=>x.op),nm=s=>q(s).spec.steps.map(x=>x.name).filter(Boolean).join('|');const f=q('flansa cu baza circulara si 4 gauri').spec;const hub=f.steps.find(x=>x.op==='revolve').points.length>8;const pat=f.steps.find(x=>x.op==='circularPattern');const d=q('flansa diametru 120 cu 4 gauri de 10');const plate=q('flansa plata 150 alezaj 60 grosime 15 cu 6 gauri de 13');return hub&&pat.args[0]===4&&/Flange with hub/.test(nm('flansa'))&&/Outer Ø120/.test(d.notes)&&/4 × Ø10 holes/.test(d.notes)&&/Outer Ø150, thickness 15, bore Ø60/.test(plate.notes)&&/6 × Ø13/.test(plate.notes)&&/Flat flange disc/.test(nm('flansa plata 150'))&&/DN50 PN16: outer Ø165, bolt circle Ø125, 4 × Ø18/.test(q('flansa DN50').notes)&&/Weld-neck/.test(q('flansa cu gat DN80').notes)&&/Blind flange/.test(q('flansa oarba DN100').notes)&&/Square/.test(q('flansa patrata 100 cu 4 gauri').notes)&&/do not fit/.test(q('flansa diametru 60 cu 4 gauri de 10 pe un cerc de 58').question)&&/not in the table/.test(q('flansa DN70').question)&&ops('bucsa cu flansa exterior 30 interior 20 lungime 40').length===1&&/Flanged bearing housing/.test(q('lagar cu flansa').notes)});
 check("RC35 machine parts: sprocket, rack, worm, key, pin, circlip, elbow, tee, reducer, couplings, housings, handle, hinge, clamp, cap, wheels, disc, cam, piston, conrod are built, not refused",()=>{const want={'roata de lant 20 dinti':/Chain sprocket 08B, 20 teeth/,'cremaliera modul 2 lungime 100':/Gear rack, module 2.*15 teeth/,'surub melc modul 2':/Worm, module 2/,'pana paralela 8x7x40':/Parallel key 8 × 7 × 40/,'pana pentru arbore 30':/Parallel key 8 × 7/,'stift cilindric 6x30':/Cylindrical pin Ø6 × 30/,'stift conic 8x40':/Taper pin/,'inel de siguranta 20':/Shaft circlip for Ø20/,'inel de siguranta interior 40':/Bore circlip for Ø40/,'cot de teava 90 grade':/Pipe elbow 90°.*Ø60.3/,'cot 45 grade diametru 50':/Pipe elbow 45°.*Ø50/,'teu 50':/Equal pipe tee.*Run Ø50/,'reductie 50 la 25':/Concentric pipe reducer.*Ø50 to Ø25/,'cuplaj':/Rigid sleeve coupling/,'cuplaj cu flanse 30':/Rigid flange coupling for Ø30/,'cuplaj elastic 25':/Jaw coupling for Ø25/,'lagar 6205':/Pillow block for bearing 6205/,'suport de rulment 6204':/Pillow block for bearing 6204/,'maner':/Bar handle 96/,'balama':/Butt hinge/,'colier 40':/Pipe clamp for Ø40/,'capac':/End cap/,'volant':/Handwheel Ø160/,'roata cu spite 200 5 spite':/Handwheel Ø200.*5 round spokes/,'roata':/Wheel Ø120/,'disc':/Disc Ø100/,'cama':/Disc cam/,'excentric 50':/Eccentric Ø50/,'piston':/Piston Ø60/,'biela':/Connecting rod/};const bad=Object.entries(want).filter(([k,re])=>{const r=P.parseLocal(k,null);return !r.spec||!re.test(r.notes)});if(bad.length)console.log('RC35 failing:',bad.map(x=>x[0]));return !bad.length&&/Hex|hex bolt/.test(P.parseLocal('surub M8 x 40',null).notes)&&/Ball bearing 6204/.test(P.parseLocal('rulment 6204',null).notes)&&/Enclosure/.test(P.parseLocal('carcasa 100x60x40 cu capac',null).notes)&&/Crankshaft, 2 throws/.test(P.parseLocal('arbore cotit',null).notes)});
 check("RC36 parts: gears, rotors, fasteners, fittings, mounts and tools are built from text, not refused or mis-routed",()=>{const want={'pinion conic 20 dinti modul 2':/Bevel gear, 20 teeth, module 2/,'roata melcata 30 dinti modul 2':/Worm wheel, 30 teeth/,'roata dintata elicoidala 20 dinti':/Helical gear, 20 teeth/,'roata dintata interioara 60 dinti modul 1':/Internal gear, 60 teeth/,'reductor planetar modul 1.5':/Planetary gear set 12\/12\/36/,'roata cu clichet 24 dinti':/Ratchet wheel, 24 teeth/,'arbore cotit 4 cilindri':/Crankshaft, 4 throws/,'elice cu 3 pale':/3-blade propeller/,'ventilator 120 mm':/Axial fan 120 mm/,'rotor de pompa inchis':/Closed centrifugal impeller/,'turbina':/Axial turbine rotor/,'inel de ridicare M10':/M10 eye bolt/,'surub cu ochi M8':/M8 eye bolt/,'carlig':/^Hook/,'cuier':/Coat hook/,'piulita fluture M6':/M6 wing nut/,'piulita infundata M8':/M8 cap nut/,'piulita T pentru canal 8':/T-slot nut M5 for 8 mm slot/,'distantier hexagonal M3 x 20':/M3 × 20 hex standoff/,'distantier M3 lungime 10':/Round spacer for M3/,'bucsa filetata M5':/M5 threaded insert/,'profil aluminiu 2020 lungime 200':/2020 T-slot aluminium profile, 200 mm/,'profil 4080 lungime 150':/4080 T-slot/,'suport motor NEMA 17':/NEMA 17 motor mount/,'suport servo':/servo mount/,'inel de fixare arbore 10':/Shaft collar for Ø10/,'guler de arbore 20 cu strangere':/Clamping shaft collar for Ø20/,'lagar liniar LM8UU':/LM8UU linear bearing/,'piulita surub trapezoidal T8':/Tr8 × 2 lead screw/,'cuplaj flexibil 5 x 8':/Flexible coupling 5 × 8/,'radiator cu aripioare 60x60':/Heatsink 60 × 60/,'cheie fixa 13-17':/Open-end spanner 13 × 17/,'cheie combinata 13':/Combination spanner 13/,'cheie imbus 5':/Hex key 5 mm/,'buton stea M8':/Star knob M8/,'maneta':/Hand lever/,'manivela':/Crank handle/,'o-ring 20x2':/O-ring 20 × 2/,'garnitura DN50':/Flange gasket DN50/,'rola 40 lungime 60':/Conveyor roller Ø40 × 60/,'furca M10':/Clevis M10/,'cap de bara M8':/M8 rod end \(female\)/,'supapa':/Poppet valve/,'dop filetat M16':/M16 threaded plug/,'niplu 1/2':/Hex nipple G1\/2/,'racord in Y':/Y fitting 45°/,'cruce de teava 40':/Pipe cross/,'flansa ovala interax 60':/Oval flange/,'sina DIN 100':/DIN rail TS35/,'suport telefon':/Phone stand/,'picior reglabil M10':/Levelling foot M10/,'butuc roata 5x112':/Wheel hub 5x112/};for(const [k,re] of Object.entries(want)){const r=P.parseLocal(k,null);if(!r.spec||r.question||!re.test(r.notes))throw Error(k+' → '+(r.notes||r.question||r.message))}return true});
 const {examplePrompts:EX36}=await import('./industrial-100.mjs');
 check("RC36 example picker: every ready-made brief in the Text tab builds a CAD program or a part without a question",()=>{let n=0;for(const [,list] of EX36)for(const p of list){const r=P.parseLocal(p,null);if(!r.spec||r.question)throw Error(p+' → '+(r.question||r.message));n++}return n>=80});
 check("RC36 circular copies: more than 12 copies are split into groups at the same pitch, never repeated (20 sprocket teeth = 20 tools)",()=>{for(const [k,z] of [['roata de lant 20 dinti',20],['roata dintata interioara 60 dinti modul 1',60],['turbina',16]]){const st=P.parseLocal(k,null).spec.steps,c=st.filter(x=>x.op==='circularPattern');const sum=c.reduce((n,x)=>n+x.args[0],0),pitch=c.map(x=>x.args[1]/x.args[0]);if(sum<z||sum>z+6||pitch.some(p=>Math.abs(p-360/z)>1e-3&&Math.abs(p-90)>1e-3))throw Error(k+': '+sum+' copies, pitch '+pitch)}return true});
 check("RC32 bases: L/T/U pieces, rounded plates and tubes take features",()=>[['piesa in L 80x60x10 brat 20 cu 2 gauri de 6',/L-shaped base 80 × 60 mm, arm 20.*2 × Ø6 through holes centred on the arms/],['placa in forma de T 90x60x8 cu 3 gauri de 5',/T-shaped/],['piesa in U 80x50x12 brat 15 cu gaura de 6 la x 0 y -17',/U-shaped.*at x 0, y -17/],['placa 100x60x8 cu colturi rotunjite de 10 si 4 gauri de 5 la colturi',/corners R10.*4 × Ø5/],['teava exterior 50 interior 40 lungime 100 cu 2 gauri laterale de 8',/Tube Ø50 \/ Ø40 × 100.*2 × Ø8 side holes/]].every(([p,re])=>built(p,re)));
 check("RC32 operations: side holes, exact positions, grids, pitch, hollowing, notches",()=>[['bloc 80x50x30 cu gaura laterala de 10 la inaltimea 15',/side hole along X at height 15/],['bloc 80x50x30 cu gaura frontala de 8',/along Y/],['bloc 80x50x30 cu o gaura de 8 la 20 de stanga si 15 de jos',/at x -20, y -10/],['placa 120x80x6 cu grila 4x3 gauri de 5 pas 20',/12 × Ø5 through holes, 4 × 3 grid at 20 mm pitch/],['placa 120x40x6 cu 5 gauri de 6 in linie la pas de 20',/row at 20 mm pitch/],['bloc 80x50x30 scobit cu perete 3',/hollowed, wall 3 mm/],['placa 100x60x8 cu decupaj 20x30 si 2 gauri de 6',/notch 20 × 30.*2 × Ø6/]].every(([p,re])=>built(p,re)));
 check("RC32 limits are asked, not guessed",()=>/outside the base/.test(P.parseLocal('bloc 80x50x30 cu o gaura de 8 la x 100 y 0',null).question||'')&&/does not fit the base/.test(P.parseLocal('placa 60x40x6 cu grila 4x3 gauri de 5 pas 20',null).question||'')&&/give each hole a position/.test(P.parseLocal('piesa in L 80x60x10 cu 6 gauri de 4',null).question||'')&&/too thick/.test(P.parseLocal('bloc 20x20x10 scobit cu perete 5',null).question||''));
 check("RC30 known parts keep their templates and unsupported shapes say so",()=>P.parseLocal('placa 100x60x5 cu 4 gauri de 8 mm',null).spec.type==='plate'&&/Outer Ø120.*6 × Ø\d+ holes/.test(P.parseLocal('flansa 120 mm cu 6 gauri',null).notes)&&!P.parseLocal('Design a custom industrial bearing assembly',null).spec&&/not in the table/.test(P.parseLocal('rulment 6999',null).question));
 check("RC29: a short brief for an unknown object explains the ready models and offers the AI instead of starting it",()=>{const r=P.parseLocal('vreau un stitch',null);return r.blocked&&r.offerAI&&/No ready model for “stitch”/.test(r.question)&&/robot, robot arm, gripper/.test(r.question)});
 check("RC29: an AI or imported plan for an unknown object is still accepted",()=>P.validateIntent("fa o casca",{type:"program",params:{},steps:[{id:"s1",op:"sphere",args:[100],refs:[],points:[]}],result:"s1"}).type==="program");
 check("RC29: known short briefs still build (robot, gear, plate, cube) and dimensioned ones are not caught",()=>['vreau un robot','roata dintata','placa','cub','un cub de 20 mm'].every(p=>P.parseLocal(p,null).spec));}
{const C=await import('./concept-100.mjs');
 check("RC28 concepts: robot, gripper, robot arm, figurine, mug, chair, table, house, rocket, tree are valid CAD programs",()=>['vreau un robot','fa un gripper de robot','brat robotic','figurina','o cana','un scaun','o masa','o casa','o racheta','un copac'].every(p=>{const r=C.conceptualRequest(p);return r&&r.route==='smart'&&r.spec.type==='program'&&r.spec.steps.length<=40}));
 check("RC28 concepts: the right model is chosen (arm before gripper before robot)",()=>/Robot arm/.test(C.conceptualRequest('brat de robot cu gripper').notes)&&/gripper/.test(C.conceptualRequest('gripper de robot').notes)&&/^Robot built/.test(C.conceptualRequest('robot').notes));
 check("RC28 concepts: size from the brief scales the model",()=>/scaled to about 300 mm/.test(C.conceptualRequest('robot de 30 cm').notes));
 check("RC29 figurines: the body follows the description and features are added on request",()=>{const r=n=>C.conceptualRequest(n).notes;return /^Muscular figurine/.test(r('figurina musculoasa'))&&/^Round mascot/.test(r('figurina rotunda'))&&/^Animal figurine/.test(r('figurina pisica'))&&/^Humanoid figurine/.test(r('figurina'))&&/With tail, wings/.test(r('figurina animal cu coada si aripi'))&&/does not know what “hulk” looks like/.test(r('figurina hulk'))});
 check("RC28 concepts: a named character becomes a generic figurine, said plainly",()=>/generic figurine/.test(C.conceptualRequest('vreau sa-l faci pe Stitch').notes));
 check("RC28 concepts: technical part briefs stay with the part parser",()=>C.conceptualRequest('placa 100 x 60 x 5 cu 4 gauri')===null&&C.conceptualRequest('roata dintata cu 20 dinti')===null);
 check("RC28 concepts: car brief behaves as before",()=>/Conceptual car, not AI output/.test(C.conceptualRequest('genereaza o masina din forme geometrice').notes)&&C.conceptualRequest('masina cu 6 roti si lungimea de 200 mm')===null);}
check("no substitution for detailed car",()=>conceptualRequest("masina cu 6 roti si lungimea de 200 mm")===null);
check("car four wheel positions",()=>geometricCar().steps.filter(s=>s.op==='translate'&&s.refs[0]==='s7').length===4);
const choice=(obj,reason='stop')=>({finish_reason:reason,message:{content:JSON.stringify(obj)}});
const compact={q:'',s:[{o:'cube',a:[20],r:[],p:[]},{o:'translate',a:[10,0,0],r:[1],p:[]}],n:'test'};
check("compact plan decodes",()=>decodeCompletion(choice(compact)).spec.steps[1].refs[0]==='s1');
check("truncated output rejected even when valid JSON",()=>reject(()=>decodeCompletion(choice(compact,'length'))));
check("unterminated string rejected",()=>reject(()=>decodeCompletion({message:{content:'{"q":"","s":[{"o":"box'}})));
check("forward references rejected",()=>reject(()=>decodeCompletion(choice({q:'',s:[{o:'translate',a:[1,0,0],r:[2],p:[]}],n:''}))));
check("compact plan clarification",()=>decodeCompletion(choice({q:'Specify diameter',s:[],n:''})).question==='Specify diameter');
check("output limit retry budget",()=>completionBudget('CAD_OUTPUT_LIMIT')>completionBudget(''));
check("exact Romanian rhombus request replaces prior",()=>{const r=parseLocal("fa un romb",defaults('gear'));return r.route==='smart'&&profileTitle(r.spec)==='Rhombus prism'&&r.spec.steps[0].args[0]===10});
check("explicit diagonals and thickness",()=>{const r=planarRequest("fă-mi un romb cu diagonalele de 80 si 40 mm si grosimea de 5 mm");return r.spec.steps[0].points[0][0]===40&&r.spec.steps[0].points[1][1]===20&&r.spec.steps[0].args[0]===5});
check("regular polygon requested",()=>planarRequest("fa un hexagon cu latura 20 mm").spec.steps[0].points.length===6);
check("unknown additional features not silently dropped",()=>planarRequest("fa un romb cu 3 gauri")===null);
check("unsupported units not silently dropped",()=>planarRequest("fa un romb cu diagonalele 8 si 4 cm")===null);
check("reject restated request",()=>!meaningfulQuestion("Create a rhombus in CAD with specified dimensions."));
check("accept specific question",()=>meaningfulQuestion("What is the outer diameter?"));
check("delete sole model",()=>removeSelected(defaults('cube'),0)===null);
check("delete one independent body",()=>{const r=removeSelected(parseLocal('doua cuburi').spec,0);return r.ops.length===1&&r.ops[0].op==='base'&&r.ops[0].x===30&&r.placements.length===1});
check("empty project roundtrip",()=>projectSpec(null)===null);
check("no selection rejected",()=>reject(()=>removeSelected(defaults('cube'),-1)));
check("reported prism generates without AI",()=>{const r=parseLocal("fa o prisma");return r.spec.steps[0].points.length===3&&r.spec.steps[0].args[0]===50});
check("prism dimensions editable",()=>{const p=parseLocal("fa o prisma").spec,q=editSpecial(p,{side:60,height:80});return Math.abs(specialFields(q).fields[0][2]-60)<1e-6&&q.steps[0].args[0]===80});
check("rhombus diagonals linked",()=>{const p=editSpecial(parseLocal("fa un romb").spec,{d1:90,d2:30,height:7});return p.steps[0].points[0][0]===45&&p.steps[0].points[1][1]===15});
check("tube bore remains through",()=>editSpecial(parseLocal("tub").spec,{outer:70,inner:50,height:80}).steps[1].args[1]===82);
check("invalid linked dimensions rejected",()=>reject(()=>editSpecial(parseLocal("tub").spec,{outer:20,inner:30,height:40})));
check("text schema does not allow question",()=>!Object.hasOwn(textSchema.properties,'q')&&textSchema.properties.s.minItems===1);
check("empty text plan rejected",()=>reject(()=>decodeTextPlan('{"s":[],"n":""}')));
check("question only rejected",()=>reject(()=>decodeTextPlan('{"q":"What dimensions?","s":[],"n":""}')));
check("novel helmet imported",()=>decodeTextPlan("{\"s\":[{\"o\":\"sphere\",\"a\":[100],\"r\":[],\"p\":[]},{\"o\":\"sphere\",\"a\":[90],\"r\":[],\"p\":[]},{\"o\":\"cut\",\"a\":[],\"r\":[1,2],\"p\":[]},{\"o\":\"box\",\"a\":[120,120,60],\"r\":[],\"p\":[]},{\"o\":\"translate\",\"a\":[0,0,-60],\"r\":[4],\"p\":[]},{\"o\":\"cut\",\"a\":[],\"r\":[3,5],\"p\":[]}],\"n\":\"Simplified hollow helmet demonstration: outside diameter 100 mm, wall 5 mm, open bottom. Not certified protective equipment.\"}").spec.steps.length===6);
check("novel spool imported",()=>decodeTextPlan("{\"s\":[{\"o\":\"revolve\",\"a\":[],\"r\":[],\"p\":[[6,0],[30,0],[30,6],[15,6],[15,34],[30,34],[30,40],[6,40]]}],\"n\":\"Spool: 60 mm flanges, 30 mm core, 40 mm length, 12 mm axial hole.\"}").spec.steps[0].op==='revolve');
check("truncated text plan rejected",()=>reject(()=>decodeTextCompletion({finish_reason:'length',message:{content:'{}'}})));
check("external prompt preserves request",()=>externalBrief('fa o casca').endsWith('fa o casca'));
check("flat schema excludes points field",()=>!Object.hasOwn(flatSchema.properties.s.items.properties,'p'));
check("flat steering wheel plan",()=>decodeFlatPlan("{\"s\":[{\"o\":\"revolve\",\"v\":[130,0,150,0,150,20,130,20]},{\"o\":\"cylinder\",\"v\":[70,20]},{\"o\":\"box\",\"v\":[110,18,20]},{\"o\":\"translate\",\"v\":[3,82,0,0]},{\"o\":\"rotate\",\"v\":[4,120,0,0,0,0,0,1]},{\"o\":\"rotate\",\"v\":[4,240,0,0,0,0,0,1]},{\"o\":\"add\",\"v\":[1,4]},{\"o\":\"add\",\"v\":[7,5]},{\"o\":\"add\",\"v\":[8,6]},{\"o\":\"add\",\"v\":[9,2]}],\"n\":\"Demonstration steering wheel, three spokes; not for vehicle use.\"}").spec.steps.length===10);
check("flat extra values on cut rejected",()=>reject(()=>decodeFlatPlan('{"s":[{"o":"cube","v":[10]},{"o":"cube","v":[5]},{"o":"cut","v":[1,2,7]}],"n":""}')));
check("flat closure normalized without losing geometry",()=>decodeFlatPlan('{"s":[{"o":"extrude","v":[10,0,0,20,0,0,20,0,0]}],"n":""}').spec.steps[0].points.length===3);
check("flat forward reference rejected",()=>reject(()=>decodeFlatPlan('{"s":[{"o":"translate","v":[2,0,0,0]}],"n":""}')));
check("explicit overall dimensions",()=>overallDimensions("gabarit 300 x 300 x 20 mm").join(",")==="300,300,20");
check("wrong measured dimensions rejected",()=>reject(()=>evaluateCandidate("overall 300x300x20 mm",{bounds:[30,30,20],volume:100,topology:"passed"})));
check("candidate with unknown semantics not overclaimed",()=>evaluateCandidate("gripper",{bounds:[40,30,20],volume:100,topology:"unavailable"}).checked.includes("not certified"));
check("candidate ranking deterministic",()=>rankCandidates([{evaluation:{score:0},order:0},{evaluation:{score:10},order:1}])[0].order===1);
const rasterW=240,rasterH=180,raster=new Uint8Array(rasterW*rasterH).fill(255);
for(let y=0;y<rasterH;y++)for(let x=0;x<rasterW;x++){const border=(x>=25&&x<=215&&y>=25&&y<=155&&(x<28||x>212||y<28||y>152));const circle=Math.abs(Math.hypot(x-70,y-90)-20)<1.4;const ring=Math.abs(Math.hypot(x-70,y-90)-28)<1.4;const slot=Math.abs(Math.hypot(Math.max(0,Math.abs(x-156)-22),y-90)-14)<1.4;if(border||circle||ring||slot)raster[y*rasterW+x]=0;}
const traced=traceDrawing(raster,rasterW,rasterH);
check("raster tracing finds two openings, not concentric annulus",()=>traced.holes.length===2);
check("circle detected and preserved",()=>traced.holes.some(h=>h.circle));
check("trace yields CAD plan with cuts",()=>{const p=compileDrawing(createDrawing(traced));return p.steps.filter(s=>s.op==='cut').length===2&&p.steps.some(s=>s.op==='cylinder')});
check("empty raster rejected",()=>reject(()=>traceDrawing(new Uint8Array(64*64).fill(255),64,64)));
check("two point inch calibration",()=>Math.abs(calibrationWidth(traced,[0,0],[100,0],2,'in')-traced.box.w*.508)<1e-8);
check("OCR technical label parser",()=>{const d=parseDimensions("2x R.625 Ø1.125 40° 5.804");return d.some(x=>x.kind==='radius'&&x.count===2&&x.value===.625)&&d.some(x=>x.kind==='diameter'&&x.value===1.125)&&d.some(x=>x.kind==='angle'&&x.value===40)});
const faint=Uint8Array.from(raster,v=>v===0?175:255);
check("adaptive trace faint lines and concentric holes",()=>{const p=traceDrawing(faint,rasterW,rasterH);return p.holes.length===2&&p.threshold>175&&p.holes.some(h=>h.circle)});
check("manual fixed contrast remains available",()=>reject(()=>traceDrawing(faint,rasterW,rasterH,120,2,false)));
check("adaptive trace preserves original silhouette",()=>Math.abs(traceDrawing(faint,rasterW,rasterH).box.w-traced.box.w)<3);
check("adaptive variants are valid CAD plans",()=>{const p=traceDrawing(faint,rasterW,rasterH);return compileDrawing(createDrawing(p)).steps.filter(s=>s.op==='cut').length===2});
const exactCapsule=[];for(let i=0;i<=12;i++){const a=-Math.PI/2+i*Math.PI/12;exactCapsule.push([30+12*Math.cos(a),12*Math.sin(a)])}for(let i=0;i<=12;i++){const a=Math.PI/2+i*Math.PI/12;exactCapsule.push([-30+12*Math.cos(a),12*Math.sin(a)])}
check("capsule recognized as two analytical arcs",()=>fitCurvePath(exactCapsule,.7).arcs===2);
check("rectangle remains four lines",()=>{const p=fitCurvePath([[0,0],[100,0],[100,50],[0,50]],.8);return p.arcs===0&&p.lines===4});
check("circle fitted to mathematical center and radius",()=>{const p=Array.from({length:64},(_,i)=>[17+30*Math.cos(i*Math.PI/32),-12+30*Math.sin(i*Math.PI/32)]);const c=fitFullCircle(p);return Math.abs(c.cx-17)<1e-8&&Math.abs(c.r-30)<1e-8});
check("square is not a circle",()=>fitFullCircle([[0,0],[10,0],[10,10],[0,10]])===null);
check("trace persists arc reconstruction preference",()=>compileDrawing(createDrawing(traced)).drawing.curved===true);
check("legacy traces preserve polygon option",()=>{const d=createDrawing(traced);delete d.curved;return compileDrawing(d).drawing.curved===false});
check("rotated tangent slot recognized",()=>{const p=slotPoints([20,30],80,18,.73),s=fitSlot(p,.7);return s&&Math.abs(s.length-80)<1&&Math.abs(s.width-18)<1&&fitProfile(p,.7).arcs===2});
check("ellipse not classified as tangent slot",()=>fitSlot(Array.from({length:64},(_,i)=>[40*Math.cos(i*Math.PI/32),12*Math.sin(i*Math.PI/32)]),.5)===null);
check("raster slot has linked parameters",()=>createDrawing(traced).holes.some(h=>h.kind==='slot'));
check("invalid slot aspect rejected",()=>{const d=createDrawing(traced),h=d.holes.find(h=>h.kind==='slot');if(!h)return false;h.width=h.height;return reject(()=>compileDrawing(d))});
check('tangent slots retain exact generated endpoints',()=>{const p=slotPoints([10,20],80,18,0);return Math.abs(Math.max(...p.map(v=>v[0]))-50)<1e-8&&Math.abs(Math.min(...p.map(v=>v[0]))+30)<1e-8});
const annotation=annotationFixture(),cleanAnnotation=traceDrawing(annotation.gray,annotation.w,annotation.h);
check("axis-crossed circles merge to two true circles",()=>cleanAnnotation.holes.length===2&&cleanAnnotation.holes.every(h=>h.circle));
check("external dimension cell excluded",()=>!inside(cleanAnnotation.outer,[75,160]));
check("annotation trace compiles two cylinder cuts",()=>{const p=compileDrawing(createDrawing(cleanAnnotation));return p.steps.filter(s=>s.op==='cylinder').length===2&&p.steps.filter(s=>s.op==='cut').length===2});
check("straight bevel retained instead of arc",()=>{const p=[[0,0],[90,0],[100,10],[100,60],[0,60]];return chamferEdges(p,.7).length===1&&fitCurvePath(p,.7).arcs===0});
const nf=nestedFixture(),nt=traceDrawing(nf.gray,nf.w,nf.h);
check('nested profile retained separately from through holes',()=>nt.holes.length===1&&nt.interior.length===1&&nt.box.w>190);
check('nested contour remains reference by default',()=>{const p=compileDrawing(createDrawing(nt));return p.drawing.holes.length===2&&p.drawing.holes[1].mode==='reference'&&!p.drawing.holes[1].enabled&&p.steps.filter(s=>s.op==='cut').length===1});
check('pocket depth compiles from top face',()=>{const d=createDrawing(nt,100,10),h=d.holes[1];h.mode='pocket';h.enabled=true;h.depth=3;const p=compileDrawing(d);return p.steps.filter(s=>s.op==='cut').length===2&&p.steps.at(-2).args[2]===7&&p.steps.at(-3).args[0]===4});
check('invalid pocket depth rejected',()=>{const d=createDrawing(nt);d.holes[1].enabled=true;d.holes[1].mode='pocket';d.holes[1].depth=d.thickness;return reject(()=>compileDrawing(d))});
check('fast high ultra preserve image aspect ratio',()=>['fast','high','ultra'].every((m,i)=>{const a=processingSize(4000,2000,m);return a.w===1000*2**i&&a.h===500*2**i}));
check('raster does not upscale small sources',()=>processingSize(624,420,'ultra').w===624);
check('SVG rasterizes at selected resolution',()=>processingSize(600,300,'high',true).w===2000);
check('image format allowlist',()=>imageType('drawing.svg','image/svg+xml')==='image/svg+xml'&&imageType('drawing.bmp','image/x-ms-bmp')==='image/bmp'&&imageType('x.html','text/html')===null);
check('large source limit',()=>reject(()=>processingSize(10000,10000,'ultra')));
check('contrast normalization is optional and bounded',()=>{const p=new Uint8Array(64*64).fill(230);p.fill(100,0,500);const q=stretchContrast(p,qualityStats(p,64,64));return q[0]===0&&q.at(-1)===255});
check('native small image remains native',()=>{const p=progressiveTrace(raster,rasterW,rasterH);return p.processedWidth===rasterW&&p.holes.length===2});
const tr100=k=>{const f=reliabilityFixture(k);return trace100(f.gray,f.w,f.h)};
check('RC1 filled silhouette retains both openings',()=>{const q=tr100('filled');return q.strategy==='filled-silhouette'&&q.holes.length===2&&q.box.w>210});
check('RC1 open outline cannot turn a hole into the part',()=>reject(()=>tr100('open')));
check('RC1 inverse drawing normalized',()=>{const q=tr100('inverted');return q.inverted&&q.holes.length===2&&q.box.w>210});
check('RC1 twelve holes compile without truncation',()=>{const q=tr100('many');return q.holes.length===12&&compile100(create100(q)).steps.filter(s=>s.op==='cut').length===12});
check('RC1 integer dimensions and tolerance retained',()=>{const d=dimensions100('60 30 25 R10 Ø20 5x45° M10 60±0.1');return d.some(x=>x.kind==='length'&&x.value===30)&&d.some(x=>x.kind==='chamfer')&&d.some(x=>x.kind==='thread')&&d.some(x=>x.tolerance===.1)});
check('RC1 independent cut removes predicted volume',()=>verifyCutVolume(100,80,24,6,5).status==='passed');
check('RC1 partial cut rejected',()=>reject(()=>verifyCutVolume(100,90,24,6,5)));
check('RC1 overlapping cut not falsely certified',()=>verifyCutVolume(100,90,24,6,5,false).status==='overlap-review');
check('RC1 native closed vectors preserve exact outer width',()=>{const q=vectorTrace([{points:[[10,10],[110,10],[110,60],[10,60]]},{points:[[20,20],[30,20],[30,30],[20,30]]}],120,80);return q.box.w===100&&q.holes.length===1&&compile100(create100(q)).steps.length===4});
check('RC1 native disconnected vectors rejected',()=>reject(()=>vectorTrace([{points:[[0,0],[20,0],[20,20],[0,20]]},{points:[[30,0],[40,0],[40,10],[30,10]]}],100,100)));

const concaveOuter=[[0,0],[10,0],[10,10],[6,10],[6,4],[4,4],[4,10],[0,10]];
check('RC2 rejects cut crossing concave notch between interior vertices',()=>!openingContained(concaveOuter,[[2,6],[8,6],[8,7],[2,7]]));
check('RC2 accepts fully contained profile in concave part',()=>openingContained(concaveOuter,[[1,5],[3,5],[3,7],[1,7]]));
check('RC2 rejects circle tangent to outer boundary',()=>!openingContained(concaveOuter,[],{center:[2,2],radius:2}));
check('RC2 accepts exact circle with positive wall',()=>openingContained(concaveOuter,[],{center:[2,2],radius:1.9}));
check('RC2 rejects circle intersecting between angular samples',()=>{const a=Math.PI/24,c=Math.cos(a),s=Math.sin(a),q=[[-4.99,-4.99],[4.99,-4.99],[4.99,4.99],[-4.99,4.99]].map(([x,y])=>[x*c-y*s,x*s+y*c]);return !openingContained(q,[],{center:[0,0],radius:5})});
check('RC2 rejects profile tangent to notch',()=>!openingContained(concaveOuter,[[2,5],[4,5],[4,7],[2,7]]));


function rc2Raster(kind){
 const w=260,h=200,gray=new Uint8Array(w*h).fill(255);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const outer=Math.max(Math.abs(x-130)-108,Math.abs(y-100)-76);
 const inner=Math.max(Math.abs(x-130)-100,Math.abs(y-100)-68);
 const micro=(x>=50&&x<54&&y>=60&&y<63);
 if(kind==='large'?(Math.abs(outer)<1.1||Math.abs(inner)<1.1):(outer<0&&!micro))gray[y*w+x]=0;
 }return {gray,w,h};
}
check('RC2 retains large rectangular frame opening',()=>{const f=rc2Raster('large'),q=trace100(f.gray,f.w,f.h);return q.holes.length===1&&q.holes[0].points.length>=4&&compile100(create100(q)).steps.filter(s=>s.op==='cut').length===1});
check('RC2 preserves a resolved 4x3 pixel silhouette opening',()=>{const f=rc2Raster('micro'),q=trace100(f.gray,f.w,f.h);return q.holes.length===1&&compile100(create100(q)).steps.filter(s=>s.op==='cut').length===1});


const junctionPoly=[[5,20],[40,20],[40,24],[46,24],[46,20],[115,20],[115,90],[5,90]];
const junctionInk=(supported=true)=>{const w=120,h=100,g=new Uint8Array(w*h).fill(255);for(let x=5;x<=115;x++)if(supported||x<=40||x>=46)g[20*w+x]=0;return g};
check('RC3 source-supported collinear junction detour repaired',()=>{const r=repairLineJunctions(junctionPoly,junctionInk(),120,100,120);return r.removed===2&&r.poly.length===6&&r.poly.every(p=>p[1]!==24)});
check('RC3 real notch with no source chord is retained',()=>repairLineJunctions(junctionPoly,junctionInk(false),120,100,120).removed===0);
check('RC3 no unsupported repair on blank source',()=>repairLineJunctions(junctionPoly,new Uint8Array(12000).fill(255),120,100,120).removed===0);
check('RC3 intentional chamfer retained',()=>{const p=[[5,20],[100,20],[115,35],[115,90],[5,90]];return repairLineJunctions(p,junctionInk(),120,100,120).removed===0});


const arcPoint=(a,r=40)=>[60+r*Math.cos(a*Math.PI/180),60+r*Math.sin(a*Math.PI/180)];
const arcPoly=[arcPoint(-100),arcPoint(-80),arcPoint(-75,46),arcPoint(-70,46),arcPoint(-65),arcPoint(-45),arcPoint(-10),[105,105],[10,105],[10,35]];
const arcInk=(supported=true)=>{const g=new Uint8Array(14400).fill(255);for(let y=0;y<120;y++)for(let x=0;x<120;x++){const a=Math.atan2(y-60,x-60)*180/Math.PI;if(Math.abs(Math.hypot(x-60,y-60)-40)<1&&(supported||a<=-80||a>=-65))g[y*120+x]=0}return g};
check('RC3 source-supported circular continuation repairs branch',()=>{const r=repairArcJunctions(arcPoly,arcInk(),120,120,120);return r.removed>=2&&r.poly.every(p=>Math.hypot(p[0]-arcPoint(-75,46)[0],p[1]-arcPoint(-75,46)[1])>1)});
check('RC3 arc repair does not invent an unsupported contour',()=>repairArcJunctions(arcPoly,arcInk(false),120,120,120).removed===0);


check('RC3 raster evidence does not certify unsupported segments',()=>{const p=[[5,20],[115,20],[115,90],[5,90]],r=contourEvidence(p,junctionInk(),120,100,120);return r.coverage<.6&&r.weakEdges>=3});
check('RC3 evidence is present on a line drawing',()=>{const f=reliabilityFixture('line'),q=trace100(f.gray,f.w,f.h);return q.contourEvidence?.outer.coverage>.8&&q.contourEvidence.holes.length===2});

check('RC4 rejects bow-tie and repeated nonadjacent vertices',()=>!simpleLoop([[0,0],[10,10],[0,10],[10,0]])&&!simpleLoop([[0,0],[10,0],[5,5],[10,10],[0,10],[5,5]]));
check('RC4 permits simple concave outlines',()=>simpleLoop([[0,0],[10,0],[10,10],[5,6],[0,10]]));
check('RC4 preflight falls back to buildable alternative',()=>{const f=reliabilityFixture('line'),q=trace100(f.gray,f.w,f.h),bad={...q,outer:[[0,0],[10,10],[0,10],[10,0]],alternatives:[q]};const p=preflightCandidates(bad);return p.holes.length===2&&simpleLoop(p.outer)&&p.warnings.some(w=>w.includes('non-buildable'))});
check('RC4 no buildable variant is explicitly rejected',()=>reject(()=>preflightCandidates({width:100,height:100,box:{x:0,y:0,w:10,h:10},outer:[[0,0],[10,10],[0,10],[10,0]],holes:[],alternatives:[]})));
check('RC4 line drawing rejects annotation micro-cells',()=>{const w=260,h=200,g=new Uint8Array(w*h).fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const border=Math.abs(Math.max(Math.abs(x-130)-108,Math.abs(y-100)-76))<1.1;const hole=Math.abs(Math.hypot(x-85,y-90)-16)<1.1;const tiny=x>=155&&x<=159&&y>=85&&y<=89&&(x===155||x===159||y===85||y===89);if(border||hole||tiny)g[y*w+x]=0}return traceRC4(g,w,h,120,2,false,false).holes.length===1});


const roughRect=[[0,0],[12,.2],[20,-1.8],[22,.1],[40,0],[60,.4],[80,0],[100,0],[100,15],[100.3,25],[98.1,27],[100,30],[100,50],[80,50],[60,50.2],[40,48.1],[38,50],[20,50],[0,50],[0,35],[.2,20],[0,0]].slice(0,-1);
check('RC5 regularizes noisy straight geometry with fewer primitives',()=>{const a=fitProfile(roughRect,1),b=fitEngineeringProfile(roughRect,1);return b.segments.length<a.segments.length&&b.lines<=6&&b.maxDeviation<=4.62});
check('RC5 retains real deep notch',()=>{const p=[[0,0],[30,0],[30,12],[50,12],[50,0],[100,0],[100,50],[0,50]],q=sampleCurve(fitEngineeringProfile(p,1));return q.some(v=>v[1]>=11&&v[1]<=13&&v[0]>=29&&v[0]<=51)});
check('RC5 rectangle remains exactly four sides',()=>{const p=fitEngineeringProfile([[0,0],[100,0],[100,60],[0,60]],1);return p.lines===4&&p.arcs===0});
check('RC5 exact capsule retains circular ends',()=>fitEngineeringProfile(exactCapsule,.7).arcs===2);


// RC6 fix: the former probe (110,92) lies 1 px outside the 4.4 px circle ring, exactly where the
// thin axis joins it; opening with a radius-1 element legitimately restores that junction pixel.
// Measure instead against the annotation-free ground truth: probes stay >=5 px from thick strokes.
check('RC6 line-weight scanner removes thin axes and retains thick contours',()=>{const f=semanticFixture(true),c=semanticFixture(false),l=lineWeightLayer(f.gray,f.w,f.h,120,1),at=([x,y])=>l.gray[y*f.w+x];let annot=0,annotKept=0,part=0,partKept=0;for(let i=0;i<f.gray.length;i++){if(c.gray[i]===0){part++;if(l.gray[i]===0)partKept++}else if(f.gray[i]===0){annot++;if(l.gray[i]===0)annotKept++}}return [[120,92],[60,55],[190,55],[130,130],[200,111]].every(p=>at(p)===255)&&[[130,28],[30,100],[88,73],[169,133]].every(p=>at(p)===0)&&1-annotKept/annot>=.90&&partKept/part>=.98&&l.retained>.4&&l.retained<.95});
check('RC6 junction residue stays local to thick strokes',()=>{const f=semanticFixture(true),c=semanticFixture(false),l=lineWeightLayer(f.gray,f.w,f.h,120,1),W=f.w;const near=(x,y)=>{for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(c.gray[(y+dy)*W+x+dx]===0)return true;return false};let far=0;for(let y=3;y<f.h-3;y++)for(let x=3;x<W-3;x++){const i=y*W+x;if(l.gray[i]===0&&c.gray[i]!==0&&!near(x,y))far++}return far<=12});
check('RC6 speck filter keeps a small genuine thick hole',()=>{const w=80,h=80,g=new Uint8Array(w*h).fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.abs(Math.hypot(x-40,y-40)-5)<=2)g[y*w+x]=0;const l=lineWeightLayer(g,w,h,120,1);return l.gray[40*w+45]===0&&l.gray[40*w+35]===0&&l.retained>.9&&l.specks===0});
check('RC7 live typing burst collapses into one undoable revision',()=>{let st={history:['base'],cursor:0,liveAt:0};st=recordRevision(st,'a','live-dimensions',1000);st=recordRevision(st,'ab','live-dimensions',2000);st=recordRevision(st,'abc','live-dimensions',3000);return st.history.length===2&&st.history[0]==='base'&&st.history[1]==='abc'&&st.cursor===1});
check('RC7 live edits after a pause or a manual action stay separate',()=>{let st={history:['base'],cursor:0,liveAt:0};st=recordRevision(st,'a','live-dimensions',1000);st=recordRevision(st,'b','live-dimensions',1000+LIVE_MERGE_MS+1);st=recordRevision(st,'c','manual',99999);st=recordRevision(st,'d','live-dimensions',100000);return JSON.stringify(st.history)==='["base","a","b","c","d"]'});
check('RC7 live edit after undo branches instead of overwriting',()=>{let st={history:['base','x'],cursor:0,liveAt:500};st=recordRevision(st,'y','live-dimensions',600);return JSON.stringify(st.history)==='["base","y"]'});
check('RC7 history bounded to HISTORY_LIMIT',()=>{let st={history:[],cursor:-1,liveAt:0};for(let i=0;i<HISTORY_LIMIT+57;i++)st=recordRevision(st,i,'manual',i*10000);return st.history.length===HISTORY_LIMIT&&st.history[0]===57&&st.cursor===HISTORY_LIMIT-1});
check('RC7 saved project stays under the reopen limit',()=>{const big={type:'program',pts:Array.from({length:3000},(_,i)=>[i/3001,Math.sin(i)])},h=Array.from({length:HISTORY_LIMIT},()=>big),out=serializeProject(big,h,h.length-1,400000),p=JSON.parse(out.text);return new TextEncoder().encode(out.text).length<=400000&&out.dropped>0&&p.cursor===p.history.length-1&&JSON.stringify(p.history[p.cursor])===JSON.stringify(big)&&!out.text.includes('\n')});
check('RC7 realistic traced project with full history fits',()=>{const f=reliabilityFixture('many'),s=compile100(create100(trace100(f.gray,f.w,f.h),100,5)),out=serializeProject(s,Array(HISTORY_LIMIT).fill(s),HISTORY_LIMIT-1);return out.dropped===0&&out.text.length<PROJECT_MAX_BYTES});
check('RC7 one release identifier everywhere',()=>{const pkg=JSON.parse(readFileSync('package.json','utf8')).version,html=readFileSync('index.html','utf8'),hard=['app-100.mjs','kernel-100.mjs','smoke.mjs'].filter(f=>/1\.0\.0-rc\.\d/.test(readFileSync(f,'utf8')));return pkg===RELEASE&&html.includes('<span class="version">'+LABEL+'</span>')&&LABEL==='1.0.0 '+RELEASE.split('-')[1].replace('rc.','RC')&&hard.length===0});
const rc8Area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;
check('RC8 sub-stroke slit from a touching leader is bridged',()=>{const p=[[0,0],[40,0],[40,40],[22,40],[22,30],[20,30],[20,40],[0,40]],r=removeNecks(p,null,600,400,180);return r.removed===1&&r.poly.length===6&&Math.abs(rc8Area(r.poly)-1600)<1});
check('RC8 genuine narrow slot wider than a stroke is kept',()=>{const p=[[0,0],[40,0],[40,40],[24,40],[24,20],[16,20],[16,40],[0,40]];return removeNecks(p,null,600,400,180).removed===0});
check('RC8 rectangle and circle samples unchanged by neck removal',()=>{const c=Array.from({length:40},(_,i)=>[50+30*Math.cos(i*Math.PI/20),50+30*Math.sin(i*Math.PI/20)]);return removeNecks([[0,0],[50,0],[50,20],[0,20]],null,600,400,180).removed===0&&removeNecks(c,null,600,400,180).removed===0});
const rc8Fx=nestedAnnotatedFixture(),rc8Q=trace100(rc8Fx.gray,rc8Fx.w,rc8Fx.h);
check('RC8 nested contour split by dimension lines recovered as one contour',()=>(rc8Q.interior||[]).length===1&&Math.abs(rc8Area(rc8Q.interior[0].points)/rc8Area(rc8Fx.truth.inner)-1)<.08);
check('RC8 nested floor cells are not reported as openings',()=>rc8Q.holes.length===1&&Math.abs(rc8Area(rc8Q.holes[0].points)/rc8Area(rc8Fx.truth.triangle)-1)<.15);
check('RC8 opening touched by a leader has no slit',()=>removeNecks(rc8Q.holes[0].points,null,rc8Fx.w,rc8Fx.h,180).removed===0&&simpleLoop(rc8Q.holes[0].points));
check('RC8 unannotated control gives the same interpretation',()=>{const f=nestedAnnotatedFixture(false),q=trace100(f.gray,f.w,f.h);return q.holes.length===1&&(q.interior||[]).length===1});
check('RC8 plate with holes but no nested contour reports none',()=>{const f=reliabilityFixture('many'),q=trace100(f.gray,f.w,f.h);return (q.interior||[]).length===0&&q.holes.length>=10});
check('RC8 nested contour compiles to a buildable plan',()=>{const d=create100(rc8Q,100,5);d.holes.forEach(h=>{if(h.nested){h.mode='pocket';h.enabled=true}});return !!compile100(d)});
const rc9Truth=(()=>{const p=[];for(let x=0;x<=48;x+=2)p.push([x,0]);for(let i=1;i<12;i++){const a=-Math.PI/2+i*Math.PI/24;p.push([48+12*Math.cos(a),12+12*Math.sin(a)])}for(let y=12;y<=60;y+=2)p.push([60,y]);for(let x=58;x>0;x-=2)p.push([x,60]);for(let y=58;y>0;y-=2)p.push([0,y]);return p})();
const rc9Kinked={start:[0,0],segments:[{kind:'line',end:[47,0]},(()=>{const c=[47.6,12.4],r=12.2,a0=Math.atan2(0-c[1],47-c[0]),a1=Math.atan2(13-c[1],60-c[0]),sw=a1-a0;return {kind:'arc',center:c,radius:r,startAngle:a0,sweep:sw,mid:[c[0]+r*Math.cos(a0+sw/2),c[1]+r*Math.sin(a0+sw/2)],end:[60,13]}})(),{kind:'line',end:[60,60]},{kind:'line',end:[0,60]},{kind:'line',end:[0,0]}]};
check('RC9 near-tangent fillet rebuilt with exact tangency',()=>{const q=tangentize(rc9Kinked,rc9Truth,1.5),k=junctionKinks(q);return q.tangentFixes===1&&k.every(a=>a<.005)&&q.maxDeviation<4.2});
check('RC9 deliberate sharp corners are not tangentized',()=>{const sq={start:[0,0],segments:[{kind:'line',end:[40,0]},{kind:'line',end:[40,40]},{kind:'line',end:[0,40]},{kind:'line',end:[0,0]}]};return tangentize(sq,[[0,0],[40,0],[40,40],[0,40]],1)===sq});
check('RC9 runs test rejects a flat arc replacing a side and its corners',()=>{const p=[];for(let x=0;x<=60;x+=2)p.push([x,0]);for(let y=2;y<=30;y+=2)p.push([60,y]);for(let x=58;x>=0;x-=2)p.push([x,30]);for(let y=28;y>0;y-=2)p.push([0,y]);const f=fitEngineeringProfile(p,1);return !f.segments||f.segments.every(s=>s.kind==='line')});
check('RC10 JFIF and JPE files accepted as JPEG',()=>imageType('poza.JFIF','image/jpeg')==='image/jpeg'&&imageType('a.jfif','')==='image/jpeg'&&imageType('a.jpe','image/pjpeg')==='image/jpeg'&&imageType('a.jfif','image/png')===null);
check('RC6 uniform thin drawing not promoted as thick layer',()=>{const g=new Uint8Array(10000).fill(255);for(let x=10;x<90;x++)g[50*100+x]=0;return lineWeightLayer(g,100,100,120,1).retained===0});
check('RC6 material IoU distinguishes a missing hole',()=>{const {truth}=semanticFixture(false);return materialIoU(truth,truth)===1&&materialIoU(truth,{...truth,holes:[]})<.97});
check('RC6 annotation layer recovers two circles with ground-truth material IoU',()=>{const f=semanticFixture(),l=lineWeightLayer(f.gray,f.w,f.h,120,1),q=traceRC4(l.gray,f.w,f.h,120,2,false,true);return q.holes.length===2&&q.holes.every(h=>h.circle)&&materialIoU(f.truth,q)>.90});
check('RC6 semantic selection rejects loss of recognized hole',()=>{const f=semanticFixture(false),q=traceRC4(f.gray,f.w,f.h,120,2,false,true);return !chooseSemanticCandidate(q,{...q,holes:[]},{retained:.7,removed:100}).accept});

const sheetRaster=()=>{const w=480,h=340,g=new Uint8Array(w*h).fill(255),rect=(x0,y0,x1,y1,s)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(!s||x<x0+s||x>x1-s||y<y0+s||y>y1-s)g[y*w+x]=0};rect(12,12,467,327,3);rect(300,260,467,327,2);rect(160,110,300,200,3);return {g,w,h}};
check('RC11 drawing-sheet frame and title block are removed before tracing',()=>{const f=sheetRaster(),q=trace100(f.g,f.w,f.h),b=q.box;return b&&b.w<170&&b.h<120&&Math.abs(b.x-160)<8&&Math.abs(b.y-110)<8&&q.warnings.some(x=>/title block/.test(x))});
const cubeV=[0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1],cubeF=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],cubeOBJ=(s=1)=>cubeV.reduce((a,v,i)=>i%3?a:a+'v '+cubeV[i]*s+' '+cubeV[i+1]*s+' '+cubeV[i+2]*s+'\n','')+cubeF.map(f=>'f '+f.map(i=>i+1).join(' ')).join('\n');
check('RC12 OBJ scan parses quads into a closed mesh with exact volume',()=>{const st=meshStats(parseOBJ(cubeOBJ(10)));return st.triangles===12&&st.watertight&&Math.abs(st.volume-1000)<1e-6&&Math.abs(st.area-600)<1e-6});
check('RC12 open scan is reported, not certified',()=>{const P=parseOBJ(cubeOBJ().split('\n').slice(0,-1).join('\n')),st=meshStats(P);return !st.watertight&&st.openEdges===4&&st.volume===null});
check('RC12 binary STL round-trips and ASCII STL parses',()=>{const P=parseOBJ(cubeOBJ(5)),B=parseSTL(writeSTL(P));const a='solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid',A=parseSTL(new TextEncoder().encode(a).buffer);return B.length===P.length&&B.every((v,i)=>Math.abs(v-P[i])<1e-6)&&A.length===9&&A[3]===1});
check('RC12 PLY ascii and binary meshes parse; point clouds are refused',()=>{const h=f=>'ply\nformat '+f+' 1.0\nelement vertex 4\nproperty float x\nproperty float y\nproperty float z\nelement face 2\nproperty list uchar int vertex_indices\nend_header\n';const asc=new TextEncoder().encode(h('ascii')+'0 0 0\n1 0 0\n1 1 0\n0 1 0\n3 0 1 2\n3 0 2 3\n').buffer;
 const hb=new TextEncoder().encode(h('binary_little_endian')),buf=new ArrayBuffer(hb.length+48+26),dv=new DataView(buf);new Uint8Array(buf).set(hb);[0,0,0,1,0,0,1,1,0,0,1,0].forEach((v,i)=>dv.setFloat32(hb.length+4*i,v,true));let o=hb.length+48;for(const f of [[0,1,2],[0,2,3]]){dv.setUint8(o++,3);for(const i of f){dv.setInt32(o,i,true);o+=4}}
 const pts=new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n').buffer;let refused=false;try{parsePLY(pts)}catch{refused=true}const a=parsePLY(asc),b=parsePLY(buf);return a.length===18&&b.length===18&&a.every((v,i)=>v===b[i])&&refused});
check('RC12 two-point and overall-size scaling give real millimetres on the bed',()=>{const P=parseOBJ(cubeOBJ(2)),k=scaleFromPoints([0,0,0],[2,0,0],50),T=transformScan(P,{scale:k}),st=meshStats(T);return k===25&&Math.abs(st.size[0]-50)<1e-4&&Math.abs(st.min[2])<1e-6&&Math.abs(st.min[0]+25)<1e-4&&Math.abs(st.volume-125000)<1e-1});
check('RC12 Y-up scans become Z-up without mirroring',()=>{const P=parseOBJ(cubeOBJ().replace(/^v (\S+) (\S+) (\S+)$/gm,(m,x,y,z)=>'v '+x+' '+(y*3)+' '+z)),T=transformScan(P,{up:'y'}),b=meshStats(T);return Math.abs(b.size[2]-3)<1e-6&&b.watertight&&Math.abs(b.volume-3)<1e-6&&meshStats(P).volume===b.volume});
check('RC12 scan input rejects bad scale, unknown formats and dangling faces',()=>{const bad=f=>{try{f();return false}catch{return true}};return bad(()=>scaleFromPoints([0,0,0],[0,0,0],10))&&bad(()=>scaleFromPoints([0,0,0],[1,0,0],0))&&bad(()=>parseScan('a.fbx',new ArrayBuffer(4)))&&bad(()=>parseOBJ('v 0 0 0\nf 1 2 3'))&&bad(()=>transformScan(new Float32Array(9),{scale:-1}))});
// RC13 photo scan: ground truth from ray-traced photos of known solids on the printed mat.
const psOpt={w:420,h:315,f:370},psCyl=psCylinder(25,40),psBx=psBox(40,30,30),psRun=async o=>{try{const r=await photoReconstruct(psOrbit(o,12,psOpt),{height:70});return {...r,st:meshStats(r.positions)}}catch(e){return {error:e.message}}};
const psC=await psRun(psCyl),psB=await psRun(psBx);let psWhite;try{await photoReconstruct(psOrbit(psCyl,6,{...psOpt,color:[236,234,229]}),{height:70});psWhite='built'}catch(e){psWhite=e.message}
let psFew;try{await photoReconstruct(psOrbit(psCyl,2,psOpt).slice(0,3),{height:70});psFew='built'}catch(e){psFew=e.message}
check('RC13 mat codes stay distinct under rotation and the printable mat carries every marker',()=>{const svg=matSVG();return CODES.length===MARKERS.length&&new Set(CODES).size===CODES.length&&/width="210mm"/.test(svg)&&/100 mm/.test(svg)});
check('RC13 all mat markers are decoded with sub-pixel corners in a rendered photo',()=>{const p=psRender(psCyl,{...psOpt,az:20,el:75}),ms=detectMarkers(toGray(p.rgba,p.w,p.h),p.w,p.h);return ms.length===8&&new Set(ms.map(m=>m.id)).size===ms.length});
check('RC13 shared focal length is recovered from mat homographies within 3 %',()=>!psC.error&&Math.abs(psC.report.focal35-370/420*36)/(370/420*36)<.03&&psC.report.rms<1);
check('RC13 camera pose from the mat places the camera at the true position',()=>{const p=psRender(psCyl,{...psOpt,az:40,el:45}),H0=viewHomography(detectMarkers(toGray(p.rgba,p.w,p.h),p.w,p.h)),s=Math.max(p.w,p.h),H=[[1/s,0,-p.w/2/s],[0,1/s,-p.h/2/s],[0,0,1]].map(r=>[0,1,2].map(j=>r.reduce((a,v,k)=>a+v*H0[k][j],0))),f=estimateFocal([H]),c=poseFromH(H,f),C=[0,1,2].map(i=>-(c.R[0][i]*c.t[0]+c.R[1][i]*c.t[1]+c.R[2][i]*c.t[2]));return Math.hypot(...C.map((v,i)=>v-p.C[i]))<.03*380});
check('RC13 cylinder reconstructed in real mm: closed mesh, size and volume near ground truth',()=>{if(psC.error)return false;const z=psC.st.size;return psC.st.watertight&&z.every((v,i)=>v>=psCyl.size[i]*.97&&v<=psCyl.size[i]*1.18)&&psC.st.volume/psCyl.volume>.98&&psC.st.volume/psCyl.volume<1.2});
check('RC13 box reconstructed in real mm: closed mesh, size and volume near ground truth',()=>{if(psB.error)return false;const z=psB.st.size;return psB.st.watertight&&z.every((v,i)=>v>=psBx.size[i]*.97&&v<=psBx.size[i]*1.2)&&psB.st.volume/psBx.volume>.98&&psB.st.volume/psBx.volume<1.3});
check('RC13 photo scan refuses too few photos and paper-white objects instead of inventing a shape',()=>/at least 4/.test(psFew)&&psWhite!=='built');
// RC14 quick scan: synthetic top and side photos of known shapes (dark object, light table, soft shadow).
const {quickScan}=await import('./quick-scan-100.mjs');
const qsImg=(w,h,inside)=>{const rgba=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=4*(y*w+x),o=inside(x,y),sh=!o&&inside(x-6,y-4);const v=o?45:sh?185:228;rgba[i]=v;rgba[i+1]=v;rgba[i+2]=v-4;rgba[i+3]=255}return {rgba,w,h}};
// box 80 x 40 x 30: top view rotated 25 deg, 4 px/mm; side view 3 px/mm
const qsA=25*Math.PI/180,qsTop=qsImg(640,480,(x,y)=>{const u=(x-320)*Math.cos(qsA)+(y-240)*Math.sin(qsA),v=-(x-320)*Math.sin(qsA)+(y-240)*Math.cos(qsA);return Math.abs(u)<=160&&Math.abs(v)<=80}),qsSide=qsImg(480,360,(x,y)=>x>=120&&x<360&&y>=200&&y<290);
const qsBox=quickScan({top:qsTop,side:qsSide},{length:80,round:0}),qsBoxSt=meshStats(qsBox.positions);
// wedge: side profile 10 mm high at x=0 rising to 40 mm at x=100; top outline a trapezoid wide where the side is high
const qsWT=qsImg(600,400,(x,y)=>x>=100&&x<500&&Math.abs(y-200)<=40+60*(x-100)/400),qsWS=qsImg(600,400,(x,y)=>x>=100&&x<500&&y<300&&y>=300-(40-30*(x-100)/400)*4);
const qsW=quickScan({top:qsWT,side:qsWS},{length:100,round:0.5}),qsWSt=meshStats(qsW.positions);
let qsBlank;try{quickScan({top:qsImg(300,200,()=>false),side:qsSide});qsBlank='built'}catch(e){qsBlank=e.message}
check('RC14 quick scan: box from top + side photos keeps the proportions and gives a closed printable mesh',()=>{const z=qsBoxSt.size;return qsBoxSt.watertight&&Math.abs(z[0]-80)<2&&Math.abs(z[1]-40)<2&&Math.abs(z[2]-30)<2&&Math.abs(qsBoxSt.volume/96000-1)<.08});
check('RC14 quick scan: side profile orientation is matched automatically and rounding stays inside the silhouettes',()=>{const z=qsWSt.size;return qsWSt.watertight&&qsW.report.flipped===true&&z[2]<=40.8&&z[2]>33&&Math.abs(z[1]-50)<2&&qsWSt.volume<95000*1.03&&qsWSt.volume>95000*.5});
// RC15 front profile: same 80 x 40 x 30 box seen from the front as a gable (30 mm at the centre, 10 mm at both sides) -> volume 80 * 40 * (10+30)/2 = 64000
const qsFront=qsImg(400,300,(x,y)=>x>=100&&x<300&&y<250&&y>=250-(10+20*(1-Math.abs(x-200)/100))*5);
const qsF=quickScan({top:qsTop,side:qsSide,front:qsFront},{length:80}),qsFSt=meshStats(qsF.positions);
check('RC15 quick scan: a front photo measures the cross-section (gable box volume and height near truth, no assumed rounding)',()=>qsFSt.watertight&&qsF.report.front&&qsF.report.rounding===0&&Math.abs(qsFSt.volume/64000-1)<.08&&Math.abs(qsFSt.size[2]-30)<2.5&&Math.abs(qsFSt.size[1]-40)<2&&!qsF.report.warnings.length);
check('RC14 quick scan refuses a photo with no object instead of inventing one',()=>/No dark object/.test(qsBlank));
// RC16 photogrammetry: 24 ray-traced photos (no markers) of a textured box with a top pocket on a textured table, known cameras.
const {pocketBox:pgBox,orbitViews:pgOrbit}=await import('./pg-fixture-100.mjs'),{grayImage:pgGray,reconstructSparse:pgSparse}=await import('./sfm-100.mjs'),{reconstructDense:pgDense}=await import('./mvs-100.mjs'),{photogrammetry:pgRun,exifFocal35}=await import('./photogrammetry-100.mjs');
const pgObj=pgBox(),pgV=pgOrbit(pgObj,{n:24,els:[40],dist:200}),pgG=pgV.map(v=>pgGray(v.rgba,v.w,v.h)),pgSp=pgSparse(pgG,{f0:.7});
const pgCentre=c=>[0,1,2].map(j=>-(c.R[0][j]*c.t[0]+c.R[1][j]*c.t[1]+c.R[2][j]*c.t[2])),pgPairErr=(()=>{const A=[],B=[];pgSp.cams.forEach((c,i)=>{if(c){A.push(pgCentre(c));B.push(pgV[i].eye)}});const d=(P,i,j)=>Math.hypot(P[i][0]-P[j][0],P[i][1]-P[j][1],P[i][2]-P[j][2]);let ra=0,rb=0;for(let i=1;i<A.length;i++){ra+=d(A,0,i);rb+=d(B,0,i)}const k=rb/ra;let e=0,n=0;for(let i=0;i<A.length;i++)for(let j=i+1;j<A.length;j++){e+=Math.abs(d(A,i,j)*k-d(B,i,j));n++}return e/n})();
const pgD=pgDense(pgG,pgSp,{length:60}),pgSt=meshStats(pgD.positions),pgIn=(x,y,z)=>{const P=pgD.positions;let c=0;for(let i=0;i<P.length;i+=9){const den=(P[i+4]-P[i+7])*(P[i]-P[i+6])+(P[i+6]-P[i+3])*(P[i+1]-P[i+7]);if(Math.abs(den)<1e-12)continue;const l1=((P[i+4]-P[i+7])*(x-P[i+6])+(P[i+6]-P[i+3])*(y-P[i+7]))/den,l2=((P[i+7]-P[i+1])*(x-P[i+6])+(P[i]-P[i+6])*(y-P[i+7]))/den,l3=1-l1-l2;if(l1<0||l2<0||l3<0)continue;if(l1*P[i+2]+l2*P[i+5]+l3*P[i+8]>z)c++}return c%2===1};
const pgM=pgSt.min;let pgFew;try{pgRun(pgG.slice(0,5));pgFew='built'}catch(e){pgFew=e.message}
check('RC16 photogrammetry places every photo without markers: sub-pixel reprojection, lens found from a 12 % wrong guess, camera layout within 0.5 mm',()=>pgSp.report.registered===24&&pgSp.report.rmsPx<.3&&Math.abs(pgSp.f/.8-1)<.03&&pgPairErr<.5);
check('RC16 photogrammetry dense stage: closed mesh with the true proportions (60 x 40 x 30 within 6 %)',()=>pgSt.watertight&&Math.abs(pgSt.size[0]-60)<.5&&Math.abs(pgSt.size[1]/40-1)<.06&&Math.abs(pgSt.size[2]/30-1)<.06&&Math.abs(pgSt.volume/(pgObj.volume)-1)<.15);
check('RC16 photogrammetry recovers the hollow a silhouette method fills (pocket empty, floor and walls solid)',()=>!pgIn(pgM[0]+30,pgM[1]+20,pgM[2]+22)&&pgIn(pgM[0]+30,pgM[1]+20,pgM[2]+6)&&pgIn(pgM[0]+55,pgM[1]+20,pgM[2]+22));
check('RC16 photogrammetry refuses too few photos; EXIF 35 mm focal length is read from JPEG bytes',()=>{const b=new Uint8Array([0xff,0xd8,0xff,0xe1,0,40,0x45,0x78,0x69,0x66,0,0,0x49,0x49,42,0,8,0,0,0,1,0,0x69,0x87,4,0,1,0,0,0,26,0,0,0,0,0,0,0,1,0,0x05,0xa4,3,0,1,0,0,0,26,0,0,0,0,0,0,0,0xff,0xd9]);return /At least 8/.test(pgFew)&&exifFocal35(b.buffer)===26});
// RC17 guided capture logic
const gMod=await import('./capture-guide-100.mjs'),{createGuide,lapVar:gLap}=gMod;
check('RC17 guided capture: refuses a wrong tilt, blur and motion, then takes exactly one photo per 15° on the low round and per 30° on the high round',()=>{const g=createGuide();let t=0,n=0;const u=(h,ld,o={})=>{t+=200;const s=g.update({heading:h,lookDown:ld,sharp:100,motion:1,now:t,...o});if(s.ready)n++;return s};
 const a=u(0,10),b=u(0,35,{motion:20}),c=u(0,35,{sharp:1});if(a.ready||a.arrow!=='up'||b.ready||c.ready||n)return false;for(let h=0;h<=370;h+=2)u(h,35);const r1=n,ring=g.state().ring;for(let h=360;h<=730;h+=2)u(h,60);return r1===24&&ring===1&&n===36&&g.state().done});
check('RC26 walk-around auto shutter: shoots only sharp, changed views, at most one per gap, fills the ring from the compass and stops at the cap',()=>{const {createAutoShutter}=gMod;const s=createAutoShutter({maxShots:60});let t=0,n=0;const u=o=>{t+=150;const r=s.update({sharp:100,motion:2,change:10,heading:0,now:t,...o});if(r.ready)n++;return r};
 u({});const blur=u({sharp:20}),still=u({change:1}),fast=u({motion:40});if(n!==1||blur.ready||still.ready||fast.ready||!/steadier/.test(blur.msg)||!/Slower/.test(fast.msg))return false;
 let tt=0;for(let h=0;h<=360;h+=3){tt+=150;s.update({sharp:100,motion:2,change:10,heading:h,now:t+=150})}const st=s.state();
 const s2=createAutoShutter({maxShots:5});let n2=0;for(let k=0;k<40;k++)if(s2.update({sharp:100,motion:2,change:10,now:k*500}).ready)n2++;
 return st.count>=35&&st.count<=45&&st.full&&n2===5&&/Enough/.test(s2.update({sharp:100,change:10,now:1e6}).msg)});
check('RC25 walk guide keeps shooting with a jittery compass (±7°) and an uneven tilt, one photo per new slot',()=>{const g=createGuide();let t=0,n=0,r=1;for(let h=0;h<=372;h+=2){r=(r*16807)%2147483647;t+=200;const j=(r/2147483647-.5)*14;if(g.update({heading:(h+j+360)%360,lookDown:35+j,sharp:100,motion:1,now:t,change:20}).ready)n++}return n>=22&&n<=24});
check('RC17 guided capture tells the walking direction once it is known, and works without a compass by waiting for the view to change',()=>{const g=createGuide();let t=0;const u=h=>{t+=700;return g.update({heading:h,lookDown:35,sharp:100,motion:1,now:t})};u(100);u(108);u(115);const s=u(118);
 const g2=createGuide();let n=0;for(let i=0;i<10;i++){t+=700;if(g2.update({sharp:100,motion:1,change:i%2?20:3,now:t}).ready)n++}
 const W=64,img=new Float32Array(W*W).map((_,i)=>((i%W>>2)+(i/W>>2))%2*200),bl=img.map((v,i)=>(img[i-1]??v)/3+v/3+(img[i+1]??v)/3);return s.arrow==='right'&&/right/.test(s.msg)&&n===6&&gLap(img,W,W)>2*gLap(bl,W,W)});
// RC19 dimensions drawn in the part line weight / in another colour
const {dimDrawing}=await import('./dim-fixture-100.mjs'),{removeDimensions,colourLayer}=await import('./annotation-filter-100.mjs'),{progressiveTrace:dimTrace}=await import('./drawing-progressive-100.mjs');
const dimOk=q=>Math.abs(q.box.w-297)<=4&&Math.abs(q.box.h-197)<=4&&q.holes.length===1&&!!q.holes[0].circle;
check('RC19 same-weight dimensions: the plain trace swallows them, the filter removes arrows, extension lines and labels and the part comes out 300 x 200 with its hole',()=>{const d=dimDrawing({leader:true}),raw=dimTrace(d.gray,d.w,d.h,{semantic:false}),q=dimTrace(d.gray,d.w,d.h,{});return raw.box.w>340&&dimOk(q)&&q.dimensionFilter===3&&q.alternatives.some(a=>a.box.w>340)});
check('RC19 same-weight dimensions at 2 px and 5 px strokes',()=>[2,5].every(sw=>{const d=dimDrawing({sw});return dimOk(dimTrace(d.gray,d.w,d.h,{}))}));
check('RC19 coloured dimensions: the part is traced from the black ink, other colours can be chosen',()=>{const d=dimDrawing({colour:[30,90,220],leader:true}),c=colourLayer(d.rgba,d.w,d.h,'auto'),b=colourLayer(d.rgba,d.w,d.h,'blue'),all=colourLayer(d.rgba,d.w,d.h,'all');return c.used==='black'&&c.groups.map(g=>g.key).sort().join()==='black,blue'&&b.used==='blue'&&all.used==='all'&&dimOk(dimTrace(c.gray,d.w,d.h,{}))});
check('RC19 a line meeting a circle tangentially is not taken for an arrowhead',()=>{const d=dimDrawing({dims:false,tangent:true}),r=removeDimensions(d.gray,d.w,d.h,{threshold:128});return r.dimensions===0&&r.gray===d.gray});
check('RC19 filter leaves a drawing without arrowheads untouched',()=>{const d=dimDrawing({}),g=Uint8Array.from(d.gray);for(let y=0;y<d.h;y++)for(let x=0;x<d.w;x++)if(y>322||x>452)g[y*d.w+x]=255;const r=removeDimensions(g,d.w,d.h,{threshold:128});return r.dimensions===0&&r.gray===g});
// RC20 isometric drawing -> 3D
const iso=await import('./isometric-100.mjs'),{validateProgram:isoValidate}=await import('./drawing-program-100.mjs');
const isoAx=(()=>{const c=Math.cos(Math.PI/6),s=.5,k=3,O=[400,500];return iso.axesFrom({O,X:{point:[O[0]+70*k*c,O[1]+70*k*s],length:70},Y:{point:[O[0]-40*k*c,O[1]+40*k*s],length:null},Z:{point:[O[0],O[1]-15*k],length:15}})})();
check('RC20 isometric: axes from three marked edges, clicks on z, y and x faces map back to true mm (round trip < 0.01 mm)',()=>[[12,7,15,'z'],[30,40,22,'y'],[70,13,9,'x']].every(([x,y,z,n])=>{const at=n==='z'?z:n==='y'?y:x,q=iso.fromPlane(iso.toPlane(isoAx,iso.project(isoAx,[x,y,z]),{n,at}),{n,at});return Math.hypot(q[0]-x,q[1]-y,q[2]-z)<.01})&&/almost parallel/.test((()=>{try{iso.axesFrom({O:[0,0],X:{point:[100,0],length:10},Y:{point:[100,1],length:10},Z:{point:[0,-100],length:10}})}catch(e){return e.message}})()));
check('RC20 isometric: a hole rim (3 clicks on its ellipse) gives the true centre and diameter; a 3-point arc gives a true semicircle',()=>{const P=[0,1,2].map(i=>iso.toPlane(isoAx,iso.project(isoAx,[10+8*Math.cos(i*2),20+8*Math.sin(i*2),15]),{n:'z',at:15})),C=iso.circle3(...P),arc=iso.arcPoints([0,40],[-20,20],[0,0]);return Math.hypot(C.c[0]-10,C.c[1]-20)<.01&&Math.abs(C.r-8)<.01&&arc.every(p=>Math.abs(Math.hypot(p[0],p[1]-20)-20)<1e-6)&&Math.min(...arc.map(p=>p[0]))<-19.9});
check('RC20 isometric features become a valid CAD plan (prisms on z / y / x faces, union, vertical hole cut)',()=>{const F=[{kind:'prism',plane:'z',from:0,to:15,path:[{pt:[0,0]},{pt:[70,0]},{pt:[70,40]},{pt:[0,40]},{mid:[-20,20],pt:[0,0]}]},{kind:'prism',plane:'y',from:40,to:50,path:[{pt:[25,15]},{pt:[40,15]},{pt:[40,40]}]},{kind:'prism',plane:'x',from:70,to:80,path:[{pt:[0,0]},{pt:[40,0]},{pt:[40,10]},{pt:[0,10]}]},{kind:'hole',from:0,to:15,centre:[10,20],d:16}],p=isoValidate(iso.isoProgram(F)),ops=p.steps.map(s=>s.op);
 return ops.filter(o=>o==='extrude').length===3&&ops.filter(o=>o==='rotate').length===3&&ops.includes('cut')&&p.steps.find(s=>s.op==='extrude').points.length>10&&/at least one solid/.test((()=>{try{iso.isoProgram([F[3]])}catch(e){return e.message}})())});
// RC21 turntable: phone still, the object turned in place on a plain dark desk (a textured wall behind stays still)
{const {pocketBox:tpb,renderTurntable:trt}=await import('./pg-fixture-100.mjs'),{grayImage:tgi,staticMask:tsm}=await import('./sfm-100.mjs'),{photogrammetry:tpg}=await import('./photogrammetry-100.mjs'),tob=tpb(),TV=Array.from({length:24},(_,i)=>trt(tob,{rot:i*15,dist:170})),TG=TV.map(v=>tgi(v.rgba,v.w,v.h));
check('RC21 turntable: the still background (desk and textured wall) is masked out, only the turning object remains',()=>{const m=tsm(TG),w=m.w;let wall=0,obj=0;for(let x=0;x<w;x+=4){wall+=m.mask[20*w+x];obj+=m.mask[180*w+x]}return m.moving>.02&&m.moving<.4&&wall===0&&obj>0});
check('RC21/RC22 turntable guide: waits for the turn, asks to let go while the object moves, tolerates a hand-held phone but refuses one pointed away, then fills 24 slots',()=>{const g=createGuide({turntable:true});let t=0;const u=o=>{t+=700;return g.update({sharp:100,motion:1,change:20,heading:123,lookDown:5,...o,now:t})};
 const a=u({}),b=u({change:3}),c=u({motion:20}),d=u({bgShift:60}),e=u({bgShift:15});let n=2;for(let i=0;i<40&&!g.state().done;i++)if(u({}).ready)n++;return a.ready&&/Turn the object/.test(b.msg)&&/Let go/.test(c.msg)&&/hand out of the picture/.test(d.msg)&&e.ready&&n===24&&g.state().done});
check('RC21 turntable: 24 photos of an object turned in front of a still camera give the true shape (60 × 40 × 30 mm, volume within 10 %)',()=>{const r=tpg(TG,{f0:.72,length:60,turntable:true}),st=meshStats(r.positions),[x,y,z]=st.size;return r.report.registered>=20&&st.watertight&&Math.abs(x-60)<1.5&&Math.abs(y-40)<3&&Math.abs(z-30)<3&&Math.abs(st.volume-61200)<6120});
check('RC22 hand-held turntable: phone shaking by up to ±6 mm in the hand, textured wall behind: photos are aligned on the background, the object still comes out 60 × 40 × 30 mm',()=>{const G=Array.from({length:24},(_,i)=>{const v=trt(tob,{rot:i*15,dist:170,shake:6});return tgi(v.rgba,v.w,v.h)}),r=tpg(G,{f0:.72,length:60,turntable:true}),st=meshStats(r.positions),[x,y,z]=st.size;return r.report.aligned>=20&&r.report.registered>=20&&st.watertight&&Math.abs(x-60)<1.5&&Math.abs(y-40)<3&&Math.abs(z-30)<3&&Math.abs(st.volume-61200)<6120});
check('RC21 turntable: a plain object with no texture is refused with advice instead of a made-up shape',()=>{const fo=tpb(50,30,30,0,0,0);fo.flat=true;const G=Array.from({length:12},(_,i)=>{const v=trt(fo,{rot:i*15,dist:170,w:320,h:240});return tgi(v.rgba,v.w,v.h)});try{tpg(G,{f0:.72,turntable:true});return false}catch(e){return /texture/.test(e.message)}})}
// RC24 hand-held turntable shutter: hand shake is not a turn, a hand in the picture blocks the photo
{const {pocketBox:apb,renderTurntable:art}=await import('./pg-fixture-100.mjs'),{alignedChange:acg}=await import('./capture-guide-100.mjs'),ao=apb(),fr=(rot,shake,hand)=>{const v=art(ao,{rot,dist:170,shake,w:160,h:120}),G=new Float32Array(160*120);for(let i=0;i<G.length;i++)G[i]=v.rgba[4*i]*.299+v.rgba[4*i+1]*.587+v.rgba[4*i+2]*.114;if(hand)for(let y=50;y<120;y++)for(let x=120;x<160;x++)if((x-150)**2/400+(y-100)**2/900<1)G[y*160+x]=180;return G},b0=fr(0,0);
check('RC24 turntable shutter: ±6 mm hand shake reads below the 6.5 % turn threshold, a 15° turn above it, a hand at the edge blocks the photo',()=>{const sh=acg(fr(1e-9,6),b0,160,120),t=acg(fr(15,6),b0,160,120),hd=acg(fr(15,3,true),b0,160,120);return sh.centre<6.5&&sh.border<2.5&&t.centre>6.5&&t.border<2.5&&hd.border>2.5})}
console.table(checks);if(checks.some(x=>!x[1]))process.exitCode=1;