const main=document.querySelector('main'),area=document.querySelector('textarea')
const icon=d=>'<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
const paths={
 memo:'M12 4H4v16h16v-8 M11 14l1-4 8-8 3 3-8 8-4 1z',
 photo:'M3 4h18v16H3z M3 16l6-6 5 5 3-3 4 4 M16 7a1 1 0 1 0 .1 0',
 link:'M10 14l4-4 M8 11l-3 3a4 4 0 0 0 6 6l3-3 M16 13l3-3a4 4 0 0 0-6-6l-3 3',
 quote:'M4 5h6v7q0 6-6 7l4-7H4z M15 5h6v7q0 6-6 7l4-7h-4z'}
const quickComposer=document.querySelector('#quickComposer'),quickText=document.querySelector('#quickText'),quickSend=document.querySelector('#quickSend')
const labels={memo:'メモ',photo:'画像',link:'リンク',quote:'引用'}
for(const type in labels){
 const btn=document.createElement('button')
 btn.innerHTML=icon(paths[type])
 btn.title=labels[type]+'を追加'
 btn.setAttribute('aria-label',btn.title)
 btn.onclick=()=>{if(!gesture){if(type==='memo'&&quickComposer)openQuickComposer();else edit({type})}}
 document.querySelector('nav').append(btn)
}
capture.innerHTML=icon('M8 5h2a2 2 0 0 1 4 0h2v3H8z M8 6H5v15h14V6h-3')
arrange.innerHTML=icon('M3 3h10v10H3z M16 3h5v6h-5z M16 12h5v9h-5z M3 16h10v5H3z')
undo.innerHTML=icon('M9 5l-6 6 6 6 M3 11h11q7 0 7 8')
help.innerHTML=icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2q-2 1-2 3 M12 17h.1')
help.onclick=()=>{if(gesture)return;closeQuickComposer();stopBoardGlide();guide.showModal()}
const toolsButton=document.querySelector('#boardTools'),toolsPanel=document.querySelector('#boardControls')
if(toolsButton&&toolsPanel){
 toolsButton.innerHTML=icon('M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3')
 let toolsOpen=false
 const setToolsOpen=open=>{
  toolsOpen=open
  toolsPanel.classList.toggle('is-open',open)
  toolsButton.setAttribute('aria-expanded',String(open))
 }
 toolsButton.onclick=()=>setToolsOpen(!toolsOpen)
 main.addEventListener('pointerdown',()=>setToolsOpen(false),{passive:true})
 toolsPanel.addEventListener('keydown',e=>{if(e.key==='Escape'){setToolsOpen(false);toolsButton.focus()}})
}
const samples=[
 ['memo',0,8,-4,'週末のやること\n□　花を買う\n□　読みかけの本を読む\n□　散歩に出かける'],
 ['photo',308,0,3,'いつか行きたい場所','lake.jpg'],
 ['quote',646,16,-3,'旅の楽しみは、\n道に迷うところから\n始まる。','旅のノートより'],
 ['photo',-7,277,3,'朝の一杯','coffee.jpg'],
 ['link',331,309,-3,'https://www.muji.com/jp/ja/','無印良品'],
 ['memo',650,280,4,'買いものリスト\n・コーヒー豆\n・オーツミルク\n・はちみつ']
].map(([type,x,y,r,text,extra],i)=>({type,x,y,r,text,extra,pin:['#bc5036','#426654','#b67927','#44636a','#bf5237','#53715d'][i],color:i===5?'peach':''}))
let notes=[],deleted=[],db,X=0,Y=0,z=1,boardReady=false,cloudSync=null
const syncDialog=document.querySelector('#cloudDialog')
const bundlesEnabled=true
const activeArrivals=new Map()
let bundles=[],chainGlide=null
const FAN_SHAPE=4,CHAIN_SLOP=7,CHAIN_COMMIT=18,CHAIN_CLOSE=12
function chainDirection(v){
 const x=Number(v?.x),y=Number(v?.y),d=Math.hypot(x,y)
 return Number.isFinite(d)&&d>.01?(Math.abs(d-1)<1e-9?{x,y}:{x:x/d,y:y/d}):{x:1,y:0}
}
function chainState(g){
 if(!g.open)return {}
 if(g.fanShape!==FAN_SHAPE)return Number.isFinite(g.fanAngle)?{fanAngle:g.fanAngle}:{}
 const travel=Number(g.fanTravel),amount=Number(g.fanAmount)
 return {fanShape:FAN_SHAPE,fanDirection:chainDirection(g.fanDirection),...(Number.isFinite(travel)&&travel>0?{fanTravel:travel,fanAmount:Math.max(0,Math.min(travel,Number.isFinite(amount)?amount:travel))}:{})}
}
const copyBundles=()=>bundles.map(g=>({ids:[...g.ids],open:!!g.open,...chainState(g),...(g.home?{home:g.home.map(v=>({...v}))}:{})}))
function ensureBundleIds(){
 if(!bundlesEnabled)return
 for(const n of notes)if(!n.id)n.id='n_'+crypto.randomUUID().replace(/-/g,'')
}
function cleanBundles(){
 const ids=new Set(notes.map(n=>n.id)),seen=new Set()
 bundles=bundles.filter(g=>Array.isArray(g.ids)).map(g=>{
  const members=g.ids.filter(id=>ids.has(id)&&!seen.has(id)&&(seen.add(id),true))
  return {ids:members,open:!!g.open,...chainState(g),...(g.open&&Array.isArray(g.home)?{home:g.home.filter(v=>members.includes(v.id)).map(v=>({...v}))}:{})}
 }).filter(g=>g.ids.length>1)
}
function bundleFor(n){return bundlesEnabled?bundles.find(g=>g.ids.includes(n.id)):null}
function bundleNotes(g){return g.ids.map(id=>notes.find(n=>n.id===id)).filter(Boolean)}
function topOf(g){return notes.find(n=>n.id===g.ids.at(-1))}
function folded(n){const g=bundleFor(n);return g&&!g.open?g:null}
function visibleCards(){return [...board.querySelectorAll('article:not(.is-deleting)')].filter(c=>!c.classList.contains('bundle-hidden')&&!c.classList.contains('is-collected')&&!c.classList.contains('is-collecting-away'))}
function groupState(){return {layout:notes.map(snapshotNote),bundles:copyBundles(),order:notes.map(n=>n.id)}}
// Open fans keep their pre-opening coordinates. Closing is not a layout
// operation: the cards return to the original pile, even after a reload.
function fanCards(g){
 const cards=[...board.querySelectorAll('article:not(.is-deleting)')]
 return g.ids.map(id=>cards.find(c=>c.note.id===id)).filter(Boolean)
}
function fanAnchor(g){
 const head=topOf(g),card=fanCards(g).at(-1)
 if(!head||!card)return null
 const base=g.home?.find(v=>v.id===head.id)||head,m=cardMetrics(card,base.r||0)
 return {x:base.x+m.w/2,y:base.y+m.h/2,r:base.r||0,bottom:base.y+m.h/2+m.h*noteSize(head)/2}
}
// A stack becomes a chain of loose sheets, not a rotating fan. The
// front sheet follows the pulling thumb directly. Slack between sheets
// is taken up in order, so only the sheets already caught by the pull move.
function fanLayout(g,entries=fanCards(g),direction=g.fanDirection){
 const origin=fanAnchor(g)
 if(!origin||!entries.length)return null
 const d=chainDirection(direction),last=entries.length-1
 const projected=entries.reduce((sum,c)=>{
  const m=cardMetrics(c,origin.r)
  return sum+Math.abs(d.x)*m.bw+Math.abs(d.y)*m.bh
 },0)/entries.length
 const room=Math.abs(d.x)*main.clientWidth+Math.abs(d.y)*main.clientHeight
 const screenStep=clamp(projected*z*.44,34,92)
 const target=Math.max(last*26,Math.min(last*screenStep,Math.max(140,Math.min(520,room*.72))))/Math.max(.1,z)
 const travel=g.open&&g.fanShape===FAN_SHAPE&&g.fanTravel>0?g.fanTravel:Math.max(1,target)
 const step=travel/Math.max(1,last)
 const closed=entries.map(c=>{const m=cardMetrics(c);return {x:origin.x-m.w/2,y:origin.y-m.h/2,r:origin.r}})
 return {origin,closed,direction:d,travel,step,last}
}
function chainOffset(layout,i,amount){
 return Math.max(0,clamp(amount,0,layout.travel)-(layout.last-i)*layout.step)
}
function fanShapePose(layout,i,amount){
 const a=layout.closed[i],d=layout.direction,t=chainOffset(layout,i,amount)
 const fraction=clamp(t/Math.max(1,layout.step),0,1)
 // Tiny paper-specific staggering appears only as the sheet slides out;
 // the front card and fixed rear do not swing like a fan.
 const stagger=i===0||i===layout.last?0:(i%2?1:-1)*2*fraction
 return {x:a.x+d.x*t-d.y*stagger,y:a.y+d.y*t+d.x*stagger,r:a.r+(i===0||i===layout.last?0:(i%2?1:-1)*1.3*fraction)}
}
function fanOpenOpacity(layout,i,amount){
 if(i===layout.last)return 1
 const gap=chainOffset(layout,i+1,amount)-chainOffset(layout,i,amount)
 return clamp(gap/Math.max(.001,Math.min(8/z,layout.step*.3)),0,1)
}
// Direction-sensitive inertial travel. Use the most recent stroke, not
// the total gesture displacement: a last-moment reversal is meaningful.
function chainReleaseSpeed(g,time){
 const a=g.motion||[],d=g.direction
 if(!d||a.length<2)return 0
 const release=Number.isFinite(time)?time:a.at(-1).t
 const projection=p=>p.x*d.x+p.y*d.y
 let last=a.length-1
 while(last>0&&Math.abs(projection(a[last])-projection(a[last-1]))<.5)last--
 if(last===0||release-a[last].t>55)return 0
 const sign=Math.sign(projection(a[last])-projection(a[last-1]))
 let first=last-1
 while(first>0&&a[last].t-a[first-1].t<=65){
  const dx=projection(a[first])-projection(a[first-1])
  if(Math.abs(dx)>.5&&Math.sign(dx)!==sign)break
  first--
 }
 const dt=release-a[first].t
 if(dt<8)return 0
 return clamp((projection(a[last])-projection(a[first]))/dt,-2.4,2.4)
}
function chainReleasePlan(g,time){
 const speed=chainReleaseSpeed(g,time),s=Math.abs(speed)
 // Constant deceleration gives faster strokes disproportionately more
 // travel. At the boundary, brake just hard enough to land without bounce.
 const coastMs=reducedMotion()||s<.12?0:Math.min(340,s/.0065)
 const drift=s*coastMs*.5*Math.sign(speed)
 let target=clamp(g.amount+drift/z,0,g.layout.travel)
 if(target*z<(g.wasOpen?CHAIN_CLOSE:CHAIN_COMMIT))target=0
 const travel=Math.abs(target-g.amount)*z
 const duration=travel<.5?0:coastMs&&s>.12?clamp(2*travel/s,16,340):clamp(travel*2.1,90,170)
 return {speed,target,duration}
}
function applyFanShape(g,entries,amount,direction=g.fanDirection,layout=fanLayout(g,entries,direction)){
 if(!layout)return null
 const a=clamp(amount??layout.travel,0,layout.travel)
 for(let i=0;i<entries.length;i++)Object.assign(entries[i].note,fanShapePose(layout,i,a))
 Object.assign(g,{open:true,fanShape:FAN_SHAPE,fanAmount:a,fanTravel:layout.travel,fanDirection:layout.direction})
 delete g.fanAngle
 return layout
}
function spreadBundle(g){
 const entries=fanCards(g)
 if(!entries.length)return
 g.home=bundleNotes(g).map(n=>({id:n.id,x:n.x,y:n.y,r:n.r}))
 return applyFanShape(g,entries,null,{x:1,y:0})
}
// Migrate an older angular fan into the chain without touching its home.
function normalizeLegacyOpenFans(){
 for(const g of bundles){
  if(!g.open||!g.home||g.fanShape===FAN_SHAPE)continue
  const entries=fanCards(g)
  applyFanShape(g,entries,null,{x:1,y:0})
  for(const c of entries)position(c,c.note)
 }
}
function closeFan(g){
 for(const n of bundleNotes(g)){
  const v=g.home?.find(v=>v.id===n.id)
  if(v){n.x=v.x;n.y=v.y;if(v.r===undefined)delete n.r;else n.r=v.r}
  flippedCards.delete(n.id)
 }
 g.open=false;delete g.home;delete g.fanAngle;delete g.fanShape;delete g.fanAmount;delete g.fanTravel;delete g.fanDirection
}
function animateFanOpen(ids,layout,from=0,to=layout?.travel,visuals=null){
 if(!layout||reducedMotion())return
 const cards=ids.map(id=>[...board.children].find(c=>c.note?.id===id)).filter(Boolean)
 const duration=clamp((to-from)*z*.62,140,340)
 for(let i=0;i<cards.length;i++){
  const c=cards[i],p=paperFor(c),initial=fanShapePose(layout,i,from),v=visuals?.find(v=>v.id===c.note.id)||initial
  let elapsed=0
  const paint=t=>{
   const amount=from+(to-from)*t,pose=fanShapePose(layout,i,amount)
   pose.x+=(v.x-initial.x)*(1-t);pose.y+=(v.y-initial.y)*(1-t);pose.r+=((v.r||0)-initial.r)*(1-t)
   Object.assign(p,pose,{a:fanOpenOpacity(layout,i,amount),s:1,b:0,mx:0,my:0})
   drawPaper(p)
  }
  paint(0)
  const job=dt=>{
   elapsed+=dt
   const t=clamp(elapsed/duration,0,1)
   paint(1-Math.pow(1-t,2.4))
   if(t<1)return true
   p.job=null;return false
  }
  p.job=job;motionEngine.add(job)
 }
}
function fanVisuals(g){
 return fanCards(g).map(c=>{const p=paperFor(c),q=pivotCorrection(p);return {id:c.note.id,x:p.x+q.x,y:p.y+q.y,r:p.r}})
}
function animateFanClose(ids,from,layout,amount=layout?.travel){
 if(!layout||reducedMotion())return
 const g=bundles.find(v=>v.ids.includes(ids.at(-1)))
 if(!g)return
 const cards=fanCards(g),start=cards.map(c=>from.find(v=>v.id===c.note.id)||c.note)
 for(let i=0;i<cards.length;i++){
  const c=cards[i],n=c.note
  if(!c.animate)continue
  const keyframes=Array.from({length:25},(_,j)=>{
   const t=j/24,remaining=amount*(1-t),v=fanShapePose(layout,i,remaining),ideal=fanShapePose(layout,i,amount)
   v.x+=(start[i].x-ideal.x)*(1-t);v.y+=(start[i].y-ideal.y)*(1-t);v.r+=((start[i].r||0)-ideal.r)*(1-t)
   return {offset:t,transform:noteTransform(n,v.x-n.x,v.y-n.y,v.r-(n.r||0)),opacity:fanOpenOpacity(layout,i,remaining)}
  })
  c.classList.add('is-fan-closing')
  c.style.setProperty('--angle-layer',String(i))
  const a=c.animate(keyframes,{duration:clamp(amount*z*.62,110,320),easing:'cubic-bezier(.24,.84,.26,1)'})
  c._flipAnimation=a
  a.onfinish=()=>{if(c._flipAnimation===a){c._flipAnimation=null;c.classList.remove('is-fan-closing');c.style.removeProperty?.('--angle-layer')}}
 }
}
// A single clock moves the entire chain after release. The destination
// is saved before animation, but a fresh touch adopts the live position.
function paintChainGlide(glide,amount,t){
 const {layout,cards,from,initial}=glide
 glide.amount=amount
 for(let i=0;i<cards.length;i++){
  const c=cards[i],p=paperFor(c),q=fanShapePose(layout,i,amount),a=from[i],b=initial[i]
  q.x+=(a.x-b.x)*(1-t);q.y+=(a.y-b.y)*(1-t);q.r+=((a.r||0)-b.r)*(1-t)
  Object.assign(p,q,{a:fanOpenOpacity(layout,i,amount),s:1,b:0,mx:0,my:0,drive:0})
  c.classList.toggle('is-fan-spreading',amount*z>3)
  drawPaper(p)
 }
}
function stopChainGlide(useCurrent=false){
 const glide=chainGlide
 if(!glide)return false
 chainGlide=null;motionEngine.remove(glide.job)
 const current=useCurrent?glide.cards.map(c=>{const p=paperFor(c);return {id:c.note.id,x:p.x,y:p.y,r:p.r}}):null
 for(const c of glide.cards){
  c.classList.remove('is-angle-fan','is-fan-spreading');c.style.removeProperty?.('--angle-layer')
  restorePaper(c,false)
 }
 if(!useCurrent)return true
 const group=bundles.find(g=>g.ids.length===glide.ids.length&&g.ids.every((id,i)=>id===glide.ids[i]))
 if(!group)return true
 group.home=glide.home.map(v=>({...v}))
 if(glide.amount*z<CHAIN_CLOSE)closeFan(group)
 else{
  Object.assign(group,{open:true,fanShape:FAN_SHAPE,fanAmount:glide.amount,fanTravel:glide.layout.travel,fanDirection:glide.layout.direction})
  delete group.fanAngle
  for(const pose of current){
   const n=notes.find(n=>n.id===pose.id)
   if(n)Object.assign(n,{x:pose.x,y:pose.y,r:pose.r})
  }
 }
 const anchorId=gesture?.mode==='fan-rest'?gesture.card?.note.id:null
 render()
 if(anchorId){
  const anchor=notes.find(n=>n.id===anchorId),g=anchor&&bundleFor(anchor)
  if(g)gesture.card=g.open?fanCards(g).find(c=>c.note.id===anchorId):fanCards(g).at(-1)
 }
 persist()
 return true
}
function animateChainRelease(ids,layout,fromAmount,plan,visuals,home){
 if(reducedMotion()||plan.duration<=0)return
 const group=bundles.find(g=>g.ids.length===ids.length&&g.ids.every((id,i)=>id===ids[i]))
 if(!group)return
 const cards=fanCards(group),from=cards.map(c=>visuals.find(v=>v.id===c.note.id)||c.note)
 const glide={ids:[...ids],cards,layout,home,from,initial:cards.map((c,i)=>fanShapePose(layout,i,fromAmount)),amount:fromAmount,elapsed:0,job:null}
 for(let i=0;i<cards.length;i++){
  cards[i].classList.add('is-angle-fan');cards[i].style.setProperty('--angle-layer',String(i))
 }
 chainGlide=glide;paintChainGlide(glide,fromAmount,0)
 glide.job=(dt,_now,elapsed)=>{
  if(chainGlide!==glide)return false
  glide.elapsed+=elapsed>100?plan.duration:(Number.isFinite(elapsed)?Math.max(0,elapsed):dt)
  const u=clamp(glide.elapsed/plan.duration,0,1),t=u*(2-u)
  paintChainGlide(glide,fromAmount+(plan.target-fromAmount)*t,t)
  if(u<1)return true
  stopChainGlide(false);return false
 }
 motionEngine.add(glide.job)
}
function toggleBundle(g){
 if(gesture||!g||!bundles.includes(g))return
 remember(groupState())
 const ids=[...g.ids]
 if(!g.open){
  for(const other of bundles)if(other!==g&&other.open)closeFan(other)
  const layout=spreadBundle(g);render();animateFanOpen(ids,layout)
 }else{
  const from=fanVisuals(g),layout=fanLayout(g),amount=g.fanAmount??layout?.travel;closeFan(g);render();animateFanClose(ids,from,layout,amount)
 }
 persist()
}
function closeOpenFans(){
 if(gesture)return false
 const open=bundles.filter(g=>g.open)
 if(!open.length)return false
 if(open.length===1){toggleBundle(open[0]);return true}
 remember(groupState());for(const g of open)closeFan(g)
 render();persist();return true
}
// Dissolving is deliberately different from fanning: leave independently
// readable sheets with no fan overlap, preserving their original angles.
function spreadLoose(g){
 if(g.home)closeFan(g)
 const head=topOf(g),entries=fanCards(g).reverse()
 if(!head)return
 const width=Math.max(280,Math.min(1100,main.clientWidth/z-42)),origin=head.x
 let x=origin,y=head.y,rowHeight=0
 for(const c of entries){
  const n=c.note,m=cardMetrics(c),w=m.bw+22,h=m.bh+20
  if(x>origin&&x-origin+w>width){x=origin;y+=rowHeight+12;rowHeight=0}
  if(n!==head){n.x=x+(m.bw-m.w)/2;n.y=y+(m.bh-m.h)/2}
  x+=w;rowHeight=Math.max(rowHeight,h)
 }
}
function unbundle(g){
 if(gesture||!g||!bundles.includes(g))return
 stopBoardGlide();remember(groupState())
 if(!g.open||g.home)spreadLoose(g)
 bundles=bundles.filter(v=>v!==g)
 render();persist()
}
function detachFrom(n,prune=true){
 const g=bundleFor(n)
 if(!g)return
 g.ids=g.ids.filter(id=>id!==n.id);if(prune)cleanBundles()
}
function spikeNotes(n){
 const g=folded(n)
 const targets=g?bundleNotes(g):[n],value=!targets.every(v=>v.spiked===true)
 remember({pins:targets.map(note=>({note,spiked:note.spiked===true}))})
 for(const target of targets)target.spiked=value
 render();persist()
}
function hasSpike(n){return n.spiked===true||!!(folded(n)&&bundleNotes(folded(n)).some(v=>v.spiked===true))}
function bundleTarget(g){
 if(!bundlesEnabled||g.pickedIds?.size||!g.changed||Math.hypot(g.card.note.x-(g.bundleBefore?.layout.find(v=>v.note===g.card.note)?.x??g.card.note.x),g.card.note.y-(g.bundleBefore?.layout.find(v=>v.note===g.card.note)?.y??g.card.note.y))*z<16)return null
 const n=g.card.note,source=bundleFor(n)
 const moved=cardBounds(g.card),cx=(moved.l+moved.r)/2,cy=(moved.t+moved.b)/2
 let best=null,score=.67
 for(const c of visibleCards()){
  if(c===g.card||source&&source.ids.includes(c.note.id))continue
  const b=cardBounds(c),w=Math.max(0,Math.min(moved.r,b.r)-Math.max(moved.l,b.l)),h=Math.max(0,Math.min(moved.b,b.b)-Math.max(moved.t,b.t))
  const overlap=w*h/Math.max(1,Math.min((moved.r-moved.l)*(moved.b-moved.t),(b.r-b.l)*(b.b-b.t)))
  if(cx<b.l||cx>b.r||cy<b.t||cy>b.b||overlap<score)continue
  best=c;score=overlap
 }
 return best
}
function indicateBundle(g){
 const target=bundleTarget(g)
 if(g.bundleTarget!==target){g.bundleTarget?.classList.remove('bundle-target');target?.classList.add('bundle-target');g.bundleTarget=target}
}
function bundleDrop(g){
 if(!bundlesEnabled||!g.changed)return false
 const n=g.card.note,source=bundleFor(n),whole=source&&!source.open,best=bundleTarget(g)
 if(!best&&(!source||whole))return false
 remember(g.bundleBefore||groupState())
 const original=source?.home?.find(v=>v.id===n.id)
 if(original){if(original.r===undefined)delete n.r;else n.r=original.r}
 if(!best){detachFrom(n);render();return true}
 const target=bundleFor(best.note)
 const moving=whole?[...source.ids]:[n.id],base=target?[...target.ids]:[best.note.id]
 if(source){if(whole)bundles=bundles.filter(v=>v!==source);else detachFrom(n,false)}
 if(target)bundles=bundles.filter(v=>v!==target)
 bundles.push({ids:[...base,...moving],open:false})
 // The released piece becomes the visible top; retain every member's data.
 cleanBundles();render()
 return true
}
// A second finger can pick up other cards while the first finger keeps
// holding the floated paper. Nothing is removed from its original group
// until the primary finger releases, so cancellations never lose a card.
function heldIds(g){
 const bundle=folded(g.card.note)
 return bundle?[...bundle.ids]:[g.card.note.id]
}
function carriedIds(g){
 return [...new Set([...(g.pickedIds||[]),...heldIds(g)])]
}
function canCollect(g,card){
 return !!(bundlesEnabled&&g?.mode==='hold'&&card&&card!==g.card&&notes.includes(card.note)&&
  !card.classList.contains('bundle-hidden')&&!card.classList.contains('is-collecting-away')&&
  !card.classList.contains('is-collected')&&!carriedIds(g).includes(card.note.id))
}
function beginCollectTap(g,card,e,fanGroup=null){
 g.collectTap={id:e.pointerId,card,x:e.clientX,y:e.clientY,t:e.timeStamp,moved:false,fanGroup}
 try{main.setPointerCapture(e.pointerId)}catch{}
 e.preventDefault?.()
}
function cancelCollectTap(g){if(g)g.collectTap=null}
// A held folded bundle may still collect a neighbouring card with a tap.
// A moving second thumb pulls the chain instead. Preserve its initial touch.
function collectTapToFan(g,p,e){
 if(!p.fanGroup||g.pickedIds?.size||!bundles.includes(p.fanGroup))return false
 const first=points.values().next().value,start={x:p.x,y:p.y},next=point(e)
 if(!first||Math.hypot(next.x-start.x,next.y-start.y)<8)return false
 g.collectTap=null
 points.set(p.id,start);startAngleFan(p.fanGroup,g,p.t)
 points.set(p.id,next);updateAngleFan(gesture,p.id,e.timeStamp)
 return true
}
function trackCollectTap(g,e){
 const p=g?.collectTap
 if(!p||p.id!==e.pointerId)return false
 if(collectTapToFan(g,p,e))return true
 if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>13)p.moved=true
 return true
}
function endCollectTap(g,e,cancelled){
 const p=g?.collectTap
 if(!p||p.id!==e.pointerId)return false
 if(!cancelled&&collectTapToFan(g,p,e))return false
 g.collectTap=null
 if(!cancelled&&!p.moved&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=13&&e.timeStamp-p.t<=420&&canCollect(g,p.card))collectCard(g,p.card)
 return true
}
function collectCard(g,card){
 if(!canCollect(g,card))return
 const bundle=folded(card.note),ids=bundle?bundle.ids:[card.note.id]
 g.pickedIds||=new Set()
 for(const id of ids)g.pickedIds.add(id)
 g.collectedCards||=[]
 const n=card.note,a=paperFor(card),from={x:a.x,y:a.y,r:a.r}
 clearSettle(card)
 restorePaper(card,false)
 card.classList.add('is-collecting-away')
 const record={card,job:null};g.collectedCards.push(record)
 const hide=()=>{card.classList.add('is-collected');card.style.opacity='';position(card,n)}
 if(reducedMotion())hide()
 else{
  let elapsed=0
  // Board-space coordinates keep the flight attached to the moving hand
  // at any zoom. The primary card always remains under the first finger.
  const job=dt=>{
   if(gesture!==g){hide();return false}
   elapsed+=dt
   const t=clamp(elapsed/185,0,1),ease=1-Math.pow(1-t,3),p=paperFor(g.card)
   const tx=p.x+(g.card.offsetWidth-card.offsetWidth)/2,ty=p.y+(g.card.offsetHeight-card.offsetHeight)/2
   card.style.transform=noteTransform(n,from.x+(tx-from.x)*ease-n.x,from.y+(ty-from.y)*ease-n.y,(p.r-from.r)*ease+from.r-(n.r||0),1-ease*.25)
   card.style.opacity=String(1-Math.max(0,(t-.52)/.48))
   if(t>=1){hide();record.job=null;return false}
   return true
  }
  record.job=job;motionEngine.add(job)
 }
 showSplitDrop(g)
 const size=carriedIds(g).length,top=g.card
 top.classList.add('is-collecting')
 top.style.setProperty('--bundle-depth',String(Math.min(4,size-1)))
 if(!g.collectBadge){
  const badge=document.createElement('span');badge.className='collect-badge';badge.setAttribute('aria-live','polite')
  top.append(badge);g.collectBadge=badge
 }
 g.collectBadge.textContent=String(size)
 g.bundleTarget?.classList.remove('bundle-target');g.bundleTarget=null
 const paper=paperFor(top)
 clearFlex(paper)
 aimPaper(paper,{...restingPaper(top),s:materialFor(top.note).lift},'held')
}
function clearCollected(g){
 cancelCollectTap(g)
 for(const record of g.collectedCards||[]){
  if(record.job)motionEngine.remove(record.job)
  record.card.classList.remove('is-collecting-away','is-collected')
  record.card.style.opacity='';position(record.card,record.card.note)
 }
 g.collectedCards=[]
 g.collectBadge?.remove();g.collectBadge=null
 g.card?.classList.remove('is-collecting')
 if(g.card){
  const group=folded(g.card.note)
  if(group)g.card.style.setProperty('--bundle-depth',String(Math.min(4,group.ids.length-1)))
  else g.card.style.removeProperty?.('--bundle-depth')
 }
}
function commitCollected(g){
 const ids=carriedIds(g).filter(id=>notes.some(n=>n.id===id))
 if(ids.length<2)return false
 remember(g.bundleBefore||groupState())
 const picked=new Set(ids)
 // Remove only the selected members. Unselected members of other open
 // bundles stay together, and folded bundles are flattened into one stack.
 for(const group of bundles)group.ids=group.ids.filter(id=>!picked.has(id))
 bundles=bundles.filter(group=>group.ids.length>1)
 const n=g.card.note
 bundles.push({ids:[...ids.filter(id=>id!==n.id),n.id],open:false})
 notes.splice(notes.indexOf(n),1);notes.push(n)
 for(const id of ids)flippedCards.delete(id)
 cleanBundles();render();return true
}

