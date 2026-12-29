const main=document.querySelector('main'),area=document.querySelector('textarea')
const icon=d=>'<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
const paths={
 memo:'M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8 M8 12h4',
 photo:'M3 3h18v18H3z M3 17l6-6 5 5 3-3 4 4 M16 7a1 1 0 1 0 .1 0',
 link:'M10 14l4-4 M8 11l-3 3a4 4 0 0 0 6 6l3-3 M16 13l3-3a4 4 0 0 0-6-6l-3 3',
 quote:'M4 5h6v7q0 6-6 7l4-7H4z M15 5h6v7q0 6-6 7l4-7h-4z'}
const labels={memo:'メモ',photo:'画像',link:'リンク',quote:'引用'}
for(const type in labels){
 const btn=document.createElement('button')
 btn.innerHTML=icon(paths[type])+labels[type]
 btn.onclick=()=>edit({type})
 document.querySelector('nav').append(btn)
}
capture.innerHTML=icon('M8 4h8v4H8z M8 6H5v15h14V6h-3 M9 14h6 M12 11v6')
undo.innerHTML=icon('M9 5l-6 6 6 6 M3 11h11q7 0 7 8')
help.innerHTML=icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2q-2 1-2 3 M12 17h.1')
help.onclick=()=>{stopBoardGlide();guide.showModal()}
const samples=[
 ['memo',0,8,-4,'週末のやること\n□　花を買う\n□　読みかけの本を読む\n□　散歩に出かける'],
 ['photo',308,0,3,'いつか行きたい場所','lake.jpg'],
 ['quote',646,16,-3,'旅の楽しみは、\n道に迷うところから\n始まる。','旅のノートより'],
 ['photo',-7,277,3,'朝の一杯','coffee.jpg'],
 ['link',331,309,-3,'https://www.muji.com/jp/ja/','無印良品'],
 ['memo',650,280,4,'買いものリスト\n・コーヒー豆\n・オーツミルク\n・はちみつ']
].map(([type,x,y,r,text,extra],i)=>({type,x,y,r,text,extra,pin:['#bc5036','#426654','#b67927','#44636a','#bf5237','#53715d'][i],color:i===5?'peach':''}))
let notes=[],deleted=[],db,X=0,Y=0,z=1,boardReady=false
const request=indexedDB.open('shrike:'+new URL('.',location.href).pathname,1)
request.onupgradeneeded=()=>request.result.createObjectStore('boards')
function failed(){statusText.textContent='保存できません'}
request.onerror=failed
request.onsuccess=()=>{
 db=request.result
 const read=db.transaction('boards').objectStore('boards').get(1)
 read.onerror=failed
 read.onsuccess=()=>{
  notes=read.result?.notes??samples
  const portrait=main.clientHeight>main.clientWidth*1.13
  if(!read.result&&portrait){
   notes.forEach((n,i)=>{
    n.x=[0,303,320,0,10,320][i]
    n.y=[0,10,318,287,582,583][i]
   })
  }
  render()
  if(read.result){
   ;({X,Y,z}=read.result)
   X+=(main.clientWidth-read.result.w)/2
   Y+=(main.clientHeight-read.result.h)/2
  }else{
   z=Math.min(1.15,(main.clientWidth-60)/920,(main.clientHeight-130)/530)
   X=(main.clientWidth-910*z)/2
   Y=(main.clientHeight-95-530*z)/2
   if(portrait){
    const available=main.clientHeight-(innerWidth<=760?150:105)
    z=Math.min(1.25,(main.clientWidth-36)/600,available/840)
    X=(main.clientWidth-600*z)/2
    Y=(available-808*z)/2
   }
  }
  transform()
  boardReady=true
  persist()
 }
}
function persist(message="✓ 保存済み"){
 if(!db)return failed()
 statusText.textContent='保存中…'
 const tx=db.transaction('boards','readwrite')
 tx.objectStore('boards').put({notes,X,Y,z,w:main.clientWidth,h:main.clientHeight},1)
 tx.oncomplete=()=>statusText.textContent=typeof message==='string'?message:'✓ 保存済み'
 tx.onabort=failed
}
function noteTransform(n,dx=0,dy=0,dr=0,s=1){
 return 'translate('+(n.x+dx)+'px,'+(n.y+dy)+'px) rotate('+((n.r||0)+dr)+'deg) scale('+s+')'
}
function position(el,n){el.style.transform=noteTransform(n)}
function render(){
 for(const el of [...board.children])if(el.note)clearSettle(el)
 board.replaceChildren()
 notes.forEach(n=>{
  const el=document.createElement('article')
  el.note=n
  position(el,n)
  el.className=n.type+' '+(n.color||'')
  el.style.setProperty('--pin',n.pin||'#bc5036')
  function add(tag,str=''){
   const child=document.createElement(tag)
   child.textContent=str
   el.append(child)
   return child
  }
  if(n.type==='photo'){
   const img=add('img')
   img.draggable=false
   img.referrerPolicy="no-referrer"
   img.src=n.extra
   img.alt=n.text?'':'保存した画像'
   if(n.text)add('div',n.text).className='photo-caption'
  }else if(n.type==='quote'){
   add('div',n.text).className='quote-text'
   if(n.extra){
    const source=add('em')
    const url=httpURL(n.extra)
    if(url){
     source.append('— ')
     const a=document.createElement('a')
     a.textContent=new URL(url).hostname+' ↗'
     a.href=url;a.title=n.extra;a.target='_blank';a.rel='noopener noreferrer'
     source.append(a)
    }else source.textContent='— '+n.extra
   }
  }else if(n.type==='link'){
   add('b',n.extra||new URL(n.text).hostname)
   const a=add('a',new URL(n.text).hostname+' ↗')
   a.title=n.text
   a.href=n.text
   a.target='_blank'
   a.rel='noopener noreferrer'
  }else{
   const [title,...body]=n.text.split('\n')
   add('b',title)
   if(body.length)add('div',body.join('\n')).className='memo-body'
  }
  board.append(el)
 })
 undo.disabled=!deleted.length
}
let current,picture,reading,editType,draftCitation
editor.onclose=()=>{reading=null;save.disabled=false}
function edit(n,value='',image=''){
 stopBoardGlide()
 current=n
 editType=n.type
 draftCitation=n.type==='quote'?n.extra||'':n.quoteSource||''
 heading.textContent=labels[editType]
 switchTextType.hidden=!['memo','quote'].includes(editType)
 switchTextType.textContent=editType==='quote'?'メモに変更':'引用に変更'
 area.value=n.text||value
 area.placeholder={memo:'メモを書く',link:'https://…',quote:'引用文',photo:'説明（任意）'}[n.type]
 area.required=n.type!=='photo'
 area.setCustomValidity('')
 detail.hidden=!['quote','link'].includes(n.type)
 detail.placeholder=n.type==='quote'?'出典URL・出典名（任意）':'タイトル（任意）'
 detail.value=detail.hidden?'':n.extra||''
 file.hidden=preview.hidden=n.type!=='photo'
 file.value=''
 picture=file.hidden?'':n.extra||image
 preview.src=picture
 file.required=!file.hidden&&!picture
 removeNote.hidden=!notes.includes(n)
 editor.showModal()
 if(file.hidden)area.focus()
}
switchTextType.onclick=()=>{
 if(!['memo','quote'].includes(editType))return
 if(editType==='quote')draftCitation=detail.value
 editType=editType==='memo'?'quote':'memo'
 heading.textContent=labels[editType]
 switchTextType.textContent=editType==='quote'?'メモに変更':'引用に変更'
 area.placeholder=editType==='quote'?'引用文':'メモを書く'
 detail.hidden=editType!=='quote'
 detail.placeholder='出典URL・出典名（任意）'
 detail.value=editType==='quote'?draftCitation:''
}
function readImage(blob){
 const reader=new FileReader()
 reading=reader
 save.disabled=true
 reader.onloadend=()=>{
  if(reader!==reading)return
  save.disabled=false
  if(!reader.result)return alert('画像を読み込めません')
  if(editor.open){preview.src=picture=reader.result;file.required=false}
  else edit({type:'photo'},'',reader.result)
 }
 reader.readAsDataURL(blob)
}
file.onchange=()=>file.files[0]&&readImage(file.files[0])
// Receives dragged/clipboard content without inserting third-party HTML.
function httpURL(raw){
 const text=String(raw||'').trim()
 if(/\s/.test(text))return ''
 try{const u=new URL(text);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}
}
function imageURL(raw){
 const value=String(raw||'').trim()
 if(/^data:image\/(?:png|jpe?g|webp|gif|avif|bmp|heic|heif|tiff);base64,/i.test(value)||value.startsWith('blob:'))return value
 return httpURL(value)
}
function looksLikeImage(raw){
 try{return /\.(png|jpe?g|webp|gif|avif|bmp|heic|heif|tiff|svg)$/i.test(new URL(raw).pathname)}catch{return false}
}
function transferContent(data){
 if(!data)return {}
 const files=[...Array.from(data.files||[])].filter(f=>/^image\//i.test(f.type))
 if(!files.length)for(const item of Array.from(data.items||[])){
  if(item.kind==='file'&&/^image\//i.test(item.type)){const f=item.getAsFile();if(f)files.push(f)}
 }
 const get=type=>{try{return data.getData(type)||''}catch{return ''}}
 return {files,html:get('text/html'),text:get('text/plain'),uri:get('text/uri-list')}
}
function captureCandidate({html='',text='',uri='',sourceURL=''}={}){
 // SourceURL is an optional browser clipboard header. Only explicit source
 // metadata is trusted as an attribution; a rich-text fragment alone is not
 // evidence that it came from a website.
 const header=String(html).match(/(?:^|\r?\n)SourceURL:[ \t]*(https?:[^\r\n]+)/i)
 let source=httpURL(sourceURL)||httpURL(header?.[1])
 let image='',caption='',href='',anchorText='',fragmentText=''
 if(html){
  const template=document.createElement('template')
  // Do not render, execute, or insert third-party markup.
  template.innerHTML=header?html.slice(Math.max(0,html.indexOf('<'))):html
  const fragment=template.content
  const images=fragment?.querySelectorAll('img')
  fragmentText=fragment?.textContent?.trim()||''
  const anchor=fragment?.querySelector('a[href]')
  if(anchor){href=httpURL(anchor.getAttribute('href'));anchorText=anchor.textContent?.trim()||''}
  const base=fragment?.querySelector('base[href]')
  const canonical=fragment?.querySelector('link[rel="canonical"][href]')
  const og=fragment?.querySelector('meta[property="og:url"][content]')
  const cited=fragment?.querySelector('blockquote[cite],q[cite]')
  source=source||httpURL(canonical?.getAttribute('href'))||httpURL(og?.getAttribute('content'))||httpURL(cited?.getAttribute('cite'))||httpURL(base?.getAttribute('href'))
  if(images?.length===1&&fragmentText.length<160){
   const raw=images[0].getAttribute('src')
   image=imageURL(raw)
   if(!image&&source&&raw){try{image=imageURL(new URL(raw,source).href)}catch{}}
   caption=(images[0].getAttribute('alt')||'').slice(0,500)
  }
 }
 const line=String(uri).split(/\r?\n/).find(v=>v.trim()&&!v.trim().startsWith('#'))||''
 const input=String(text||fragmentText).trim()
 const direct=httpURL(input),uriURL=httpURL(line)
 if(image)return {type:'photo',url:image,text:caption}
 // An entire URL is a link or image, even if it came with source metadata.
 if(direct)return looksLikeImage(direct)?{type:'photo',url:direct,text:''}:{type:'link',text:direct,extra:''}
 // Explicitly dragging one hyperlink with its label: keep the link, not a quote.
 if(href&&input&&anchorText===input&&fragmentText===input&&(!uriURL||uriURL===href))
  return looksLikeImage(href)?{type:'photo',url:href,text:input}:{type:'link',text:href,extra:input}
 if(!input){
  const url=uriURL||href
  return url?(looksLikeImage(url)?{type:'photo',url,text:''}:{type:'link',text:url,extra:''}):null
 }
 // A separate URL accompanying selected text is attribution, not the content.
 source=source||uriURL
 if(source)return {type:'quote',text:input,extra:source}
 return {type:'memo',text:input,extra:''}
}
function fileAsData(file){
 return new Promise((resolve,reject)=>{
  if(!/^image\//i.test(file.type)||file.size>30*1024*1024){reject(Error('画像は30MB以下にしてください'));return}
  const reader=new FileReader()
  reader.onload=()=>resolve(String(reader.result))
  reader.onerror=()=>reject(Error('画像を読み込めません'))
  reader.readAsDataURL(file)
 })
}
function canDisplayImage(src){
 return new Promise(resolve=>{
  const img=new Image()
  img.referrerPolicy='no-referrer'
  let finished=false
  const end=ok=>{if(finished)return;finished=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(ok)}
  const timer=setTimeout(()=>end(false),6000)
  img.onload=()=>end(img.naturalWidth>0);img.onerror=()=>end(false)
  img.src=src
 })
}
async function getCapturedImage(url){
 // Copy image bytes when permitted; a visible external URL is an online-only fallback.
 if(url.startsWith('data:')){
  if(url.length>42*1024*1024||!await canDisplayImage(url))throw Error('画像を読み込めません')
  return {extra:url,remote:false}
 }
 const control=new AbortController()
 const timeout=setTimeout(()=>control.abort(),6000)
 try{
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:control.signal})
  if(!response.ok)throw Error('画像へのアクセス不可')
  const blob=await response.blob()
  if(!/^image\//i.test(blob.type))throw Error('画像形式ではありません')
  const extra=await fileAsData(blob)
  if(!await canDisplayImage(extra))throw Error('画像を読み込めません')
  return {extra,remote:false}
 }catch{
  if(httpURL(url)&&await canDisplayImage(url))return {extra:url,remote:true}
  throw Error('画像を取り込めません。画像そのものをコピーするか、写真に保存して追加してください。')
 }finally{clearTimeout(timeout)}
}
function swatchSpot(clientX,clientY){
 const rect=main.getBoundingClientRect()
 const x=Number.isFinite(clientX)?clientX-rect.left:main.clientWidth/2
 const y=Number.isFinite(clientY)?clientY-rect.top:main.clientHeight*.4
 return {x:(x-X)/z,y:(y-Y)/z}
}
function storeCapture(items,spot){
 items.forEach((n,i)=>{
  notes.push({...n,x:spot.x-(n.type==='photo'?145:130)+i*23,y:spot.y-30+i*26,r:0})
 })
 render()
 persist(items.some(n=>n.remote)?'外部画像のURLで保存':'✓ 保存済み')
}
async function importCapture(content,spot){
 if(!boardReady){alert('ボードを読み込んでいます。少し待ってからもう一度お試しください。');return false}
 stopBoardGlide()
 try{
  const result=[]
  if(content.files?.length){
   if(content.files.length>20)throw Error('一度に取り込める画像は20枚までです。')
   statusText.textContent='取り込み中…'
   for(const file of content.files){
    const extra=await fileAsData(file)
    if(!await canDisplayImage(extra))throw Error('この画像形式を表示できません')
    result.push({type:'photo',text:'',extra})
   }
  }else{
   const n=captureCandidate(content)
   if(!n)return false
   if(n.type==='photo'){
    statusText.textContent='取り込み中…'
    const {extra,remote}=await getCapturedImage(n.url)
    result.push({type:'photo',text:n.text,extra,remote})
   }else if(content.probeImage&&n.type==='link'&&!content.html&&content.uri&&!n.extra){
    // Some browsers expose dragged images as extensionless URI-list URLs.
    statusText.textContent='取り込み中…'
    if(await canDisplayImage(n.text)){
     try{const {extra,remote}=await getCapturedImage(n.text);result.push({type:'photo',text:'',extra,remote})}
     catch{result.push({type:'photo',text:'',extra:n.text,remote:true})}
    }else result.push(n)
   }else result.push(n)
  }
  if(!result.length)return false
  storeCapture(result,spot)
  return true
 }catch(err){statusText.textContent='取り込み不可';alert(err.message||'取り込みに失敗しました');return false}
}
function openCapture(message){
 if(editor.open||guide.open)return
 // The fallback is an ordinary input so the system's long-press Paste remains available.
 captureMessage.textContent=message||'コピーした画像・文章・URLを貼り付けてください。'
 if(!captureDialog.open){captureText.value='';captureDialog.showModal()}
 captureText.focus()
}
async function fromClipboard(){
 if(editor.open||guide.open||captureDialog.open)return
 stopBoardGlide()
 try{
  if(!navigator.clipboard?.read)throw Error('read unsupported')
  const items=await navigator.clipboard.read()
  const files=[]
  let html='',text='',uri=''
  for(const item of items){
   const type=item.types.find(t=>/^image\//i.test(t))
   if(type){files.push(await item.getType(type));continue}
   if(!html&&item.types.includes('text/html'))html=await (await item.getType('text/html')).text()
   if(!text&&item.types.includes('text/plain'))text=await (await item.getType('text/plain')).text()
   if(!uri&&item.types.includes('text/uri-list'))uri=await (await item.getType('text/uri-list')).text()
  }
  if(files.length||html||text||uri){
   if(await importCapture({files,html,text,uri},swatchSpot()))return
  }
  openCapture('取り込みたい内容をここにペーストしてください。')
 }catch{openCapture('読み取りが許可されない場合は、入力欄を長押ししてペーストしてください。')}
}
capture.onclick=fromClipboard
captureCancel.onclick=()=>captureDialog.close()
captureDialog.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 if(await importCapture({text:captureText.value},swatchSpot()))captureDialog.close()
}
document.onpaste=async e=>{
 if(guide.open)return
 const content=transferContent(e.clipboardData)
 if(editor.open){
  // Editing an existing card retains native text paste.
  if(content.files.length&&current.type==='photo'){e.preventDefault();readImage(content.files[0])}
  return
 }
 if(!content.files.length&&!content.html&&!content.text&&!content.uri)return
 e.preventDefault()
 if(await importCapture(content,swatchSpot())&&captureDialog.open)captureDialog.close()
}
function acceptsDrag(data){
 return Array.from(data?.types||[]).some(t=>['Files','text/html','text/plain','text/uri-list'].includes(t))
}
main.ondragover=e=>{
 if(editor.open||guide.open||captureDialog.open||!acceptsDrag(e.dataTransfer))return
 e.preventDefault();e.dataTransfer.dropEffect='copy'
 main.classList.add('accepting-drop')
}
main.ondragleave=e=>{
 if(!e.relatedTarget||!main.contains(e.relatedTarget))main.classList.remove('accepting-drop')
}
main.ondrop=async e=>{
 main.classList.remove('accepting-drop')
 if(editor.open||guide.open||captureDialog.open||!acceptsDrag(e.dataTransfer))return
 e.preventDefault()
 const content=transferContent(e.dataTransfer),spot=swatchSpot(e.clientX,e.clientY)
 content.probeImage=true
 await importCapture(content,spot)
}
area.oninput=()=>area.setCustomValidity('')
cancel.onclick=()=>editor.close()
editor.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const text=area.value.trim()
 if(editType==='link'){
  try{if(!/^https?:$/.test(new URL(text).protocol))throw Error()}
  catch{area.setCustomValidity('http または https のURLを入力してください');return area.reportValidity()}
 }
 if(!notes.includes(current)){
  current.x=(main.clientWidth/2-X)/z-(editType==='photo'?145:130)
  current.y=(main.clientHeight*.4-Y)/z-90
  notes.push(current)
 }
 current.type=editType
 current.text=text
 current.extra=editType==='photo'?picture:editType==='memo'?'':detail.value.trim()
 if(editType==='memo'&&draftCitation.trim())current.quoteSource=draftCitation.trim()
 else if(editType==='quote')delete current.quoteSource
 editor.close()
 render()
 persist()
}
function forgetNote(note){
 const index=notes.indexOf(note)
 if(index<0)return false
 notes.splice(index,1)
 deleted.push({note,index})
 if(deleted.length>30)deleted.shift()
 undo.disabled=false
 persist()
 return true
}
removeNote.onclick=()=>{
 forgetNote(current)
 editor.close()
 render()
}
undo.onclick=()=>{
 stopBoardGlide()
 const entry=deleted.pop()
 if(!entry)return
 notes.splice(Math.min(entry.index,notes.length),0,entry.note)
 render()
 persist()
}
// The wallpaper and the notes share one board-space coordinate system.
// The image is a repeating 960px tile at 100%; translating or zooming
// must act on its origin and its scale exactly like the paper.
let textureZoom
function transform(){
 board.style.transform='translate('+X+'px,'+Y+'px) scale('+z+')'
 const percent=Math.round(z*100)+'%'
 if(scale.textContent!==percent)scale.textContent=percent
 main.style.backgroundPosition=X+'px '+Y+'px'
 if(textureZoom!==z){
  main.style.backgroundSize=(960*z)+'px auto'
  textureZoom=z
 }
}
function boundedZoom(value){
 return Math.min(3,Math.max(Math.min(.1,z),value))
}
function zoom(f,x=main.clientWidth/2,y=main.clientHeight/2){
 const next=boundedZoom(z*f)
 X=x-(x-X)*next/z
 Y=y-(y-Y)*next/z
 z=next
 transform()
}
// Only discrete button actions have easing. A two-finger gesture is
// direct manipulation, with no spring or animated catch-up.
function animateView(x,y,next){
 stopBoardGlide(false)
 if(reducedMotion()||(X===x&&Y===y&&z===next)){
  X=x;Y=y;z=next;transform();persist();return
 }
 const from={x:X,y:Y,z},duration=165
 let time=0
 const job=(dt,_t,elapsed)=>{
  time=Math.min(duration,time+Math.max(dt,elapsed))
  const a=1-Math.pow(1-time/duration,3)
  X=from.x+(x-from.x)*a
  Y=from.y+(y-from.y)*a
  z=from.z+(next-from.z)*a
  if(time>=duration){X=x;Y=y;z=next}
  transform()
  if(time>=duration){coastFrame=null;persist();return false}
  return true
 }
 coastFrame=job;motionEngine.add(job)
}
function buttonZoom(f){
 const x=main.clientWidth/2,y=main.clientHeight/2,next=boundedZoom(z*f)
 animateView(x-(x-X)*next/z,y-(y-Y)*next/z,next)
}
plus.onclick=()=>buttonZoom(1.25)
minus.onclick=()=>buttonZoom(.8)
scale.onclick=()=>{
 if(!notes.length){animateView(0,0,1);return}
 const els=[...board.querySelectorAll('article:not(.is-deleting)')]
 const l=Math.min(...notes.map(n=>n.x)),t=Math.min(...notes.map(n=>n.y))
 const w=Math.max(...els.map(e=>e.note.x+e.offsetWidth))-l
 const h=Math.max(...els.map(e=>e.note.y+e.offsetHeight))-t
 const H=main.clientHeight-(innerWidth<=760?150:100)
 const next=Math.min(1.2,(main.clientWidth-42)/w,Math.max(60,H-32)/h)
 animateView((main.clientWidth-w*next)/2-l*next,(H-h*next)/2-t*next,next)
}
// A tap edits; a quick left swipe peels the paper off; a hold picks it up.
// All gesture thresholds are in screen pixels, independent of board zoom.
const points=new Map()
const HOLD_MS=150, TAP_RELEASE_MS=260, DRAG_SLOP=3, SLOP=8
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
let gesture=null,holdTimer=0,coastFrame=null
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
// One frame clock for the board and every piece of paper. A motion can be
// redirected in place, without constructing a new fixed-duration animation.
const motionEngine={
 jobs:new Set(),frame:null,last:null,
 add(job){
  this.jobs.add(job)
  if(this.frame===null)this.frame=requestAnimationFrame(t=>this.tick(t))
 },
 remove(job){
  this.jobs.delete(job)
  if(!this.jobs.size){
   if(this.frame!==null)cancelAnimationFrame(this.frame)
   this.frame=null;this.last=null
  }
 },
 clear(){
  if(this.frame!==null)cancelAnimationFrame(this.frame)
  this.jobs.clear();this.frame=null;this.last=null
 },
 tick(t){
  this.frame=null
  const elapsed=this.last===null?16:t-this.last
  this.last=t
  const dt=clamp(elapsed,1,32)
  for(const job of [...this.jobs])if(this.jobs.has(job)&&!job(dt,t,elapsed))this.jobs.delete(job)
  if(this.jobs.size){
   if(this.frame===null)this.frame=requestAnimationFrame(time=>this.tick(time))
  }else this.last=null
 }
}
const springProfiles={
 press:{k:1900,d:80},
 held:{k:1260,d:64}, // light paper under the finger
 land:{k:900,d:60},  // settles without a sudden stop
 return:{k:610,d:48},// the pin pulls a cancelled swipe back
 peel:{k:950,d:58}   // a light paper leaving the board
}
function springStep(p,axis,target,k,d,dt){
 let left=dt/1000
 const v='v'+axis
 while(left>0.000001){
  const h=Math.min(left,.008)
  p[v]+=((target-p[axis])*k-p[v]*d)*h
  p[axis]+=p[v]*h
  left-=h
 }
}
function clearHold(){
 clearTimeout(holdTimer)
 holdTimer=0
}
function point(e){return {x:e.clientX,y:e.clientY}}
function recordMotion(g,p,t){
 if(!Number.isFinite(t))return
 const a=g.motion||(g.motion=[])
 const previous=a.at(-1)
 if(previous&&t<previous.t)return
 if(!previous||Math.hypot(p.x-previous.x,p.y-previous.y)>=.5)g.lastMotionAt=t
 a.push({...p,t})
 while(a.length>1&&t-a[0].t>95)a.shift()
 if(a.length>12)a.shift()
}
function motionVelocity(g){
 const a=g.motion
 if(!a||a.length<2)return {x:0,y:0}
 const first=a[0],last=a.at(-1),dt=last.t-first.t
 if(dt<8||last.t-g.lastMotionAt>65)return {x:0,y:0}
 return {x:(last.x-first.x)/dt,y:(last.y-first.y)/dt}
}
// Coasting is deliberately short and bounded. Touching the board, tapping
// a zoom control or starting another gesture stops it immediately.
// The same cancellable board job is also used for discrete zoom controls.
function stopBoardGlide(save=true){
 if(coastFrame===null)return
 motionEngine.remove(coastFrame)
 coastFrame=null
 if(save)persist()
}
function startBoardGlide(g){
 if(reducedMotion())return
 let {x:vx,y:vy}=motionVelocity(g)
 const initial=Math.hypot(vx,vy)
 if(initial<.22)return
 const speedFactor=Math.min(1,1.65/initial)
 vx*=speedFactor;vy*=speedFactor
 const limit=clamp(Math.min(main.clientWidth,main.clientHeight)*.24,70,150)
 let traveled=0,life=0
 const job=(dt,_t,elapsed)=>{
  if(elapsed>100){coastFrame=null;persist();return false}
  const decay=Math.exp(-dt/110)
  const dx=vx*110*(1-decay),dy=vy*110*(1-decay)
  const distance=Math.hypot(dx,dy)
  const amount=distance?Math.min(1,(limit-traveled)/distance):0
  X+=dx*amount;Y+=dy*amount;traveled+=distance*amount;life+=dt
  transform()
  vx*=decay;vy*=decay
  if(Math.hypot(vx,vy)<.07||traveled>=limit-.01||life>=320){
   coastFrame=null;persist();return false
  }
  return true
 }
 stopBoardGlide(false)
 coastFrame=job
 motionEngine.add(job)
}
window.addEventListener?.('pagehide',()=>stopBoardGlide())
document.addEventListener?.('visibilitychange',()=>{if(document.hidden)stopBoardGlide()})
function pair(){
 const [a,b]=points.values(),rect=main.getBoundingClientRect()
 return [(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top,Math.hypot(a.x-b.x,a.y-b.y)||1]
}
function paperFor(card){
 if(!card._paper){
  const n=card.note
  card._paper={card,x:n.x,y:n.y,r:n.r||0,a:1,s:1,vx:0,vy:0,vr:0,va:0,vs:0,job:null,kind:'static'}
 }
 return card._paper
}
function restingPaper(card){
 const n=card.note
 return {x:n.x,y:n.y,r:n.r||0,a:1,s:1}
}
function drawPaper(p){
 const {card}=p,n=card.note
 card.style.transform=noteTransform(n,p.x-n.x,p.y-n.y,p.r-(n.r||0),p.s)
 card.style.opacity=p.a>=.999?'':String(clamp(p.a,0,1))
 if(p.owner){p.owner.visualX=p.x;p.owner.visualY=p.y}
 if(p.track&&p.kind==='return')p.track.style.opacity=String(clamp(Math.abs(p.x-n.x)*z/18,0,1))
 if(p.track&&p.kind==='peel')p.track.style.opacity=String(Math.min(p.trackOpacity||1,clamp(p.a,0,1)))
}
function zeroPaperVelocity(p){p.vx=p.vy=p.vr=p.va=p.vs=0}
function atPaperRest(p){
 const t=p.target
 return Math.hypot(p.x-t.x,p.y-t.y)*z<.45&&Math.hypot(p.vx,p.vy)*z<7&&
  Math.abs(p.r-t.r)<.08&&Math.abs(p.vr)<2&&Math.abs(p.a-t.a)<.008&&Math.abs(p.va)<.08&&Math.abs(p.s-t.s)<.001&&Math.abs(p.vs)<.015
}
function finishPaper(p){
 if(p.job)motionEngine.remove(p.job)
 p.job=null
 Object.assign(p,p.target)
 zeroPaperVelocity(p);drawPaper(p)
 const done=p.done;p.done=null
 if(done)done()
}
function aimPaper(p,target,profile,options={}){
 p.target=target;p.kind=profile;p.profile=springProfiles[profile]
 p.maxLag=options.maxLag;p.minX=options.minX;p.done=options.done||null
 if(reducedMotion()||atPaperRest(p)){finishPaper(p);return}
 if(p.job)return // retarget the existing spring, keeping its position and velocity
 const job=dt=>{
  const {k,d}=p.profile,t=p.target
  for(const axis of ['x','y','r','a','s'])springStep(p,axis,t[axis],k,d,dt)
  if(p.maxLag!=null){
   const dx=t.x-p.x,dy=t.y-p.y,lag=Math.hypot(dx,dy)*z
   if(lag>p.maxLag){
    const f=p.maxLag/lag
    p.x=t.x-dx*f;p.y=t.y-dy*f
   }
  }
  if(p.minX!=null&&p.x<p.minX){p.x=p.minX;if(p.vx<0)p.vx=0}
  p.a=clamp(p.a,0,1);p.s=clamp(p.s,.94,1.07)
  drawPaper(p)
  if(atPaperRest(p)||(p.kind==='peel'&&p.a<.015)){
   finishPaper(p);return false
  }
  return true
 }
 p.job=job;motionEngine.add(job)
}
// Stop any previous animation at its current rendered coordinates, not at
// its old destination. This lets a new finger interrupt moving paper.
function clearSettle(card){
 const p=card._paper
 if(p){
  if(p.job)motionEngine.remove(p.job)
  p.job=null;p.done=null;p.owner=null
  p.track?.remove();p.track=null
  zeroPaperVelocity(p)
 }
 card.classList.remove('is-settling','is-swiping','is-lifted','is-pressed')
}
function restorePaper(card,animate=true){
 if(!card)return
 const p=paperFor(card)
 // Redirecting a returning swipe into another gesture must not leave its
 // red tray or elevated stacking order behind.
 if(p.track){p.track.remove();p.track=null;card.classList.remove('is-settling','is-swiping')}
 card.classList.remove('is-pressed','is-lifted')
 p.owner=null
 if(!animate){if(p.job)motionEngine.remove(p.job);p.job=null;p.target=restingPaper(card);finishPaper(p);return}
 aimPaper(p,restingPaper(card),'land')
}
function swipeThreshold(card){
 return clamp(card.offsetWidth*z*.34,42,96)
}
function makeTrack(g){
 const card=g.card,track=document.createElement('div'),paper=paperFor(card)
 if(paper.job)motionEngine.remove(paper.job)
 paper.job=null;paper.done=null;zeroPaperVelocity(paper)
 g.swipeStartScale=paper.s
 track.className='swipe-track'
 track.setAttribute('aria-hidden','true')
 track.innerHTML=icon('M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5')
 track.style.width=card.offsetWidth+'px'
 track.style.height=card.offsetHeight+'px'
 track.style.transform=noteTransform(card.note)
 track.style.setProperty('--track-icon',clamp(25/z,23,66)+'px')
 track.style.setProperty('--track-inset',clamp(12/z,12,31)+'px')
 board.insertBefore(track,card)
 card.classList.remove('is-pressed')
 card.classList.add('is-swiping')
 g.track=track
 g.threshold=swipeThreshold(card)
}
function canFlick(g){
 const {x:vx,y:vy}=motionVelocity(g)
 // A light, decisive left flick can remove a note, but not a tiny nudge
 // or a gesture that's already moved back toward its resting position.
 return g.distance>=Math.max(30,g.threshold*.58)&&
  g.distance>=(g.maxDistance||0)-6&&-vx>=.72&&-vx>Math.abs(vy)*1.4
}
function followSwipe(g,p){
 const dx=Math.max(0,g.start.x-p.x),dy=clamp((p.y-g.start.y)*.12,-16,16)
 g.distance=dx;g.maxDistance=Math.max(g.maxDistance||0,dx)
 const extra=Math.max(0,dx-g.threshold)
 const mapped=Math.min(dx,g.threshold)+18*(1-Math.exp(-extra/18))
 const n=g.card.note,paper=paperFor(g.card),initial=g.startPaper||restingPaper(g.card)
 // If a returning card was grabbed mid-motion, blend from where it was
 // actually seen; the new deletion still requires a deliberate new swipe.
 const blend=1-clamp(dx/g.threshold,0,1)
 const displayed=clamp(mapped+(n.x-initial.x)*z*blend,0,g.threshold+18)
 g.displayDistance=displayed
 const angle=-Math.min(4,displayed/g.threshold*2.2)
 paper.x=n.x-displayed/z
 paper.y=n.y+dy/z+(initial.y-n.y)*blend
 paper.r=(n.r||0)+angle+(initial.r-(n.r||0))*blend
 paper.a=1;paper.s=(g.swipeStartScale??1)+(1-(g.swipeStartScale??1))*clamp(dx/18,0,1)
 // At the resistance limit the displayed paper has less velocity than the
 // finger. Carry that actual velocity into the release spring.
 const v=motionVelocity(g),resistance=Math.exp(-extra/18)
 paper.vx=clamp(v.x*1000*resistance,-1700,1700)/z
 paper.vy=clamp(v.y*120,-180,180)/z
 paper.vr=0;paper.va=0;paper.vs=0
 drawPaper(paper)
 g.track.style.opacity=String(clamp(displayed/18,0,1))
 g.track.classList.toggle('is-armed',dx>=g.threshold||canFlick(g))
}
function settleSwipe(g,commit=false){
 const {card,track}=g
 if(!card||!track)return
 const p=paperFor(card),n=card.note
 const remove=commit&&forgetNote(n)
 const target=remove?{
  x:n.x-(g.displayDistance+clamp(card.offsetWidth*z*.25,46,100))/z,
  y:n.y-14/z,r:(n.r||0)-7,a:0,s:.98
 }:restingPaper(card)
 card.classList.remove('is-swiping','is-pressed')
 card.classList.add(remove?'is-deleting':'is-settling')
 p.track=track;p.trackOpacity=Number(track.style.opacity)||0;p.owner=null
 const done=()=>{
  track.remove();p.track=null
  if(remove)card.remove()
  else card.classList.remove('is-settling')
 }
 aimPaper(p,target,remove?'peel':'return',{minX:remove?undefined:n.x-(g.threshold+18)/z,done})
}
function lift(g){
 if(gesture!==g||g.mode!=='press'||points.size!==1)return
 g.mode='hold';g.holdOrigin=[...points.values()][0]
 const p=paperFor(g.card)
 g.visualX=p.x;g.visualY=p.y
 g.card.classList.remove('is-pressed')
 g.card.classList.add('is-lifted')
 aimPaper(p,{x:p.x,y:p.y,r:p.r,a:1,s:1.045},'held')
}
function paintHeld(g){
 const p=paperFor(g.card)
 p.owner=g
 aimPaper(p,{...restingPaper(g.card),s:1.045},'held',{maxLag:28})
}
function finishHeld(g,animate=true){
 const card=g.card,p=paperFor(card)
 card.classList.remove('is-lifted','is-pressed')
 p.owner=null
 restorePaper(card,animate)
}
function moveHeld(g,p,prev){
 const from=g.changed?prev:g.holdOrigin
 const dx=p.x-from.x,dy=p.y-from.y
 if(!g.changed&&Math.hypot(dx,dy)<DRAG_SLOP)return
 if(!dx&&!dy)return
 const n=g.card.note,paper=paperFor(g.card)
 if(!g.changed){
  // A grab during a landing animation starts at the visible position.
  n.x=paper.x;n.y=paper.y
  notes.splice(notes.indexOf(n),1);notes.push(n);board.append(g.card)
 }
 n.x+=dx/z;n.y+=dy/z
 g.changed=true
 paintHeld(g)
}
function tapCard(g){
 restorePaper(g.card)
 if(g.link)g.link.click()
 else edit(g.card.note)
}
function clearCardGesture(g){
 if(!g)return
 clearHold()
 if(g.mode==='swipe')settleSwipe(g,false)
 else if(g.mode==='hold')finishHeld(g)
 else if(g.card)restorePaper(g.card)
 if(g.changed)persist()
}
function startPinch(){
 clearCardGesture(gesture)
 const [x,y,d]=pair()
 gesture={mode:'pinch',changed:false,pinch:{x,y,d,active:false}}
}
function updatePinch(g){
 const [a,b,r]=pair()
 const p=g.pinch
 // Ignore only the initial finger-settling tremor. Once moving, every
 // event maps the old contact midpoint to the new midpoint exactly.
 if(!p.active&&Math.hypot(a-p.x,b-p.y)<2.5&&Math.abs(r-p.d)<3)return
 p.active=true
 const old=z,next=boundedZoom(old*r/p.d),ratio=next/old
 X=a-(p.x-X)*ratio
 Y=b-(p.y-Y)*ratio
 z=next
 p.x=a;p.y=b;p.d=r
 transform();g.changed=true
}
main.addEventListener('contextmenu',e=>{
 if(e.target.closest('article')&&gesture)e.preventDefault()
})
main.onpointerdown=e=>{
 if(e.button!==0||points.size>=2||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
 stopBoardGlide()
 const p=point(e)
 try{main.setPointerCapture(e.pointerId)}catch{}
 points.set(e.pointerId,p)
 if(points.size===2){startPinch();return}
 const card=e.target.closest('article:not(.is-deleting)')
 if(card){clearSettle(card);card.classList.add('is-pressed')}
 const paper=card?paperFor(card):null
 gesture={
  mode:card?'press':'pan',card,start:p,pressedAt:e.timeStamp,link:e.target.closest('a'),
  changed:false,panStarted:false,
  startPaper:paper?{x:paper.x,y:paper.y,r:paper.r,a:paper.a,s:paper.s}:null
 }
 recordMotion(gesture,p,e.timeStamp)
 if(card){
  aimPaper(paper,{x:paper.x,y:paper.y,r:paper.r,a:1,s:.982},'press')
  const g=gesture
  holdTimer=setTimeout(()=>lift(g),HOLD_MS)
 }
}
main.onpointermove=e=>{
 const prev=points.get(e.pointerId)
 if(!prev||!gesture)return
 const p=point(e)
 const g=gesture
 if(points.size===2){
  points.set(e.pointerId,p)
  updatePinch(g)
  return
 }
 points.set(e.pointerId,p)
 recordMotion(g,p,e.timeStamp)
 const totalX=p.x-g.start.x,totalY=p.y-g.start.y
 const distance=Math.hypot(totalX,totalY)
 if(g.mode==='press'){
  if(distance<SLOP)return
  // A small ambiguous diagonal remains undecided briefly; a clearly left
  // movement is a peel, and other directions pass through to board panning.
  const left=totalX<0&&-totalX>=Math.abs(totalY)*1.02
  if(!left&&totalX<0&&-totalX>Math.abs(totalY)*.65&&distance<14)return
  clearHold()
  if(left){
   g.mode='swipe';makeTrack(g)
  }else{
   g.mode='pan';restorePaper(g.card)
  }
 }
 if(g.mode==='swipe'){
  // An early shallow peel redirected vertically becomes a board pan.
  // Once the deletion is intentionally armed this cannot change modes.
  if(!g.track.classList.contains('is-armed')&&g.maxDistance<g.threshold*.65&&
   Math.abs(totalY)>18&&Math.abs(totalY)>Math.max(1,-totalX)*1.7){
   settleSwipe(g,false);g.mode='pan';movePan(g,p,prev)
  }else followSwipe(g,p)
 }else if(g.mode==='hold'){
  moveHeld(g,p,prev)
 }else if(g.mode==='pan'){
  movePan(g,p,prev)
 }
}
function movePan(g,p,prev){
 const dx=p.x-g.start.x,dy=p.y-g.start.y
 if(!g.panStarted){
  if(Math.hypot(dx,dy)<6)return
  X+=dx;Y+=dy;g.panStarted=true
 }else{
  const mx=p.x-prev.x,my=p.y-prev.y
  if(!mx&&!my)return
  X+=mx;Y+=my
 }
 transform();g.changed=true
}
function endPointer(e,cancelled){
 if(!points.has(e.pointerId))return
 const g=gesture,last=points.get(e.pointerId)
 if(g?.mode==='pinch'&&!cancelled&&points.size===2){
  points.set(e.pointerId,point(e));updatePinch(g)
 }
 points.delete(e.pointerId)
 clearHold()
 if(!g)return
 if(g.mode==='pinch'){
  if(g.changed)persist()
  if(points.size){
   const start=[...points.values()][0]
   gesture={mode:'pan',start,changed:false,panStarted:false}
   recordMotion(gesture,start,e.timeStamp)
  }else gesture=null
  return
 }
 gesture=null
 if(!cancelled)recordMotion(g,point(e),e.timeStamp)
 if(g.mode==='swipe'){
  // Update the release position as browsers may coalesce the last move.
  if(!cancelled)followSwipe(g,point(e))
  settleSwipe(g,!cancelled&&(g.distance>=g.threshold||canFlick(g)))
 }else if(g.mode==='hold'){
  if(!cancelled)moveHeld(g,point(e),last)
  finishHeld(g)
  if(g.changed)persist()
  else if(!cancelled&&e.timeStamp-g.pressedAt<TAP_RELEASE_MS){
   // An ordinary, slightly slower tap can cross the quick lift threshold.
   // If the card has not been dragged, still open the editor.
   tapCard(g)
  }
 }else if(g.mode==='press'&&!cancelled){
  // A release can arrive before a final pointermove on a very fast swipe.
  const p=point(e),dx=p.x-g.start.x,dy=p.y-g.start.y
  if(Math.hypot(dx,dy)>=SLOP){
   if(dx<0&&-dx>=Math.abs(dy)*1.02){
    makeTrack(g)
    followSwipe(g,p)
    settleSwipe(g,g.distance>=g.threshold||canFlick(g))
   }else{
    restorePaper(g.card);movePan(g,p,last)
    if(g.changed){persist();startBoardGlide(g)}
   }
   return
  }
  // A tap on the existing URL itself retains its original navigation action.
  tapCard(g)
 }else if(g.mode==='pan'){
  if(!cancelled)movePan(g,point(e),last)
  if(g.changed){persist();if(!cancelled)startBoardGlide(g)}
 }else{
  if(g.card)restorePaper(g.card)
  if(g.changed)persist()
 }
}
main.onpointerup=e=>endPointer(e,false)
main.onpointercancel=e=>endPointer(e,true)
main.onlostpointercapture=e=>endPointer(e,true)
let timer
main.onwheel=e=>{
 e.preventDefault()
 stopBoardGlide()
 const rect=main.getBoundingClientRect()
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?main.clientHeight:1)
 zoom(Math.exp(-delta*.002),e.clientX-rect.left,e.clientY-rect.top)
 clearTimeout(timer);timer=setTimeout(persist,200)
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
