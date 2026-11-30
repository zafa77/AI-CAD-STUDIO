import {schema,defaults,validate,gearPoints,parseLocal} from './spec.mjs';
const checks=[];
function check(name,fn){try{if(!fn())throw Error("assertion failed");checks.push([name,true])}catch(e){checks.push([name,false,String(e)])}}
for(const type of Object.keys(schema))check("defaults "+type,()=>validate(defaults(type)).type===type);
check("bad bore",()=>{try{validate({type:"washer",params:{diameter:10,bore:12,height:2}});return false}catch{return true}});
check("unknown parameter",()=>{try{validate({type:"block",params:{length:2,width:2,height:2,evil:1}});return false}catch{return true}});
check("gear points",()=>gearPoints(defaults("gear").params).every(p=>p.every(Number.isFinite)));
check("Romanian prompt",()=>parseLocal("roata dintata 24 dinti modul 2 unghi de presiune 20 grosime 12 alezaj 10").spec.params.bore===10);
check("missing params",()=>!!parseLocal("gear 24 teeth").question);
check("edit",()=>parseLocal("grosime la 20",defaults("gear")).spec.params.height===20);
check("flange overlaps",()=>{try{validate({type:"flange",params:{...defaults("flange").params,pcd:87}});return false}catch{return true}});
check("gear diameter",()=>parseLocal("gear 24 teeth outer diameter 52 pressure angle 20 thickness 12 bore 10").spec.params.module===2);
check("negative dimensions",()=>!!parseLocal("grosime -20",defaults("gear")).question);
check("unsupported feature",()=>!!parseLocal("adauga un canal de pana",defaults("gear")).question);
check("unsupported edit",()=>!!parseLocal("make it stronger",defaults("gear")).question);
check("unsupported hole count",()=>!!parseLocal("placa 100x60x10 5 gauri diametru gauri 8 margine 12").question);
check("gear polygon radii",()=>{const p=defaults("gear").params,r=gearPoints(p).map(q=>Math.hypot(...q));return Math.abs(Math.max(...r)-p.module*(p.teeth+2)/2)<1e-8&&Math.abs(Math.min(...r)-p.module*(p.teeth-2.5)/2)<1e-8});
console.table(checks);if(checks.some(x=>!x[1]))process.exitCode=1;