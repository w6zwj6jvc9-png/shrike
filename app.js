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
undo.innerHTML=icon('M9 5l-6 6 6 6 M3 11h11q7 0 7 8')
help.innerHTML=icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2q-2 1-2 3 M12 17h.1')
help.onclick=()=>guide.showModal()
const samples=[
 ['memo',0,8,-4,'週末のやること\n□　花を買う\n□　読みかけの本を読む\n□　散歩に出かける'],
 ['photo',308,0,3,'いつか行きたい場所','lake.jpg'],
 ['quote',646,16,-3,'旅の楽しみは、\n道に迷うところから\n始まる。','旅のノートより'],
 ['photo',-7,277,3,'朝の一杯','coffee.jpg'],
 ['link',331,309,-3,'https://www.muji.com/jp/ja/','無印良品'],
 ['memo',650,280,4,'買いものリスト\n・コーヒー豆\n・オーツミルク\n・はちみつ']
].map(([type,x,y,r,text,extra],i)=>({type,x,y,r,text,extra,pin:['#bc5036','#426654','#b67927','#44636a','#bf5237','#53715d'][i],color:i===5?'peach':''}))
let notes=[],deleted,db,X=0,Y=0,z=1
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
  persist()
 }
}
function persist(){
 if(!db)return failed()
 statusText.textContent='保存中…'
 const tx=db.transaction('boards','readwrite')
 tx.objectStore('boards').put({notes,X,Y,z,w:main.clientWidth,h:main.clientHeight},1)
 tx.oncomplete=()=>statusText.textContent='✓ 保存済み'
 tx.onabort=failed
}
function position(el,n){
 el.style.transform='translate('+n.x+'px,'+n.y+'px) rotate('+(n.r||0)+'deg)'
}
function render(){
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
   img.src=n.extra
   el.append(n.text)
  }else if(n.type==='quote'){
   add('i','“')
   el.append(n.text)
   if(n.extra)add('em','— '+n.extra)
  }else if(n.type==='link'){
   el.innerHTML=icon(paths.link)
   add('b',n.extra||new URL(n.text).hostname)
   const a=add('a',new URL(n.text).hostname+' ↗')
   a.title=n.text
   a.href=n.text
   a.target='_blank'
   a.rel='noopener noreferrer'
  }else{
   const [title,...body]=n.text.split('\n')
   add('b',title)
   el.append(body.join('\n'))
  }
  board.append(el)
 })
 undo.disabled=!deleted
}
let current,picture,reading
editor.onclose=()=>{reading=null;save.disabled=false}
function edit(n,value='',image=''){
 current=n
 heading.textContent=labels[n.type]
 area.value=n.text||value
 area.placeholder={memo:'メモを書く',link:'https://…',quote:'引用文',photo:'説明（任意）'}[n.type]
 area.required=n.type!=='photo'
 area.setCustomValidity('')
 detail.hidden=!['quote','link'].includes(n.type)
 detail.placeholder=n.type==='quote'?'出典（任意）':'タイトル（任意）'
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
document.onpaste=e=>{
 if(guide.open)return
 const data=e.clipboardData,blob=data.files[0],s=data.getData('text/plain')
 if(blob?.type.startsWith('image/')&&(!editor.open||current.type==='photo')){
  e.preventDefault()
  readImage(blob)
 }else if(!editor.open&&s)edit({type:/^https?:\/\/\S+$/i.test(s)?'link':'memo'},s)
}
area.oninput=()=>area.setCustomValidity('')
cancel.onclick=()=>editor.close()
editor.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const text=area.value.trim()
 if(current.type==='link'){
  try{if(!/^https?:$/.test(new URL(text).protocol))throw Error()}
  catch{area.setCustomValidity('http または https のURLを入力してください');return area.reportValidity()}
 }
 if(!notes.includes(current)){
  current.x=(main.clientWidth/2-X)/z-(current.type==='photo'?145:130)
  current.y=(main.clientHeight*.4-Y)/z-90
  notes.push(current)
 }
 current.text=text
 current.extra=current.type==='photo'?picture:detail.value.trim()
 editor.close()
 render()
 persist()
}
removeNote.onclick=()=>{
 deleted=notes.splice(notes.indexOf(current),1)[0]
 editor.close()
 render()
 persist()
}
undo.onclick=()=>{notes.push(deleted);deleted=null;render();persist()}
function transform(){
 board.style.transform='translate('+X+'px,'+Y+'px) scale('+z+')'
 scale.textContent=Math.round(z*100)+'%'
 main.style.backgroundPosition=X+'px '+Y+'px'
}
function zoom(f,x=main.clientWidth/2,y=main.clientHeight/2){
 const next=Math.min(3,Math.max(.1,z*f))
 X=x-(x-X)*next/z
 Y=y-(y-Y)*next/z
 z=next
 transform()
}
plus.onclick=()=>{zoom(1.25);persist()}
minus.onclick=()=>{zoom(.8);persist()}
scale.onclick=()=>{
 if(!notes.length){X=Y=0;z=1}
 else{
  const els=[...board.children]
  const l=Math.min(...notes.map(n=>n.x)),t=Math.min(...notes.map(n=>n.y))
  const w=Math.max(...els.map(e=>e.note.x+e.offsetWidth))-l
  const h=Math.max(...els.map(e=>e.note.y+e.offsetHeight))-t
  const H=main.clientHeight-(innerWidth<=760?150:100)
  z=Math.min(1.2,(main.clientWidth-42)/w,Math.max(60,H-32)/h)
  X=(main.clientWidth-w*z)/2-l*z
  Y=(H-h*z)/2-t*z
 }
 transform();persist()
}
const points=new Map()
let card,start,moved
function pair(){
 const [a,b]=points.values()
 return [(a.x+b.x)/2,(a.y+b.y)/2-main.offsetTop,Math.hypot(a.x-b.x,a.y-b.y)||1]
}
main.onpointerdown=e=>{
 if(e.button||e.target.closest('a')||points.size>=2)return
 main.setPointerCapture(e.pointerId)
 points.set(e.pointerId,e)
 start=e
 moved=points.size>1
 card=moved?null:e.target.closest('article')
}
main.onpointermove=e=>{
 const prev=points.get(e.pointerId)
 if(!prev)return
 if(points.size===2){
  const [x,y,d]=pair()
  points.set(e.pointerId,e)
  const [a,b,r]=pair()
  X+=a-x;Y+=b-y;zoom(r/d,a,b)
  return
 }
 if(!moved&&Math.hypot(e.x-start.x,e.y-start.y)<5)return
 const dx=e.x-prev.x,dy=e.y-prev.y
 points.set(e.pointerId,e)
 if(card){
  const n=card.note
  if(!moved){notes.splice(notes.indexOf(n),1);notes.push(n);board.append(card)}
  n.x+=dx/z;n.y+=dy/z;position(card,n)
 }else{X+=dx;Y+=dy;transform()}
 moved=true
}
main.onpointerup=main.onpointercancel=e=>{
 if(!points.delete(e.pointerId))return
 if(moved)persist()
 else if(card&&e.type==='pointerup')edit(card.note)
 card=null
}
let timer
main.onwheel=e=>{
 e.preventDefault()
 zoom(Math.exp(-e.deltaY*.002),e.x,e.y-main.offsetTop)
 clearTimeout(timer);timer=setTimeout(persist,200)
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
