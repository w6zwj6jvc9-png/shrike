/* Shrike outbound sharing. Text and sources never depend on image downloads. */
(function(root){
'use strict';
const imageExtensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif','image/bmp':'bmp','image/heic':'heic','image/heif':'heif','image/tiff':'tiff'};
function nativeSource(n){
 return n.type==='quote'?n.extra||'':n.type==='photo'?n.source||'':n.type==='memo'?n.quoteSource||'':n.type==='link'?n.text||'':'';
}
function sources(n){
 return [...new Set([nativeSource(n),n.backSource||''].map(v=>String(v).trim()).filter(Boolean))];
}
function dateLabel(value){
 if(!Number.isFinite(value)||value<=0)return '';
 const d=new Date(value);
 if(!Number.isFinite(d.getTime()))return '';
 return new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
}
function publicURL(value){
 try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function format(notes){
 const photos=[],blocks=[];
 for(const n of notes){
  const lines=[];
  if(n.type==='photo'){
   const index=photos.length+1;
   photos.push({index,src:n.extra||''});
   lines.push('画像 '+index+(n.text?'｜'+n.text:''));
   const href=publicURL(n.extra);
   if(href&&!sources(n).includes(href))lines.push('画像URL: '+href);
  }else if(n.type==='link'){
   if(n.extra)lines.push(n.extra);
   if(n.text)lines.push(n.text);
  }else if(n.text)lines.push(n.text);
  for(const source of sources(n))if(!(n.type==='link'&&source===n.text))lines.push('出典: '+source);
  if(n.backText?.trim())lines.push('補足: '+n.backText.trim());
  const date=dateLabel(n.createdAt);
  if(date)lines.push('採集日: '+date);
  blocks.push(lines.join('\n'));
 }
 return {text:blocks.filter(Boolean).join('\n\n────\n\n'),photos};
}
async function imageFile(photo,base,signal){
 const src=photo.src;
 if(!src)throw Error('画像がありません');
 const u=new URL(src,base);
 if(!['https:','http:','data:'].includes(u.protocol)||u.username||u.password)throw Error('共有できない画像');
 const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),8000);
 const abort=()=>ac.abort();
 signal?.addEventListener('abort',abort,{once:true});
 if(signal?.aborted)ac.abort();
 try{
  const response=await fetch(u.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal});
  if(!response.ok)throw Error('画像を読み込めません');
  const blob=await response.blob(),type=blob.type.toLowerCase().split(';')[0],ext=imageExtensions[type];
  if(!ext||!blob.size)throw Error('画像形式を共有できません');
  return new File([blob],'shrike-image-'+String(photo.index).padStart(2,'0')+'.'+ext,{type});
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
}
async function prepare(plan,base,signal){
 const files=[],unavailable=[];
 // Read at most three images at once, retain source order.
 for(let i=0;i<plan.photos.length;i+=3){
  if(signal?.aborted)throw Error('中止');
  const chunk=plan.photos.slice(i,i+3),results=await Promise.allSettled(chunk.map(p=>imageFile(p,base,signal)));
  for(let j=0;j<results.length;j++){
   const result=results[j];
   if(result.status==='fulfilled')files.push(result.value);
   else unavailable.push(chunk[j].index);
  }
 }
 if(signal?.aborted)throw Error('中止');
 return {text:plan.text,files,unavailable};
}
const api={nativeSource,sources,dateLabel,format,prepare};
if(root)root.ShrikeShare=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:null);
