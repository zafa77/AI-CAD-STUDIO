// RC7: bounded design history and compact project files.
// Before RC7 every live dimension rebuild (each pause > 450 ms while typing) appended a full
// spec copy without limit, and Save wrote pretty-printed JSON (one number per line). A traced
// drawing project could exceed the 1 MB Open limit, so the app could not reopen its own file.
export const HISTORY_LIMIT=100,LIVE_MERGE_MS=4000,PROJECT_MAX_BYTES=8*1024*1024;
// Consecutive live rebuilds started within LIVE_MERGE_MS of the previous live result collapse
// into one revision, so Undo returns to the state before the typing burst.
export function recordRevision(state,spec,source,now=Date.now()){
 const {history,cursor,liveAt=0}=state;
 const merge=source==='live-dimensions'&&liveAt>0&&now-liveAt<LIVE_MERGE_MS&&cursor===history.length-1&&cursor>0;
 let next=history.slice(0,cursor+1);
 if(merge)next[next.length-1]=spec;else next.push(spec);
 if(next.length>HISTORY_LIMIT)next=next.slice(next.length-HISTORY_LIMIT);
 return {history:next,cursor:next.length-1,liveAt:source==='live-dimensions'?now:0};
}
// Compact JSON. If the file would exceed the Open limit, the oldest revisions are dropped
// (the current one is always kept) so a saved project can always be reopened.
export function serializeProject(spec,history,cursor,limit=PROJECT_MAX_BYTES){
 let h=history.slice(),c=cursor,dropped=0;
 const size=t=>new TextEncoder().encode(t).length;
 let text=JSON.stringify({version:1,spec,history:h,cursor:c});
 while(size(text)>limit&&h.length>1){if(c>0){h.shift();c--}else h.pop();dropped++;text=JSON.stringify({version:1,spec,history:h,cursor:c})}
 if(size(text)>limit)throw Error('Current model alone exceeds the project size limit');
 return {text,dropped};
}
