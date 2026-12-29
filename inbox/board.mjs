// Per-card revisions with persistent tombstones. No device-clock ordering.
const CARD_ID=/^[nc]_[a-zA-Z0-9_-]{1,98}$/;
const ASSET_ID=/^[a-f0-9]{64}$/;
const DATA_IMAGE=/^data:image\/(?:png|jpe?g|webp|gif|avif|bmp|heic|heif|tiff);base64,[A-Za-z0-9+/]+={0,2}$/i;
const MAX_PART=600000, MAX_PARTS=80;
const fail=()=>{throw Error('invalid card')};
function value(v,max){if(v==null)return '';if(typeof v!=='string'||v.length>max)fail();return v}
function url(v){if(!v)return '';const u=new URL(value(v,8192));if(!['http:','https:'].includes(u.protocol)||u.username||u.password)fail();return u.href}
function num(v,d,l,h){if(v==null)return d;if(typeof v!=='number'||!Number.isFinite(v)||v<l||v>h)fail();return v}
function ref(v){if(!v||!ASSET_ID.test(v.id)||!Number.isInteger(v.parts)||v.parts<1||v.parts>MAX_PARTS||!Number.isInteger(v.length)||v.length<1||v.length>MAX_PART*MAX_PARTS||Math.ceil(v.length/MAX_PART)!==v.parts)fail();return {id:v.id,parts:v.parts,length:v.length}}
function note(v){
 if(!v||!['memo','quote','link','photo'].includes(v.type))fail();
 const n={type:v.type,text:value(v.text,120000),x:num(v.x,0,-1e7,1e7),y:num(v.y,0,-1e7,1e7),r:num(v.r,0,-360,360),size:num(v.size,1,.55,2.25),pin:value(v.pin,32),color:v.color==='peach'?'peach':'',hasHeading:!!v.hasHeading,spiked:v.spiked===true,backText:value(v.backText,120000),backSource:value(v.backSource,8192),createdAt:num(v.createdAt,0,0,8640000000000000)};
 if(n.type==='link'){n.text=url(n.text);if(!n.text)fail();n.extra=value(v.extra,3000)}
 else if(n.type==='photo'){
  if(v.asset)n.asset=ref(v.asset);
  else{const img=value(v.extra,1400000);if(!DATA_IMAGE.test(img)&&!['lake.jpg','coffee.jpg'].includes(img)&&!url(img))fail();n.extra=img}
  n.aspect=num(v.aspect,0,0,10000);n.remote=!!v.remote;if(v.source)n.source=url(v.source);
 }else{n.extra=value(v.extra,8192);n.quoteSource=value(v.quoteSource,8192)}
 return n;
}
function record(r){return r?{id:r.id,rev:Number(r.rev),deleted:!!r.deleted,pending:!!r.pending,note:r.deleted?null:JSON.parse(r.payload)}:null}
export class BoardStore{
 constructor(sql,json,readJson){
  this.sql=sql;this.json=json;this.readJson=readJson;
  sql.exec('CREATE TABLE IF NOT EXISTS board_meta (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL)');
  sql.exec('INSERT OR IGNORE INTO board_meta VALUES(1,0)');
  sql.exec('CREATE TABLE IF NOT EXISTS board_cards (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, deleted INTEGER NOT NULL, pending INTEGER NOT NULL, payload TEXT NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS board_cards_rev ON board_cards(rev)');
  sql.exec('CREATE TABLE IF NOT EXISTS image_parts (id TEXT NOT NULL, part INTEGER NOT NULL, stamp INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(id,part))');
  sql.exec('CREATE TABLE IF NOT EXISTS image_refs (card TEXT PRIMARY KEY, asset TEXT NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS image_refs_asset ON image_refs(asset)');
  sql.exec('CREATE INDEX IF NOT EXISTS image_parts_stamp ON image_parts(stamp)');
  sql.exec('CREATE TABLE IF NOT EXISTS board_migrations (name TEXT PRIMARY KEY)');
 }
 card(id){return record(this.sql.exec('SELECT * FROM board_cards WHERE id=?',id).toArray()[0])}
 write(id,n,deleted=false,pending=false){
  const rev=Number(this.sql.exec('UPDATE board_meta SET rev=rev+1 WHERE id=1 RETURNING rev').one().rev);
  this.sql.exec('INSERT INTO board_cards(id,rev,deleted,pending,payload) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,deleted=excluded.deleted,pending=excluded.pending,payload=excluded.payload',id,rev,+deleted,+pending,deleted?'':JSON.stringify(n));
  this.sql.exec('DELETE FROM image_refs WHERE card=?',id);
  if(!deleted&&n.asset)this.sql.exec('INSERT INTO image_refs(card,asset) VALUES(?,?)',id,n.asset.id);
  return {id,rev,deleted,pending,note:deleted?null:n};
 }
 capture(e){
  const id='c_'+e.id;if(this.card(id))return;
  this.write(id,note({type:e.type,text:e.text,extra:e.type==='photo'?e.image:e.type==='link'?e.title:e.source,x:0,y:0,r:0,size:{memo:1,quote:.95,link:.85,photo:1.08}[e.type],source:e.type==='photo'?e.source:undefined,createdAt:e.createdAt||0}),false,true);
 }
 prune(now,retention){this.sql.exec('DELETE FROM image_parts WHERE stamp <= ? AND NOT EXISTS (SELECT 1 FROM image_refs WHERE asset=image_parts.id)',now-retention)}
 complete(r){const v=this.sql.exec('SELECT COUNT(*) AS count, COALESCE(SUM(length(data)),0) AS total, COALESCE(MAX(part),-1) AS last FROM image_parts WHERE id=?',r.id).one();return Number(v.count)===r.parts&&Number(v.total)===r.length&&Number(v.last)===r.parts-1}
 async board(req,u){
  const j=this.json;
  if(req.method==='GET'){
   const after=Number(u.searchParams.get('after')||0),limit=Number(u.searchParams.get('limit')||5);
   if(!Number.isSafeInteger(after)||after<0||!Number.isInteger(limit)||limit<1||limit>10)return j({ok:false,error:'invalid_cursor'},400);
   // Backfill captures already accepted by the previous server version.
   if(!this.sql.exec("SELECT name FROM board_migrations WHERE name='capture_v2'").toArray().length){
    for(const row of this.sql.exec('SELECT payload,ts FROM captures ORDER BY seq').toArray())this.capture({...JSON.parse(row.payload),createdAt:Number(row.ts)});
    this.sql.exec("INSERT OR IGNORE INTO board_migrations VALUES('capture_v2')");
   }
   const rows=this.sql.exec('SELECT * FROM board_cards WHERE rev>? ORDER BY rev LIMIT ?',after,limit+1).toArray();
   const records=rows.slice(0,limit).map(record);
   return j({ok:true,records,next:records.at(-1)?.rev??after,more:rows.length>limit});
  }
  let input,n;
  try{input=await this.readJson(req);if(!CARD_ID.test(input.id)||!Number.isSafeInteger(input.base)||input.base<0||typeof input.deleted!=='boolean')fail();n=input.deleted?null:note(input.note)}
  catch{return j({ok:false,error:'invalid_card'},400)}
  const old=this.card(input.id);
  if(n&&old?.note){
   // Preserve rear-face fields on older clients which don't know them.
   if(typeof input.note.spiked!=='boolean')n.spiked=old.note.spiked===true;
   for(const field of ['backText','backSource'])if(typeof input.note[field]!=='string')n[field]=old.note[field]||'';
   if(old.note.createdAt>0)n.createdAt=old.note.createdAt;
  }
  if(old&&old.deleted===input.deleted&&!old.pending&&JSON.stringify(old.note)===JSON.stringify(n))return j({ok:true,record:old});
  if((old?.rev||0)!==input.base)return j({ok:false,error:'conflict',record:old},409);
  if(n?.asset&&!this.complete(n.asset))return j({ok:false,error:'asset_incomplete'},400);
  return j({ok:true,record:this.write(input.id,n,input.deleted,false)});
 }
 async asset(req,u){
  const j=this.json,m=u.pathname.match(/^\/v1\/asset\/([a-f0-9]{64})\/(status|\d{1,2})$/);
  if(!m)return j({ok:false,error:'invalid_asset'},400);
  const [,id,idx]=m;
  if(idx==='status'){
   if(req.method!=='GET')return j({ok:false,error:'method'},405);
   return j({ok:true,parts:this.sql.exec('SELECT part,length(data) AS length FROM image_parts WHERE id=? ORDER BY part',id).toArray()});
  }
  const part=Number(idx);
  if(part<0||part>=MAX_PARTS)return j({ok:false,error:'invalid_part'},400);
  const old=this.sql.exec('SELECT data FROM image_parts WHERE id=? AND part=?',id,part).toArray()[0];
  if(req.method==='GET')return old?j({ok:true,data:old.data}):j({ok:false,error:'part_missing'},404);
  let data;
  try{data=(await this.readJson(req)).data;if(typeof data!=='string'||data.length<1||data.length>MAX_PART||(part===0?!DATA_IMAGE.test(data):!/^[A-Za-z0-9+/]+={0,2}$/.test(data)))fail()}
  catch{return j({ok:false,error:'invalid_part'},400)}
  if(old&&old.data!==data)return j({ok:false,error:'part_conflict'},409);
  if(!old)this.sql.exec('INSERT INTO image_parts(id,part,stamp,data) VALUES(?,?,?,?)',id,part,Date.now(),data);
  return j({ok:true});
 }
}
