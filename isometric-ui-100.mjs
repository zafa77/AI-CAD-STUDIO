// Isometric editor: full-screen drawing, axis set-up by clicks, features clicked on known planes, live 3D wireframe overlay.
import {axesFrom,project,toPlane,circle3,isoProgram,featureWire} from './isometric-100.mjs';
const HELP={O:'Click the origin: a bottom corner of the part (x = y = z = 0).',X:'Click the end of an edge running along X from the origin, then enter its real length.',Y:'Click the end of an edge running along Y from the origin (length optional: empty = same scale as X).',Z:'Click the top of a vertical edge from the origin (length optional).'};
export function setupIsometric({message,image,commit}){const btn=document.getElementById('isoOpen');if(!btn)return;
 btn.onclick=async()=>{const src=image();if(!src){message('Attach the isometric drawing first.',true);return}
  const img=new Image();img.src=src;try{await img.decode()}catch{message('The drawing could not be opened.',true);return}
  const ov=document.createElement('div');ov.id='isoOverlay';ov.style.cssText='position:fixed;inset:0;z-index:9999;background:#111;color:#eee;display:flex;flex-direction:column;font:14px system-ui,sans-serif';
  const field=(id,label,attrs='')=>'<label style="display:inline-flex;gap:4px;align-items:center;margin:2px 8px 2px 0">'+label+'<input id="'+id+'" '+attrs+' style="width:70px"></label>';
  ov.innerHTML='<div id="isoHelp" role="status" style="padding:8px 12px;font-size:16px;font-weight:600;background:#1b1b1b"></div><div style="position:relative;flex:1;overflow:hidden"><canvas id="isoCanvas" style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;background:#fff"></canvas></div>'+
   '<div style="padding:8px 12px;background:#1b1b1b;max-height:42vh;overflow:auto"><div><b>Axes</b> '+['O','X','Y','Z'].map(k=>'<button type="button" data-ax="'+k+'">'+(k==='O'?'Origin':k+' edge')+'</button>').join(' ')+' '+field('isoLX','X mm','type="number" min="0.1" step="any"')+field('isoLY','Y mm','type="number" min="0.1" step="any" placeholder="="')+field('isoLZ','Z mm','type="number" min="0.1" step="any" placeholder="="')+'</div>'+
   '<div style="margin-top:6px"><b>Feature</b> <select id="isoKind"><option value="prism-z">Solid · outline on a horizontal face</option><option value="prism-y">Solid · outline on a front face (XZ)</option><option value="prism-x">Solid · outline on a side face (YZ)</option><option value="hole">Vertical hole · 3 clicks on its rim</option></select> '+field('isoFrom','from mm','type="number" step="any" value="0"')+field('isoTo','to mm','type="number" step="any" value="10"')+'<label style="margin-right:8px">outline on face <select id="isoFace"><option value="to">“to”</option><option value="from">“from”</option></select></label>'+
   '<button type="button" id="isoArc" aria-pressed="false">Arc: next 2 clicks</button> <button type="button" id="isoUndo">Undo point</button> <button type="button" id="isoAdd" class="primary">Add feature</button></div>'+
   '<div id="isoList" style="margin:6px 0;font-size:13px;opacity:.85"></div><div><button type="button" id="isoBuild" class="primary">Build 3D</button> <button type="button" id="isoDelete">Remove last feature</button> <button type="button" id="isoCancel" class="subtle">Close</button></div></div>';
  document.body.appendChild(ov);const $=id=>ov.querySelector('#'+id),cv=$('isoCanvas'),ctx=cv.getContext('2d');
  const S={mode:'O',axes:{},features:[],path:[],arc:0,ax:null};let view={k:1,ox:0,oy:0};
  const plane=()=>{const kind=$('isoKind').value,from=+$('isoFrom').value,to=+$('isoTo').value;return {n:kind==='prism-y'?'y':kind==='prism-x'?'x':'z',at:kind==='hole'?($('isoFace').value==='from'?from:to):($('isoFace').value==='from'?from:to)}};
  const axes=()=>{try{S.ax=axesFrom({O:S.axes.O,X:{point:S.axes.X,length:+$('isoLX').value},Y:{point:S.axes.Y,length:+$('isoLY').value||null},Z:{point:S.axes.Z,length:+$('isoLZ').value||null}});return S.ax}catch(e){S.ax=null;return e.message}};
  const help=t=>{$('isoHelp').textContent=t};
  const status=()=>{if(S.mode in HELP){help(HELP[S.mode]);return}const a=axes();if(typeof a==='string'){help(a);return}const k=$('isoKind').value;help(k==='hole'?'Click 3 points on the rim of the hole on its face ('+(3-S.path.length)+' left).':S.arc?'Arc: click '+(S.arc===2?'a point in the middle of the arc':'the arc end')+'.':S.path.length?'Click the next corner. Click the first point (or Add feature) to close the outline.':'Click the first corner of the outline on the chosen face.')};
  const list=()=>{$('isoList').textContent=S.features.length?S.features.map((f,i)=>(i+1)+'. '+(f.kind==='hole'?'hole Ø'+f.d.toFixed(1):'solid ('+f.plane+')')+' '+f.from+'…'+f.to+' mm').join(' · '):'No features yet.'};
  const fit=()=>{const W=cv.clientWidth,H=cv.clientHeight;cv.width=W*devicePixelRatio;cv.height=H*devicePixelRatio;const k=Math.min(W/img.naturalWidth,H/img.naturalHeight);view={k:k*devicePixelRatio,ox:(W-img.naturalWidth*k)/2*devicePixelRatio,oy:(H-img.naturalHeight*k)/2*devicePixelRatio};cv.dataset.view=JSON.stringify({k,ox:(W-img.naturalWidth*k)/2,oy:(H-img.naturalHeight*k)/2});draw()};
  const T=p=>[view.ox+p[0]*view.k,view.oy+p[1]*view.k];
  const draw=()=>{ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,view.ox,view.oy,img.naturalWidth*view.k,img.naturalHeight*view.k);ctx.lineWidth=2*devicePixelRatio;
   const line=(pts,col,dash)=>{ctx.strokeStyle=col;ctx.setLineDash(dash?[6,4]:[]);ctx.beginPath();pts.forEach((p,i)=>{const q=T(p);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])});ctx.stroke();ctx.setLineDash([])};
   const dot=(p,col)=>{const q=T(p);ctx.fillStyle=col;ctx.beginPath();ctx.arc(q[0],q[1],5*devicePixelRatio,0,7);ctx.fill()};
   for(const [k,col] of [['X','#e53935'],['Y','#43a047'],['Z','#1e88e5']])if(S.axes.O&&S.axes[k]){line([S.axes.O,S.axes[k]],col);dot(S.axes[k],col)}if(S.axes.O)dot(S.axes.O,'#111');
   if(S.ax)for(const f of S.features)for(const w of featureWire(f))line(w.map(p=>project(S.ax,p)),f.kind==='hole'?'#d81b60':'#00a152');
   if(S.path.length){line(S.path.map(s=>s.pt),'#ff6d00',true);S.path.forEach(s=>{dot(s.pt,'#ff6d00');if(s.mid)dot(s.mid,'#ffab00')})}};
  const finish=()=>{const kind=$('isoKind').value,from=+$('isoFrom').value,to=+$('isoTo').value;if(!S.ax)throw Error('Finish the axis set-up first.');if(!(to>from))throw Error('“to” must be greater than “from”.');const P=plane(),pl=p=>toPlane(S.ax,p,P);
   if(kind==='hole'){if(S.path.length<3)throw Error('Click 3 points on the rim of the hole.');const C=circle3(...S.path.slice(0,3).map(s=>pl(s.pt)));if(!C)throw Error('The 3 rim points are in a line.');S.features.push({kind:'hole',from,to,centre:C.c,d:2*C.r})}
   else{if(S.arc)throw Error('Finish the arc first.');const path=S.path.map(s=>s.mid?{mid:pl(s.mid),pt:pl(s.pt)}:{pt:pl(s.pt)});featureWire({kind:'prism',plane:P.n,from,to,path});S.features.push({kind:'prism',plane:P.n,from,to,path})}
   S.path=[];list();draw();status()};
  cv.onclick=e=>{const r=cv.getBoundingClientRect(),p=[((e.clientX-r.left)*devicePixelRatio-view.ox)/view.k,((e.clientY-r.top)*devicePixelRatio-view.oy)/view.k];
   if(S.mode in HELP){S.axes[S.mode]=p;S.mode=S.mode==='O'?'X':S.mode==='X'?'Y':S.mode==='Y'?'Z':'F';if(S.mode==='Y')$('isoLX').focus();draw();status();return}
   try{if($('isoKind').value==='hole'){S.path.push({pt:p});draw();if(S.path.length===3)finish();else status();return}
    if(S.path.length>=3&&!S.arc){const q=T(S.path[0].pt),c=T(p);if(Math.hypot(q[0]-c[0],q[1]-c[1])<12*devicePixelRatio){finish();return}}
    if(S.arc===2){S.pendingMid=p;S.arc=1}else if(S.arc===1){S.path.push({mid:S.pendingMid,pt:p});S.arc=0;$('isoArc').setAttribute('aria-pressed','false')}else S.path.push({pt:p});draw();status()}catch(err){help(err.message)}};
  ov.querySelectorAll('[data-ax]').forEach(b=>b.onclick=()=>{S.mode=b.dataset.ax;status()});
  $('isoArc').onclick=()=>{if(!S.path.length){help('Click the corner where the arc starts first.');return}S.arc=2;$('isoArc').setAttribute('aria-pressed','true');status()};
  $('isoUndo').onclick=()=>{if(S.arc){S.arc=0;$('isoArc').setAttribute('aria-pressed','false')}else S.path.pop();draw();status()};
  $('isoAdd').onclick=()=>{try{finish()}catch(e){help(e.message)}};$('isoDelete').onclick=()=>{S.features.pop();list();draw()};
  for(const id of ['isoLX','isoLY','isoLZ'])$(id).oninput=()=>{axes();draw();status()};$('isoKind').onchange=()=>{S.path=[];S.arc=0;draw();status()};
  const close=()=>{removeEventListener('resize',fit);ov.remove()};$('isoCancel').onclick=close;addEventListener('resize',fit);
  $('isoBuild').onclick=async()=>{try{const spec=isoProgram(S.features);close();await commit(spec);message('3D model built from the isometric drawing: '+S.features.length+' feature(s). Dimensions come from the marked edges; check them against the drawing.')}catch(e){help(e.message)}};
  ov.__state=S;fit();list();status()}}
