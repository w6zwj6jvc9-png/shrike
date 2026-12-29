const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {DatabaseSync}=require('node:sqlite')
const boardSource=readFileSync(require('node:path').join(__dirname,'../inbox/board.mjs'),'utf8')
const boardUrl='data:text/javascript;base64,'+Buffer.from(boardSource).toString('base64')
const source=readFileSync(require('node:path').join(__dirname,'../inbox/worker.mjs'),'utf8')
  .replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx,env){} }').replace("'./board.mjs'",JSON.stringify(boardUrl))
;(async()=>{
 const {default:worker,ShrikeInbox}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
 const db=new DatabaseSync(':memory:');let alarm=null
 const sql={exec(query,...params){
  const stmt=db.prepare(query)
  if(/^SELECT/i.test(query)||/RETURNING/i.test(query)){
   const rows=stmt.all(...params)
   return {one:()=>{assert.equal(rows.length,1);return rows[0]},toArray:()=>rows}
  }
  stmt.run(...params);return {toArray:()=>[]}
 }}
 const instance=new ShrikeInbox({storage:{sql,getAlarm:async()=>alarm,setAlarm:async t=>{alarm=t}}},{})
 const token='test-token-123456789012345678901234567890'
 const env={INBOX_TOKEN:token,INBOX:{idFromName:n=>n,get:()=>instance}}
 const fetch=(path,method='GET',body,extra={},e=env)=>worker.fetch(new Request('https://test.workers.dev'+path,{method,headers:{Authorization:'Bearer '+token,...(body!==undefined?{'Content-Type':'application/json'}:{}),...extra},body:body!==undefined?JSON.stringify(body):undefined}),e)
 assert.equal((await fetch('/health','GET',undefined,{},{})).status,200)
 assert.equal((await fetch('/v1/inbox','GET',undefined,{},{})).status,503)
 assert.equal((await fetch('/v1/inbox','GET',undefined,{Authorization:'Bearer wrong'})).status,401)
 assert.equal((await fetch('/v1/inbox','GET',undefined,{Origin:'https://not-allowed.test'})).status,403)
 const preflight=await fetch('/v1/inbox','OPTIONS',undefined,{Origin:'https://w6zwj6jvc9-png.github.io'})
 assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),'https://w6zwj6jvc9-png.github.io')
 let res=await fetch('/v1/capture','POST',{id:'one',type:'quote',text:'引用',source:'https://example.com/a'})
 assert.equal(res.status,200);const first=await res.json();assert.equal(first.seq,1);assert.ok(alarm>Date.now())
 let again=await (await fetch('/v1/capture','POST',{id:'one',type:'quote',text:'別',source:'https://example.com/a'})).json()
 assert.equal(again.seq,first.seq)
 assert.equal((await fetch('/v1/capture','POST',{type:'quote',text:'出典なし'})).status,200)
 assert.equal((await fetch('/v1/capture','POST',{type:'link',url:'javascript:alert(1)'})).status,400)
 assert.equal((await fetch('/v1/capture','POST',{type:'link',url:'https://example.org/'})).status,200)
 assert.equal((await fetch('/v1/capture','POST',{type:'photo',image:'data:image/jpeg;base64,AAAA'})).status,200)
 const page=await (await fetch('/v1/inbox?limit=2')).json()
 assert.equal(page.items[0].text,'引用');assert.equal(page.items[0].type,'quote');assert.equal(page.items[1].type,'memo');assert.equal(page.more,true)
 const later=await (await fetch('/v1/inbox?after='+page.next)).json()
 assert.deepEqual(later.items.map(x=>x.type),['link','photo']);assert.equal(later.more,false)
 assert.equal((await fetch('/v1/inbox?after=-1')).status,400)
 assert.equal((await fetch('/v1/capture','POST',{type:'memo',text:'x'.repeat(1500001)})).status,413)
 db.prepare('UPDATE captures SET ts=?').run(Date.now()-8*86400000)
 await instance.alarm();assert.equal((await (await fetch('/v1/inbox')).json()).items.length,0)
 const board=await (await fetch('/v1/board')).json()
 assert.equal(board.records.length,4);assert.ok(board.records.every(x=>x.pending))
 const record=board.records[0]
 const placed=await (await fetch('/v1/board','POST',{id:record.id,base:record.rev,deleted:false,note:{...record.note,x:150,y:75}})).json()
 assert.ok(placed.ok&&!placed.record.pending)
 const conflictRes=await fetch('/v1/board','POST',{id:record.id,base:record.rev,deleted:false,note:{...record.note,x:200}})
 assert.equal(conflictRes.status,409)
 const gone=await (await fetch('/v1/board','POST',{id:record.id,base:placed.record.rev,deleted:true,note:null})).json()
 assert.ok(gone.record.deleted)
 assert.equal((await fetch('/v1/board','POST',{id:record.id,base:0,deleted:false,note:record.note})).status,409)
 console.log('PASS persistent shared board, placement, revisions, conflict and deletion tombstone')
 // Exercise two actual sync clients against the SQLite-backed worker.
 const {Sync}=require('../cloud-sync.js')
 let ids=0
 const send=async(config,path,method='GET',body)=>{
  const res=await fetch(path,method,body),data=await res.json()
  if(res.status===409&&data.error==='conflict')return data
  if(!res.ok||!data.ok){const e=new Error(data.error);e.code=res.status;throw e}
  return data
 }
 function device(initial=[],fresh=false,saved=null){
  let notes=initial,online=true,busy=false,c=null
  const a={notes:()=>notes,clearDemo:()=>{notes=[]},busy:()=>busy,online:()=>online,status(){},persist:async()=>{c.localPersist();return true},
   apply(n,id,place){const i=notes.findIndex(x=>x.id===id);if(!n){if(i>=0)notes.splice(i,1);return}if(place){n.x=100+notes.length*50;n.y=200;n.r=2;n.size=1}if(i>=0)notes[i]=n;else notes.push(n)}}
  c=new Sync(a,{auto:false,uid:()=>('n_test_'+(++ids)),send})
  c.init(saved,fresh);return {c,notes:()=>notes,online:v=>{online=v},busy:v=>{busy=v}}
 }
 const local={type:'memo',text:'既存のメモ',x:22,y:55,r:0}
 const a=device([local]),b=device([{type:'memo',text:'demo',x:0,y:0}],true)
 await a.c.connect('https://shrike-inbox.test.workers.dev',token);await a.c.run()
 await b.c.connect('https://shrike-inbox.test.workers.dev',token);await b.c.run()
 assert.ok(!b.notes().some(n=>n.text==='demo'))
 assert.equal(b.notes().find(n=>n.id===local.id).text,'既存のメモ')
 assert.ok(b.notes().some(n=>n.type==='photo')) // Received through original share API.
 const bCard=b.notes().find(n=>n.id===local.id)
 assert.notEqual(bCard.x,22)
 const oldRev=b.c.state.revs[local.id]
 bCard.x=180;bCard.y=294;bCard.size=1.6;bCard.r=4;b.c.localPersist()
 assert.equal(b.c.pendingCount,0);await b.c.run();assert.equal(b.c.state.revs[local.id],oldRev)
 bCard.text='iPadから編集';b.c.localPersist();await b.c.run();await a.c.run()
 assert.equal(a.notes().find(n=>n.id===local.id).text,'iPadから編集')
 assert.equal(a.notes().find(n=>n.id===local.id).x,22)
 assert.equal(a.notes().find(n=>n.id===local.id).y,55)
 assert.equal(b.notes().find(n=>n.id===local.id).x,180)
 assert.equal(b.notes().find(n=>n.id===local.id).size,1.6)
 console.log('PASS device-local position, angle, size and shared card text; layout-only edits generate no cloud write')
 b.notes().find(n=>n.id===local.id).spiked=true;b.c.localPersist();await b.c.run();await a.c.run()
 assert.equal(a.notes().find(n=>n.id===local.id).spiked,true)
 assert.equal(a.notes().find(n=>n.id===local.id).x,22)
 a.notes().find(n=>n.id===local.id).spiked=false;a.c.localPersist();await a.c.run();await b.c.run()
 assert.equal(b.notes().find(n=>n.id===local.id).spiked,false)
 assert.equal(b.notes().find(n=>n.id===local.id).x,180)
 console.log('PASS spike protection syncs in both directions without moving either device layout')
 const dated=Date.now()-2000;
 Object.assign(b.notes().find(n=>n.id===local.id),{createdAt:dated,backSource:'https://example.test/source',backText:'iPadの裏面'});
 b.c.localPersist();await b.c.run();await a.c.run()
 const received=a.notes().find(n=>n.id===local.id);assert.equal(received.createdAt,dated);assert.equal(received.backSource,'https://example.test/source');assert.equal(received.backText,'iPadの裏面');assert.equal(received.x,22)
 received.backText='スマホの裏面';a.c.localPersist();await a.c.run();await b.c.run()
 assert.equal(b.notes().find(n=>n.id===local.id).backText,'スマホの裏面');assert.equal(b.notes().find(n=>n.id===local.id).x,180)
 console.log('PASS reverse face and collection date sync between independent device layouts')
 const aCard=a.notes().find(n=>n.id===local.id)
 a.online(false);aCard.text='オフラインで編集';a.c.localPersist();await a.c.run()
 assert.equal(a.c.pendingCount,1)
 a.online(true);await a.c.run();await b.c.run()
 assert.equal(b.notes().find(n=>n.id===local.id).text,'オフラインで編集')
 assert.deepEqual(['x','y','r','size'].map(k=>b.notes().find(n=>n.id===local.id)[k]),[180,294,4,1.6])
 a.notes().find(n=>n.id===local.id).text='端末Aの変更';b.notes().find(n=>n.id===local.id).text='端末Bの変更';a.c.localPersist();b.c.localPersist()
 await a.c.run();await b.c.run();await b.c.run();await a.c.run()
 assert.ok(a.notes().some(n=>n.text==='端末Aの変更'));assert.ok(a.notes().some(n=>n.text==='端末Bの変更'))
 const old=a.notes().find(n=>n.id===local.id);a.notes().splice(a.notes().indexOf(old),1);a.c.localPersist();await a.c.run();await b.c.run();assert.ok(!b.notes().some(n=>n.id===local.id))
 a.notes().push(old);a.c.localPersist();await a.c.run();await b.c.run();assert.ok(b.notes().some(n=>n.id===local.id))
 // Big images are segmented and downloaded without compression.
 const dataURL='data:image/jpeg;base64,'+'A'.repeat(1200000)
 const photo={type:'photo',text:'大きな画像',extra:dataURL,x:5,y:5,r:0}
 a.notes().push(photo);a.c.localPersist();await a.c.run();await b.c.run()
 assert.equal(b.notes().find(n=>n.id===photo.id).extra,dataURL)
 console.log('PASS two devices: first merge, demo handling, share capture, editing, offline retry, conflicts, deletion/undo and original large-image bytes')
 let inferred=await (await fetch('/v1/capture','POST',{text:'https://example.net/'})).json();assert.ok(inferred.ok)
 inferred=await (await fetch('/v1/capture','POST',{text:'選択した文章',source:'https://example.net/'})).json();assert.ok(inferred.ok)
 inferred=await (await fetch('/v1/capture','POST',{image:'AAAA'})).json();assert.ok(inferred.ok)
 await b.c.run();assert.ok(b.notes().some(n=>n.type==='link'&&n.text==='https://example.net/'))
 assert.ok(b.notes().some(n=>n.type==='quote'&&n.text==='選択した文章'))
 console.log('PASS share shortcut may send text/URL/source or JPEG base64 without selecting a card type')
 console.log('PASS private inbox authentication, CORS, text/quote/URL/image capture, idempotency, pagination, body limit and expiry')
})().catch(e=>{console.error(e);process.exitCode=1})
