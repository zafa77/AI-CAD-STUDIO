import {step,validateProgram} from './program-090.mjs';
// Explicit conceptual model. Not a neural generation and not a manufacturable vehicle.
export function geometricCar(){
 const steps=[step('s1','box',[120,60,20]),step('s2','translate',[0,0,16],['s1']),
 step('s3','box',[64,48,23]),step('s4','translate',[-8,0,35],['s3']),step('s5','add',[],['s2','s4']),
 step('s6','cylinder',[30,10]),step('s7','rotate',[90,0,0,0,1,0,0],['s6']),
 step('s8','translate',[-40,-31,15],['s7']),step('s9','translate',[40,-31,15],['s7']),
 step('s10','translate',[-40,41,15],['s7']),step('s11','translate',[40,41,15],['s7']),
 step('s12','compound',[],['s5','s8','s9','s10','s11'])];
 return validateProgram({type:'program',params:{},steps,result:'s12'});
}
export function conceptualRequest(input){
 const t=String(input).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 const bare=t.replace(/^(?:(?:vreau|vreu|genereaza|creeaza|creaza|create|generate|make|build)\s+)?(?:(?:un|o|a|an)\s+)?/,'');
 if(!/^(?:masina|automobil|car|vehicle)(?: (?:din forme geometrice|din forme simple|din primitive|from geometric shapes|from primitives|using geometric shapes))?$/.test(bare))return null;
 return {spec:geometricCar(),route:'smart',notes:'Conceptual car, not AI output. Assumed dimensions: 120 × 82 × 58 mm overall; 4 wheels Ø30 × 10 mm; simplified body and cabin. Edit CAD operations to customize.'};
}
