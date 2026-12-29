/* Shrike - opt-in, local-first cloud board. The device never sends its viewport.
 * Card content syncs; card position, rotation, size and stacking are local.
 * Persist revisions and pending edits in the same IndexedDB record as the notes.
 * No credential is embedded in the published application. */
(function(root){
'use strict';
const PART=600000, INLINE=1100000;
const uid=()=> 'n_'+crypto.randomUUID().replace(/-/g,'');
const idOK=s=>typeof s==='string'&&/^[nc]_[A-Za-z0-9_-]{1,98}$/.test(s);
function snapshot(n){
 const o={type:n.type,text:n.text||'',extra:n.extra||'',x:Number.isFinite(n.x)?n.x:0,y:Number.isFinite(n.y)?n.y:0,r:Number.isFinite(n.r)?n.r:0,size:Number.isFinite(n.size)?n.size:1,pin:n.pin||'',color:n.color||'',hasHeading:n.hasHeading===true,spiked:n.spiked===true,backText:n.backText||'',backSource:n.backSource||'',createdAt:Number.isFinite(n.createdAt)&&n.createdAt>0?n.createdAt:0};
 if(n.type==='photo'){o.aspect=n.aspect||0;o.remote=!!n.remote;if(n.source)o.source=n.source}
 if(n.type==='memo'||n.type==='quote')o.quoteSource=n.quoteSource||'';
 return o;
}
function equal(a,b){return !!a&&!!b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k])}
function endpoint(input){
 const u=new URL(String(input).trim());
 if(u.protocol!=='https:'||!u.hostname.endsWith('.workers.dev')||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('workers.dev の公開URLを入力してください');
 return u.origin;
}
function newState(demo){return {v:2,config:null,enabled:false,demo:!!demo,cursor:0,serial:0,revs:{},pending:{}}}
function fail(message,code){const e=Error(message);e.code=code;return e}
async function transport(config,path,method='GET',body,timeout=25000){
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout);
 try{
  const response=await fetch(config.url+path,{method,headers:{Authorization:'Bearer '+config.token,...(body===undefined?{}:{'Content-Type':'application/json'})},credentials:'omit',cache:'no-store',redirect:'error',signal:ac.signal,body:body===undefined?undefined:JSON.stringify(body)});
  const data=await response.json();
  if(response.status===409&&data.error==='conflict')return data;
  if(!response.ok||!data.ok)throw fail(data.error||'通信に失敗しました',response.status);
  return data;
 }finally{clearTimeout(timer)}
}
async function digest(s){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')}
class Sync{
 constructor(adapter,options={}){
  this.a=adapter;this.send=options.send||transport;this.uid=options.uid||uid;this.hash=options.hash||digest;this.auto=options.auto!==false;
  this.state=newState(false);this.observed=new Map;this.assetCache=new Map;this.assetBySource=new Map;this.inFlight=false;this.timer=null;this.epoch=0;this.started=false;this.lastError='';this.conflicts=0;
 }
 init(saved,fresh){
  this.state=saved?.v===2?saved:newState(fresh);
  this.state.revs||={};this.state.pending||={};
  // A v22 capture awaiting placement is already saved on the server.
  // Position no longer needs to be uploaded or acknowledged.
  for(const [id,p] of Object.entries(this.state.pending))if(p.kind==='placement')delete this.state.pending[id];
  this.ensureIds();this.observe();this.started=true;
  if(this.auto&&this.state.enabled)this.schedule(300);
 }
 ensureIds(){
  const seen=new Set;
  for(const n of this.a.notes()){
   if(!idOK(n.id)||seen.has(n.id))n.id=this.uid();
   seen.add(n.id);
  }
 }
 observe(){this.ensureIds();this.observed=new Map(this.a.notes().map(n=>[n.id,snapshot(n)]))}
 flag(id,kind='put'){
  const prev=this.state.pending[id];
  this.state.pending[id]={seq:++this.state.serial,base:prev?.base??this.state.revs[id]??0,kind};
 }
 localPersist(){
  if(!this.started)return;
  this.ensureIds();
  const next=new Map(this.a.notes().map(n=>[n.id,snapshot(n)]));let changed=false;
  for(const [id,n] of next){
   const before=this.observed.get(id);
   if(!before||!equalContent(n,before)){changed=true;if(this.state.config)this.flag(id)}
  }
  for(const id of this.observed.keys())if(!next.has(id)){changed=true;if(this.state.config)this.flag(id,'delete')}
  if(this.state.demo){const real=next.size!==this.observed.size||[...next].some(([id,n])=>!this.observed.has(id)||!equal({...n,aspect:0},{...this.observed.get(id),aspect:0}));if(real)this.state.demo=false;}
  this.observed=next;
  if(changed&&this.state.enabled)this.schedule(700);
 }
 get pendingCount(){return Object.keys(this.state.pending).length}
 info(){
  if(!this.state.enabled)return this.state.config?'同期停止中':'端末に保存';
  if(this.lastError)return this.lastError;
  if(this.inFlight)return '同期中…';
  if(this.pendingCount)return '未同期 '+this.pendingCount+'件';
  return this.conflicts?'競合した変更を保持':'✓ 同期済み';
 }
 async connect(url,token){
  const config={url:endpoint(url),token:String(token).trim()};
  if(config.token.length<32||config.token.length>256)throw Error('32文字以上の接続キーが必要です');
  if(this.inFlight)throw Error('同期の完了を待ってください');
  const health=await this.send(config,'/health');
  if(health.service!=='shrike-inbox'||health.protocol!==2)throw Error('サーバーの更新がまだ反映されていません');
  if(!health.configured)throw Error('Cloudflare側にINBOX_TOKENを設定してください');
  await this.send(config,'/v1/board?after=0&limit=1'); // Authenticate before mutating local state.
  const same=this.state.config?.url===config.url;
  ++this.epoch;this.lastError='';
  if(!same){
   const wasDemo=this.state.demo;
   this.state=newState(false);
   if(wasDemo)this.a.clearDemo();
   this.observe();
   for(const n of this.a.notes())this.flag(n.id);
  }
  this.state.config=config;this.state.enabled=true;this.state.demo=false;
  this.observe();if(await this.a.persist()===false)throw Error('端末への保存に失敗しました');
  this.a.status(this.info());this.schedule(0);
 }
 pause(){
  this.state.enabled=false;++this.epoch;clearTimeout(this.timer);this.timer=null;
  this.a.persist();this.a.status(this.info());
 }
 schedule(delay=0){
  if(!this.auto||!this.state.enabled)return;
  clearTimeout(this.timer);
  this.timer=setTimeout(()=>{this.timer=null;this.run()},delay);
 }
 async saveRemote(){this.observe();if(await this.a.persist()===false)throw Error('端末への保存に失敗しました')}
 live(epoch){return this.state.enabled&&epoch===this.epoch}
 async wire(n,config,epoch){
  const out=snapshot(n);
  // Only shared content crosses the network. Server defaults are ignored
  // by v23 clients, including when older server records contain geometry.
  for(const field of ['x','y','r','size'])delete out[field];
  if(n.type!=='photo'||!out.extra.startsWith('data:')||out.extra.length<=INLINE)return out;
  const source=out.extra;
  let ref=this.assetBySource.get(source);
  if(!ref){ref={id:await this.hash(source),parts:Math.ceil(source.length/PART),length:source.length};if(ref.parts>80)throw Error('画像が大きすぎます');this.assetBySource.set(source,ref);while(this.assetBySource.size>4)this.assetBySource.delete(this.assetBySource.keys().next().value)}
  {
   const status=await this.send(config,'/v1/asset/'+ref.id+'/status');
   const parts=new Map(status.parts.map(p=>[Number(p.part),Number(p.length)]));
   for(let i=0;i<ref.parts;i++){
    if(!this.live(epoch))throw Error('停止');
    const data=source.slice(i*PART,(i+1)*PART);
    if(parts.get(i)!==data.length)await this.send(config,'/v1/asset/'+ref.id+'/'+i,'POST',{data});
   }
   this.assetCache.set(ref.id,source);while(this.assetCache.size>4)this.assetCache.delete(this.assetCache.keys().next().value)
  }
  delete out.extra;out.asset=ref;return out;
 }
 async hydrate(record,config,epoch){
  if(record.deleted)return null;
  const n={...record.note,id:record.id};
  if(!n.asset)return n;
  const ref=n.asset;delete n.asset;
  let source=this.assetCache.get(ref.id);
  if(!source){
   const existing=this.a.notes().find(v=>v.id===record.id)?.extra;
   if(existing?.startsWith('data:')&&existing.length===ref.length&&await this.hash(existing)===ref.id)source=existing;
  }
  if(!source){
   const pieces=[];
   for(let i=0;i<ref.parts;i++){
    if(!this.live(epoch))throw Error('停止');
    const part=await this.send(config,'/v1/asset/'+ref.id+'/'+i);
    pieces.push(part.data);
   }
   source=pieces.join('');
   if(source.length!==ref.length||await this.hash(source)!==ref.id)throw Error('画像の同期を再試行します');
  }
  this.assetCache.set(ref.id,source);while(this.assetCache.size>4)this.assetCache.delete(this.assetCache.keys().next().value);
  this.assetBySource.set(source,ref);while(this.assetBySource.size>4)this.assetBySource.delete(this.assetBySource.keys().next().value);
  n.extra=source;return n;
 }
 applyShared(n,id){
  const local=this.a.notes().find(v=>v.id===id);
  if(n&&local){
   // Preserve the device's exact layout, even for incoming content edits.
   for(const field of ['x','y','r','size'])n[field]=local[field];
   if(typeof n.spiked!=='boolean')n.spiked=local.spiked===true;
   // Older servers do not send the rear face. Keep local data until upgraded.
   for(const field of ['backText','backSource'])if(typeof n[field]!=='string')n[field]=local[field]||'';
   if(!Number.isFinite(n.createdAt)||n.createdAt<=0)n.createdAt=local.createdAt||0;
  }
  this.a.apply(n,id,!!n&&!local);
 }
 async receive(record,config,epoch){
  if(this.state.pending[record.id])return true; // Resolve against server revision when pushing.
  if((this.state.revs[record.id]||0)>=record.rev)return true;
  const n=await this.hydrate(record,config,epoch);
  if(!this.live(epoch)||this.a.busy())return false;
  // A local edit could have completed while a photo was downloading.
  if(this.state.pending[record.id])return true;
  this.state.revs[record.id]=record.rev;
  this.applyShared(n,record.id);
  await this.saveRemote();return true;
 }
 async conflict(id,pending,record,config,epoch){
  if(record==null){this.state.revs[id]=0;const p=this.state.pending[id];if(p)p.base=0;await this.saveRemote();return true}
  const remote=await this.hydrate(record,config,epoch);
  if(!this.live(epoch)||this.a.busy())return false;
  const latest=this.state.pending[id];
  if(!latest)return true;
  const existing=this.a.notes().find(n=>n.id===id);
  this.state.revs[id]=record.rev;delete this.state.pending[id];
  // Do not silently discard concurrent text/image edits. The server version
  // remains on the original ID; a locally edited version is preserved nearby.
  const keep=existing&&latest.kind!=='placement'&&(!remote||!equalContent(snapshot(existing),snapshot(remote)));
  if(keep){const recovered={...existing,id:this.uid()};this.applyShared(remote,id);this.a.apply(recovered,recovered.id,true);this.flag(recovered.id);this.conflicts++}
  else{this.applyShared(remote,id);if(latest.kind==='delete'&&!record.deleted)this.conflicts++}
  await this.saveRemote();return true;
 }
 async run(){
  if(!this.state.enabled||this.inFlight||!this.started)return;
  if(this.a.busy()||!this.a.online()){this.a.status(this.a.online()?'同期待機中':'オフライン・端末に保存');this.schedule(3000);return}
  this.inFlight=true;this.lastError='';const epoch=this.epoch,config={...this.state.config};this.a.status(this.info());
  try{
   let more=true,loops=0;
   while(more&&loops++<20&&this.live(epoch)&&!this.a.busy()){
    const page=await this.send(config,'/v1/board?after='+this.state.cursor+'&limit=5');
    if(!this.live(epoch))break;
    let all=true;
    for(const rec of page.records){
     if(!await this.receive(rec,config,epoch)){all=false;break}
    }
    if(!all||!this.live(epoch))break;
    this.state.cursor=page.next;if(await this.a.persist()===false)throw Error('端末への保存に失敗しました');more=page.more;
   }
   for(const id of Object.keys(this.state.pending)){
    if(!this.live(epoch)||this.a.busy())break;
    const p={...this.state.pending[id]},n=this.a.notes().find(v=>v.id===id),deleted=p.kind==='delete'||!n;
    const data=deleted?null:await this.wire(n,config,epoch);
    if(!this.live(epoch)||this.a.busy()||this.state.pending[id]?.seq!==p.seq)continue;
    const result=await this.send(config,'/v1/board','POST',{id,base:p.base,deleted,note:data});
    if(!this.live(epoch))break;
    if(result.error==='conflict'){
     if(!await this.conflict(id,p,result.record,config,epoch))break;
     continue;
    }
    this.state.revs[id]=result.record.rev;
    const latest=this.state.pending[id];
    if(latest?.seq===p.seq)delete this.state.pending[id];
    else if(latest)latest.base=result.record.rev;
    if(await this.a.persist()===false)throw Error('端末への保存に失敗しました');
   }
  }catch(e){
   if(this.live(epoch))this.lastError=e.code===401?'接続キーを確認':e.code===503?'サーバー未接続':e.code===400?'同期できないカードがあります':'未同期・再試行します';
  }finally{
   this.inFlight=false;this.a.status(this.info());
   if(this.state.enabled)this.schedule(this.lastError?15000:this.pendingCount?1500:15000);
  }
 }
}
function equalContent(a,b){
 const omit=new Set(['x','y','r','size','aspect']);
 const keys=new Set([...Object.keys(a),...Object.keys(b)]);
 return [...keys].filter(k=>!omit.has(k)).every(k=>a[k]===b[k])
}
function token(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')}
const api={Sync,token,endpoint,snapshot,equalContent};
if(root)root.ShrikeCloud=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:null);
