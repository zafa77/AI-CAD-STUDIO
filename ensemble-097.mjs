export const localModels={fast:'Qwen3-1.7B-q4f16_1-MLC',strong:'Qwen3-4B-q4f16_1-MLC',coder:'Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC'};
// Download size in GB: sum of the files in each mlc-ai model repository on Hugging Face (checked December 2026).
export const modelDownloads={fast:1,strong:2.3,coder:1.8};
export const ensembleOrder=['coder','strong','fast'];
// Deliberately limited objective requirements: only explicit overall dimensions in XYZ order.
export function overallDimensions(prompt){const t=String(prompt).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d),(\d)/g,'$1.$2');const m=t.match(/(?:overall(?: dimensions| size)?|dimensiuni(?:le)? totale|gabarit)\s*(?:de|of|:|=)?\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm\b/);return m?m.slice(1).map(Number):null}
export function evaluateCandidate(prompt,quality,problems=[]){if(!quality||!Array.isArray(quality.bounds)||quality.bounds.length!==3||quality.bounds.some(x=>!Number.isFinite(x)||x<=0)||quality.volume===null||!Number.isFinite(quality.volume)||quality.volume<=0||quality.topology==='failed')throw Error('Candidate lacks valid positive solid geometry');
 const target=overallDimensions(prompt),errors=target?target.map((x,i)=>Math.abs(x-quality.bounds[i])):null;
 if(errors&&errors.some((d,i)=>d>Math.max(.5,target[i]*.005)))throw Error('Overall XYZ mismatch: expected '+target.join(' × ')+' mm; measured '+quality.bounds.map(x=>x.toFixed(2)).join(' × ')+' mm.');
 return {score:(quality.topology==='passed'?10:0)+(target?20:0)-5*problems.length,checked:target?'Explicit overall XYZ dimensions checked':'Positive volume and extents checked; shape intent not certified',deviations:errors};
}
export function rankCandidates(candidates){return [...candidates].sort((a,b)=>b.evaluation.score-a.evaluation.score||a.order-b.order)}
