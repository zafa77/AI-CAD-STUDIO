import {validatePlaced,poses,partCount} from './placement-0910.mjs';
export function removeSelected(spec,index){
 if(!spec||!Number.isInteger(index)||index<0||index>=partCount(spec))throw Error('Select a body first.');
 if(partCount(spec)===1)return null;
 const ops=spec.ops.filter((_,i)=>i!==index).map((o,i)=>({...o,op:i?'body':'base'}));
 const placements=poses(spec).filter((_,i)=>i!==index);
 return validatePlaced({type:'custom',params:{},ops,placements});
}
export function projectSpec(spec){return spec===null?null:validatePlaced(spec)}
