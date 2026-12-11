// Photogrammetry from ordinary photos, entirely in the browser: structure from motion (sfm-100) then multi-view stereo + depth carving (mvs-100).
import {reconstructSparse} from './sfm-100.mjs';
import {reconstructDense} from './mvs-100.mjs';

// images: [{g: Float32Array gray, w, h}] in capture order (walking around the object).
export function photogrammetry(images,{f0=.8,length=null,budget=1.2e6,turntable=false,progress=()=>{}}={}){
 if(images.length<8)throw new Error('At least 8 photos are needed (20–40 recommended), taken in order while walking around the object.');
 // RC26: photos without EXIF (in-app captures, HEIC) carry no lens; when too few photos are placed, try other phone lenses
 const need=Math.max(6,Math.ceil(.5*images.length)),cands=turntable?[f0,...[.72,.8,.62,.95].filter(v=>Math.abs(v-f0)>.04)]:[f0];let sp=null,lastErr=null;
 for(const [k,c] of cands.entries()){if(k)progress('Trying another lens setting ('+(k+1)+' / '+cands.length+')…');let r;try{r=reconstructSparse(images,{f0:c,progress,turntable})}catch(e){lastErr=e;continue}
  if(!sp||r.report.registered>sp.report.registered||(r.report.registered===sp.report.registered&&r.report.points>sp.report.points))sp=r;if(sp.report.registered>=need&&sp.report.points>=30)break}
 if(!sp)throw lastErr;
 if(sp.report.registered<need)throw new Error('Only '+sp.report.registered+' of '+images.length+' photos could be placed in 3D. '+(turntable?'Turn the object about 10–15° between photos (not more), keep it in the middle and the phone pointed at it from the same place; the object needs visible texture (print, labels, stickers).':'Take the photos in order around the object, about 10–15° apart, on a patterned surface, without zoom.'));
 const d=reconstructDense(images,sp,{length,budget,turntable,regions:sp.regions,progress}),warnings=[];
 if(sp.report.registered<images.length)warnings.push((images.length-sp.report.registered)+' photo(s) could not be placed and were skipped.');
 if(!turntable&&d.report.objectPoints<20)warnings.push('Few 3D points on the object itself (plain surface): its shape comes from the outline against the table, concave parts are filled.');
 return {positions:d.positions,report:{...sp.report,focal35:+(sp.f*36).toFixed(1),...d.report,scaled:!!length,warnings}}}

// 35 mm-equivalent focal length from a JPEG's EXIF (tag 0xA405), or null.
export function exifFocal35(buf){const v=new DataView(buf);if(v.byteLength<4||v.getUint16(0)!==0xffd8)return null;let o=2;
 while(o+4<v.byteLength){if(v.getUint8(o)!==0xff)return null;const m=v.getUint8(o+1),len=v.getUint16(o+2);if(m===0xe1&&v.getUint32(o+4)===0x45786966){const t=o+10,le=v.getUint16(t)===0x4949,u16=p=>v.getUint16(p,le),u32=p=>v.getUint32(p,le);
   const ifd=(p,tag)=>{if(p+2>v.byteLength)return null;const n=u16(p);for(let i=0;i<n;i++){const e=p+2+12*i;if(e+12>v.byteLength)return null;if(u16(e)===tag)return e}return null};
   const e0=ifd(t+u32(t+4),0x8769);if(!e0)return null;const e1=ifd(t+u32(e0+8),0xa405);if(!e1)return null;const f=u16(e1+8);return f>0?f:null}
  if(m===0xda)return null;o+=2+len}return null}