function deleteBundle(g,animatedCard=null){
 if(gesture||!g||!bundles.includes(g))return false
 const members=bundleNotes(g)
 if(members.some(n=>n.spiked)){statusText.textContent='刺したカードを先に抜いてください';return false}
 stopBoardGlide()
 remember({bulk:notes.slice(),bundles:copyBundles()})
 const ids=new Set(g.ids)
 notes=notes.filter(n=>!ids.has(n.id));cleanBundles()
 if(animatedCard){
  for(const id of ids)flippedCards.delete(id)
  for(const el of [...board.children])if(el!==animatedCard&&el.note&&ids.has(el.note.id)){clearSettle(el);el.remove()}
  arrange.disabled=notes.length<2
 }else render()
 persist();return true
}
const sharing=window.ShrikeShare
const backDialog=document.querySelector('#backDialog'),shareDialog=document.querySelector('#shareDialog')
const flippedCards=new Set()
const flipEnabled=!!(sharing&&backDialog&&shareDialog)
const shareGlyph='M12 15V3 M8 7l4-4 4 4 M7 10H4v11h16V10h-3'
const editGlyph='M4 15v5h5L21 8l-5-5L4 15 M14 5l5 5'
let backCurrent=null,shareSession=null,cornerPull=null
function controlButton(label,path,className,action){
 const btn=document.createElement('button')
 btn.type='button';btn.className='card-control '+className;btn.title=label;btn.setAttribute('aria-label',label)
 if(path)btn.innerHTML=icon(path)
 btn.onclick=e=>{e?.stopPropagation();if(!gesture)action()}
 return btn
}
function setFace(card,back){
 const n=card.note
 card.classList.toggle('is-flipped',back)
 card.classList.toggle('is-compact-back',back&&card.offsetHeight>0&&card.offsetHeight<120)
 for(const child of card._frontContent||[]){
  child.inert=back
  child.setAttribute('aria-hidden',String(back))
 }
 card._backPanel?.remove();card._backPanel=null
 if(card._corner){
  card._corner.title=back?'表に戻す':'裏返す'
  card._corner.setAttribute('aria-label',card._corner.title)
  card._corner.setAttribute('aria-pressed',String(back))
 }
 if(!back)return
 const panel=document.createElement('div');panel.className='card-back'
 const top=document.createElement('div');top.className='back-details'
 function row(cls,value){
  const el=document.createElement('div');el.className=cls;el.textContent=value;top.append(el)
 }
 const date=sharing.dateLabel(n.createdAt)
 row('back-date',date?'採集日 '+date:'採集日未記録')
 const from=sharing.sources(n)
 if(from.length)row('back-source',from.join(' · '))
 row('back-note',n.backText?.trim()||'補足を書く')
 panel.append(top)
 card.append(panel);card._backPanel=panel
}
function flipCard(card){
 if(gesture||!notes.includes(card.note)||folded(card.note))return
 stopBoardGlide();clearSettle(card);restorePaper(card,false)
 const back=!flippedCards.has(card.note.id)
 if(back)flippedCards.add(card.note.id);else flippedCards.delete(card.note.id)
 setFace(card,back)
 if(!reducedMotion()&&card.animate){
  // A short perspective turn. The saved position and contact geometry never change.
  const base=noteTransform(card.note),angle=back?-78:78
  const a=card.animate([{transform:base+' perspective(620px) rotateY('+angle+'deg)'},{transform:base+' perspective(620px) rotateY(0deg)'}],{duration:180,easing:'cubic-bezier(.14,.75,.3,1)'})
  card._flipAnimation=a
  a.onfinish=()=>{if(card._flipAnimation===a)card._flipAnimation=null}
 }
}
// The paper corner only flips the card. Sharing uses the same lifted
// drag as moving/bundling, with the bottom toolbar as a temporary drop zone.
const cornerMotion={tap:12,flip:22}
function cornerDirection(dx,dy){return (dx<-16||dy<-16)&&dx<Math.max(18,-dy*.35)&&dy<Math.max(18,-dx*.35)}
function updateCornerPull(p,e){
 p.dx=e.clientX-p.x;p.dy=e.clientY-p.y
 const d=Math.hypot(p.dx,p.dy)
 p.corner.classList.toggle('corner-held',d<cornerMotion.tap||cornerDirection(p.dx,p.dy))
 p.corner.style.setProperty('--corner-peel',Math.min(21,14+d*.08)+'px')
}
function finishCornerPull(p,action='cancel'){
 if(cornerPull===p)cornerPull=null
 p.corner.classList.remove('corner-held')
 p.corner.style.setProperty('--corner-peel','14px')
 if(action==='flip')flipCard(p.card)
}
const shareDock=document.querySelector('#shareDrop'),splitDock=document.querySelector('#splitDrop'),shareToolbar=document.querySelector('nav')
if(shareDock)shareDock.innerHTML=icon(shareGlyph)+'<span>共有</span>'
if(splitDock)splitDock.innerHTML=icon('M9 3H3v6 M3 3l7 7 M15 21h6v-6 M21 21l-7-7 M14 3h7v7 M21 3l-7 7 M3 14v7h7 M3 21l7-7')+'<span>ばらす</span>'
function showSplitDrop(g){
 if(!splitDock)return
 const active=!!folded(g.card.note)&&!g.pickedIds?.size
 splitDock.hidden=!active;shareToolbar.classList.toggle('is-bundle-drag',active)
 if(!active){splitDock.classList.remove('is-ready');g.splitReady=false}
}
function shareItemsHeld(g){
 const ids=carriedIds(g)
 return ids.map(id=>notes.find(n=>n.id===id)).filter(Boolean)
}
function showShareDrop(g){
 if(!flipEnabled||!shareDock)return
 shareDock.hidden=false
 shareToolbar.classList.add('is-share-drag')
 shareDock.classList.remove('is-ready')
 g.shareReady=false;g.splitReady=false;showSplitDrop(g)
}
function updateShareDrop(g,p){
 if(!flipEnabled||!shareDock||shareDock.hidden)return false
 const hit=el=>{if(!el||el.hidden||!g.changed)return false;const r=el.getBoundingClientRect();return p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom}
 g.splitReady=hit(splitDock);splitDock?.classList.toggle('is-ready',g.splitReady)
 const armed=!g.splitReady&&hit(shareDock)
 g.shareReady=armed
 shareDock.classList.toggle('is-ready',armed)
 if(g.splitReady){g.bundleTarget?.classList.remove('bundle-target');g.bundleTarget=null;return true}
 if(!armed)return false
 g.bundleTarget?.classList.remove('bundle-target');g.bundleTarget=null
 const signature=carriedIds(g).join('|')
 if(signature!==g.shareSignature){
  g.shareSignature=signature
  g.sharePreparation?.abort.abort()
  const plan=sharing.format(shareItemsHeld(g))
  g.sharePreparation=plan.photos.length?prepareShare(plan):null
 }
 return true
}
function hideShareDrop(g,keepPreparation=false){
 if(shareDock){shareDock.hidden=true;shareDock.classList.remove('is-ready');shareToolbar.classList.remove('is-share-drag')}
 if(splitDock){splitDock.hidden=true;splitDock.classList.remove('is-ready');shareToolbar.classList.remove('is-bundle-drag')}
 if(g){
  g.shareReady=false;g.splitReady=false
  if(!keepPreparation)g.sharePreparation?.abort.abort()
  if(!keepPreparation)g.sharePreparation=null
 }
}
function restoreSharedDrag(g){
 // A share is a copy operation, not a move or bundle edit. Restore all
 // saved board coordinates and stacking order, including folded bundles.
 const before=g.bundleBefore
 for(const state of before?.layout||[]){
  if(!notes.includes(state.note))continue
  state.note.x=state.x;state.note.y=state.y
  if(state.r===undefined)delete state.note.r;else state.note.r=state.r
  if(state.size===undefined)delete state.note.size;else state.note.size=state.size
 }
 if(before?.order){
  const rank=new Map(before.order.map((id,i)=>[id,i]))
  notes.sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity))
 }
 clearCollected(g);finishHeld(g,false,true)
 render();persist()
}
function installCorner(card){
 const corner=controlButton('裏返す',null,'card-corner',()=>flipCard(card))
 corner.onpointerdown=e=>{
  if(e.button!==0||gesture||cornerPull||capturePull||composePull||clipboardBusy||folded(card.note))return
  e.stopPropagation();e.preventDefault()
  stopBoardGlide();clearSettle(card);restorePaper(card,false)
  cornerPull={card,corner,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0}
  try{corner.setPointerCapture(e.pointerId)}catch{}
  corner.classList.add('corner-held')
 }
 corner.onpointermove=e=>{
  const p=cornerPull;if(p?.corner!==corner||p.id!==e.pointerId)return
  e.stopPropagation();e.preventDefault();updateCornerPull(p,e)
 }
 corner.onpointerup=e=>{
  const p=cornerPull;if(p?.corner!==corner||p.id!==e.pointerId)return
  e.preventDefault();e.stopPropagation();updateCornerPull(p,e)
  const d=Math.hypot(p.dx,p.dy)
  const action=d<cornerMotion.tap||(d>=cornerMotion.flip&&cornerDirection(p.dx,p.dy))?'flip':'cancel'
  return finishCornerPull(p,action)
 }
 corner.onpointercancel=corner.onlostpointercapture=e=>{
  const p=cornerPull;if(p?.corner!==corner||p.id!==e.pointerId)return
  finishCornerPull(p)
 }
 corner.oncontextmenu=e=>e.preventDefault()
 // Pointer activation is handled above, so the generated click cannot flip twice.
 corner.onclick=e=>{e?.stopPropagation();if(!e||e.detail===0)flipCard(card)}
 card.append(corner);card._corner=corner
}
function editBack(n){
 if(!flipEnabled||!notes.includes(n))return
 stopBoardGlide()
 backCurrent=n
 backDate.textContent=sharing.dateLabel(n.createdAt)||'未記録'
 const original=sharing.nativeSource(n)
 backOriginal.textContent=original||'なし'
 backSource.value=n.backSource||''
 backText.value=n.backText||''
 if(!backDialog.open)backDialog.showModal()
}
if(flipEnabled){
 backCancel.onclick=()=>backDialog.close()
 backDialog.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  if(!backCurrent||!notes.includes(backCurrent)){backDialog.close();return}
  const note=backCurrent,source=backSource.value.trim(),body=backText.value.trim()
  if((note.backSource||'')!==source||(note.backText||'')!==body){
   remember({backs:[{note,source:note.backSource||'',text:note.backText||''}]})
   note.backSource=source;note.backText=body
   backDialog.close();render();persist()
  }else backDialog.close()
 }
 backDialog.onclose=()=>{backCurrent=null}
 shareClose.onclick=()=>shareDialog.close()
 shareDialog.onclose=()=>{
  if(!shareSession)return
  shareSession.abort.abort()
  for(const url of shareSession.urls)URL.revokeObjectURL(url)
  shareSession=null
 }
 shareCopy.onclick=async()=>{
  try{await navigator.clipboard.writeText(sharePreview.value);shareStatus.textContent='文章をコピーしました'}
  catch{sharePreview.focus();sharePreview.select?.();shareStatus.textContent='選択した文章をコピーしてください'}
 }
 shareNative.onclick=()=>sendPrepared(false)
 shareImages.onclick=()=>sendPrepared(true)
}
function canNative(data){
 if(typeof navigator.share!=='function')return false
 try{return !navigator.canShare||navigator.canShare(data)}catch{return false}
}
// Start preparing an image when the user deliberately enters the share drop zone.
// If it is ready on release, the native share sheet can receive the file
// directly. Otherwise the existing preparation dialog keeps all content.
function prepareShare(plan){
 const abort=new AbortController(),p={plan,abort,result:null}
 p.promise=sharing.prepare(plan,location.href,abort.signal).then(result=>p.result=result).catch(()=>null)
 return p
}
async function shareCards(items,preparation=null){
 if(!flipEnabled)return
 const selected=items.filter(n=>notes.includes(n))
 if(!selected.length){preparation?.abort.abort();return}
 stopBoardGlide()
 const plan=sharing.format(selected)
 const title=selected.length===1?'カードを共有':'束を共有（'+selected.length+'枚）'
 if(preparation&&(preparation.plan.text!==plan.text||JSON.stringify(preparation.plan.photos)!==JSON.stringify(plan.photos))){
  preparation.abort.abort();preparation=null
 }
 const ready=preparation?.result
 const nativeData=!plan.photos.length&&plan.text?{text:plan.text}:ready?.files.length&&!ready.unavailable.length?{text:plan.text,files:ready.files}:null
 // Keep the fast path synchronous until the browser opens its system share sheet.
 if(nativeData&&canNative(nativeData)){
  try{await navigator.share(nativeData);preparation?.abort.abort();return}
  catch(e){if(e?.name==='AbortError'){preparation?.abort.abort();return}}
 }
 return openShare(plan,title,preparation)
}
function shareLink(file,session){
 const a=document.createElement('a'),url=URL.createObjectURL(file)
 session.urls.push(url);a.href=url;a.download=file.name;a.textContent=file.name
 shareDownloads.append(a)
}
function updateShare(session){
 if(session!==shareSession||!shareDialog.open)return
 const {files,text,unavailable}=session
 const combined=files.length>0&&canNative({text,files}),textOnly=!!text&&canNative({text}),imagesOnly=files.length>0&&canNative({files})
 shareNative.hidden=!(combined||textOnly)
 shareNative.textContent=combined?'共有':'文章を共有'
 shareNative.disabled=false
 shareImages.hidden=combined||!imagesOnly
 shareCopy.disabled=!text
 shareStatus.textContent=(files.length?files.length+'枚の画像を準備しました。':'')+
  (unavailable.length?' 画像 '+unavailable.join('、')+' は取得できませんでした。URLがある場合は文章に含めています。':'')+
  (files.length&&!combined?' 文章と画像は別々に共有・保存してください。':'')
 if(!shareStatus.textContent)shareStatus.textContent=shareNative.hidden?'文章をコピーして使えます。':''
 shareDownloads.replaceChildren()
 for(const file of files)shareLink(file,session)
 if(text&&typeof File!=='undefined')shareLink(new File([text],'shrike.txt',{type:'text/plain;charset=utf-8'}),session)
}
async function openShare(plan,title,preparation=null){
 if(shareSession){shareSession.abort.abort();for(const url of shareSession.urls)URL.revokeObjectURL(url)}
 const session={text:plan.text,files:[],unavailable:[],urls:[],abort:preparation?.abort||new AbortController()}
 shareSession=session
 shareTitle.textContent=title;sharePreview.value=plan.text
 shareStatus.textContent=plan.photos.length?'画像を準備しています…':''
 shareNative.hidden=true;shareNative.disabled=true;shareImages.hidden=true;shareCopy.disabled=!plan.text
 shareDownloads.replaceChildren()
 if(!shareDialog.open)shareDialog.showModal()
 if(plan.photos.length){
  try{const result=preparation?await preparation.promise:await sharing.prepare(plan,location.href,session.abort.signal);if(!result)throw Error('画像を準備できません');Object.assign(session,result)}
  catch{if(session.abort.signal.aborted)return;session.unavailable=plan.photos.map(p=>p.index)}
 }
 updateShare(session)
}
async function sendPrepared(imagesOnly){
 const s=shareSession
 if(!s)return
 const mixed={text:s.text,files:s.files}
 const data=imagesOnly?{files:s.files}:s.files.length&&canNative(mixed)?mixed:{text:s.text}
 if(!canNative(data))return
 try{await navigator.share(data);if(shareSession===s)shareDialog.close()}
 catch(e){if(e?.name!=='AbortError'&&shareSession===s)shareStatus.textContent='共有できませんでした。文章のコピーやファイルの保存を試してください。'}
}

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
  bundles=Array.isArray(read.result?.bundles)?read.result.bundles:[]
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
  normalizeLegacyOpenFans()
  boardReady=true
  cloudSync?.init(read.result?.cloud,!read.result)
  persist()
 }
}
function persist(message="✓ 保存済み"){
 if(!db){failed();return Promise.resolve(false)}
 cloudSync?.localPersist()
 statusText.textContent='保存中…'
 const tx=db.transaction('boards','readwrite')
 const state={notes,X,Y,z,w:main.clientWidth,h:main.clientHeight,bundles:copyBundles()}
 if(cloudSync?.started)state.cloud=cloudSync.state
 tx.objectStore('boards').put(state,1)
 return new Promise(resolve=>{
  tx.oncomplete=()=>{statusText.textContent=cloudSync?.state.enabled?cloudSync.info():typeof message==='string'?message:'✓ 保存済み';resolve(true)}
  tx.onabort=()=>{failed();resolve(false)}
 })
}
const MIN_CARD_SIZE=.55,MAX_CARD_SIZE=2.25
function noteSize(n){const v=Number(n.size);return Number.isFinite(v)&&v>0?Math.max(MIN_CARD_SIZE,Math.min(MAX_CARD_SIZE,v)):1}
function defaultCardSize(type){return {photo:1.08,memo:1,quote:.95,link:.85}[type]||1}
function noteTransform(n,dx=0,dy=0,dr=0,s=1){
 return 'translate('+(n.x+dx)+'px,'+(n.y+dy)+'px) rotate('+((n.r||0)+dr)+'deg) scale('+(noteSize(n)*s)+')'
}
function position(el,n){el.style.transform=noteTransform(n)}
function render(){
 stopChainGlide(false)
 if(!gesture&&shareDock&&!shareDock.hidden)hideShareDrop(null)
 if(cornerPull)finishCornerPull(cornerPull,'cancel')
 ensureBundleIds();cleanBundles()
 for(const id of flippedCards)if(!notes.some(n=>n.id===id)||folded(notes.find(n=>n.id===id)))flippedCards.delete(id)
 for(const el of [...board.children])if(el.note)clearSettle(el)
 board.replaceChildren()
 for(const [n,flight] of activeArrivals)if(!notes.includes(n)){flight.cancel();activeArrivals.delete(n)}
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
   const knownRatio=n.aspect||(n.extra==='lake.jpg'||n.extra==='coffee.jpg'?700/467:0)
   if(knownRatio>0)img.style.aspectRatio=String(knownRatio)
   img.onload=()=>{
    if(!n.aspect&&img.naturalWidth&&img.naturalHeight){
     n.aspect=img.naturalWidth/img.naturalHeight
     img.style.aspectRatio=String(n.aspect)
     if(boardReady&&notes.includes(n))persist()
    }
   }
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
   // Old and imported notes are plain text unless the user opts in.
   if(n.hasHeading===true){
    const [title,...body]=n.text.split('\n')
    const heading=add('b',title)
    if(body.length){
     heading.className='has-body'
     add('div',body.join('\n')).className='memo-body'
    }
   }else add('div',n.text).className='memo-body'
  }
  if(flipEnabled){
   el._frontContent=[...el.children]
   for(const child of el._frontContent)child.classList.add('card-face-content')
  }
  const group=bundleFor(n),head=group&&topOf(group)===n
  if(group&&!group.open&&!head)el.classList.add('bundle-hidden')
  if(group&&!group.open&&head){
   el.classList.add('bundle-folded')
   el.style.setProperty('--bundle-depth',String(Math.min(4,group.ids.length-1)))
   el.setAttribute('aria-label','束 '+group.ids.length+'枚')
  }
  if(group?.open&&group.home){
   el.classList.add('bundle-fanned')
   const i=group.ids.indexOf(n.id),last=group.ids.length-1
   el.style.setProperty('--fan-layer',String(9+Math.min(10,i)))
   if(group.fanShape===FAN_SHAPE&&i<last&&group.fanAmount<=(last-i-1)*group.fanTravel/last+.001)el.classList.add('bundle-hidden')
  }
  if(hasSpike(n)){
   el.classList.add('is-spiked')
   const spike=add('span');spike.className='spike-mark'
   spike.setAttribute('aria-label','刺して保存')
  }
  if(flipEnabled&&!folded(n)&&!group?.open){
   installCorner(el)
  }
  if(activeArrivals.has(n))el.classList.add('is-arriving')
  board.append(el)
  if(el._corner)setFace(el,flippedCards.has(n.id))
 })
 for(const g of bundles)if(g.open&&g.home)for(const c of fanCards(g))board.append(c)
 undo.disabled=!deleted.length
 arrange.disabled=visibleCards().length<2
}
let current,picture,reading,editType,draftCitation,sizeEdited
editor.onclose=()=>{reading=null;save.disabled=false}
function edit(n,value='',image=''){
 closeQuickComposer();stopBoardGlide()
 current=n
 sizeEdited=false
 cardSize.value=String(Math.round((notes.includes(n)?noteSize(n):defaultCardSize(n.type))*100))
 sizeValue.textContent=cardSize.value+'%'
 editType=n.type
 draftCitation=n.type==='quote'?n.extra||'':n.quoteSource||''
 heading.textContent=labels[editType]
 switchTextType.hidden=!['memo','quote'].includes(editType)
 switchTextType.textContent=editType==='quote'?'メモに変更':'引用に変更'
 area.value=n.text||value
 memoHeadingRow.hidden=editType!=='memo'
 memoHeading.checked=n.type==='memo'&&n.hasHeading===true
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
 removeNote.hidden=!notes.includes(n)||n.spiked===true
 editor.showModal()
 if(file.hidden)area.focus()
}
cardSize.oninput=()=>{sizeEdited=true;sizeValue.textContent=cardSize.value+'%'}
switchTextType.onclick=()=>{
 if(!['memo','quote'].includes(editType))return
 if(editType==='quote')draftCitation=detail.value
 editType=editType==='memo'?'quote':'memo'
 heading.textContent=labels[editType]
 switchTextType.textContent=editType==='quote'?'メモに変更':'引用に変更'
 area.placeholder=editType==='quote'?'引用文':'メモを書く'
 memoHeadingRow.hidden=editType!=='memo'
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
  img.onload=()=>end(img.naturalWidth>0?{aspect:img.naturalHeight?img.naturalWidth/img.naturalHeight:0}:false);img.onerror=()=>end(false)
  img.src=src
 })
}
async function getCapturedImage(url){
 // Copy image bytes when permitted; a visible external URL is an online-only fallback.
 if(url.startsWith('data:')){
  const decoded=url.length<=42*1024*1024&&await canDisplayImage(url)
  if(!decoded)throw Error('画像を読み込めません')
  return {extra:url,remote:false,aspect:decoded.aspect}
 }
 const control=new AbortController()
 const timeout=setTimeout(()=>control.abort(),6000)
 try{
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:control.signal})
  if(!response.ok)throw Error('画像へのアクセス不可')
  const blob=await response.blob()
  if(!/^image\//i.test(blob.type))throw Error('画像形式ではありません')
  const extra=await fileAsData(blob)
  const decoded=await canDisplayImage(extra)
  if(!decoded)throw Error('画像を読み込めません')
  return {extra,remote:false,aspect:decoded.aspect}
 }catch{
  const decoded=httpURL(url)&&await canDisplayImage(url)
  if(decoded)return {extra:url,remote:true,aspect:decoded.aspect}
  throw Error('画像を取り込めません。画像そのものをコピーするか、写真に保存して追加してください。')
 }finally{clearTimeout(timeout)}
}
function swatchSpot(clientX,clientY){
 const rect=main.getBoundingClientRect()
 const x=Number.isFinite(clientX)?clientX-rect.left:main.clientWidth/2
 const y=Number.isFinite(clientY)?clientY-rect.top:main.clientHeight*.4
 return {x:(x-X)/z,y:(y-Y)/z}
}
// Screen-independent, rotated bounds used by placement and the fit control.
// Coordinates remain the unscaled paper's top-left; scale happens about its
// center, so a size change doesn't unexpectedly move a card.
function cardMetrics(card,angle=card.note.r||0){
 const n=card.note,w=card.offsetWidth|| (n.type==='photo'?290:260)
 let h=card.offsetHeight||140
 if(n.type==='photo'){
  const ratio=n.aspect|| (n.extra==='lake.jpg'||n.extra==='coffee.jpg'?700/467:1.33)
  h=Math.max(h,Math.min(360,w/ratio)+(n.text?34:0))
 }
 const a=angle*Math.PI/180,cs=Math.abs(Math.cos(a)),sn=Math.abs(Math.sin(a)),size=noteSize(n)
 return {w,h,bw:(w*cs+h*sn)*size,bh:(w*sn+h*cs)*size}
}
function boxAt(m,cx,cy){
 return {l:cx-m.bw/2,t:cy-m.bh/2,r:cx+m.bw/2,b:cy+m.bh/2}
}
function cardBounds(card){
 const m=cardMetrics(card),n=card.note
 return boxAt(m,n.x+m.w/2,n.y+m.h/2)
}
function overlaps(a,b,gap=0){
 return a.l<b.r+gap&&a.r>b.l-gap&&a.t<b.b+gap&&a.b>b.t-gap
}
function tilt(i,type){
 const values=[-2.7,1.8,-1.2,2.6,-1.7,.7,1.4]
 return values[i%values.length]*(type==='photo'?.65:1)
}
function viewportBox(){
 const reserve=innerWidth<=760?130:100
 const bottom=quickComposer&&!quickComposer.hidden?Math.min(main.clientHeight-28,quickComposer.getBoundingClientRect().top-main.getBoundingClientRect().top-12):main.clientHeight-reserve
 return {l:(18-X)/z,t:(18-Y)/z,r:(main.clientWidth-18-X)/z,b:(Math.max(70,bottom)-Y)/z}
}
function placeCard(card,occupied,spot){
 const m=cardMetrics(card),gap=16
 const preferred={x:spot.x,y:spot.y-30+m.h/2}
 const view=viewportBox()
 const options=[preferred]
 const add=(x,y)=>{if(Number.isFinite(x+y))options.push({x,y})}
 // Fill nearby gaps using actual edges and centers, not a rigid grid.
 const closest=[...occupied].sort((a,b)=>Math.hypot((a.l+a.r)/2-preferred.x,(a.t+a.b)/2-preferred.y)-Math.hypot((b.l+b.r)/2-preferred.x,(b.t+b.b)/2-preferred.y)).slice(0,36)
 for(const o of closest){
  const side=[o.l-gap-m.bw/2,o.r+gap+m.bw/2]
  const vert=[o.t-gap-m.bh/2,o.b+gap+m.bh/2]
  for(const x of side)for(const y of [o.t+m.bh/2,(o.t+o.b)/2,o.b-m.bh/2,preferred.y])add(x,y)
  for(const y of vert)for(const x of [o.l+m.bw/2,(o.l+o.r)/2,o.r-m.bw/2,preferred.x])add(x,y)
 }
 // Include the screen edges, plus a guaranteed open place beyond the group.
 for(const x of [view.l+m.bw/2,view.r-m.bw/2,preferred.x])for(const y of [view.t+m.bh/2,view.b-m.bh/2,preferred.y])add(x,y)
 if(occupied.length){
  add(Math.max(...occupied.map(o=>o.r))+gap+m.bw/2,preferred.y)
  add(preferred.x,Math.max(...occupied.map(o=>o.b))+gap+m.bh/2)
 }
 let best=null,bestScore=Infinity
 for(const p of options){
  const b=boxAt(m,p.x,p.y)
  if(occupied.some(o=>overlaps(b,o,gap)))continue
  const outside=Math.max(0,view.l-b.l)+Math.max(0,b.r-view.r)+Math.max(0,view.t-b.t)+Math.max(0,b.b-view.b)
  const score=Math.hypot(p.x-preferred.x,p.y-preferred.y)+outside*3
  if(score<bestScore){bestScore=score;best={p,b}}
 }
 if(!best)best={p:preferred,b:boxAt(m,preferred.x,preferred.y)}
 card.note.x=best.p.x-m.w/2;card.note.y=best.p.y-m.h/2
 position(card,card.note)
 return best.b
}
function placeNewCards(items,spot,exact=false){
 const cards=visibleCards()
 const added=new Set(items),occupied=cards.filter(c=>!added.has(c.note)).map(cardBounds)
 const placed=[]
 for(const c of cards.filter(c=>added.has(c.note))){
  let bounds
  if(exact&&!placed.length){const m=cardMetrics(c);c.note.x=spot.x-m.w/2;c.note.y=spot.y-m.h/2;position(c,c.note);bounds=cardBounds(c)}
  else bounds=placeCard(c,occupied,spot)
  occupied.push(bounds);placed.push(bounds)
 }
 // Only pan if the new card's center is outside the useful screen area;
 // ordinary additions and precise drops should not jump the whole board.
 if(placed.length){
  const b=placed[0],v=viewportBox(),cx=(b.l+b.r)/2,cy=(b.t+b.b)/2
  const x=X+(cx<v.l?v.l-cx:cx>v.r?v.r-cx:0)*z
  const y=Y+(cy<v.t?v.t-cy:cy>v.b?v.b-cy:0)*z
  if(x!==X||y!==Y)animateView(x,y,z)
 }
}
function storeCapture(items,spot,options={}){
 const added=items.map((n,i)=>({...n,spiked:options.spiked||n.spiked||undefined,createdAt:n.createdAt||Date.now(),size:defaultCardSize(n.type),x:spot.x-130,y:spot.y-30,r:tilt(notes.length+i,n.type)}))
 notes.push(...added)
 render()
 placeNewCards(added,spot,options.exact)
 if(options.undo)remember({added:added.map(n=>n.id)})
 if(options.launch)for(const [i,n] of added.entries())launchArrival(n,options.launch,i)
 persist(items.some(n=>n.remote)?'外部画像のURLで保存':'✓ 保存済み')
 return added
}
async function importCapture(content,spot,options={}){
 if(!boardReady){alert('ボードを読み込んでいます。少し待ってからもう一度お試しください。');return false}
 stopBoardGlide()
 try{
  const result=[]
  if(content.files?.length){
   if(content.files.length>20)throw Error('一度に取り込める画像は20枚までです。')
   statusText.textContent='取り込み中…'
   for(const file of content.files){
    const extra=await fileAsData(file)
    const decoded=await canDisplayImage(extra)
    if(!decoded)throw Error('この画像形式を表示できません')
    result.push({type:'photo',text:'',extra,aspect:decoded.aspect})
   }
  }else{
   const n=captureCandidate(content)
   if(!n)return false
   if(n.type==='photo'){
    statusText.textContent='取り込み中…'
    const {extra,remote,aspect}=await getCapturedImage(n.url)
    result.push({type:'photo',text:n.text,extra,remote,aspect})
   }else if(content.probeImage&&n.type==='link'&&!content.html&&content.uri&&!n.extra){
    // Some browsers expose dragged images as extensionless URI-list URLs.
    statusText.textContent='取り込み中…'
    const decoded=await canDisplayImage(n.text)
    if(decoded){
     try{const {extra,remote,aspect}=await getCapturedImage(n.text);result.push({type:'photo',text:'',extra,remote,aspect})}
     catch{result.push({type:'photo',text:'',extra:n.text,remote:true,aspect:decoded.aspect})}
    }else result.push(n)
   }else result.push(n)
  }
  if(!result.length)return false
  storeCapture(result,spot,options)
  return true
 }catch(err){statusText.textContent='取り込み不可';if(!options.quiet)alert(err.message||'取り込みに失敗しました');return false}
}
// Quick paste never opens an editor or a keyboard. A failed read is only
// a transient, non-modal notice. A new explicit tap may try text-only on iOS.
const captureNotice=document.querySelector('#captureNotice')
let captureNoticeTimer=null,clipboardRetry=null
const appleTouchClipboard=()=>/iPhone|iPad|iPod/.test(navigator.userAgent||'')||(/Macintosh/.test(navigator.userAgent||'')&&(navigator.maxTouchPoints||0)>1)
const clipClock=()=>window.performance?.now?.()??Date.now()
const hasClipContent=c=>!!(c&&(c.files?.length||c.html||c.text||c.uri))
function clearCaptureNotice(){
 clearTimeout(captureNoticeTimer);captureNoticeTimer=null
 clipboardRetry=null
 captureNotice.hidden=true;captureNotice.textContent=''
}
function showCaptureNotice(message,retry=null){
 clearCaptureNotice();clipboardRetry=retry
 captureNotice.textContent=message;captureNotice.hidden=false
 captureNoticeTimer=setTimeout(clearCaptureNotice,retry?5000:3000)
}
let clipboardBusy=false
async function readClipboardText(){
 if(!navigator.clipboard?.readText)throw Error('text read unsupported')
 return {files:[],html:'',uri:'',text:await navigator.clipboard.readText()}
}
async function readClipboard({explicit=false}={}){
 if(!navigator.clipboard)throw Error('read unsupported')
 let html='',text='',uri='',files=[]
 if(navigator.clipboard.read){
  let items
  const start=clipClock()
  try{items=await navigator.clipboard.read()}
  catch(error){
   // iOS may reject the richer API immediately without showing the system
   // paste menu. Try the text API only while the same explicit gesture is
   // still active, never after a user dismisses a permission prompt.
   if(explicit&&appleTouchClipboard()&&navigator.clipboard.readText&&error?.name!=='AbortError'&&clipClock()-start<160&&navigator.userActivation?.isActive!==false){
    return readClipboardText()
   }
   throw error
  }
  for(const item of items){
   const type=item.types.find(t=>/^image\//i.test(t))
   if(type){try{files.push(await item.getType(type));continue}catch{}}
   if(!html&&item.types.includes('text/html'))try{html=await (await item.getType('text/html')).text()}catch{}
   if(!text&&item.types.includes('text/plain'))try{text=await (await item.getType('text/plain')).text()}catch{}
   if(!uri&&item.types.includes('text/uri-list'))try{uri=await (await item.getType('text/uri-list')).text()}catch{}
  }
 }else if(navigator.clipboard.readText)return readClipboardText()
 else throw Error('read unsupported')
 return {files,html,text,uri}
}
async function fromClipboard(options={},prepared=null,{retryText=false}={}){
 if(editor.open||guide.open||syncDialog?.open||backDialog?.open||shareDialog?.open||gesture||clipboardBusy||!boardReady)return false
 clipboardBusy=true
 clearCaptureNotice()
 // Invoke the actual system read in the trusted tap/release. Nothing
 // focuses a text input or opens a custom dialog, even if permission fails.
 try{
  const request=retryText?readClipboardText():(prepared||readClipboard({explicit:true}))
  stopBoardGlide()
  capture.classList.add('is-reading')
  const content=await request
  if(!content)throw Error('read unavailable')
  if(hasClipContent(content)){
   const ok=await importCapture(content,options.spot||swatchSpot(),{undo:true,...options,quiet:true})
   if(!ok)showCaptureNotice('取り込める内容がありません')
   return ok
  }
  showCaptureNotice(retryText?'文字やURLが見つかりません':'クリップボードが空です')
 }catch(error){
  // A second tap is a fresh user gesture; never retry after a dismissal
  // without another action. Keep the original intended placement only
  // during the short, explicit retry window.
  if(!retryText&&appleTouchClipboard()&&navigator.clipboard?.read&&navigator.clipboard?.readText&&error?.name!=='AbortError'){
   showCaptureNotice('もう一度タップして文字を取り込む',options)
  }else showCaptureNotice('ペーストできませんでした')
 }finally{clipboardBusy=false;capture.classList.remove('is-reading')}
 return false
}
document.onpaste=async e=>{
 if(guide.open||syncDialog?.open||backDialog?.open||shareDialog?.open||(quickComposer&&!quickComposer.hidden&&e.target===quickText))return
 const content=transferContent(e.clipboardData)
 if(editor.open){
  // Editing an existing card retains native text paste.
  if(content.files.length&&current.type==='photo'){e.preventDefault();readImage(content.files[0])}
  return
 }
 if(clipboardBusy||!hasClipContent(content))return
 e.preventDefault()
 clearCaptureNotice()
 await importCapture(content,swatchSpot(),{undo:true})
}
function acceptsDrag(data){
 return Array.from(data?.types||[]).some(t=>['Files','text/html','text/plain','text/uri-list'].includes(t))
}
main.ondragover=e=>{
 if(editor.open||guide.open||!acceptsDrag(e.dataTransfer))return
 e.preventDefault();e.dataTransfer.dropEffect='copy'
 main.classList.add('accepting-drop')
}
main.ondragleave=e=>{
 if(!e.relatedTarget||!main.contains(e.relatedTarget))main.classList.remove('accepting-drop')
}
main.ondrop=async e=>{
 main.classList.remove('accepting-drop')
 if(editor.open||guide.open||!acceptsDrag(e.dataTransfer))return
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
 const isNew=!notes.includes(current),spot=isNew?swatchSpot():null
 if(isNew){
  current.x=spot.x-130;current.y=spot.y-30;current.r=tilt(notes.length,editType);current.createdAt=Date.now()
  notes.push(current)
 }
 const previousSize=noteSize(current),nextSize=isNew||sizeEdited?Number(cardSize.value)/100:previousSize
 if(!isNew&&Number.isFinite(nextSize)&&Math.abs(previousSize-nextSize)>.001){
  remember({layout:[snapshotNote(current)]})
 }
 current.type=editType
 current.size=Math.max(MIN_CARD_SIZE,Math.min(MAX_CARD_SIZE,Number.isFinite(nextSize)&&nextSize>0?nextSize:previousSize))
 current.text=text
 if(editType==='memo'&&memoHeading.checked)current.hasHeading=true
 else delete current.hasHeading
 const oldPicture=current.extra
 current.extra=editType==='photo'?picture:editType==='memo'?'':detail.value.trim()
 if(editType==='photo'){
  if(preview.naturalWidth&&preview.naturalHeight)current.aspect=preview.naturalWidth/preview.naturalHeight
  else if(oldPicture!==picture)delete current.aspect
 }
 if(editType==='memo'&&draftCitation.trim())current.quoteSource=draftCitation.trim()
 else if(editType==='quote')delete current.quoteSource
 editor.close()
 render()
 if(isNew)placeNewCards([current],spot)
 persist()
}
function snapshotNote(note){return {note,x:note.x,y:note.y,r:note.r,size:note.size}}
function remember(entry){
 deleted.push(entry)
 if(deleted.length>30)deleted.shift()
 undo.disabled=false
}
function forgetNote(note){
 const index=notes.indexOf(note)
 if(index<0||note.spiked===true||folded(note))return false
 const previous=copyBundles()
 notes.splice(index,1)
 cleanBundles()
 remember({note,index,bundles:previous})
 persist()
 return true
}
removeNote.onclick=()=>{
 forgetNote(current)
 editor.close()
 render()
}
undo.onclick=()=>{
 if(gesture)return
 stopBoardGlide()
 const entry=deleted.pop()
 if(!entry)return
 if(entry.bundles)bundles=entry.bundles
 if(entry.added){const ids=new Set(entry.added);notes=notes.filter(n=>!ids.has(n.id));cleanBundles()}else if(entry.bulk){
  const byId=new Map(notes.map(n=>[n.id,n]));notes=[...entry.bulk.map(n=>byId.get(n.id)||n),...notes.filter(n=>!entry.bulk.some(v=>v.id===n.id))]
 }else if(entry.pins){for(const p of entry.pins)if(notes.includes(p.note))p.note.spiked=p.spiked}
 else if(entry.backs){for(const b of entry.backs)if(notes.includes(b.note)){b.note.backSource=b.source;b.note.backText=b.text}}
 else if(entry.layout){
  for(const state of entry.layout){
   if(!notes.includes(state.note))continue
   state.note.x=state.x;state.note.y=state.y
   if(state.r===undefined)delete state.note.r;else state.note.r=state.r
   if(state.size===undefined)delete state.note.size;else state.note.size=state.size
  }
  if(entry.view){X=entry.view.x;Y=entry.view.y;z=entry.view.z;transform()}
 }else notes.splice(Math.min(entry.index,notes.length),0,entry.note)
 if(entry.order){
  const byId=new Map(notes.map(n=>[n.id,n])),order=new Set(entry.order)
  notes=[...entry.order.map(id=>byId.get(id)).filter(Boolean),...notes.filter(n=>!order.has(n.id))]
 }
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
function fitBoard(){
 if(!notes.length){animateView(0,0,1);return}
 const boxes=visibleCards().map(cardBounds)
 if(!boxes.length)return
 const l=Math.min(...boxes.map(b=>b.l)),t=Math.min(...boxes.map(b=>b.t))
 const w=Math.max(...boxes.map(b=>b.r))-l,h=Math.max(...boxes.map(b=>b.b))-t
 const H=Math.max(80,main.clientHeight-(innerWidth<=760?150:100))
 const next=Math.min(1.2,Math.max(40,main.clientWidth-42)/Math.max(1,w),Math.max(60,H-32)/Math.max(1,h))
 animateView((main.clientWidth-w*next)/2-l*next,(H-h*next)/2-t*next,next)
}
scale.onclick=fitBoard
function composeCards(cards){
 const gap=22
 const ranked=cards.map((card,i)=>{
  const r=tilt(i,card.note.type),m=cardMetrics(card,r)
  return {card,r,m,order:i,area:m.bw*m.bh}
 }).sort((a,b)=>b.area-a.area||a.order-b.order)
 const photos=ranked.filter(e=>e.card.note.type==='photo'),others=ranked.filter(e=>e.card.note.type!=='photo')
 const entries=[]
 // Use photographs as anchors, weaving paper and labels between them.
 while(photos.length||others.length){
  if(photos.length)entries.push(photos.shift())
  if(others.length)entries.push(others.shift())
 }
 const usableW=Math.max(60,main.clientWidth-42),usableH=Math.max(60,main.clientHeight-(innerWidth<=760?150:100)-32)
 const aspect=Math.max(.48,Math.min(2.15,usableW/usableH))
 const area=entries.reduce((sum,e)=>sum+(e.m.bw+gap)*(e.m.bh+gap),0)
 const largest=Math.max(...entries.map(e=>e.m.bw))
 const base=Math.sqrt(area*aspect)
 function pack(width){
  const placed=[]
  let bottom=0,right=0
  for(const entry of entries){
   const {m}=entry
   let best=null,score=Infinity
   const options=[[0,0],[0,bottom+gap]]
   const edges=placed.length>42?placed.slice(-42):placed
   for(const o of edges){
    for(const y of [o.t,o.b-m.bh,(o.t+o.b-m.bh)/2])options.push([o.r+gap,y])
    for(const x of [o.l,o.r-m.bw,(o.l+o.r-m.bw)/2,0])options.push([x,o.b+gap])
    options.push([o.l-gap-m.bw,o.t],[o.l,o.t-gap-m.bh])
   }
   if(edges.length<=24){
    for(const x of [0,...edges.map(o=>o.r+gap)])for(const y of [0,...edges.map(o=>o.b+gap)])options.push([x,y])
   }
   for(const [x,y] of options){
    if(x<-.001||y<-.001||x+m.bw>width+.001)continue
    const box={l:Math.max(0,x),t:Math.max(0,y),r:x+m.bw,b:y+m.bh}
    if(placed.some(o=>overlaps(box,o,gap-.001)))continue
    const newBottom=Math.max(bottom,box.b),newRight=Math.max(right,box.r)
    // Favor filling the usable board width before introducing another tall row.
    const naturalHeight=Math.max(newBottom,newRight/aspect)
    const rank=naturalHeight*width+newBottom*newRight*.25+y*width*.055+x*3
    if(rank<score){score=rank;best=box}
   }
   if(!best)best={l:0,t:bottom+gap,r:m.bw,b:bottom+gap+m.bh}
   placed.push(best);bottom=Math.max(bottom,best.b);right=Math.max(right,best.r)
  }
  const fit=Math.min(usableW/right,usableH/bottom)
  const density=entries.reduce((sum,e)=>sum+e.area,0)/(right*bottom)
  const balance=Math.abs(Math.log((right/bottom)/aspect))
  return {placed,score:-fit+balance*.045+(1-density)*.04}
 }
 // Try several widths rather than forcing one column count for every screen.
 const factors=entries.length>75?[.95,1.25,1.55]:[.82,1,1.18,1.40,1.65]
 const widths=[...new Set(factors.map(f=>Math.max(largest,base*f)))]
 const winner=widths.map(pack).sort((a,b)=>a.score-b.score)[0]
 const placed=winner.placed
 // Give each sheet a little off-axis freedom without introducing collisions.
 const shift=[[-4,2],[6,-5],[-3,7],[4,-2],[-6,3],[3,6],[0,-5]]
 for(let i=0;i<entries.length;i++){
  const original=placed[i],[dx,dy]=shift[i%shift.length]
  const b={l:original.l+dx,r:original.r+dx,t:original.t+dy,b:original.b+dy}
  if(!placed.some((o,j)=>i!==j&&overlaps(b,o,10)))placed[i]=b
 }
 for(let i=0;i<entries.length;i++){
  const {card,r,m}=entries[i],b=placed[i],n=card.note
  n.r=r;n.x=(b.l+b.r)/2-m.w/2;n.y=(b.t+b.b)/2-m.h/2
 }
 return placed
}
function arrangeBoard(){
 if(notes.length<2||gesture||editor.open||guide.open)return
 stopBoardGlide()
 const arrangementBefore=groupState()
 const hasFans=bundles.some(g=>g.open&&g.home)
 if(hasFans){for(const g of bundles)if(g.open&&g.home)closeFan(g);render()}
 const cards=visibleCards()
 if(cards.length<2){if(hasFans){remember(arrangementBefore);persist()}return}
 const before=cards.map(cardBounds)
 const center={x:(Math.min(...before.map(b=>b.l))+Math.max(...before.map(b=>b.r)))/2,y:(Math.min(...before.map(b=>b.t))+Math.max(...before.map(b=>b.b)))/2}
 remember({...arrangementBefore,view:{x:X,y:Y,z}})
 const placed=composeCards(cards)
 const cx=(Math.min(...placed.map(b=>b.l))+Math.max(...placed.map(b=>b.r)))/2
 const cy=(Math.min(...placed.map(b=>b.t))+Math.max(...placed.map(b=>b.b)))/2
 for(const n of notes){n.x+=center.x-cx;n.y+=center.y-cy}
 render()
 persist()
 fitBoard()
}
arrange.onclick=arrangeBoard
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
// Each object has its own physical character. These are relative masses
// and stiffnesses, not changes to the gesture thresholds or saved geometry.
const materials={
 // Noticeable even during a short direct swipe, not just after release.
 memo:{meshFlex:.51,meshMass:.29,mass:1,hardness:1,press:.982,lift:1.027,drift:6,sway:2.0,flex:2.6,swipeAngle:3.4,swipeFlex:2.0,swipeScale:.995,exitAngle:7,exitRise:14,exitFlex:2.2,exitScale:.98},
 photo:{meshFlex:.03,meshMass:.96,mass:2.05,hardness:2.2,press:.997,lift:1.012,drift:10,sway:.30,flex:0,swipeAngle:.65,swipeFlex:0,swipeScale:1,exitAngle:1.6,exitRise:3,exitFlex:0,exitScale:1},
 quote:{meshFlex:.96,meshMass:.11,mass:.44,hardness:.53,press:.962,lift:1.029,drift:3,sway:4.3,flex:6.8,swipeAngle:6.4,swipeFlex:6.8,swipeScale:.976,exitAngle:13,exitRise:27,exitFlex:7.5,exitScale:.955},
 link:{meshFlex:.12,meshMass:.61,mass:.77,hardness:1.8,press:.993,lift:1.023,drift:5,sway:2.5,flex:0,swipeAngle:5.4,swipeFlex:0,swipeScale:1,exitAngle:10,exitRise:13,exitFlex:0,exitScale:.99}
}
function materialFor(note){
 const base=materials[note.type]||materials.memo,g=folded(note)
 const held=gesture?.card?.note===note&&gesture.pickedIds?.size?gesture:null
 const group=held?carriedIds(held).map(id=>notes.find(n=>n.id===id)).filter(Boolean):g?bundleNotes(g):null
 if(!group)return base
 const mass=group.reduce((a,n)=>a+(materials[n.type]||materials.memo).mass,0),k=Math.min(4,group.length)
 return {...base,mass,hardness:base.hardness+k*.55,meshFlex:0,meshMass:.98,flex:0,sway:base.sway/(1+k*.4),lift:1.012,press:.997,swipeFlex:0}
}
const springProfiles={
 press:{k:1900,d:80},
 held:{k:1260,d:64}, // light paper under the finger
 land:{k:900,d:60},  // settles without a sudden stop
 fan:{k:455,d:40}, // measured paper fan opening
 quickLand:{k:290/.9,d:24/.9}, // continuous memo: a short, slightly underdamped paper landing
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
  card._paper={card,w:card.offsetWidth,h:card.offsetHeight,x:n.x,y:n.y,r:n.r||0,a:1,s:1,b:0,mx:0,my:0,vmx:0,vmy:0,mdx:0,mdy:0,vx:0,vy:0,vr:0,va:0,vs:0,vb:0,job:null,kind:'static'}
 }
 return card._paper
}
function restingPaper(card){
 const n=card.note
 return {x:n.x,y:n.y,r:n.r||0,a:1,s:1,b:0,mx:0,my:0}
}
// Transform around the point being held, while still saving the original
// card's centre-based layout. At rest this correction is exactly zero.
function pivotCorrection(p){
 const a=p.anchor,n=p.card.note
 if(!a)return {x:0,y:0}
 const w=p.w,h=p.h,dx=(a.x-.5)*w,dy=(a.y-.5)*h
 const rad=v=>v*Math.PI/180,s=noteSize(n),r=rad(n.r||0),q=rad(p.r)
 return {x:s*(dx*Math.cos(r)-dy*Math.sin(r))-s*p.s*(dx*Math.cos(q)-dy*Math.sin(q)),
  y:s*(dx*Math.sin(r)+dy*Math.cos(r))-s*p.s*(dx*Math.sin(q)+dy*Math.cos(q))}
}
function grabAnchor(p,point){
 const old=pivotCorrection(p),rect=main.getBoundingClientRect(),w=p.card.offsetWidth,h=p.card.offsetHeight
 p.w=w;p.h=h
 const x=(point.x-rect.left-X)/z-(p.x+old.x+w/2),y=(point.y-rect.top-Y)/z-(p.y+old.y+h/2)
 const r=p.r*Math.PI/180,s=noteSize(p.card.note)*p.s
 p.anchor={x:clamp(.5+(x*Math.cos(r)+y*Math.sin(r))/s/w,0,1),y:clamp(.5+(-x*Math.sin(r)+y*Math.cos(r))/s/h,0,1)}
 const next=pivotCorrection(p)
 // Picking up a moving card should not jump to a different visible position.
 p.x+=old.x-next.x;p.y+=old.y-next.y
}
function clearFlex(p){
 window.ArchiveMesh?.clear(p.card)
 if(!p.flexLayer)return
 p.flexLayer.remove();p.flexLayer=null;p.pieces=null
 p.card.classList.remove('is-flexing')
}
// Piecewise affine curvature: seven connected strips, each with a
// different slope. The point below the finger has exactly zero deflection.
function paperCurve(u,anchor,amount,width){
 const q=u-anchor,edge=Math.max(anchor,1-anchor,.25),d=q/edge
 return {x:u*width-q*Math.abs(d)*Math.abs(amount)*width*.0025,
  y:amount*width*.01*d*d}
}
function drawLegacyFlex(p){
 const card=p.card,n=card.note
 if(reducedMotion()||!['memo','quote'].includes(n.type)||Math.abs(p.b)<.025){clearFlex(p);return}
 const w=p.w,h=p.h,a=p.anchor?.x??.5
 if(!p.flexLayer||p.flexWidth!==w||p.flexHeight!==h||p.flexAnchor!==a){
  clearFlex(p)
  const original=[...card.children]
  const layer=document.createElement('div')
  layer.className='paper-flex';layer.setAttribute('aria-hidden','true');layer.inert=true
  const segmentCount=n.text.length>6000||h>1000?3:6
  const edges=Array.from({length:segmentCount+1},(_,i)=>i/segmentCount)
  if(edges.every(v=>Math.abs(v-a)>.001))edges.push(a)
  edges.sort((x,y)=>x-y)
  p.pieces=[]
  for(let i=0;i<edges.length-1;i++){
   const lo=edges[i],hi=edges[i+1],slice=document.createElement('div'),copy=document.createElement('div')
   slice.className='paper-slice'
   slice.style.clipPath='inset(-14px '+(w*(1-hi)-(hi===1?12:.45))+'px -17px '+(w*lo-(lo===0?12:.45))+'px)'
   copy.className='paper-piece '+n.type+' '+(n.color||'')
   copy.style.width=w+'px';copy.style.height=h+'px'
   for(const child of original)copy.append(child.cloneNode(true))
   slice.append(copy);layer.append(slice)
   p.pieces.push({lo,hi,slice})
  }
  card.append(layer);card.classList.add('is-flexing');p.flexLayer=layer
  p.flexWidth=w;p.flexHeight=h;p.flexAnchor=a
 }
 for(const {lo,hi,slice} of p.pieces){
  const left=paperCurve(lo,a,p.b,w),right=paperCurve(hi,a,p.b,w),x0=lo*w,span=(hi-lo)*w
  const sx=(right.x-left.x)/span,sy=(right.y-left.y)/span
  slice.style.transform='matrix('+[sx,sy,0,1,left.x-sx*x0,left.y-sy*x0].join(',')+')'
 }
}
function drawFlex(p){
 const card=p.card,m=materialFor(card.note),mesh=window.ArchiveMesh
 const held=p.kind==='held'&&!!p.owner
 const lift=Math.max(0,(p.s-1)/.0011)
 const priority=held||card.classList.contains('is-swiping')?2:1
 card.style.setProperty('--lift-depth',lift.toFixed(2)+'px')
 card.style.setProperty('--lift-shadow-x',(lift*.28).toFixed(2)+'px')
 card.style.setProperty('--lift-shadow-y',(3+lift*.49).toFixed(2)+'px')
 card.style.setProperty('--lift-shadow-blur',(3+lift*.19).toFixed(2)+'px')
 card.style.setProperty('--lift-shadow-alpha',String(Math.min(.30,lift*.013)))
 if(card.classList.contains('bundle-folded')){clearFlex(p);return}
 if(mesh&&!reducedMotion()&&card.note.type!=='photo'&&!folded(card.note)&&!card.note.spiked&&!card.classList.contains('is-flipped')&&!card.classList.contains('is-collecting')){
  const bend=Math.hypot(p.mx||0,p.my||0)
  if(held||bend*m.meshFlex>.012||lift>.6){
   if(p.flexLayer)clearFlex(p)
   const result=mesh.draw(p,m.meshFlex,lift,priority)
   if(result==='drawn'||result==='busy')return
  }else{clearFlex(p);return}
 }
 if(folded(card.note)||card.note.spiked||card.classList.contains('is-flipped')||card.classList.contains('is-collecting'))clearFlex(p);else drawLegacyFlex(p)
}
function drawPaper(p){
 const {card}=p,n=card.note,c=pivotCorrection(p)
 card.style.transform=noteTransform(n,p.x-n.x+c.x,p.y-n.y+c.y,p.r-(n.r||0),p.s)
 card.style.opacity=p.a>=.999?'':String(clamp(p.a,0,1))
 drawFlex(p)
 if(p.owner){p.owner.visualX=p.x;p.owner.visualY=p.y}
 if(p.track&&p.kind==='return')p.track.style.opacity=String(clamp(Math.abs(p.x-n.x)*z/18,0,1))
 if(p.track&&p.kind==='peel')p.track.style.opacity=String(Math.min(p.trackOpacity||1,clamp(p.a,0,1)))
}
function zeroPaperVelocity(p){p.vx=p.vy=p.vr=p.va=p.vs=p.vb=p.vmx=p.vmy=0}
function atPaperRest(p){
 const t=p.target
 return (!(p.kind==='held'&&p.owner))&&(!p.owner||Math.abs(p.drive||0)<.025)&&Math.hypot((p.mx||0)-(t.mx||0),(p.my||0)-(t.my||0))<.025&&Math.hypot(p.x-t.x,p.y-t.y)*z<.45&&Math.hypot(p.vx,p.vy)*z<7&&
  Math.abs(p.r-t.r)<.08&&Math.abs(p.vr)<2&&Math.abs(p.b-t.b)<.08&&Math.abs(p.vb)<2&&Math.abs(p.a-t.a)<.008&&Math.abs(p.va)<.08&&Math.abs(p.s-t.s)<.001&&Math.abs(p.vs)<.015
}
function finishPaper(p){
 if(p.job)motionEngine.remove(p.job)
 p.job=null
 Object.assign(p,p.target)
 p.drive=0;p.mdx=p.mdy=0;p.mx=p.target.mx||0;p.my=p.target.my||0
 zeroPaperVelocity(p);drawPaper(p)
 const done=p.done;p.done=null
 if(done)done()
}
function aimPaper(p,target,profile,options={}){
 p.target={b:0,mx:0,my:0,...target};p.kind=profile;p.profile=springProfiles[profile]
 p.maxLag=options.maxLag;p.minX=options.minX;p.done=options.done||null
 if(reducedMotion()||atPaperRest(p)){finishPaper(p);return}
 if(p.job)return // retarget the existing spring, keeping its position and velocity
 const job=dt=>{
  const {k,d}=p.profile,t=p.target,m=materialFor(p.card.note)
  // Heavier objects respond more slowly but remain precisely bounded.
  const translation=1/m.mass,shape=m.hardness/m.mass
  if(p.kind==='held'&&p.owner){p.x=t.x;p.y=t.y;const decay=Math.exp(-dt/70);p.vx*=decay;p.vy*=decay}
  else for(const axis of ['x','y'])springStep(p,axis,t[axis],k*translation,d*Math.sqrt(translation),dt)
  if(p.maxLag!=null){
   const dx=t.x-p.x,dy=t.y-p.y,lag=Math.hypot(dx,dy)*z
   if(lag>p.maxLag){
    const f=p.maxLag/lag
    p.x=t.x-dx*f;p.y=t.y-dy*f
   }
  }
  if(p.minX!=null&&p.x<p.minX){p.x=p.minX;if(p.vx<0)p.vx=0}
  // The orientation and flexible regions respond to the motion signal;
  // position is immediate even while the paper is bending.
  const lean=p.kind==='held'&&p.owner?(p.drive||0):0
  p.drive=lean*Math.exp(-dt/64)
  springStep(p,'r',t.r-lean*m.sway,k*shape,d*Math.sqrt(shape),dt)
  springStep(p,'b',t.b-lean*m.flex,k*shape,d*Math.sqrt(shape),dt)
  // The laboratory's two-dimensional bending signal is independent of the
  // existing translation/rotation springs. All positions remain touch-exact.
  const holding=p.kind==='held'&&!!p.owner,anchor=p.anchor||{x:.5,y:.5}
  let mx=holding?(anchor.x-.5)*.96+(p.mdx||0):t.mx||0
  let my=holding?(anchor.y-.5)*.96+(p.mdy||0):t.my||0
  const mag=Math.hypot(mx,my);if(mag>1.9){mx*=1.9/mag;my*=1.9/mag}
  const meshDecay=Math.exp(-dt/65)
  p.mdx=(p.mdx||0)*meshDecay;p.mdy=(p.mdy||0)*meshDecay
  springStep(p,'mx',mx,210-m.meshMass*70,20-m.meshMass*5,dt)
  springStep(p,'my',my,210-m.meshMass*70,20-m.meshMass*5,dt)
  springStep(p,'s',t.s,k*shape,d*Math.sqrt(shape),dt)
  springStep(p,'a',t.a,k,d,dt)
  p.a=clamp(p.a,0,1);p.s=clamp(p.s,.94,1.07);p.b=clamp(p.b,-8.5,8.5)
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
 card._flipAnimation?.cancel();card._flipAnimation=null
 const p=card._paper
 if(p){
  if(p.job)motionEngine.remove(p.job)
  p.job=null;p.done=null;p.owner=null
  p.track?.remove();p.track=null
  zeroPaperVelocity(p)
  p.mdx=p.mdy=p.lastMeshVX=p.lastMeshVY=0
  window.ArchiveMesh?.drop(card)
 }
 card.classList.remove('is-settling','is-swiping','is-lifted','is-pressed','is-fan-closing','is-fan-preview')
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
 aimPaper(p,restingPaper(card),'land',{maxLag:materialFor(card.note).drift})
}
function swipeThreshold(card){
 return clamp(card.offsetWidth*z*noteSize(card.note)*.34,42,96)
}
function makeTrack(g){
 const card=g.card,track=document.createElement('div'),paper=paperFor(card)
 if(paper.job)motionEngine.remove(paper.job)
 paper.job=null;paper.done=null;zeroPaperVelocity(paper)
 g.swipeStartScale=paper.s
 track.className='swipe-track'+(hasSpike(card.note)?' swipe-protected':'')
 track.setAttribute('aria-hidden','true')
 track.innerHTML=icon(hasSpike(card.note)?'M6 10V7a6 6 0 0 1 12 0v3 M4 10h16v11H4z':'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5')
 track.style.width=card.offsetWidth+'px'
 track.style.height=card.offsetHeight+'px'
 track.style.transform=noteTransform(card.note)
 track.style.setProperty('--track-icon',clamp(25/(z*noteSize(card.note)),16,80)+'px')
 track.style.setProperty('--track-inset',clamp(12/(z*noteSize(card.note)),8,38)+'px')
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
 const m=materialFor(n),progress=clamp(displayed/g.threshold,0,1.12)
 const angle=-progress*m.swipeAngle
 paper.x=n.x-displayed/z
 // The tag rotates around the touch, the thin quote bends locally and
 // the photograph remains flat. All types retain the same tracking.
 paper.y=n.y+dy/z+(initial.y-n.y)*blend
 paper.r=(n.r||0)+angle+(initial.r-(n.r||0))*blend
 paper.b=clamp((initial.b||0)*blend-progress*m.swipeFlex,-8.5,8.5)
 paper.mx=-progress*1.45;paper.my=clamp(dy/16,-.6,.6)
 paper.a=1
 paper.s=(g.swipeStartScale??1)+(1-(g.swipeStartScale??1))*clamp(dx/18,0,1)+(m.swipeScale-1)*Math.min(progress,1)
 // At the resistance limit the displayed paper has less velocity than the
 // finger. Carry that actual velocity into the release spring.
 const v=motionVelocity(g),resistance=Math.exp(-extra/18)
 paper.vx=clamp(v.x*1000*resistance,-1700,1700)/z
 paper.vy=clamp(v.y*120,-180,180)/z
 paper.vr=0;paper.va=0;paper.vs=0;paper.vb=0
 drawPaper(paper)
 g.track.style.opacity=String(clamp(displayed/18,0,1))
 g.track.classList.toggle('is-armed',dx>=g.threshold||canFlick(g))
}
function settleSwipe(g,commit=false){
 const {card,track}=g
 if(!card||!track)return
 const p=paperFor(card),n=card.note,m=materialFor(n)
 const pile=folded(n)
 if(commit&&!pile&&bundleFor(n)&&!n.spiked){clearSettle(card);track.remove();forgetNote(n);render();return}
 const remove=commit&&(pile?deleteBundle(pile,card):forgetNote(n))
 const target=remove?{
  x:n.x-(g.displayDistance+clamp(card.offsetWidth*z*noteSize(n)*.25,46,100))/z,
  y:n.y-m.exitRise/z,r:(n.r||0)-m.exitAngle,a:0,s:m.exitScale,b:-m.exitFlex,mx:-1.35,my:.35
 }:restingPaper(card)
 card.classList.remove('is-swiping','is-pressed')
 card.classList.add(remove?'is-deleting':'is-settling')
 p.track=track;p.trackOpacity=Number(track.style.opacity)||0;p.owner=null
 const done=()=>{
  track.remove();p.track=null
  if(remove){clearFlex(p);window.ArchiveMesh?.drop(card);card.remove()}
  else card.classList.remove('is-settling')
 }
 aimPaper(p,target,remove?'peel':'return',{minX:remove?undefined:n.x-(g.threshold+18)/z,done})
}
function lift(g){
 if(gesture!==g||g.mode!=='press'||points.size!==1)return
 g.mode='hold';g.holdOrigin=[...points.values()][0]
 if(bundlesEnabled)g.bundleBefore=groupState()
 const p=paperFor(g.card)
 g.visualX=p.x;g.visualY=p.y
 p.owner=g
 g.card.classList.remove('is-pressed')
 g.card.classList.add('is-lifted')
 showShareDrop(g)
 aimPaper(p,{x:p.x,y:p.y,r:p.r,a:1,s:materialFor(g.card.note).lift},'held')
}
function paintHeld(g,dx,dy){
 const p=paperFor(g.card),n=g.card.note,m=materialFor(n)
 p.owner=g
 // The actual position follows the finger synchronously, for every type.
 // Momentum only affects the local curvature/orientation and the release.
 p.x=n.x;p.y=n.y
 const v=motionVelocity(g)
 p.vx=clamp(v.x*1000||dx*20,-850,850)/z
 p.vy=clamp(v.y*1000||dy*20,-850,850)/z
 p.drive=clamp((dx+dy*.44)/16,-1,1)
 const hist=g.motion||[],timing=hist.length>1?hist.at(-1).t-hist.at(-2).t:16
 const dt=clamp(timing||16,8,50)/1000
 const vx=clamp(dx/dt,-3800,3800),vy=clamp(dy/dt,-3800,3800)
 const ax=clamp((vx-(p.lastMeshVX||0))/dt,-18000,18000),ay=clamp((vy-(p.lastMeshVY||0))/dt,-18000,18000)
 p.lastMeshVX=vx;p.lastMeshVY=vy;p.mdx=vx/800+ax/17000;p.mdy=vy/800+ay/17000
 drawPaper(p)
 aimPaper(p,{...restingPaper(g.card),s:m.lift},'held')
}
function finishHeld(g,animate=true,keepPreparation=false){
 hideShareDrop(g,keepPreparation)
 g.bundleTarget?.classList.remove('bundle-target');g.bundleTarget=null
 const card=g.card,p=paperFor(card)
 card.classList.remove('is-lifted','is-pressed')
 p.owner=null
 restorePaper(card,animate)
}
function moveHeld(g,p,prev){
 const from=g.changed?prev:g.holdOrigin
 const dx=p.x-from.x,dy=p.y-from.y
 if(!g.changed&&Math.hypot(dx,dy)<(folded(g.card.note)?8:DRAG_SLOP))return
 if(!dx&&!dy)return
 const n=g.card.note,paper=paperFor(g.card)
 if(!g.changed){
  // A grab during a landing animation starts at the visible position.
  n.x=paper.x;n.y=paper.y
  notes.splice(notes.indexOf(n),1);notes.push(n);board.append(g.card)
 }
 n.x+=dx/z;n.y+=dy/z
 const group=folded(n)
 if(group)for(const other of bundleNotes(group))if(other!==n){other.x+=dx/z;other.y+=dy/z}
 g.changed=true
 paintHeld(g,dx,dy)
 if(!updateShareDrop(g,p)&&bundlesEnabled)indicateBundle(g)
}
// An expanded fan owns its entire touch surface. It never enters the
// normal swipe-to-delete, swipe-to-spike, hold-to-move or board pan modes.
const FAN_PULL_THRESHOLD=44
function openFanFor(card){
 const group=card&&bundleFor(card.note)
 return group?.open?group:null
}
function chainAxes(g){
 const d=chainDirection(g?.fanDirection),sign=d.x<-.001?-1:1
 return {d,out:{x:d.y*sign,y:-d.x*sign}}
}
function fanMotion(g,dx,dy){
 const {d,out}=chainAxes(g)
 return {along:dx*d.x+dy*d.y,away:dx*out.x+dy*out.y,d,out}
}
function updateFanScrub(g,point){
 const rect=main.getBoundingClientRect(),x=(point.x-rect.left-X)/z,y=(point.y-rect.top-Y)/z
 const {d,out}=chainAxes(g.fanGroup),value=x*d.x+y*d.y
 const edge=c=>{
  const n=c.note,m=cardMetrics(c)
  return (n.x+m.w/2)*d.x+(n.y+m.h/2)*d.y-(Math.abs(d.x)*m.bw+Math.abs(d.y)*m.bh)/2
 }
 const cards=fanCards(g.fanGroup).filter(c=>!c.classList.contains('bundle-hidden')).sort((a,b)=>edge(a)-edge(b))
 let selected=cards[0]
 for(const c of cards){if(value>=edge(c))selected=c;else break}
 if(!selected||g.preview===selected)return
 if(g.preview){g.preview.classList.remove('is-fan-preview');aimPaper(paperFor(g.preview),restingPaper(g.preview),'fan')}
 g.preview=selected;selected.classList.add('is-fan-preview')
 const p=paperFor(selected);p.anchor=null
 aimPaper(p,{...restingPaper(selected),x:selected.note.x+out.x*22/z,y:selected.note.y+out.y*22/z},'fan')
}
function finishFanScrub(g){
 if(g.preview){g.preview.classList.remove('is-fan-preview');aimPaper(paperFor(g.preview),restingPaper(g.preview),'fan')}
 g.preview=null
}
function startFanScrub(g,p){
 restorePaper(g.card);g.mode='fan-scrub';g.scrubAnchor={...p};updateFanScrub(g,p)
}
function startFanPull(g,card,origin,p){
 if(g.preview&&g.preview!==card)finishFanScrub(g)
 if(g.card!==card)restorePaper(g.card)
 g.preview=null
 const paper=paperFor(card),q=pivotCorrection(paper)
 clearSettle(card)
 paper.x+=q.x;paper.y+=q.y;paper.anchor=null
 g.mode='fan-pull';g.pullCard=card;g.pullFrom={point:{...origin},x:paper.x,y:paper.y,r:paper.r}
 g.pullArmed=false
 card.classList.add('is-lifted')
 updateFanPull(g,p)
}
function updateFanPull(g,p){
 const card=g.pullCard,paper=paperFor(card),base=g.pullFrom
 const dx=p.x-base.point.x,dy=p.y-base.point.y
 const {along,away,d,out}=fanMotion(g.fanGroup,dx,dy)
 if(!g.pullArmed&&away>=FAN_PULL_THRESHOLD)g.pullArmed=true
 else if(g.pullArmed&&Math.hypot(dx,dy)<FAN_PULL_THRESHOLD*.55)g.pullArmed=false
 // Before the extraction threshold, resist sideways movement. Once pulled
 // clear, the paper follows the finger exactly in both axes.
 const progress=g.pullArmed?1:clamp(away/FAN_PULL_THRESHOLD,0,1)
 const lateral=along*(.30+.70*progress),outward=Math.max(0,away)
 const x=g.pullArmed?dx:d.x*lateral+out.x*outward,y=g.pullArmed?dy:d.y*lateral+out.y*outward
 paper.x=base.x+x/z;paper.y=base.y+y/z;paper.r=base.r
 paper.s=1+(materialFor(card.note).lift-1)*progress
 paper.a=1;paper.b=0;paper.mx=paper.my=0
 card.classList.toggle('is-fan-extracted',g.pullArmed)
 drawPaper(paper)
}
function finishFanPull(g,cancelled){
 const card=g.pullCard,n=card.note,paper=paperFor(card)
 card.classList.remove('is-fan-extracted','is-lifted','is-pressed')
 if(cancelled||!g.pullArmed||!notes.includes(n)){
  aimPaper(paper,restingPaper(card),'fan');return
 }
 // No permanent move, group change, or deletion happens before a
 // deliberate outward pull is released. Returning to the fan cancels.
 remember(groupState())
 n.x=paper.x;n.y=paper.y
 const original=bundleFor(n)?.home?.find(v=>v.id===n.id)
 if(original){if(original.r===undefined)delete n.r;else n.r=original.r}
 detachFrom(n);notes.splice(notes.indexOf(n),1);notes.push(n)
 render();persist()
}
function followOpenFan(g,p){
 const dx=p.x-g.start.x,dy=p.y-g.start.y
 const {along,away}=fanMotion(g.fanGroup,dx,dy)
 if(g.mode==='fan-touch'){
  if(Math.hypot(dx,dy)<SLOP)return
  if(away>=SLOP&&away>=Math.abs(along)*1.25){startFanPull(g,g.card,g.start,p);return}
  if(Math.abs(along)>=SLOP&&Math.abs(along)>=Math.abs(away)*.88){startFanScrub(g,p);return}
  if(-away>=SLOP&&-away>Math.abs(along)){g.mode='fan-blocked';restorePaper(g.card)}
 }else if(g.mode==='fan-scrub'){
  const from=g.scrubAnchor,v=fanMotion(g.fanGroup,p.x-from.x,p.y-from.y)
  // Browse along the chain, then pull across it to take the selected sheet.
  if(v.away>=16&&v.away>=Math.abs(v.along)*1.25){startFanPull(g,g.preview||g.card,from,p);return}
  if(Math.abs(v.along)>=5||v.away< -2){updateFanScrub(g,p);g.scrubAnchor={...p}}
 }else if(g.mode==='fan-pull')updateFanPull(g,p)
}
function isOpenFanGesture(g){return !!g&&['fan-touch','fan-scrub','fan-pull','fan-blocked'].includes(g.mode)}
function finishOpenFan(g,e,cancelled){
 if(!cancelled)followOpenFan(g,point(e))
 if(g.mode==='fan-pull'){finishFanPull(g,cancelled);return}
 if(g.mode==='fan-scrub'){finishFanScrub(g);return}
 if(g.mode==='fan-touch'&&!cancelled&&e.timeStamp-g.pressedAt<TAP_RELEASE_MS&&Math.hypot(e.clientX-g.start.x,e.clientY-g.start.y)<SLOP){tapCard(g);return}
 restorePaper(g.card)
}
function tapCard(g){
 if(folded(g.card.note)){toggleBundle(folded(g.card.note));return}
 restorePaper(g.card)
 if(g.card.classList.contains('is-flipped'))editBack(g.card.note)
 else if(g.link)g.link.click()
 else edit(g.card.note)
}
function clearCardGesture(g){
 if(!g)return
 clearHold()
 if(g.mode==='spike')finishSpike(g,false)
 else if(g.mode==='swipe')settleSwipe(g,false)
 else if(g.mode==='hold'){clearCollected(g);finishHeld(g)}
 else if(g.mode==='fan-scrub')finishFanScrub(g)
 else if(g.mode==='fan-pull')finishFanPull(g,true)
 else if(g.card)restorePaper(g.card)
 if(g.changed)persist()
}
// The first contact owns the bundle. The second pulls a chain without
// resizing the board or entering ordinary card gestures.
function angleFanGroup(g){
 if(!g?.card||g.pickedIds?.size||g.collectTap)return null
 if(!['press','hold','swipe','spike','pan','fan-touch','fan-rest','fan-scrub','fan-blocked','fan-pull'].includes(g.mode))return null
 // Ownership belongs to the first thumb. The sweeping thumb is free to
 // start and travel on empty board or over a different sheet.
 return bundleFor(g.card.note)||null
}
function nearbyFanAnchor(g,candidate,point){
 // At low board zoom, a thumb can start just beyond a paper edge.
 // Recover this only while the first touch is stationary on background
 // and the second actually hits a bundle; two background touches zoom.
 const group=candidate&&bundleFor(candidate.note)
 if(!group||g?.mode!=='pan'||g.card||g.changed)return null
 const rect=main.getBoundingClientRect(),x=(point.x-rect.left-X)/z,y=(point.y-rect.top-Y)/z
 const cards=group.open?fanCards(group):[fanCards(group).at(-1)]
 let nearest=null,best=26
 for(const c of cards){
  if(!c)continue
  const n=c.note,m=cardMetrics(c),a=(n.r||0)*Math.PI/180,s=noteSize(n)
  const dx=x-n.x-m.w/2,dy=y-n.y-m.h/2
  const lx=dx*Math.cos(a)+dy*Math.sin(a),ly=-dx*Math.sin(a)+dy*Math.cos(a)
  const d=z*Math.hypot(Math.max(0,Math.abs(lx)-m.w*s/2),Math.max(0,Math.abs(ly)-m.h*s/2))
  if(d<=best){best=d;nearest=c}
 }
 return nearest?{group,card:nearest}:null
}
function startAngleFan(group,previous,startedAt){
 clearHold()
 const [[pivotId,currentPivot],[driverId,driverPoint]]=[...points.entries()]
 const pivotPoint=previous.pivotPoint||currentPivot
 const cards=fanCards(group),wasOpen=group.open,layout=fanLayout(group,cards)
 const startAmount=wasOpen?clamp(group.fanAmount??layout.travel,0,layout.travel):0
 const g={mode:'fan-angle',group,cards,wasOpen,pivotId,driverId,pivotPoint:{...pivotPoint},
  direction:wasOpen?layout.direction:null,driverStart:{...driverPoint},layout,startAmount,amount:startAmount,
  anchorId:previous.card.note.id,offsets:[],before:groupState(),motion:[],startedAt}
 if(previous.mode==='hold')finishHeld(previous,false)
 else if(previous.mode==='swipe')settleSwipe(previous,false)
 else if(previous.mode==='spike')finishSpike(previous,false)
 else if(previous.mode==='fan-scrub')finishFanScrub(previous)
 else if(previous.mode==='fan-pull')finishFanPull(previous,true)
 if(previous.changed)persist()
 for(let i=0;i<cards.length;i++){
  const c=cards[i],n=c.note
  clearSettle(c);paperFor(c).anchor=null;restorePaper(c,false)
  const ideal=fanShapePose(layout,i,startAmount)
  g.offsets.push(wasOpen?{x:n.x-ideal.x,y:n.y-ideal.y,r:(n.r||0)-ideal.r}:{x:0,y:0,r:0})
  c.classList.add('is-angle-fan');c.style.setProperty('--angle-layer',String(i))
 }
 gesture=g;drawAngleFan(g)
}
function drawAngleFan(g){
 const {layout,amount,startAmount}=g
 const residual=g.wasOpen?(amount<=startAmount?(startAmount?amount/startAmount:0):(startAmount<layout.travel?(layout.travel-amount)/(layout.travel-startAmount):0)):0
 for(let i=0;i<g.cards.length;i++){
  const c=g.cards[i],p=paperFor(c),v=fanShapePose(layout,i,amount),o=g.offsets[i]
  Object.assign(p,{x:v.x+o.x*residual,y:v.y+o.y*residual,r:v.r+o.r*residual,a:fanOpenOpacity(layout,i,amount),s:1,b:0,mx:0,my:0,drive:0})
  c.classList.toggle('is-fan-spreading',amount*z>3)
  drawPaper(p)
 }
}
function updateAngleFan(g,id,time){
 if(id!==g.driverId)return
 const p=points.get(g.driverId)
 if(!p)return
 if(!g.motion.length&&Number.isFinite(g.startedAt))recordMotion(g,g.driverStart,g.startedAt)
 recordMotion(g,p,time)
 const dx=p.x-g.driverStart.x,dy=p.y-g.driverStart.y
 if(!g.direction){
  if(Math.hypot(dx,dy)<CHAIN_SLOP)return
  g.direction=chainDirection({x:dx,y:dy})
  g.layout=fanLayout(g.group,g.cards,g.direction)
 }
 const distance=dx*g.direction.x+dy*g.direction.y
 g.amount=clamp(g.startAmount+distance/z,0,g.layout.travel)
 drawAngleFan(g)
}
function finishAngleFan(g,cancelled,time){
 for(const c of g.cards){c.classList.remove('is-angle-fan','is-fan-spreading');c.style.removeProperty?.('--angle-layer')}
 const delta=(g.amount-g.startAmount)*z,d=g.direction
 const plan=chainReleasePlan(g,time),target=plan.target
 if(cancelled||!bundles.includes(g.group)||!d||
    (Math.abs(delta)<.5&&Math.abs(target-g.startAmount)*z<.5)||
    (!g.wasOpen&&target*z<CHAIN_COMMIT)){
  for(const c of g.cards)restorePaper(c,!cancelled&&Math.abs(delta)>1)
  return
 }
 remember(g.before)
 const from=fanVisuals(g.group),ids=[...g.group.ids]
 const home=(g.group.home||bundleNotes(g.group).map(n=>({id:n.id,x:n.x,y:n.y,r:n.r}))).map(v=>({...v}))
 if(target===0){
  closeFan(g.group);render()
 }else{
  if(!g.wasOpen){
   for(const other of bundles)if(other!==g.group&&other.open)closeFan(other)
   g.group.home=home
  }
  Object.assign(g.group,{open:true,fanAmount:target,fanTravel:g.layout.travel,fanDirection:d,fanShape:FAN_SHAPE})
  delete g.group.fanAngle
  if(target!==g.amount)applyFanShape(g.group,g.cards,target,d,g.layout)
  else for(const c of g.cards){const p=paperFor(c),n=c.note;n.x=p.x;n.y=p.y;n.r=p.r}
  render()
 }
 if(plan.duration>0&&Math.abs(target-g.amount)*z>.5)animateChainRelease(ids,g.layout,g.amount,plan,from,home)
 persist()
}
function startPinch(candidate){
 if(gesture?.mode==='hold'&&gesture.card){startCardPinch(gesture);return}
 clearCardGesture(gesture)
 const [x,y,d]=pair()
 gesture={mode:'pinch',changed:false,pinch:{x,y,d,active:false}}
}
function startCardPinch(previous){
 hideShareDrop(previous)
 previous.bundleTarget?.classList.remove('bundle-target')
 clearHold()
 const card=previous.card,n=card.note,paper=paperFor(card)
 const [x,y,d]=pair(),snapshot=snapshotNote(n)
 // Keep the visible position, rather than jumping to the spring destination.
 const corner=pivotCorrection(paper)
 clearSettle(card)
 paper.x+=corner.x;paper.y+=corner.y;paper.anchor=null;paper.b=0;paper.mx=paper.my=paper.mdx=paper.mdy=0;clearFlex(paper)
 card.classList.add('is-lifted')
 paper.owner=null
 n.x=paper.x;n.y=paper.y
 if(previous.changed)persist()
 gesture={mode:'card-pinch',card,changed:false,snapshot,pinch:{x,y,d,active:false}}
}
function updateCardPinch(g){
 const p=g.pinch,[a,b,r]=pair()
 if(!p.active&&Math.hypot(a-p.x,b-p.y)<2.5&&Math.abs(r-p.d)<3)return
 p.active=true
 const card=g.card,n=card.note,paper=paperFor(card)
 const old=noteSize(n),next=Math.max(MIN_CARD_SIZE,Math.min(MAX_CARD_SIZE,old*r/p.d)),ratio=next/old
 const w=card.offsetWidth,h=card.offsetHeight
 // The same contact midpoint remains the anchor on the piece of paper.
 const ox=(p.x-X)/z,oy=(p.y-Y)/z,nx=(a-X)/z,ny=(b-Y)/z
 n.x=nx+(n.x+w/2-ox)*ratio-w/2
 n.y=ny+(n.y+h/2-oy)*ratio-h/2
 n.size=next
 paper.x=n.x;paper.y=n.y;paper.r=n.r||0;paper.b=0;paper.mx=paper.my=0
 drawPaper(paper)
 p.x=a;p.y=b;p.d=r
 g.changed=true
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
// Safari dispatches proprietary gesture events as well as PointerEvents.
// Prevent only native multi-touch zoom on the board; our own board and
// single-card pinch handlers remain the only permitted zoom paths here.
function preventNativeBoardZoom(e){
 if(e.cancelable!==false&&(points.size>0||e.target?.closest?.('main')))e.preventDefault?.()
}
for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener?.(type,preventNativeBoardZoom,{passive:false})
main.addEventListener('touchmove',e=>{if(e.touches?.length>1&&e.cancelable)e.preventDefault()},{passive:false})
main.addEventListener('contextmenu',e=>{
 if(e.target.closest('article')&&gesture)e.preventDefault()
})
main.onpointerdown=e=>{
 if(gesture?.mode==='fan-ended'||cornerPull||capturePull||composePull||e.button!==0||points.size>=2||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
 let target=e.target
 if(chainGlide){
  const id=target.closest?.('article:not(.is-deleting)')?.note?.id
  stopChainGlide(true)
  target=document.elementFromPoint?.(e.clientX,e.clientY)||[...board.children].find(c=>c.note?.id===id)||main
 }
 if(points.size===1&&!points.has(e.pointerId)){
  const candidate=target.closest('article:not(.is-deleting)'),first=points.values().next().value
  const group=angleFanGroup(gesture),near=group?null:nearbyFanAnchor(gesture,candidate,first)
  if(group||near){
   // A deliberate hold + tap on a different card still collects it.
   // Movement instead starts the chain from the same contact.
   if(group&&canCollect(gesture,candidate)){
    beginCollectTap(gesture,candidate,e,group);return
   }
   const previous=near?{...gesture,card:near.card}:gesture
   try{main.setPointerCapture(e.pointerId)}catch{}
   points.set(e.pointerId,point(e));startAngleFan(group||near.group,previous,e.timeStamp);e.preventDefault?.();return
  }
 }
 if(gesture?.mode==='fan-rest')return
 if(gesture?.mode==='hold'&&points.size===1&&!points.has(e.pointerId)){
  if(gesture.collectTap)return
  const candidate=target.closest('article:not(.is-deleting)')
  if(canCollect(gesture,candidate)){beginCollectTap(gesture,candidate,e);return}
  // Once a stack is being collected, a stray second touch cannot switch
  // the primary finger into resize mode or drop the stack.
  if(gesture.pickedIds?.size)return
 }
 if(target.closest?.('.bundle-toggle')||target.closest?.('.card-control'))return
 stopBoardGlide()
 const p=point(e)
 try{main.setPointerCapture(e.pointerId)}catch{}
 points.set(e.pointerId,p)
 if(points.size===2){startPinch(target.closest('article:not(.is-deleting)'));return}
 const card=target.closest('article:not(.is-deleting)')
 if(card){clearSettle(card);card.classList.add('is-pressed')}
 const paper=card?paperFor(card):null,fanGroup=openFanFor(card)
 if(paper)grabAnchor(paper,p)
 gesture={
  mode:fanGroup?'fan-touch':card?'press':'pan',fanGroup,card,start:p,pressedAt:e.timeStamp,link:target.closest('a'),
  changed:false,panStarted:false,
  startPaper:paper?{x:paper.x,y:paper.y,r:paper.r,a:paper.a,s:paper.s,b:paper.b}:null
 }
 recordMotion(gesture,p,e.timeStamp)
 if(card){
  aimPaper(paper,{x:paper.x,y:paper.y,r:paper.r,a:1,s:materialFor(card.note).press},'press')
  const g=gesture
  if(!fanGroup)holdTimer=setTimeout(()=>lift(g),HOLD_MS)
 }
}
main.onpointermove=e=>{
 if(trackCollectTap(gesture,e))return
 const prev=points.get(e.pointerId)
 if(!prev||!gesture)return
 const p=point(e)
 const g=gesture
 if(points.size===2){
  points.set(e.pointerId,p)
  if(g.mode==='fan-angle')updateAngleFan(g,e.pointerId,e.timeStamp);else if(g.mode==='card-pinch')updateCardPinch(g);else if(g.mode==='pinch')updatePinch(g)
  return
 }
 points.set(e.pointerId,p)
 if(g.mode==='fan-ended'||g.mode==='fan-rest')return
 recordMotion(g,p,e.timeStamp)
 if(isOpenFanGesture(g)){followOpenFan(g,p);return}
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
  }else if(bundlesEnabled&&totalX>0&&totalX>=Math.abs(totalY)*1.25){
   g.mode='spike';clearSettle(g.card);g.card.classList.add('is-swiping')
  }else{
   g.mode='pan';restorePaper(g.card)
  }
 }
 if(g.mode==='spike'){
  if((g.distance||0)<(g.threshold||48)*.65&&Math.abs(totalY)>20&&Math.abs(totalY)>totalX*1.7){finishSpike(g,false);g.mode='pan';movePan(g,p,prev)}
  else followSpike(g,p)
 }else if(g.mode==='swipe'){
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
function followSpike(g,p){
 const dx=Math.max(0,p.x-g.start.x),threshold=Math.max(48,Math.min(82,g.card.offsetWidth*z*noteSize(g.card.note)*.30))
 g.distance=dx;g.threshold=threshold
 const mapped=Math.min(dx,threshold)+12*(1-Math.exp(-Math.max(0,dx-threshold)/12))
 const paper=paperFor(g.card),n=g.card.note
 paper.x=n.x+mapped/z;paper.y=n.y;paper.r=(n.r||0)+Math.min(1,mapped/threshold)*1.8;paper.a=1;paper.s=1;paper.b=0
 drawPaper(paper)
 g.card.classList.toggle('spike-armed',dx>=threshold)
}
function finishSpike(g,commit){
 g.card.classList.remove('spike-armed','is-swiping')
 if(commit)spikeNotes(g.card.note)
 else restorePaper(g.card)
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
 if(endCollectTap(gesture,e,cancelled))return
 if(!points.has(e.pointerId))return
 const g=gesture,last=points.get(e.pointerId)
 if((g?.mode==='pinch'||g?.mode==='card-pinch'||g?.mode==='fan-angle')&&!cancelled&&points.size===2){
  points.set(e.pointerId,point(e));if(g.mode==='fan-angle')updateAngleFan(g,e.pointerId,e.timeStamp);else if(g.mode==='card-pinch')updateCardPinch(g);else if(g.mode==='pinch')updatePinch(g)
 }
 points.delete(e.pointerId)
 clearHold()
 if(!g)return
 if(g.mode==='fan-angle'){
  gesture=null;finishAngleFan(g,cancelled,e.timeStamp)
  if(points.size){
   const anchor=points.has(g.pivotId)&&!cancelled&&[...board.children].find(c=>c.note?.id===g.anchorId)
   const group=anchor&&bundleFor(anchor.note)
   // The holding thumb can stay down while the sweeping thumb takes a
   // fresh grip, then continue opening or closing the same fan.
   gesture=group?{mode:'fan-rest',card:group.open?anchor:fanCards(group).at(-1),pivotPoint:g.pivotPoint}:{mode:'fan-ended'}
  }
  return
 }
 if(g.mode==='fan-ended'||g.mode==='fan-rest'){if(!points.size)gesture=null;return}
 if(g.mode==='card-pinch'){
  if(g.changed){remember({layout:[g.snapshot]});persist()}
  if(points.size){
   const start=[...points.values()][0]
   gesture={mode:'hold',card:g.card,start,holdOrigin:start,changed:false,pressedAt:-Infinity,bundleBefore:bundlesEnabled?groupState():null}
   recordMotion(gesture,start,e.timeStamp);showShareDrop(gesture)
  }else{finishHeld(g);gesture=null}
  return
 }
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
 if(isOpenFanGesture(g)){finishOpenFan(g,e,cancelled);return}
 if(!cancelled)recordMotion(g,point(e),e.timeStamp)
 if(g.mode==='spike'){
  if(!cancelled)followSpike(g,point(e))
  finishSpike(g,!cancelled&&g.distance>=g.threshold)
 }else if(g.mode==='swipe'){
  // Update the release position as browsers may coalesce the last move.
  if(!cancelled)followSwipe(g,point(e))
  settleSwipe(g,!cancelled&&(g.distance>=g.threshold||canFlick(g)))
 }else if(g.mode==='hold'){
  if(!cancelled)moveHeld(g,point(e),last)
  // Release may be coalesced or the hand may pause inside the tray.
  if(!cancelled)updateShareDrop(g,point(e))
  const splitReady=g.splitReady,shareReady=g.shareReady
  if(splitReady){
   const note=g.card.note,prep=g.sharePreparation;restoreSharedDrag(g);prep?.abort.abort()
   if(!cancelled){const group=folded(note);if(group)unbundle(group)}
   return
  }
  if(shareReady){
   const items=shareItemsHeld(g),prep=g.sharePreparation
   restoreSharedDrag(g)
   if(!cancelled)return shareCards(items,prep)
   prep?.abort.abort();return
  }
  const collected=!!g.pickedIds?.size
  clearCollected(g)
  finishHeld(g)
  if(collected){
   if(!cancelled)commitCollected(g)
   if(!cancelled||g.changed)persist()
  }else if(g.changed){if(!cancelled)bundleDrop(g);persist()}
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
   }else if(bundlesEnabled&&dx>0&&dx>=Math.abs(dy)*1.25){
    clearSettle(g.card);followSpike(g,p);finishSpike(g,g.distance>=g.threshold)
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
  else if(!cancelled&&!g.card&&Math.hypot(e.clientX-g.start.x,e.clientY-g.start.y)<SLOP){closeQuickComposer();closeOpenFans()}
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
 if(cornerPull)return
 stopBoardGlide()
 const rect=main.getBoundingClientRect()
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?main.clientHeight:1)
 zoom(Math.exp(-delta*.002),e.clientX-rect.left,e.clientY-rect.top)
 clearTimeout(timer);timer=setTimeout(persist,200)
}
// Quick capture: screen-space paper under the finger, then an independent
// flight to real board coordinates. No clipboard surveillance in the background.
let capturePull=null,composePull=null,ignoreClipboardClick=false,ignoreComposeClick=false
const quickMotion={detach:5,returnRadius:18,side:43,up:24,throwTime:.14,maxThrow:162}
const composeMotion={detach:8,minDistance:70,maxDistance:90,minFlick:22,velocity:550,resistance:.74,returnMs:230,flightMin:280,flightMax:380,refillMs:210}
function composeThreshold(){return clamp((window.innerHeight||main.clientHeight)*.1,composeMotion.minDistance,composeMotion.maxDistance)}
function cubicTravel(start,end,velocity,t,duration){
 // Cubic trajectory with a measured initial tangent and zero final tangent.
 // Unlike a canned ease-out, the first frame inherits the released finger.
 const u=1-t,first=start+velocity*duration/3000
 return u*u*u*start+3*u*u*t*first+(3*u*t*t+t*t*t)*end
}
let refillAnimation=null
function stopRefill(){refillAnimation?.cancel();refillAnimation=null}
function refillQuick(){
 stopRefill()
 if(reducedMotion()||!quickText.animate)return
 refillAnimation=quickText.animate([
  {transform:'translateY(16px) scale(.95)',opacity:0},
  {transform:'translateY(0) scale(1)',opacity:1}
 ],{duration:composeMotion.refillMs,easing:'cubic-bezier(0.16,1,0.3,1)'})
}
function captureOrigin(el){
 const r=el.getBoundingClientRect()
 return {x:r.left+(r.width||el.offsetWidth||44)/2,y:r.top+(r.height||el.offsetHeight||44)/2,vx:0,vy:0,scale:.82,angle:0}
}
function quickGhost(note){
 const ghost=document.createElement('div')
 ghost.className='paper-piece capture-flight '+(note?.type||'memo')
 ghost.setAttribute('aria-hidden','true')
 if(note?.type==='photo'){
  const img=document.createElement('img');img.src=note.extra;img.alt='';img.draggable=false;img.referrerPolicy='no-referrer'
  if(note.aspect)img.style.aspectRatio=String(note.aspect)
  ghost.append(img)
  if(note.text){const cap=document.createElement('div');cap.className='photo-caption';cap.textContent=note.text;ghost.append(cap)}
 }else{
  const text=document.createElement('div')
  text.className=note?.type==='quote'?'quote-text':'memo-body'
  text.textContent=note?.type==='link'?(note.extra||note.text):note?.text||'貼り付け'
  ghost.append(text)
  if(note?.type==='quote'&&note.extra){const source=document.createElement('em');source.textContent='— '+note.extra;ghost.append(source)}
  if(note?.type==='link'){const source=document.createElement('small');source.textContent=httpURL(note.text)?new URL(note.text).hostname:'';ghost.append(source)}
 }
 document.body?.append(ghost)
 return ghost
}
function paintQuick(ghost,x,y,scale,angle,flex=0){
 ghost.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) rotate('+angle+'deg) scale('+scale+') perspective(700px) rotateX('+flex+'deg)'
}
function arrivalTarget(n){
 const card=[...board.children].find(el=>el.note===n)
 if(!card)return null
 const rect=main.getBoundingClientRect()
 return {card,x:rect.left+X+(n.x+card.offsetWidth/2)*z,y:rect.top+Y+(n.y+card.offsetHeight/2)*z,scale:noteSize(n)*z,angle:n.r||0}
}
function launchArrival(n,origin,index=0){
 const target=arrivalTarget(n)
 if(!target||!document.body||reducedMotion())return
 const ghost=quickGhost(n),material=materials[n.type]||materials.memo
 // Same paper dimensions at the destination. Oversized contents remain
 // clipped only during the brief flight, never in the saved card.
 ghost.style.width=target.card.offsetWidth+'px'
 ghost.style.height=target.card.offsetHeight+'px'
 const start={...origin,x:origin.x+index*6,y:origin.y-index*5}
 const distance=Math.hypot(start.x-target.x,start.y-target.y)
 const speed=Math.hypot(start.vx||0,start.vy||0)
 const composed=!!start.composed
 const duration=composed?clamp(300+distance*.15-speed*.022,composeMotion.flightMin,composeMotion.flightMax):clamp(85+distance*.18+material.mass*10-speed*.018,105,215)
 const angle=start.angle||0,scale=start.width?clamp(start.scale*start.width/target.card.offsetWidth,.1,2):start.scale||.82
 let elapsed=0,job
 function cancel(){
  ghost.remove();if(job)motionEngine.remove(job)
  activeArrivals.delete(n)
  const current=arrivalTarget(n)?.card
  current?.classList.remove('is-arriving')
 }
 activeArrivals.set(n,{cancel})
 target.card.classList.add('is-arriving')
 paintQuick(ghost,start.x,start.y,scale,angle)
 job=(dt,_t,real)=>{
  const end=arrivalTarget(n);if(!end){cancel();return false}
  elapsed+=Math.max(dt,real||0)
  const t=clamp(elapsed/duration,0,1),u=1-t
  // The release carries momentum all the way to contact, instead of
  // creeping into the destination. Landing absorbs the remaining energy.
  const mix=t*(.70+.30*t)
  const impulse=Math.sin(Math.PI*t)*(duration/1000)*.32
  const maxImpulse=Math.min(120,distance*.6+32)
  const vx=clamp(start.vx||0,-2100,2100),vy=clamp(start.vy||0,-2100,2100)
  let x,y,progress=mix
  if(composed){
   // Fast ease-out, but keep the first tangent in the real release direction,
   // including a downward toss that curves back towards the board.
   const tx=speed>40?vx:(end.x-start.x)*1800/duration
   const ty=speed>40?vy:(end.y-start.y)*1800/duration
   x=cubicTravel(start.x,end.x,tx,t,duration)
   y=cubicTravel(start.y,end.y,ty,t,duration)
   progress=1-Math.pow(1-t,3)
  }else{
   x=start.x+(end.x-start.x)*mix+clamp(vx*impulse,-maxImpulse,maxImpulse)
   y=start.y+(end.y-start.y)*mix+clamp(vy*impulse,-maxImpulse,maxImpulse)-Math.sin(Math.PI*t)*Math.min(20,distance*.04)
  }
  const lean=Math.sin(Math.PI*t)*Math.min(4,material.sway*1.7)*(vx<0?-1:1)
  const flex=Math.sin(Math.PI*t)*material.flex*1.4
  paintQuick(ghost,x,y,scale+(end.scale-scale)*progress,angle+(end.angle-angle)*progress+lean,flex)
  if(t>=1){
   cancel()
   // The familiar material solver handles the last short settling phase.
   const card=end.card,p=paperFor(card)
   const hit=clamp(.65+speed/2400,.65,1.45)
   p.s=1-(n.type==='photo'?.006:n.type==='link'?.013:.023)*hit
   p.r=(n.r||0)+material.sway*.48*hit*(start.vx<0?-1:1)
   if(!n.spiked){p.b=material.flex*.64*hit;p.my=material.meshFlex*.55*hit;p.vb=-material.flex*12}
   drawPaper(p);aimPaper(p,restingPaper(card),composed?'quickLand':'land')
   return false
  }
  return true
 }
 motionEngine.add(job)
}
function beginPull(e,el,originEl=el){
 const origin=captureOrigin(originEl),p={id:e.pointerId,sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,time:e.timeStamp||0,history:[],origin,detached:false,ghost:null}
 p.history.push({x:p.x,y:p.y,t:p.time})
 p.offsetX=origin.x-p.sx;p.offsetY=origin.y-p.sy
 if(originEl!==el){p.composer=true;p.origin.scale=1}else{p.offsetX=clamp(origin.x,92,Math.max(92,innerWidth-92))-p.sx;p.offsetY=-38}
 if(e.pointerType!=='direct-touch')try{el.setPointerCapture(e.pointerId)}catch{}
 return p
}
function samplePull(p,e){
 p.x=e.clientX;p.y=e.clientY;p.time=e.timeStamp||0
 p.history.push({x:p.x,y:p.y,t:p.time})
 while(p.history.length>1&&p.time-p.history[0].t>100)p.history.shift()
 if(p.history.length>8)p.history.shift()
 const first=p.history[0],seconds=Math.max(.012,(p.time-first.t)/1000)
 let velocity={vx:clamp((p.x-first.x)/seconds,-2100,2100),vy:clamp((p.y-first.y)/seconds,-2100,2100)}
 if(p.composer){
  const prev=p.history.at(-2),moving=prev&&Math.hypot(p.x-prev.x,p.y-prev.y)>=1
  if(moving){
   p.lastMoveAt=p.time
   const delta=Math.max(12,p.time-prev.t)/1000
   const vx=clamp((p.x-prev.x)/delta,-2100,2100),vy=clamp((p.y-prev.y)/delta,-2100,2100)
   velocity={vx,vy}
   // A reversal must not reuse the earlier throw's direction.
   if(p.velocity&&Math.sign(vy)===Math.sign(p.velocity.vy))velocity={vx:vx*.75+p.velocity.vx*.25,vy:vy*.75+p.velocity.vy*.25}
   p.lastVelocity=velocity
  }else{
   const pause=p.time-(p.lastMoveAt??p.time)
   const factor=clamp((85-pause)/45,0,1)
   velocity={vx:(p.lastVelocity?.vx||0)*factor,vy:(p.lastVelocity?.vy||0)*factor}
  }
 }
 p.velocity=velocity
 return velocity
}
let clipboardPermission=null
if(navigator.permissions?.query){
 try{navigator.permissions.query({name:'clipboard-read'}).then(permission=>{clipboardPermission=permission}).catch(()=>{})}catch{}
}
function startClipboardPreview(p){
 // Only a deliberate pull with pre-existing permission can read early.
 // iOS normally has no such grant; its trusted touchend reads once.
 if(clipboardPermission?.state!=='granted')return
 p.prepared=readClipboard().catch(()=>null)
 p.prepared.then(content=>{
  if(!content||capturePull!==p||!p.detached)return
  let preview=null
  if(content.files.length){
   try{p.objectURL=URL.createObjectURL(content.files[0]);preview={type:'photo',text:'',extra:p.objectURL}}catch{}
  }else{const c=captureCandidate(content);if(c)preview=c.type==='photo'?{type:'memo',text:'画像'}:c}
  if(!preview)return
  p.preview=preview
  const old=p.ghost;p.ghost=quickGhost(preview);old?.remove()
  if(p.drawn)paintQuick(p.ghost,p.drawn.x,p.drawn.y,p.drawn.scale,p.drawn.angle)
 })
}
function releasePreview(p){if(p?.objectURL){URL.revokeObjectURL(p.objectURL);p.objectURL=null}}
function followPull(p,e,n){
 const velocity=samplePull(p,e),dx=p.x-p.sx,dy=p.y-p.sy,dist=Math.hypot(dx,dy)
 if(dist>=(p.composer?composeMotion.detach:quickMotion.detach)&&!p.detached){
  p.detached=true;p.ghost=quickGhost(n)
  if(p.composer){stopRefill();quickComposer.classList.add('is-pulling');p.ghost.classList.add('compose-paper');p.ghost.style.width=Math.min(340,quickText.getBoundingClientRect().width||260)+'px'}
  else startClipboardPreview(p)
 }
 if(!p.detached)return
 const material=materials[p.preview?.type||n?.type]||materials.memo
 const angle=reducedMotion()?0:clamp(velocity.vx/340,-material.sway*2.6,material.sway*2.6)
 // A substantial, opaque piece of paper is already visible at breakaway.
 // The paper remains fixed to the original contact point as it moves.
 const action=pullAction(p),armed=action!=='cancel'
 if(p.composer){
  const threshold=action==='spike'?quickMotion.side:composeThreshold()
  const axis=Math.abs(dx)>Math.abs(dy)*1.28?Math.abs(dx):Math.abs(dy)
  const resistance=composeMotion.resistance+(1-composeMotion.resistance)*clamp((axis-threshold)/36,0,1)
  const scale=armed?.96:1
  p.drawn={x:p.origin.x+dx*resistance,y:p.origin.y+dy*resistance,scale,width:p.ghost.offsetWidth,angle,vx:velocity.vx,vy:velocity.vy,composed:true}
  p.ghost.style.opacity='1'
  p.ghost.classList.toggle('is-send-ready',armed)
  quickComposer.classList.toggle('is-send-ready',armed)
  if(armed&&!p.feedback){p.feedback=true;if(!reducedMotion())try{navigator.vibrate?.(10)}catch{}}
 }else{
  const reveal=clamp((dist-quickMotion.detach)/24,0,1),scale=.66+.19*reveal
  p.drawn={x:p.x+p.offsetX,y:p.y+p.offsetY,scale,angle,vx:velocity.vx,vy:velocity.vy}
  p.ghost.style.opacity=String(.87+.13*reveal)
 }
 paintQuick(p.ghost,p.drawn.x,p.drawn.y,p.drawn.scale,angle,reducedMotion()?0:clamp(-velocity.vy/750,-material.flex,material.flex))
 p.ghost.classList.toggle('is-spike-ready',action==='spike')
}
function pullAction(p){
 const dx=p.x-p.sx,dy=p.y-p.sy
 if(!p.detached||Math.hypot(dx,dy)<quickMotion.returnRadius)return 'cancel'
 if(Math.abs(dx)>Math.abs(dy)*1.28)return Math.abs(dx)>=quickMotion.side&&dx>0?'spike':'cancel'
 if(p.composer){
  if(Math.abs(dy)<Math.abs(dx)*.85)return 'cancel'
  const vy=p.velocity?.vy||0
  return Math.abs(dy)>=composeThreshold()||(Math.abs(dy)>=composeMotion.minFlick&&Math.abs(vy)>=composeMotion.velocity&&dy*vy>0)?'drop':'cancel'
 }
 return dy< -quickMotion.up?'drop':'cancel'
}
function discardPull(p){p?.ghost?.remove();releasePreview(p);if(p?.composer)quickComposer?.classList.remove('is-pulling','is-send-ready')}
function returnPull(p){
 if(p?.composer)quickComposer?.classList.remove('is-pulling','is-send-ready')
 if(!p?.ghost||!p.drawn||reducedMotion()){discardPull(p);return}
 const ghost=p.ghost,start=p.drawn,origin=p.origin
 let time=0
 const spring={x:start.x,y:start.y,s:start.scale,vx:0,vy:0,vs:0}
 const job=(dt,_t,elapsed)=>{
  time+=Math.max(dt,elapsed||0)
  const t=clamp(time/(p.composer?composeMotion.returnMs:122),0,1),a=1-Math.pow(1-t,3)
  if(p.composer){
   // k=415, damping=32, mass=.8. No overshoot beyond the input.
   for(const axis of ['x','y','s'])springStep(spring,axis,axis==='s'?1:origin[axis],415/.8,32/.8,dt)
   paintQuick(ghost,spring.x,spring.y,spring.s,start.angle*(1-a))
   ghost.style.opacity=String(1-clamp((t-.35)/.65,0,1))
  }else{
   paintQuick(ghost,start.x+(origin.x-start.x)*a,start.y+(origin.y-start.y)*a,start.scale*(1-.75*a),start.angle*(1-a))
   ghost.style.opacity=String(Math.max(0,1-a))
  }
  if(t>=1){ghost.remove();releasePreview(p);return false}
  return true
 }
 motionEngine.add(job)
}
function projectedDrop(p){
 const rect=main.getBoundingClientRect(),v=p.velocity||{vx:0,vy:0}
 const dx=clamp(v.vx*quickMotion.throwTime,-quickMotion.maxThrow,quickMotion.maxThrow)
 const dy=clamp(v.vy*quickMotion.throwTime,-quickMotion.maxThrow,quickMotion.maxThrow)
 const x=clamp((p.drawn?.x??p.x)+dx,rect.left+24,rect.left+main.clientWidth-24)
 const y=clamp((p.drawn?.y??p.y)+dy,rect.top+24,rect.top+main.clientHeight-(innerWidth<=760?130:100))
 return swatchSpot(x,y)
}
capture.oncontextmenu=e=>{if(capturePull?.detached)e.preventDefault()}
capture.onpointerdown=e=>{
 if(e.pointerType==='touch'||e.button!==0||gesture||cornerPull||capturePull||clipboardBusy||editor.open||guide.open||!boardReady)return
 ignoreClipboardClick=false
 capturePull=beginPull(e,capture)
}
capture.onpointermove=e=>{if(e.pointerType!=='touch'&&capturePull?.id===e.pointerId)followPull(capturePull,e)}
capture.onpointerup=e=>{
 const p=capturePull;if(e.pointerType==='touch'||!p||p.id!==e.pointerId)return
 capturePull=null;followPull(p,e)
 const action=pullAction(p)
 // All ordinary taps, including emulated iOS mouse events, use the native
 // click instead of potentially premature pointerup. Drags still read once
 // in the trusted release and suppress the synthetic click.
 if(!p.detached){ignoreClipboardClick=false;return}
 ignoreClipboardClick=true
 if(action==='drop'||action==='spike'){
  const drop=action==='drop'
  const options={spot:drop?projectedDrop(p):swatchSpot(),exact:drop,spiked:action==='spike',launch:p.drawn||p.origin}
  // Do not leave a placeholder covering the board during iOS permission UI.
  // The saved paper starts from the release point once data is available.
  discardPull(p)
  return fromClipboard(options,p.prepared)
 }else returnPull(p)
}
capture.onpointercancel=capture.onlostpointercapture=e=>{
 if(e.pointerType==='touch'||capturePull?.id!==e.pointerId)return
 ignoreClipboardClick=true;returnPull(capturePull);capturePull=null
}
capture.onclick=e=>{
 if(ignoreClipboardClick&&e?.detail!==0){ignoreClipboardClick=false;return}
 ignoreClipboardClick=false
 const retry=clipboardRetry
 return retry?fromClipboard(retry,null,{retryText:true}):fromClipboard({launch:captureOrigin(capture)})
}
// Native touch events supply a stable target and trusted touchend on iOS.
// Pointer events continue to handle mouse and pen without duplicate actions.
function installDirectTouch(el,{nativeTap=false}={}){
 let identifier=null
 const normalized=(e,t)=>({pointerType:'direct-touch',pointerId:t.identifier,button:0,clientX:t.clientX,clientY:t.clientY,timeStamp:e.timeStamp,preventDefault:()=>e.preventDefault()})
 const find=e=>Array.from(e.changedTouches||[]).find(t=>t.identifier===identifier)
 el.ontouchstart=e=>{
  if(identifier!==null||e.touches.length!==1)return
  const t=e.changedTouches[0];identifier=t.identifier;if(!nativeTap)e.preventDefault();el.onpointerdown(normalized(e,t))
 }
 el.ontouchmove=e=>{const t=find(e);if(t){el.onpointermove(normalized(e,t));if(!nativeTap||capturePull?.detached)e.preventDefault()}}
 el.ontouchend=e=>{
  const t=find(e);if(!t)return;identifier=null
  if(nativeTap&&capturePull&&!capturePull.detached&&Math.hypot(t.clientX-capturePull.sx,t.clientY-capturePull.sy)<quickMotion.detach){
   // Leave ordinary iOS taps to the trusted native click. Safari may reject
   // its async clipboard API from a manually handled touch sequence.
   capturePull=null;ignoreClipboardClick=false;return
  }
  e.preventDefault();return el.onpointerup(normalized(e,t))
 }
 el.ontouchcancel=e=>{const t=find(e);if(!t)return;identifier=null;e.preventDefault();el.onpointercancel(normalized(e,t))}
}
installDirectTouch(capture,{nativeTap:true})
// The keyboard can disappear without blurring a textarea on iOS. Track
// its actual viewport transition, rather than treating every resize as a
// dismissal (opening, browser bars, rotation and pinch zoom all resize too).
let quickViewportSession=null,quickKeyboardTimer=null,quickBlurTimer=null
function quickViewportSnapshot(){
 const viewport=window.visualViewport
 const layoutHeight=window.innerHeight||viewport?.height||0
 return {height:viewport?.height||layoutHeight,width:window.innerWidth||main.clientWidth,layoutHeight,scale:viewport?.scale||1}
}
function clearQuickKeyboardTimer(){clearTimeout(quickKeyboardTimer);quickKeyboardTimer=null}
function clearQuickBlurTimer(){clearTimeout(quickBlurTimer);quickBlurTimer=null}
function resetQuickKeyboard(){clearQuickKeyboardTimer();clearQuickBlurTimer();quickViewportSession=null}
function quickKeyboardGap(v,base){
 return Math.max(0,v.layoutHeight-v.height,base.height-v.height,base.layoutHeight-v.layoutHeight)
}
function quickViewportWidthChanged(v,base){return Math.abs(v.width-base.width)>Math.max(36,base.width*.07)}
function adjustQuickViewport(){
 if(!quickComposer||quickComposer.hidden)return
 const viewport=window.visualViewport
 // Fixed accessory follows the visual viewport without zooming the board.
 const inset=viewport?Math.max(0,(window.innerHeight||0)-viewport.height-(viewport.offsetTop||0)):0
 quickComposer.style.setProperty('--keyboard-inset',inset+'px')
 const base=quickViewportSession,v=quickViewportSnapshot()
 if(!base||!v.height)return
 if(!(navigator.maxTouchPoints>0||appleTouchClipboard()||window.matchMedia?.('(pointer: coarse)').matches))return
 if(document.hidden||Math.abs(v.scale-1)>.04){clearQuickKeyboardTimer();return}
 if(quickViewportWidthChanged(v,base)){
  // Split-screen/rotation is a new window, not an instruction to dismiss.
  clearQuickKeyboardTimer()
  quickViewportSession={...v,seen:v.layoutHeight-v.height>=110}
  return
 }
 const gap=quickKeyboardGap(v,base)
 if(gap>=110){base.seen=true;clearQuickKeyboardTimer();return}
 if(!base.seen||gap>48){clearQuickKeyboardTimer();return}
 if(quickKeyboardTimer!==null)return
 // Only dismiss after an observed keyboard has returned to its resting
 // height. Brief frame-to-frame fluctuations must not interrupt a volley.
 quickKeyboardTimer=setTimeout(()=>{
  quickKeyboardTimer=null
  if(quickComposer.hidden||quickViewportSession!==base||document.hidden)return
  const now=quickViewportSnapshot()
  if(Math.abs(now.scale-1)>.04||quickViewportWidthChanged(now,base)||quickKeyboardGap(now,base)>48)return
  if(composePull){adjustQuickViewport();return}
  closeQuickComposer()
 },120)
}
function closeQuickComposer(){
 resetQuickKeyboard()
 if(!quickComposer||quickComposer.hidden)return
 discardPull(composePull);composePull=null;stopRefill()
 quickComposer.hidden=true
 document.body?.classList.remove('is-quick-composing')
 quickText.blur?.()
}
function openQuickComposer(){
 if(!quickComposer||!boardReady||gesture||editor.open||guide.open)return
 stopBoardGlide()
 if(quickComposer.hidden){
  resetQuickKeyboard()
  const v=quickViewportSnapshot()
  // Measure before focus; an external keyboard/no resize must never be
  // mistaken for a dismissed virtual keyboard.
  quickViewportSession={...v,seen:v.layoutHeight-v.height>=110}
 }
 quickComposer.hidden=false
 document.body?.classList.add('is-quick-composing')
 adjustQuickViewport()
 quickText.focus()
}
function sendQuick({spiked=false,launch=null,keep=false}={}){
 if(!quickComposer||quickComposer.hidden||!boardReady)return false
 const text=quickText.value.trim()
 if(!text){closeQuickComposer();return false}
 const origin=launch||captureOrigin(quickText)
 // Save before animating and reuse the same actual input element, preserving
 // keyboard focus, IME state and consecutive additions.
 const r=main.getBoundingClientRect(),cr=quickComposer.getBoundingClientRect()
 const y=Math.max(r.top+28,Math.min(r.top+main.clientHeight*.40,cr.top-40)+clamp((origin.vy||0)*.12,-155,25))
 const x=clamp(r.left+main.clientWidth*.5+clamp((origin.vx||0)*.08,-100,100),r.left+24,r.left+main.clientWidth-24)
 const spot=swatchSpot(x,y)
 quickText.value='';quickText.style.height=''
 if(!keep)closeQuickComposer()
 storeCapture([{type:'memo',text,extra:''}],spot,{undo:true,spiked,launch:origin})
 if(keep){refillQuick();if(document.activeElement!==quickText)quickText.focus()}
 return true
}
if(quickComposer&&quickText&&quickSend){
 quickSend.innerHTML=icon('M12 20V4 M5 11l7-7 7 7')
 quickText.oninput=()=>{quickText.style.height='auto';quickText.style.height=Math.min(106,Math.max(44,quickText.scrollHeight||44))+'px'}
 // Some floating keyboards do not resize the viewport. Focus loss is a
 // second, independent signal. Never close a field that immediately regains
 // focus during a continuous send or while the send gesture is in progress.
 quickText.onfocus=()=>{clearQuickBlurTimer();clearQuickKeyboardTimer()}
 quickText.onblur=()=>{
  clearQuickBlurTimer()
  if(quickComposer.hidden)return
  quickBlurTimer=setTimeout(()=>{
   quickBlurTimer=null
   if(!quickComposer.hidden&&!document.hidden&&!composePull&&document.activeElement!==quickText)closeQuickComposer()
  },120)
 }
 quickText.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();closeQuickComposer()}else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();sendQuick()}}
 quickSend.onpointerdown=e=>{
  if(e.pointerType==='touch'||e.button!==0||composePull)return
  e.preventDefault();ignoreComposeClick=false;stopRefill()
  composePull=beginPull(e,quickSend,quickText)
 }
 quickSend.onpointermove=e=>{if(e.pointerType!=='touch'&&composePull?.id===e.pointerId)followPull(composePull,e,{type:'memo',text:quickText.value.trim()||' '})}
 quickSend.onpointerup=e=>{
  const p=composePull;if(e.pointerType==='touch'||!p||p.id!==e.pointerId)return
  e.preventDefault();composePull=null;followPull(p,e,{type:'memo',text:quickText.value.trim()||' '})
  const action=pullAction(p)
  ignoreComposeClick=true
  if(!p.detached||action==='drop'||action==='spike'){discardPull(p);sendQuick({spiked:action==='spike',launch:p.drawn||p.origin,keep:p.detached})}else returnPull(p)
 }
 quickSend.onpointercancel=quickSend.onlostpointercapture=e=>{
  if(e.pointerType==='touch'||composePull?.id!==e.pointerId)return
  ignoreComposeClick=true;returnPull(composePull);composePull=null
 }
 quickSend.onclick=e=>{if(ignoreComposeClick&&e?.detail!==0){ignoreComposeClick=false;return}ignoreComposeClick=false;sendQuick()}
 installDirectTouch(quickSend)
 window.visualViewport?.addEventListener('resize',adjustQuickViewport)
 window.visualViewport?.addEventListener('scroll',adjustQuickViewport)
 window.addEventListener?.('resize',adjustQuickViewport)
}

