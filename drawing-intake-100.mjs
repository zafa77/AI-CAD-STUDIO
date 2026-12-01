// Conservative input classification; no inference of unseen 3D geometry.
export function normalizePolarity(gray,w,h){
 const border=[];for(let x=0;x<w;x+=Math.max(1,Math.floor(w/500))){border.push(gray[x],gray[(h-1)*w+x])}for(let y=0;y<h;y+=Math.max(1,Math.floor(h/500))){border.push(gray[y*w],gray[y*w+w-1])}border.sort((a,b)=>a-b);
 const inverted=border[Math.floor(border.length/2)]<100;if(!inverted)return {gray,inverted};return {gray:Uint8Array.from(gray,v=>255-v),inverted};
}
export function dimensionCandidates(text){
 const results=[];const num=String.raw`(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
 const re=new RegExp(String.raw`(?<![A-Za-z0-9])(?:(\d+)\s*[x×]\s*)?([Øø⌀ΦφRrMm])?\s*(${num})\s*(°|deg\b|mm\b|in\b|")?(?:\s*±\s*(${num}))?(?![A-Za-z0-9])`,'g');
 for(const m of String(text).matchAll(re)){const value=Number(m[3].replace(',','.'));if(!Number.isFinite(value)||value<=0)continue;const symbol=m[2]||'',unit=m[4]||'',kind=unit==='°'||unit==='deg'?(m[1]?'chamfer':'angle'):/r/i.test(symbol)?'radius':/m/i.test(symbol)?'thread':symbol?'diameter':'length';
 results.push({raw:m[0].trim(),value,kind,unit,count:kind==='chamfer'?1:m[1]?Number(m[1]):1,chamferLength:kind==='chamfer'?Number(m[1]):null,tolerance:m[5]?Number(m[5].replace(',','.')):null});if(results.length>=80)break;
 }return results;
}
