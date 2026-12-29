const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {DatabaseSync}=require('node:sqlite')
const source=readFileSync(require('node:path').join(__dirname,'../inbox/worker.mjs'),'utf8')
  .replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx,env){} }')
;(async()=>{
 const {default:worker,ShrikeInbox}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
 const db=new DatabaseSync(':memory:');let alarm=null
 const sql={exec(query,...params){
  const stmt=db.prepare(query)
  if(/^SELECT/i.test(query)){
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
 console.log('PASS private inbox authentication, CORS, text/quote/URL/image capture, idempotency, pagination, body limit and expiry')
})().catch(e=>{console.error(e);process.exitCode=1})