// Cloud synchronization is opt-in and does not alter gesture recognition.
if(window.ShrikeCloud&&syncDialog){
 const $=id=>document.getElementById(id)
 const status=$('cloudStatus'),urlField=$('cloudUrl'),tokenField=$('cloudKey'),connect=$('cloudConnect'),pause=$('cloudPause')
 const showStatus=message=>{statusText.textContent=message;status.textContent=message;pause.hidden=!cloudSync?.state.enabled}
 cloudSync=new window.ShrikeCloud.Sync({
  notes:()=>notes,
  clearDemo:()=>{notes=[];deleted=[];render()},
  busy:()=>!boardReady||!!gesture||!!cornerPull||!!capturePull||!!composePull||clipboardBusy||!!coastFrame||editor.open||backDialog?.open||shareDialog?.open||!!motionEngine.jobs.size,
  online:()=>navigator.onLine!==false,
  persist:()=>persist(),
  status:showStatus,
  apply:(n,id,place)=>{
   const old=notes.find(v=>v.id===id)
   if(!n){if(old)notes.splice(notes.indexOf(old),1);render();return}
   let result=n
   if(old){for(const key of Object.keys(old))delete old[key];Object.assign(old,n);result=old}
   else notes.push(n)
   if(place){
    const spot=swatchSpot()
    result.x=spot.x-130;result.y=spot.y-30;result.r=tilt(notes.length-1,result.type);result.size=defaultCardSize(result.type)
   }
   render()
   if(place){
    const cards=visibleCards()
    const card=cards.find(c=>c.note===result)
    if(card)placeCard(card,cards.filter(c=>c!==card).map(cardBounds),swatchSpot())
   }
  }
 })
 $('cloudSettings').onclick=()=>{
  guide.close();const config=cloudSync.state.config
  if(config){urlField.value=config.url;tokenField.value=config.token}
  status.textContent=cloudSync.info();pause.hidden=!cloudSync.state.enabled;syncDialog.showModal()
 }
 $('cloudClose').onclick=()=>syncDialog.close()
 $('cloudGenerate').onclick=()=>{
  if(!tokenField.value||confirm('新しい接続キーを作成しますか？ Cloudflare側の設定も変更が必要です。')){
   tokenField.value=window.ShrikeCloud.token();status.textContent='このキーをCloudflareの INBOX_TOKEN に設定してください'
  }
 }
 $('cloudCopy').onclick=async()=>{try{await navigator.clipboard.writeText(tokenField.value);status.textContent='接続キーをコピーしました'}catch{tokenField.focus();tokenField.select();status.textContent='選択した接続キーをコピーしてください'}}
 $('cloudCopyEndpoint').onclick=async()=>{try{const endpoint=window.ShrikeCloud.endpoint(urlField.value)+'/v1/capture';await navigator.clipboard.writeText(endpoint);status.textContent='共有用URLをコピーしました'}catch{status.textContent='公開URLを確認してください'}}
 connect.onclick=async()=>{
  if(!boardReady)return
  connect.disabled=true;status.textContent='接続確認中…'
  try{await cloudSync.connect(urlField.value,tokenField.value);status.textContent='接続しました';pause.hidden=false}
  catch(e){status.textContent=e.code===401?'Cloudflareの接続キーと一致しません':e.message||'接続に失敗しました'}
  finally{connect.disabled=false}
 }
 pause.onclick=()=>{cloudSync.pause();status.textContent='同期を停止しました。端末のメモは残ります。'}
 $('cloudRefresh').onclick=()=>{if(cloudSync.state.enabled)cloudSync.schedule(0);else status.textContent='先に接続してください'}
 window.addEventListener('online',()=>cloudSync.schedule(0))
 window.addEventListener('focus',()=>cloudSync.schedule(0))
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)cloudSync.schedule(0)})
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
