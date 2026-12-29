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
let notes=[],deleted=[],db,X=0,Y=0,z=1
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
function noteTransform(n,dx=0,dy=0,dr=0){
 return 'translate('+(n.x+dx)+'px,'+(n.y+dy)+'px) rotate('+((n.r||0)+dr)+'deg)'
}
function position(el,n){el.style.transform=noteTransform(n)}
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
 undo.disabled=!deleted.length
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
 const entry=deleted.pop()
 if(!entry)return
 notes.splice(Math.min(entry.index,notes.length),0,entry.note)
 render()
 persist()
}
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
  const els=[...board.querySelectorAll('article:not(.is-deleting)')]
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
// A tap edits; a quick left swipe peels the paper off; a hold picks it up.
// All gesture thresholds are in screen pixels, independent of board zoom.
const points=new Map()
const HOLD_MS=150, TAP_RELEASE_MS=260, DRAG_SLOP=3, SLOP=8
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
let gesture=null,holdTimer=0
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
function clearHold(){
 clearTimeout(holdTimer)
 holdTimer=0
}
function point(e){return {x:e.clientX,y:e.clientY}}
function pair(){
 const [a,b]=points.values(),rect=main.getBoundingClientRect()
 return [(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top,Math.hypot(a.x-b.x,a.y-b.y)||1]
}
function clearSettle(card){
 const previous=card._settle
 if(!previous)return
 card._settle=null
 previous.animation?.cancel()
 previous.track?.remove()
 card.classList.remove('is-settling')
}
function swipeThreshold(card){
 return clamp(card.offsetWidth*z*.34,42,96)
}
function makeTrack(g){
 const card=g.card,track=document.createElement('div')
 track.className='swipe-track'
 track.setAttribute('aria-hidden','true')
 track.innerHTML=icon('M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5')
 track.style.width=card.offsetWidth+'px'
 track.style.height=card.offsetHeight+'px'
 track.style.transform=noteTransform(card.note)
 track.style.setProperty('--track-icon',clamp(25/z,23,66)+'px')
 track.style.setProperty('--track-inset',clamp(12/z,12,31)+'px')
 board.insertBefore(track,card)
 card.classList.add('is-swiping')
 g.track=track
 g.threshold=swipeThreshold(card)
}
function followSwipe(g,p){
 const dx=Math.max(0,g.start.x-p.x)
 const dy=clamp((p.y-g.start.y)*.12,-16,16)
 g.distance=dx
 // Follow the finger exactly until the delete threshold, then add a
 // soft stop. The paper cannot be pulled more than 18 screen px past it.
 const extra=Math.max(0,dx-g.threshold)
 const displayed=Math.min(dx,g.threshold)+18*(1-Math.exp(-extra/18))
 g.displayDistance=displayed
 const progress=dx/g.threshold
 const angle=-Math.min(4,displayed/g.threshold*2.2)
 g.card.style.transform=noteTransform(g.card.note,-displayed/z,dy/z,angle)
 g.track.style.opacity=String(clamp(displayed/18,0,1))
 g.track.classList.toggle('is-armed',progress>=1)
}
function settleSwipe(g,commit=false){
 const {card,track}=g
 if(!card||!track)return
 const from=card.style.transform
 const remove=commit&&forgetNote(card.note)
 const to=remove
  ?noteTransform(card.note,-(g.displayDistance+clamp(card.offsetWidth*z*.25,46,100))/z,-14/z,-7)
  :noteTransform(card.note)
 card.classList.remove('is-swiping')
 card.classList.add(remove?'is-deleting':'is-settling')
 card.style.transform=to
 const opacity=track.style.opacity||'0'
 const finish=()=>{
  track.remove()
  if(remove)card.remove()
  else card.classList.remove('is-settling')
 }
 if(reducedMotion()||typeof card.animate!=='function'){
  finish()
  return
 }
 const duration=remove?190:240
 const animation=card.animate(
  [{transform:from,opacity:1},{transform:to,opacity:remove?0:1}],
  {duration,easing:remove?'cubic-bezier(.22,.72,.35,1)':'cubic-bezier(.22,1.12,.36,1)'}
 )
 if(remove)card.style.opacity='0'
 track.animate([{opacity},{opacity:0}],{duration:Math.min(duration,180),fill:'forwards'})
 if(!remove)card._settle={animation,track}
 animation.onfinish=()=>{
  if(!remove&&card._settle?.animation!==animation)return
  if(!remove)card._settle=null
  finish()
 }
}
function lift(g){
 if(gesture!==g||g.mode!=='press'||points.size!==1)return
 g.mode='hold'
 g.holdOrigin=[...points.values()][0]
 g.card.classList.add('is-lifted')
}
function moveHeld(g,p,prev){
 // The shorter hold should not turn normal finger tremor into a drag.
 const from=g.changed?prev:g.holdOrigin
 const dx=p.x-from.x,dy=p.y-from.y
 if(!g.changed&&Math.hypot(dx,dy)<DRAG_SLOP)return
 if(!dx&&!dy)return
 const n=g.card.note
 if(!g.changed){
  notes.splice(notes.indexOf(n),1);notes.push(n);board.append(g.card)
 }
 n.x+=dx/z;n.y+=dy/z
 position(g.card,n)
 g.changed=true
}
function tapCard(g){
 if(g.link)g.link.click()
 else edit(g.card.note)
}
function clearCardGesture(g){
 if(!g)return
 clearHold()
 if(g.mode==='swipe')settleSwipe(g,false)
 if(g.mode==='hold')g.card.classList.remove('is-lifted')
 if(g.changed)persist()
}
function startPinch(){
 clearCardGesture(gesture)
 gesture={mode:'pinch',changed:false}
}
main.addEventListener('contextmenu',e=>{
 if(e.target.closest('article')&&gesture)e.preventDefault()
})
main.onpointerdown=e=>{
 if(e.button!==0||points.size>=2||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
 const p=point(e)
 try{main.setPointerCapture(e.pointerId)}catch{}
 points.set(e.pointerId,p)
 if(points.size===2){startPinch();return}
 const card=e.target.closest('article:not(.is-deleting)')
 if(card)clearSettle(card)
 gesture={
  mode:card?'press':'pan',card,start:p,pressedAt:e.timeStamp,link:e.target.closest('a'),
  changed:false,panStarted:false
 }
 if(card){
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
  const [x,y,d]=pair()
  points.set(e.pointerId,p)
  const [a,b,r]=pair()
  X+=a-x;Y+=b-y;zoom(r/d,a,b)
  g.changed=true
  return
 }
 points.set(e.pointerId,p)
 const dx=p.x-prev.x,dy=p.y-prev.y
 const totalX=p.x-g.start.x,totalY=p.y-g.start.y
 const distance=Math.hypot(totalX,totalY)
 if(g.mode==='press'){
  if(distance<SLOP)return
  clearHold()
  if(totalX<0&&-totalX>Math.abs(totalY)*1.12){
   g.mode='swipe'
   makeTrack(g)
  }else{
   // A non-left movement on a card neither moves nor deletes that card.
   g.mode='ignore'
   return
  }
 }
 if(g.mode==='swipe'){
  followSwipe(g,p)
 }else if(g.mode==='hold'){
  moveHeld(g,p,prev)
 }else if(g.mode==='pan'){
  if(!g.panStarted){
   if(distance<4)return
   X+=totalX;Y+=totalY;g.panStarted=true
  }else{X+=dx;Y+=dy}
  transform();g.changed=true
 }
}
function endPointer(e,cancelled){
 if(!points.has(e.pointerId))return
 const g=gesture,last=points.get(e.pointerId)
 points.delete(e.pointerId)
 clearHold()
 if(!g)return
 if(g.mode==='pinch'){
  if(g.changed)persist()
  if(points.size){
   gesture={mode:'pan',start:[...points.values()][0],changed:false,panStarted:false}
  }else gesture=null
  return
 }
 gesture=null
 if(g.mode==='swipe'){
  // Update the release position as browsers may coalesce the last move.
  if(!cancelled)followSwipe(g,point(e))
  settleSwipe(g,!cancelled&&g.distance>=g.threshold)
 }else if(g.mode==='hold'){
  if(!cancelled)moveHeld(g,point(e),last)
  g.card.classList.remove('is-lifted')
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
   if(dx<0&&-dx>Math.abs(dy)*1.12){
    makeTrack(g)
    followSwipe(g,p)
    settleSwipe(g,g.distance>=g.threshold)
   }
   return
  }
  // A tap on the existing URL itself retains its original navigation action.
  tapCard(g)
 }else if(g.changed)persist()
}
main.onpointerup=e=>endPointer(e,false)
main.onpointercancel=e=>endPointer(e,true)
main.onlostpointercapture=e=>endPointer(e,true)
let timer
main.onwheel=e=>{
 e.preventDefault()
 zoom(Math.exp(-e.deltaY*.002),e.x,e.y-main.offsetTop)
 clearTimeout(timer);timer=setTimeout(persist,200)
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
