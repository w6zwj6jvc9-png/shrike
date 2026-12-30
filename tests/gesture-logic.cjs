const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const js=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8')
const animations=[],timers=new Map();let clock=0,nextTimer=1,saved,reduced=false
function later(fn,ms){const id=nextTimer++;timers.set(id,{fn,time:clock+ms});return id}
function advance(ms){clock+=ms;for(const [id,t] of [...timers])if(t.time<=clock){timers.delete(id);t.fn()}}
function finishAnimations(){for(let i=0;i<48;i++)advance(16);for(const a of animations.splice(0))if(!a.cancelled)a.onfinish?.()}
class El {
 constructor(tag='div'){
  this.tagName=tag.toUpperCase();this.children=[];this.className='';this.style={setProperty:(k,v)=>this.style[k]=v};this.value='';this.open=false;this.offsetWidth=260;this.offsetHeight=160;this.clientWidth=390;this.clientHeight=784;this.form=tag==='dialog'?new El('form'):null
  this.classList={contains:x=>this.className.split(/\s+/).includes(x),add:(...xs)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...xs])].join(' ')},remove:(...xs)=>{this.className=this.className.split(/\s+/).filter(x=>!xs.includes(x)).join(' ')},toggle:(x,force)=>{if(force)this.classList.add(x);else this.classList.remove(x)}}
 }
 append(...items){for(const x of items){if(x instanceof El){x.remove();x.parent=this;}this.children.push(x)}}
 insertBefore(el,ref){el.remove();el.parent=this;this.children.splice(this.children.indexOf(ref),0,el)}
 remove(){if(this.parent){const i=this.parent.children.indexOf(this);if(i>=0)this.parent.children.splice(i,1);this.parent=null}}
 replaceChildren(){this.children.forEach(el=>{if(el instanceof El)el.parent=null});this.children=[]}
 querySelector(q){if(q==='form')return this.form;throw Error('unsupported query '+q)}
 querySelectorAll(q){return this.children.filter(el=>el instanceof El&&el.matches(q))}
 matches(q){if(q.startsWith('.'))return this.classList.contains(q.slice(1));if(q==='a')return this.tagName==='A';if(q.startsWith('article'))return this.tagName==='ARTICLE'&&(!q.includes(':not')||!this.classList.contains('is-deleting'));return false}
 closest(q){return this.matches(q)?this:this.parent?.closest(q)||null}
 cloneNode(deep=false){const e=new El(this.tagName.toLowerCase());e.className=this.className;e.textContent=this.textContent;if(deep)for(const c of this.children)e.append(c instanceof El?c.cloneNode(true):c);return e}
 setAttribute(){}
 animate(frames,options){const a={frames,options,cancel(){this.cancelled=true}};animations.push(a);return a}
 showModal(){this.open=true} close(){this.open=false;this.onclose?.()}
 focus(){this.focusCount=(this.focusCount||0)+1} blur(){} setCustomValidity(){} reportValidity(){}
 setPointerCapture(){} addEventListener(){}
 click(){this.clickCount=(this.clickCount||0)+1;this.onclick?.()}
 getBoundingClientRect(){return {left:0,top:60}}
}
const ids=['board','undo','help','statusText','guide','editor','heading','detail','file','preview','removeNote','save','cancel','scale','plus','minus','capture','captureNotice','switchTextType','arrange','cardSize','sizeValue','boardTools','boardControls','memoHeading','memoHeadingRow','quickComposer','quickText','quickSend']
const elements=Object.fromEntries(ids.map(id=>[id,new El(id==='guide'||id==='editor'?'dialog':'div')]))
const main=new El('main'),area=new El('textarea'),nav=new El('nav')
elements.captureNotice.hidden=true;elements.quickComposer.hidden=true;elements.quickComposer.getBoundingClientRect=()=>({left:10,top:525,width:370,height:54})
const body=new El('body');nav.append(elements.capture);body.append(main,nav,elements.quickComposer)
const document={body,querySelector:q=>({main,textarea:area,nav,...Object.fromEntries(ids.map(id=>['#'+id,elements[id]]))})[q],createElement:t=>new El(t)}
main.append(elements.board)
const context=vm.createContext({...elements,document,location:{href:'https://local.test/shrike/'},navigator:{},URL,innerWidth:390,indexedDB:{open:()=>({})},window:{matchMedia:()=>({matches:reduced})},requestAnimationFrame:fn=>later(()=>fn(clock),16),cancelAnimationFrame:id=>timers.delete(id),setTimeout:later,clearTimeout:id=>timers.delete(id),console,crypto:require('node:crypto').webcrypto,confirm:()=>true,saveData:x=>{saved=JSON.parse(JSON.stringify(x))}})
vm.runInContext(js,context)
const run=s=>vm.runInContext(s,context)
const init=(zoom=1)=>{
  timers.clear();animations.length=0;elements.editor.close();reduced=false;for(const el of [...body.children])if(el.classList?.contains('capture-flight'))el.remove()
  run("clearCaptureNotice();closeQuickComposer();discardPull(capturePull);capturePull=null;composePull=null;clipboardBusy=false;ignoreClipboardClick=false;ignoreComposeClick=false;stopBoardGlide(false);motionEngine.clear();gesture=null;points.clear();boardReady=true;notes=samples.slice(0,4).map(n=>({...n}));bundles=[];deleted=[];X=Y=0;z="+zoom+";db={transaction:()=>({objectStore:()=>({put:x=>saveData(x)})})};render();transform()")
}
const noteCount=()=>run('notes.length')
const card=i=>elements.board.querySelectorAll('article:not(.is-deleting)')[i]
const event=(target,x,y,id=1)=>({target,clientX:x,clientY:y,pointerId:id,button:0,timeStamp:clock})
const down=(el,x=200,y=200,id=1)=>main.onpointerdown(event(el,x,y,id))
const move=(el,x,y,id=1)=>main.onpointermove(event(el,x,y,id))
const up=(el,x,y,id=1)=>main.onpointerup(event(el,x,y,id))
const cancel=(el,x,y,id=1)=>main.onpointercancel(event(el,x,y,id))
const track=()=>elements.board.children.find(x=>x.classList?.contains('swipe-track'))
function swipe(el,dist){down(el);move(el,200-dist,200);up(el,200-dist,200);finishAnimations()}
init();let c=card(0);down(c);up(c,200,200);assert.equal(elements.editor.open,true);assert.equal(noteCount(),4);elements.editor.close();console.log('PASS tap opens editor')
init();c=card(0);down(c);move(c,180,200);assert.ok(track());assert.equal(track().classList.contains('is-armed'),false);up(c,180,200);finishAnimations();assert.equal(noteCount(),4);assert.equal(track(),undefined);assert.equal(c.style.transform,run('noteTransform(notes[0])'));console.log('PASS short swipe returns, no deletion')
init();c=card(0);down(c);move(c,95,200);assert.equal(track().classList.contains('is-armed'),true);move(c,185,200);assert.equal(track().classList.contains('is-armed'),false);up(c,185,200);finishAnimations();assert.equal(noteCount(),4);console.log('PASS reverse before release cancels armed swipe')
init();c=card(0);down(c);move(c,255,200);up(c,255,200);assert.equal(noteCount(),4);assert.equal(elements.editor.open,false);assert.equal(run('X'),0);assert.equal(c.note.spiked!==true,true);console.log('PASS a short right swipe returns without edit or delete')
init();const original=JSON.stringify(run('notes'));swipe(card(0),105);assert.equal(noteCount(),3);assert.equal(saved.notes.length,3);swipe(card(0),105);assert.equal(noteCount(),2);elements.undo.click();elements.undo.click();assert.equal(noteCount(),4);assert.equal(JSON.stringify(run('notes')),original);assert.equal(elements.undo.disabled,true);console.log('PASS two consecutive deletions and undo preserves order and content')
init(.5);c=card(0);const ox=c.note.x,oy=c.note.y;down(c);advance(149);assert.equal(c.classList.contains('is-lifted'),false);advance(1);assert.equal(c.classList.contains('is-lifted'),true);move(c,150,245);up(c,150,245);assert.equal(c.note.x,ox-100);assert.equal(c.note.y,oy+90);assert.equal(noteCount(),4);assert.equal(c.classList.contains('is-lifted'),false);assert.equal(saved.notes.at(-1).x,ox-100);console.log('PASS long press picks up and moves at correct zoom')
init();c=card(0);down(c);move(c,95,200);assert.ok(track().classList.contains('is-armed'));down(main,300,220,2);move(main,340,220,2);up(main,340,220,2);up(c,95,200);finishAnimations();assert.equal(noteCount(),4);assert.ok(run('z')>1);assert.equal(track(),undefined);console.log('PASS pinch cancels armed swipe and zooms')
init();c=card(0);down(c);move(c,90,200);cancel(c,90,200);finishAnimations();assert.equal(noteCount(),4);console.log('PASS pointercancel never commits deletion')
init();c=card(0);down(c);move(c,90,200);main.onlostpointercapture(event(c,90,200));finishAnimations();assert.equal(noteCount(),4);console.log('PASS lost capture never commits deletion')
init();c=card(0);down(c);up(c,90,200);finishAnimations();assert.equal(noteCount(),3);console.log('PASS coalesced quick release still swipes')
init(.1);c=card(0);swipe(c,43);assert.equal(noteCount(),3);init(3);swipe(card(0),95);assert.equal(noteCount(),4);swipe(card(0),97);assert.equal(noteCount(),3);console.log('PASS thresholds adapt to zoom within safe limits')
init();c=card(0);down(c);up(c,200,200);elements.removeNote.click();assert.equal(noteCount(),3);elements.undo.click();assert.equal(noteCount(),4);console.log('PASS editor delete and undo still work')
init();down(main);move(main,170,220);up(main,170,220);assert.equal(run('X'),-30);assert.equal(run('Y'),20);assert.equal(noteCount(),4);console.log('PASS background pan still works')
init();c=card(0);down(c);advance(260);up(c,200,200);assert.equal(elements.editor.open,false);assert.equal(noteCount(),4);console.log('PASS long press without drag does not edit/delete')

init();c=card(0);down(c);move(c,195,200);advance(10);move(c,-10000,200);
assert.ok(run('gesture.displayDistance<=gesture.threshold+18'));
assert.ok(run('gesture.displayDistance>gesture.threshold'));
assert.ok(run('gesture.distance>gesture.displayDistance'));
assert.equal(c._paper.x,run('gesture.card.note.x-gesture.displayDistance/z'));
assert.ok(Math.abs(c._paper.r-c.note.r)<=3.4*1.12+.001);
assert.ok(Math.abs(c._paper.b)<=2*1.12+.001);
up(c,-10000,200);
assert.ok(c._paper.target);const endX=c._paper.target.x;
assert.ok(Math.abs(endX-c.note.x)<220);
finishAnimations();assert.equal(noteCount(),3);
console.log('PASS extreme swipe is visually bounded and still deletes on release')
init();c=card(0);down(c);move(c,-10000,200);assert.ok(track().classList.contains('is-armed'));move(c,191,200);assert.ok(!track().classList.contains('is-armed'));up(c,191,200);finishAnimations();assert.equal(noteCount(),4);
console.log('PASS return from the swipe limit cancels deletion')
for(const zoom of [.1,.5,1,3]){init(zoom);c=card(0);down(c);move(c,-1200,200);assert.ok(run('gesture.displayDistance<=gesture.threshold+18'));cancel(c,-1200,200);finishAnimations();assert.equal(noteCount(),4)}
console.log('PASS physical swipe limit is stable across zoom levels')

init();c=card(0);down(c);advance(190);assert.equal(c.classList.contains('is-lifted'),true);up(c,200,200);assert.equal(elements.editor.open,true);assert.equal(noteCount(),4);elements.editor.close();
console.log('PASS a 190 ms tap still edits despite earlier lift')
init();c=card(0);const initial=c.note.x;down(c);advance(150);move(c,201,200);move(c,202,200);assert.equal(c.note.x,initial);up(c,202,200);assert.equal(elements.editor.open,true);assert.equal(c.note.x,initial);elements.editor.close();
console.log('PASS tiny finger jitter during quick lift does not move the card')
init();c=card(0);const initialY=c.note.y;down(c);advance(151);up(c,200,223);assert.equal(c.note.y,initialY+23);assert.equal(elements.editor.open,false);
console.log('PASS quick hold can move even if last movement is coalesced into release')
init();c=card(0);down(c);advance(145);move(c,95,200);up(c,95,200);finishAnimations();assert.equal(noteCount(),3);
console.log('PASS quick left swipe before lift still deletes')

function frames(n){for(let i=0;i<n;i++)advance(16)}
init();down(main);advance(16);move(main,165,200);advance(16);move(main,130,200);advance(5);up(main,130,200);
const releasedX=run('X');assert.equal(releasedX,-70);frames(24);assert.ok(run('X')<releasedX-10);assert.ok(releasedX-run('X')<=94);assert.equal(run('coastFrame'),null);assert.equal(saved.X,run('X'));
console.log('PASS pan coasts briefly, stays bounded and saves its final position')
init();down(main);advance(16);move(main,165,200);advance(16);move(main,130,200);up(main,130,200);frames(3);
down(main,210,200);const stoppedX=run('X');frames(12);assert.equal(run('X'),stoppedX);assert.equal(run('coastFrame'),null);up(main,210,200);
console.log('PASS touching the board stops inertia immediately')
init();down(main);advance(16);move(main,140,200);advance(85);up(main,140,200);const pausedX=run('X');frames(20);assert.equal(run('X'),pausedX);
console.log('PASS a paused pan does not coast')
init();c=card(0);const startNoteX=c.note.x;down(c);advance(150);const baseTransform=c.style.transform;move(c,260,200);
assert.equal(c.note.x,startNoteX+60);assert.notEqual(c.style.transform,baseTransform);assert.equal(c._paper.x,c.note.x);advance(16);
assert.notEqual(c.style.transform,baseTransform);assert.notEqual(c.style.transform,run('noteTransform(notes.at(-1))'));assert.equal(run('Math.hypot(gesture.card.note.x-gesture.visualX,gesture.card.note.y-gesture.visualY)*z'),0);
const vxBefore=c._paper.vx,visualBefore=c.style.transform;up(c,260,200);assert.equal(c._paper.vx,vxBefore);assert.equal(c.style.transform,visualBefore);assert.equal(saved.notes.at(-1).x,startNoteX+60);finishAnimations();assert.equal(c.style.transform,run('noteTransform(notes.at(-1))'));
console.log('PASS drag follows the finger immediately and lands at the exact intended coordinate')
init();c=card(0);down(c);advance(45);move(c,145,200);assert.ok(track().classList.contains('is-armed'));advance(5);up(c,145,200);finishAnimations();assert.equal(noteCount(),3);
console.log('PASS a decisive flick shorter than the full distance deletes')
init();c=card(0);down(c);advance(120);move(c,145,200);advance(85);up(c,145,200);finishAnimations();assert.equal(noteCount(),4);
console.log('PASS slow short swipe still cancels')
init();c=card(0);down(c);advance(30);move(c,128,200);assert.ok(track().classList.contains('is-armed'));advance(8);move(c,155,200);assert.ok(!track().classList.contains('is-armed'));up(c,155,200);finishAnimations();assert.equal(noteCount(),4);
console.log('PASS reversing a fast swipe cancels flick deletion')
init();c=card(0);down(c);advance(12);move(c,174,200);up(c,174,200);finishAnimations();assert.equal(noteCount(),4);
console.log('PASS a tiny fast nudge never deletes')
init();down(main,100,200,1);down(main,200,200,2);move(main,201,200,2);assert.equal(run('z'),1);assert.equal(run('X'),0);move(main,225,200,2);assert.ok(Math.abs(run('z')-1.25)<1e-9);up(main,225,200,2);up(main,100,200,1);
console.log('PASS pinch filters tiny movement while larger zoom remains responsive')
init();reduced=true;down(main);advance(16);move(main,150,200);up(main,150,200);frames(20);assert.equal(run('X'),-50);assert.equal(run('coastFrame'),null);
console.log('PASS reduced motion disables inertia')

init();c=card(0);down(c);assert.ok(c.classList.contains('is-pressed'));up(c,200,200);assert.ok(!c.classList.contains('is-pressed'));assert.equal(elements.editor.open,true);elements.editor.close();
console.log('PASS immediate press feedback does not delay tap editing')
init();c=card(0);down(c);move(c,200,255);up(c,200,255);assert.equal(run('Y'),55);assert.equal(noteCount(),4);assert.equal(elements.editor.open,false);
console.log('PASS a vertical gesture on a note is handed to board panning')
init();c=card(0);down(c);move(c,182,201);assert.ok(track());move(c,180,245);assert.equal(run('gesture.mode'),'pan');assert.equal(run('Y'),45);up(c,180,245);finishAnimations();assert.equal(noteCount(),4);
console.log('PASS an unarmed shallow swipe can redirect into a pan')
init();c=card(0);down(c);advance(20);move(c,170,200);advance(20);up(c,170,200);advance(16);
const beforeGrab=c.style.transform,visibleX=c._paper.x+run("pivotCorrection(board.querySelectorAll('article')[0]._paper).x");
down(c);assert.equal(c.style.transform,beforeGrab);assert.ok(Math.abs(c._paper.x+run("pivotCorrection(board.querySelectorAll('article')[0]._paper).x")-visibleX)<.000001);const regrippedX=c._paper.x;advance(150);move(c,220,200);up(c,220,200);finishAnimations();
assert.ok(Math.abs(c.note.x-(regrippedX+20))<.00001);assert.equal(noteCount(),4);
console.log('PASS regrabbing returning paper continues from the visible position')
init();c=card(0);down(c);advance(18);move(c,165,200);advance(10);move(c,145,200);up(c,145,200);
assert.equal(noteCount(),3);assert.ok(c._paper.vx<0);assert.ok(c._paper.kind==='peel');assert.ok(c._paper.job);
finishAnimations();assert.equal(elements.board.querySelectorAll('article').length,3);
console.log('PASS the swipe release spring inherits the drawn leftward velocity')
init();c=card(0);down(c);advance(150);move(c,260,200);advance(16);const velocity=c._paper.vx;up(c,260,200);assert.equal(c._paper.vx,velocity);finishAnimations();assert.equal(run('motionEngine.jobs.size'),0);
console.log('PASS the same spring continues from held motion through landing')
init();c=card(0);down(c);move(c,95,200);up(c,95,200);assert.equal(noteCount(),3);elements.undo.click();finishAnimations();assert.equal(noteCount(),4);assert.equal(elements.board.querySelectorAll('article').length,4);assert.equal(run('motionEngine.jobs.size'),0);
console.log('PASS undo interrupts a deletion animation safely')
init();reduced=true;c=card(0);down(c);move(c,170,200);up(c,170,200);assert.equal(c.style.transform,run('noteTransform(notes[0])'));assert.equal(run('motionEngine.jobs.size'),0);assert.equal(noteCount(),4);
console.log('PASS reduced motion settles paper immediately')

init();c=card(0);down(c);move(c,182,201);move(c,180,245);assert.equal(run('gesture.mode'),'pan');
down(main,300,200,2);move(main,330,200,2);up(main,330,200,2);up(c,180,245);finishAnimations();
assert.equal(track(),undefined);assert.ok(!c.classList.contains('is-settling'));assert.equal(noteCount(),4);
console.log('PASS redirecting into a two-finger gesture cleans up the old swipe')
init();down(main);advance(16);move(main,130,200);up(main,130,200);assert.notEqual(run('coastFrame'),null);elements.help.click();const helpX=run('X');frames(20);assert.equal(run('X'),helpX);assert.equal(run('coastFrame'),null);elements.guide.close();
console.log('PASS opening a dialog interrupts board inertia')

init();c=card(0);const originalX=c.note.x,originalY=c.note.y;down(c);advance(16);assert.ok(c._paper.s<1);assert.equal(c._paper.x,originalX);assert.equal(c._paper.y,originalY);advance(134);advance(16);assert.ok(c._paper.s>0.982);assert.equal(c._paper.x,originalX);up(c,200,200);finishAnimations();assert.equal(c.note.x,originalX);
console.log('PASS pressing and lifting scales around the paper itself, never its board position')

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)
init();near(parseFloat(main.style.backgroundSize),960)
down(main,100,200,1);down(main,200,200,2);move(main,250,200,2)
near(run('z'),1.5);near(run('X'),-50);near(run('Y'),-70)
near(parseFloat(main.style.backgroundSize),1440);assert.equal(main.style.backgroundPosition,'-50px -70px')
move(main,251,200,2);near(run('z'),1.51);near(run('X'),-51);near(run('Y'),-71.4)
up(main,251,200,2);up(main,100,200,1);near(run('z'),1.51)
console.log('PASS pinch anchors notes and wood to fingertips, then responds continuously')
init(2.8);down(main,100,200,1);down(main,200,200,2);move(main,300,200,2);near(run('z'),3)
move(main,298,200,2);near(run('z'),2.97);up(main,298,200,2);up(main,100,200,1)
console.log('PASS immediate reversal at pinch zoom limit')
init();elements.plus.onclick();near(run('z'),1);advance(16);assert.ok(run('z')>1&&run('z')<1.25)
finishAnimations();near(run('z'),1.25);near(run('X'),-48.75);near(parseFloat(main.style.backgroundSize),1200)
console.log('PASS button zoom eases board and texture together')
init();elements.plus.onclick();advance(16);const interrupted=run('z');down(main);finishAnimations();near(run('z'),interrupted);up(main,200,200)
console.log('PASS touching board interrupts button zoom without a jump')
init();reduced=true;elements.plus.onclick();near(run('z'),1.25);assert.equal(run('coastFrame'),null)
console.log('PASS reduced motion zooms immediately')

init();run('notes=samples.map(n=>({...n}));render()')
const memoCard=card(0),photoCard=card(1),quoteCard=card(2),linkCard=card(4)
assert.equal(memoCard.children[0].className,'memo-body')
assert.equal(photoCard.children[0].tagName,'IMG');assert.equal(photoCard.children[1].className,'photo-caption')
assert.equal(quoteCard.children[0].className,'quote-text');assert.equal(quoteCard.children[1].tagName,'EM')
assert.equal(linkCard.children[1].tagName,'A');assert.equal(linkCard.children[1].href,linkCard.note.text)
console.log('PASS material-specific markup preserves memo, image caption, quote source, and URL')

init();assert.equal(run("captureCandidate({text:'https://example.test/picture.jpg'}).type"),'photo')
assert.equal(run("captureCandidate({text:'https://example.test/article'}).type"),'link')
assert.equal(run("captureCandidate({text:'選択した本文'}).type"),'memo')
assert.equal(run("httpURL('javascript:alert(1)')"),'')
assert.equal(run("imageURL('javascript:alert(1)')"),'')
assert.equal(run("captureCandidate({uri:'# comment\\nhttps://example.test/page'}).text"),'https://example.test/page')
console.log('PASS incoming image links, page links and excerpts are classified safely')
init(2);const beforePlacement=JSON.stringify(run('notes.map(n=>[n.x,n.y,n.r])'));run("X=10;Y=20;storeCapture([{type:'photo',text:'',extra:'data:image/png;base64,AAAA',aspect:1.5}],swatchSpot(210,260))")
assert.equal(noteCount(),5);assert.equal(JSON.stringify(run('notes.slice(0,4).map(n=>[n.x,n.y,n.r])')),beforePlacement);assert.ok(run("[...board.querySelectorAll('article')].slice(0,4).every(c=>!overlaps(cardBounds(c),cardBounds(board.querySelectorAll('article').at(-1))))"))
assert.equal(saved.notes.at(-1).type,'photo');assert.equal(saved.notes.at(-1).extra,'data:image/png;base64,AAAA')
console.log('PASS external image finds vacant board space without moving other cards')
init();assert.equal(run("acceptsDrag({types:['Files']})"),true);assert.equal(run("acceptsDrag({types:['text/uri-list']})"),true);assert.equal(run("acceptsDrag({types:['application/unknown']})"),false)
console.log('PASS supported drag types accepted without hijacking unrelated inputs')


init();assert.equal(run("captureCandidate({text:'一般的な文字'}).type"),'memo')
assert.equal(run("captureCandidate({text:'サイトの本文',uri:'https://example.test/article'}).type"),'quote')
assert.equal(run("captureCandidate({text:'サイトの本文',uri:'https://example.test/article'}).extra"),'https://example.test/article')
assert.equal(run("captureCandidate({text:'サイトの本文',sourceURL:'https://example.test/article'}).type"),'quote')
assert.equal(run("captureCandidate({text:'https://example.test/article',sourceURL:'https://example.test/other'}).type"),'link')
assert.equal(run("captureCandidate({text:'https://example.test/article はメモです'}).type"),'memo')
console.log('PASS known web source creates a quote, unverified text creates a memo, and URLs stay links')
init();run("edit(notes[0]);switchTextType.onclick()");assert.equal(run('editType'),'quote');assert.equal(run('current.type'),'memo')
elements.detail.value='https://example.test/source';elements.editor.form.onsubmit({preventDefault(){}})
assert.equal(run('notes[0].type'),'quote');assert.equal(run('notes[0].extra'),'https://example.test/source')
assert.equal(card(0).children[1].children[1].href,'https://example.test/source')
run('edit(notes[0]);switchTextType.onclick()');assert.equal(run('editType'),'memo');elements.editor.form.onsubmit({preventDefault(){}})
assert.equal(run('notes[0].type'),'memo');assert.equal(run('notes[0].quoteSource'),'https://example.test/source')
run('edit(notes[0]);switchTextType.onclick()');assert.equal(elements.detail.value,'https://example.test/source');elements.editor.close()
console.log('PASS memo and quote conversion preserves content, position, and original source on round trip')

// Long hold + second finger changes only paper size, not board scale.
init();c=card(0);const geometryBefore=JSON.stringify(run('notes.map(n=>[n.x,n.y,n.r,n.size])'))
down(c,100,200,1);advance(160);assert.equal(run('gesture.mode'),'hold')
down(c,200,200,2);assert.equal(run('gesture.mode'),'card-pinch')
move(c,250,200,2);near(run('noteSize(gesture.card.note)'),1.5);near(run('z'),1);near(run('X'),0);near(run('Y'),0)
up(c,250,200,2);assert.equal(run('gesture.mode'),'hold');up(c,100,200,1);finishAnimations()
near(run('noteSize(notes[0])'),1.5);assert.equal(elements.editor.open,false)
assert.equal(saved.notes[0].size,1.5);assert.equal(c.style.transform,run('noteTransform(notes[0])'))
elements.undo.click();assert.equal(JSON.stringify(run('notes.map(n=>[n.x,n.y,n.r,n.size])')),geometryBefore)
console.log('PASS long hold then pinch resizes only one card, saves it, and supports undo')
init();c=card(0);down(c,100,200,1);down(c,200,200,2);move(c,240,200,2);near(run('z'),1.4);near(run('noteSize(notes[0])'),1);up(c,240,200,2);up(c,100,200,1);
console.log('PASS immediate two-finger gesture still zooms the entire board even on a card')
init();c=card(0);down(c,100,200,1);advance(160);down(c,200,200,2);move(c,800,200,2);near(run('noteSize(captureCandidate({text:"x"}))'),1);near(run('noteSize(gesture.card.note)'),2.25);move(c,790,200,2);assert.ok(run('noteSize(gesture.card.note)<2.25'));up(c,790,200,2);cancel(c,100,200,1);finishAnimations();assert.equal(noteCount(),4);assert.equal(elements.editor.open,false)
console.log('PASS card scale clamps, reverses immediately, and never deletes on cancellation')
init();c=card(0);run('edit(notes[0])');elements.cardSize.value='150';elements.cardSize.oninput();elements.editor.form.onsubmit({preventDefault(){}});near(run('noteSize(notes[0])'),1.5);near(parseFloat(run('notes[0].size')),1.5);
console.log('PASS card size is editable without multitouch')
init();run('notes=samples.map((n,i)=>({...n,size:[1.5,.75,1.2,1,.6,1][i]}));render()')
const beforeArrange=JSON.stringify(run('notes.map(n=>[n.x,n.y,n.r,n.size,n.text])'))
elements.arrange.click();finishAnimations()
assert.ok(run("(()=>{const a=[...board.querySelectorAll('article')].map(cardBounds);return a.every((b,i)=>a.slice(i+1).every(c=>!overlaps(b,c,1)))})()"))
assert.notEqual(JSON.stringify(run('notes.map(n=>[n.x,n.y,n.r,n.size,n.text])')),beforeArrange)
assert.equal(JSON.stringify(run('notes.map(n=>n.size)')),JSON.stringify([1.5,.75,1.2,1,.6,1]))
elements.undo.click();finishAnimations();assert.equal(JSON.stringify(run('notes.map(n=>[n.x,n.y,n.r,n.size,n.text])')),beforeArrange)
console.log('PASS automatic composition fits differently sized objects without overlap and can be undone')
init();run('notes=[];render()');for(let i=0;i<12;i++)run("storeCapture([{type:'memo',text:'note',extra:''}],swatchSpot())")
assert.ok(run("(()=>{const a=[...board.querySelectorAll('article')].map(cardBounds);return a.every((b,i)=>a.slice(i+1).every(c=>!overlaps(b,c,1)))})()"))
console.log('PASS consecutive additions avoid stacking on top of one another')

// Existing notes retain every character, with heading disabled by default.
init();run("notes[0].text='600\\n108\\n130';render()")
const initialPlain=run('notes[0].text')
assert.equal(card(0).children.length,1);assert.equal(card(0).children[0].className,'memo-body');assert.equal(card(0).children[0].textContent,initialPlain)
run('edit(notes[0])');assert.equal(elements.memoHeading.checked,false);assert.equal(elements.memoHeadingRow.hidden,false);elements.memoHeading.checked=true
elements.editor.form.onsubmit({preventDefault(){}})
assert.equal(saved.notes[0].text,initialPlain);assert.equal(saved.notes[0].hasHeading,true);assert.equal(card(0).children[0].tagName,'B');assert.equal(card(0).children[0].className,'has-body');assert.equal(card(0).children[0].textContent,'600')
run('edit(notes[0])');assert.equal(elements.memoHeading.checked,true);elements.memoHeading.checked=false;elements.editor.form.onsubmit({preventDefault(){}})
assert.equal(saved.notes[0].text,initialPlain);assert.equal(saved.notes[0].hasHeading,undefined);assert.equal(card(0).children[0].textContent,initialPlain);console.log('PASS existing memo keeps every character, first line heading is optional and reversible')
init();run('edit({type:"memo"})');assert.equal(elements.memoHeading.checked,false);area.value='モズのはやにえ';elements.editor.form.onsubmit({preventDefault(){}});assert.equal(saved.notes.at(-1).hasHeading,undefined);assert.equal(card(noteCount()-1).children[0].className,'memo-body')
run('edit(notes.at(-1))');elements.memoHeading.checked=true;elements.editor.form.onsubmit({preventDefault(){}});assert.equal(card(noteCount()-1).children[0].tagName,'B');assert.equal(card(noteCount()-1).children[0].className,'');console.log('PASS single-line heading has no redundant divider')
run('edit(notes.at(-1))');elements.switchTextType.click();assert.equal(elements.memoHeadingRow.hidden,true);elements.switchTextType.click();assert.equal(elements.memoHeadingRow.hidden,false);assert.equal(elements.memoHeading.checked,true);elements.cancel.click()
run('edit(notes[2])');assert.equal(elements.memoHeadingRow.hidden,true);assert.equal(elements.memoHeading.checked,false);elements.cancel.click();console.log('PASS heading switch only appears for memos and survives a draft type round trip')


// Check actual motion, not merely configuration values.
const materialMotion={}
for(const idx of [0,1,2,4]){
 init();run('notes=samples.map(n=>({...n}));render()')
 const target=card(idx),type=target.note.type,originalX=target.note.x,originalR=target.note.r
 down(target);advance(16)
 const pressed=target._paper.s
 advance(134);frames(5)
 const lifted=target._paper.s
 move(target,222,200);advance(16)
 const lag=target.note.x-target._paper.x
 const bend=Math.abs(target._paper.b)
 const tilt=Math.abs(target._paper.r-originalR)
 assert.ok(lag<=28.0001);assert.ok(Number.isFinite(bend)&&Number.isFinite(tilt))
 frames(30)
 assert.ok(Math.abs(target._paper.b)<.09);assert.ok(Math.abs(target._paper.r-originalR)<.1)
 up(target,222,200);finishAnimations()
 assert.equal(target.note.x,originalX+22);assert.equal(target.style.transform,run('noteTransform(notes.at(-1))'))
 assert.equal(run('motionEngine.jobs.size'),0)
 materialMotion[type]={pressed,lifted,lag,bend,tilt}
}
assert.ok(Object.values(materialMotion).every(m=>m.lag===0))
assert.ok(materialMotion.quote.pressed<materialMotion.memo.pressed&&materialMotion.memo.pressed<materialMotion.link.pressed&&materialMotion.link.pressed<materialMotion.photo.pressed)
assert.ok(materialMotion.quote.bend>materialMotion.memo.bend&&materialMotion.memo.bend>materialMotion.photo.bend)
assert.ok(materialMotion.quote.tilt>materialMotion.photo.tilt)
console.log('PASS direct contact position is identical for all card types; flex and settling differ')
const materialSwipe={}
for(const idx of [0,1,2,4]){
 init();run('notes=samples.map(n=>({...n}));render()')
 const target=card(idx),originalR=target.note.r
 down(target);advance(140);move(target,150,200)
 materialSwipe[target.note.type]={angle:Math.abs(target._paper.r-originalR),bend:Math.abs(target._paper.b),offsetY:target._paper.y-target.note.y,distance:run('gesture.displayDistance'),threshold:run('gesture.threshold')}
 advance(90);up(target,150,200);finishAnimations();assert.equal(noteCount(),6)
 assert.equal(target.style.transform,run('noteTransform(notes['+idx+'])'))
 down(target);advance(25);move(target,70,200);up(target,70,200);finishAnimations();assert.equal(noteCount(),5)
}
assert.ok(materialSwipe.quote.angle>materialSwipe.link.angle&&materialSwipe.link.angle>materialSwipe.memo.angle&&materialSwipe.memo.angle>materialSwipe.photo.angle)
assert.ok(materialSwipe.quote.angle>=3&&materialSwipe.photo.angle<.5)
assert.ok(materialSwipe.quote.bend>1.5&&materialSwipe.photo.bend===0&&materialSwipe.link.bend===0)
assert.ok(Object.values(materialSwipe).every(m=>m.offsetY===0))
assert.equal(materialSwipe.quote.distance,materialSwipe.photo.distance)
console.log('PASS materials tilt differently during swipes without changing deletion thresholds or cancellation')


// Real deformation is piecewise, not a whole-card shear.
init();let soft=card(2);down(soft);advance(140);move(soft,140,200)
assert.ok(soft._paper.flexLayer);assert.ok(soft.classList.contains('is-flexing'))
assert.ok(soft._paper.pieces.length>=6);assert.ok(new Set(soft._paper.pieces.map(piece=>piece.slice.style.transform)).size>=4)
assert.ok(!soft.style.transform.includes('skew'));const onFinger=run("paperCurve(gesture.card._paper.anchor.x,gesture.card._paper.anchor.x,gesture.card._paper.b,gesture.card._paper.w)")
near(onFinger.y,0);near(onFinger.x,soft._paper.anchor.x*soft._paper.w)
cancel(soft,140,200);finishAnimations();assert.equal(soft._paper.flexLayer,null);assert.equal(soft.classList.contains('is-flexing'),false);assert.equal(noteCount(),4)
for(const idx of [1,4]){
 init();run('notes=samples.map(n=>({...n}));render()');const rigid=card(idx)
 down(rigid);advance(140);move(rigid,140,200);assert.ok(!rigid._paper.flexLayer);cancel(rigid,140,200);finishAnimations()
}
console.log('PASS soft paper has several connected curved segments anchored at the finger; rigid cards never create flex layers')
// The visual pivot corrects rotation and lift without displacing the touch.
init();c=card(0);down(c,100,120);
const fixed=run("(()=>{const p=gesture.card._paper,n=p.card.note,c=pivotCorrection(p),a=p.anchor,dx=(a.x-.5)*p.w,dy=(a.y-.5)*p.h,r=p.r*Math.PI/180;return [p.x+c.x+p.w/2+noteSize(n)*p.s*(dx*Math.cos(r)-dy*Math.sin(r)),p.y+c.y+p.h/2+noteSize(n)*p.s*(dx*Math.sin(r)+dy*Math.cos(r))]})()")
run("gesture.card._paper.r+=8;gesture.card._paper.s=1.05;drawPaper(gesture.card._paper)")
const same=run("(()=>{const p=gesture.card._paper,n=p.card.note,c=pivotCorrection(p),a=p.anchor,dx=(a.x-.5)*p.w,dy=(a.y-.5)*p.h,r=p.r*Math.PI/180;return [p.x+c.x+p.w/2+noteSize(n)*p.s*(dx*Math.cos(r)-dy*Math.sin(r)),p.y+c.y+p.h/2+noteSize(n)*p.s*(dx*Math.sin(r)+dy*Math.cos(r))]})()")
near(fixed[0],same[0]);near(fixed[1],same[1]);cancel(c,100,120);finishAnimations()
console.log('PASS lifting or rotating a card keeps the grabbed point fixed')
const drift={}
for(const idx of [0,1,2,4]){
 init();run('notes=samples.map(n=>({...n}));render()');const target=card(idx)
 const origin=target.note.x
 run("(()=>{const c=board.querySelectorAll('article')["+idx+"],p=paperFor(c);p.vx=600;restorePaper(c)})()")
 advance(16);drift[target.note.type]=Math.abs(target._paper.x-origin)
 finishAnimations();near(target._paper.x,origin);assert.equal(target.style.transform,run("noteTransform(notes["+idx+"])"))
}
assert.ok(drift.photo>drift.quote)
console.log('PASS equal release velocity produces different bounded momentum, without changing the final location')

// Integration boundary: only memo, quote and tag use the deforming renderer.
for(const idx of [0,1,2,4]){
 init();run('notes=samples.map(n=>({...n}));render()')
 run("window.ArchiveMesh={draw(p,flex,lift,priority){p.testMesh={flex,lift,priority,mx:p.mx,my:p.my};return 'drawn'},clear(){},drop(){}}")
 const target=card(idx),type=target.note.type,ox=target.note.x,oy=target.note.y
 down(target);advance(150);advance(16);move(target,255,240);frames(3)
 assert.equal(target._paper.x,target.note.x)
 if(type==='photo'){assert.equal(target._paper.testMesh,undefined);assert.equal(run('materials.photo.lift'),1.012)}
 else {const m=target._paper.testMesh;assert.equal(m.flex,run('materials.'+type+'.meshFlex'));assert.equal(m.priority,2);assert.ok(Math.hypot(m.mx,m.my)>0)}
 up(target,255,240);finishAnimations();assert.equal(target.note.x,ox+55);assert.equal(target.note.y,oy+40)
 run('delete window.ArchiveMesh')
}
console.log('PASS real gestures drive the new material interface without altering exact contact position or stored data')

;(async()=>{
 init();let prevented=false
 await main.ondrop({dataTransfer:{types:['text/plain'],files:[],getData:t=>t==='text/plain'?'https://example.test/page':''},clientX:200,clientY:240,preventDefault(){prevented=true}})
 assert.equal(prevented,true);assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).type,'link')
 console.log('PASS external URL drop creates and saves a link without opening the editor')
 init()
 context.FileReader=class{readAsDataURL(){this.result='data:image/png;base64,AAAA';this.onload()}}
 context.Image=class{set src(value){this.naturalWidth=1;this.onload()}}
 prevented=false
 await main.ondrop({dataTransfer:{types:['Files'],files:[{type:'image/png',size:200}],getData:()=>''},clientX:200,clientY:240,preventDefault(){prevented=true}})
 assert.equal(prevented,true);assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).type,'photo');assert.ok(saved.notes.at(-1).extra.startsWith('data:image/png'))
 console.log('PASS image file drop saves a local photo without the editor')

// Quick input and clipboard use the live DOM controls, not direct calls
// to the private add function, and include simulated iOS permission failure.
const quickEvent=(target,x,y,id=91)=>({...event(target,x,y,id),preventDefault(){}})
elements.capture.getBoundingClientRect=()=>({left:55,top:720,width:44,height:44})
elements.quickSend.getBoundingClientRect=()=>({left:330,top:534,width:44,height:44})
elements.quickText.getBoundingClientRect=()=>({left:12,top:534,width:312,height:44})
init();nav.children[1].click();assert.equal(elements.quickComposer.hidden,false)
elements.quickText.value='一枚だけ';elements.quickSend.onclick()
assert.equal(noteCount(),5);assert.equal(elements.quickComposer.hidden,true);assert.equal(elements.quickText.value,'')
assert.equal(run('activeArrivals.size'),1)
elements.undo.click();assert.equal(noteCount(),4);assert.equal(run('activeArrivals.size'),0)
console.log('PASS a single tap adds one card and immediately closes the composer')
init();nav.children[1].click()
function tossQuick(text){
 elements.quickText.value=text
 elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(20)
 elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,470))
 elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,470))
}
tossQuick('一枚目')
assert.equal(noteCount(),5);assert.equal(elements.quickComposer.hidden,false);assert.equal(elements.quickText.value,'')
assert.equal(run('activeArrivals.size'),1)
tossQuick('二枚目')
assert.equal(noteCount(),6);assert.equal(run('activeArrivals.size'),2);assert.equal(saved.notes.at(-1).text,'二枚目')
assert.ok(body.children.filter(el=>el.classList?.contains('capture-flight')).length===2)
frames(30);assert.equal(run('activeArrivals.size'),0);assert.equal(body.children.filter(el=>el.classList?.contains('capture-flight')).length,0)
elements.quickSend.onclick({detail:0});assert.equal(elements.quickComposer.hidden,true)
elements.undo.click();assert.equal(noteCount(),5);elements.undo.click();assert.equal(noteCount(),4)
console.log('PASS consecutive upward throws keep input open and fly independently; empty send closes and undo restores')
init();nav.children[1].click();elements.quickText.value='途中の文章'
down(main,200,200);up(main,200,200);assert.equal(elements.quickComposer.hidden,true);assert.equal(elements.quickText.value,'途中の文章');assert.equal(noteCount(),4)
elements.quickText.value=''
console.log('PASS tapping empty board dismisses the composer without deleting its unfinished draft')
// Simulate viewport events without relying on a desktop browser to produce
// a mobile system keyboard. iOS can leave the textarea focused on dismissal.
const vv={height:844,width:390,offsetTop:0,scale:1}
context.window.visualViewport=vv;context.window.innerHeight=844;context.window.innerWidth=390;context.navigator.maxTouchPoints=5
const resizeQuick=(height,layout=844,width=390,scale=1)=>{
 Object.assign(vv,{height,width,scale});Object.assign(context.window,{innerHeight:layout,innerWidth:width})
 run('adjustQuickViewport()')
}
init();nav.children[1].click();advance(350)
assert.equal(elements.quickComposer.hidden,false,'opening is not treated as a dismissal')
resizeQuick(510);assert.equal(run('quickViewportSession.seen'),true)
assert.equal(elements.quickComposer.style['--keyboard-inset'],'334px')
elements.quickText.value='キーボードを閉じても残す'
document.activeElement=elements.quickText
resizeQuick(844);advance(120)
assert.equal(elements.quickComposer.hidden,true);assert.equal(elements.quickText.value,'キーボードを閉じても残す');assert.equal(noteCount(),4)
nav.children[1].click();assert.equal(elements.quickText.value,'キーボードを閉じても残す')
console.log('PASS returning from an observed iOS keyboard viewport closes composer and preserves unsent draft even if focus stays')
init();resizeQuick(844);nav.children[1].click();resizeQuick(510)
tossQuick('キーボードを維持する連投')
assert.equal(noteCount(),5);assert.equal(elements.quickComposer.hidden,false)
resizeQuick(844);advance(55);resizeQuick(565);advance(150)
assert.equal(elements.quickComposer.hidden,false,'brief viewport fluctuation should be ignored')
resizeQuick(844);advance(120);assert.equal(elements.quickComposer.hidden,true)
console.log('PASS continuing to send and a brief reopening do not prematurely close the composer')
init();resizeQuick(844);nav.children[1].click();resizeQuick(783);resizeQuick(844);advance(300)
assert.equal(elements.quickComposer.hidden,false,'browser toolbar and hardware keyboard cannot fake a software keyboard dismissal')
resizeQuick(510,510);assert.equal(run('quickViewportSession.seen'),true)
resizeQuick(844,844);advance(120);assert.equal(elements.quickComposer.hidden,true)
console.log('PASS supports layout-resizing keyboards but ignores small toolbar changes and external keyboards')
init();resizeQuick(844);nav.children[1].click();resizeQuick(510);resizeQuick(650,650,620);advance(250)
assert.equal(elements.quickComposer.hidden,false,'rotation/split view is not keyboard dismissal')
resizeQuick(450,650,620,1.35);resizeQuick(650,650,620,1);advance(200)
assert.equal(elements.quickComposer.hidden,false,'pinch zoom is not keyboard dismissal')
console.log('PASS split view, rotation and visual zoom are not mistaken for keyboard dismissal')
init();resizeQuick(844);nav.children[1].click();elements.quickText.value='フロートキーボード'
document.activeElement=null;elements.quickText.onblur();advance(120)
assert.equal(elements.quickComposer.hidden,true);assert.equal(elements.quickText.value,'フロートキーボード');assert.equal(noteCount(),4)
init();resizeQuick(844);nav.children[1].click();document.activeElement=null;elements.quickText.onblur()
document.activeElement=elements.quickText;elements.quickText.onfocus();advance(120)
assert.equal(elements.quickComposer.hidden,false)
console.log('PASS focus-loss fallback handles a non-resizing keyboard without closing on immediate refocus')
run('closeQuickComposer()');elements.quickText.value='';delete document.activeElement
delete context.window.visualViewport;delete context.window.innerHeight;delete context.window.innerWidth;delete context.navigator.maxTouchPoints

init();nav.children[1].click();elements.quickText.value='スワイプで追加'
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(30)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,480));assert.equal(run('composePull.drawn.x'),168);assert.ok(Math.abs(run('composePull.drawn.y')-(556-76*.74))<.01);assert.equal(run('composePull.drawn.scale'),.96);assert.equal(elements.quickComposer.classList.contains('is-pulling'),true);assert.equal(noteCount(),4)
elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,480));elements.quickSend.onclick()
assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).text,'スワイプで追加');assert.equal(elements.quickComposer.hidden,false)
elements.quickText.value='刺す';elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(30)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,405,556));elements.quickSend.onpointerup(quickEvent(elements.quickSend,405,556))
assert.equal(saved.notes.at(-1).spiked,true);assert.equal(noteCount(),6)
console.log('PASS swipe up commits once with paper resistance and right swipe spikes')
init();nav.children[1].click();elements.quickText.value='未追加'
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(30)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,490));elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,556));elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,556))
assert.equal(noteCount(),4);assert.equal(elements.quickText.value,'未追加');assert.equal(elements.quickComposer.hidden,false)
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,480));elements.quickSend.onpointercancel(quickEvent(elements.quickSend,352,480));assert.equal(noteCount(),4)
await document.onpaste({target:elements.quickText,clipboardData:{files:[],types:['text/plain'],getData:()=> 'ネイティブペースト'},preventDefault(){throw Error('native input paste was intercepted')}})
assert.equal(noteCount(),4)
console.log('PASS returning or cancelling a quick pull preserves the draft; native input paste is not intercepted')
init();let clipboardReads=0
context.navigator.clipboard={read:async()=>{clipboardReads++;return [{types:['text/plain'],getType:async()=>({text:async()=> 'https://example.test/drop'})}]}}
await run('fromClipboard({launch:captureOrigin(capture)})')
assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).type,'link');assert.equal(clipboardReads,1);assert.equal(run('activeArrivals.size'),1)
elements.undo.click();assert.equal(noteCount(),4);assert.equal(run('activeArrivals.size'),0)
console.log('PASS clipboard tap adds without editor, classifies URL, and undo immediately cancels the arrival')
init();clipboardReads=0
elements.capture.onpointerdown(quickEvent(elements.capture,77,742));advance(40)
elements.capture.onpointermove(quickEvent(elements.capture,140,600));assert.equal(run('capturePull.drawn.x'),155);assert.equal(run('capturePull.drawn.y'),562);assert.ok(run('capturePull.drawn.scale')>.8)
assert.equal(clipboardReads,0);assert.equal(noteCount(),4)
advance(20);elements.capture.onpointermove(quickEvent(elements.capture,140,550))
await elements.capture.onpointerup(quickEvent(elements.capture,140,550));elements.capture.onclick()
assert.equal(clipboardReads,1);assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).type,'link')
const placed=run('notes.at(-1)')
assert.ok(placed.y<550-60-25-80,'upward flick carries momentum')
console.log('PASS clipboard drag reads only after release, carries momentum into precise placement, and suppresses the synthetic click')
init();clipboardReads=0
elements.capture.onpointerdown(quickEvent(elements.capture,77,742));advance(30)
elements.capture.onpointermove(quickEvent(elements.capture,137,742));await elements.capture.onpointerup(quickEvent(elements.capture,137,742));assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).spiked,true);assert.equal(clipboardReads,1)
init();clipboardReads=0
elements.capture.onpointerdown(quickEvent(elements.capture,77,742));elements.capture.onpointermove(quickEvent(elements.capture,77,580));elements.capture.onpointermove(quickEvent(elements.capture,77,742));await elements.capture.onpointerup(quickEvent(elements.capture,77,742));elements.capture.onclick()
assert.equal(clipboardReads,0);assert.equal(noteCount(),4);assert.equal(run('capturePull'),null)
elements.capture.onpointerdown(quickEvent(elements.capture,77,742));elements.capture.onpointermove(quickEvent(elements.capture,15,742));await elements.capture.onpointerup(quickEvent(elements.capture,15,742));assert.equal(clipboardReads,0);assert.equal(noteCount(),4)
console.log('PASS clipboard right flick spikes; returning to the toolbar or swiping left never reads or adds')
init();context.navigator.clipboard={read:async()=>{throw Error('permission denied')}}
await run('fromClipboard({spiked:true,launch:captureOrigin(capture)})')
assert.equal(elements.captureNotice.hidden,false);assert.equal(noteCount(),4)
assert.equal(elements.editor.open,false);assert.equal(elements.quickComposer.hidden,true)
advance(3001);assert.equal(elements.captureNotice.hidden,true)
console.log('PASS denied clipboard access shows only a brief notice; no editor, keyboard, or phantom card')
init();reduced=true;nav.children[1].click();elements.quickText.value='動きを減らす';elements.quickSend.onclick();assert.equal(noteCount(),5);assert.equal(run('activeArrivals.size'),0);assert.equal(elements.quickComposer.hidden,true)
console.log('PASS reduced-motion users still get instant capture and close without an arrival animation')
init();clipboardReads=0
context.navigator.clipboard={read:async()=>{clipboardReads++;return [{types:['text/plain'],getType:async()=>({text:async()=> 'タッチ確認'})}]}}
const touch=(x,y,id=247,up=false)=>({changedTouches:[{identifier:id,clientX:x,clientY:y}],touches:up?[]:[{identifier:id,clientX:x,clientY:y}],timeStamp:clock,preventDefault(){}})
elements.capture.onpointerdown({...quickEvent(elements.capture,77,742),pointerType:'touch'})
assert.equal(run('capturePull'),null)
elements.capture.ontouchstart(touch(77,742));advance(30);elements.capture.ontouchmove(touch(90,730))
assert.equal(run('capturePull.detached'),true);assert.ok(run('capturePull.drawn.scale')>.66);assert.equal(clipboardReads,0)
advance(25);elements.capture.ontouchmove(touch(120,530));await elements.capture.ontouchend(touch(120,530,247,true))
elements.capture.onclick();assert.equal(noteCount(),5);assert.equal(clipboardReads,1)
elements.capture.ontouchstart(touch(77,742));await elements.capture.ontouchend(touch(77,742,247,true));await elements.capture.onclick()
assert.equal(noteCount(),6);assert.equal(clipboardReads,2)
console.log('PASS native iOS-style touch drag and tap use the trusted release exactly once; no duplicate pointer/click')
init();clipboardReads=0
context.navigator.clipboard={read:async()=>{clipboardReads++;return [{types:['text/plain'],getType:async()=>({text:async()=> '通常のクリック'})}]}}
elements.capture.onpointerdown(quickEvent(elements.capture,77,742));await elements.capture.onpointerup(quickEvent(elements.capture,77,742))
assert.equal(clipboardReads,0);await elements.capture.onclick({detail:1});assert.equal(clipboardReads,1);assert.equal(noteCount(),5)
console.log('PASS ordinary pointer tap reads from native click only')
init();let richReads=0,textReads=0
context.navigator.userAgent='iPhone';context.navigator.userActivation={isActive:true}
context.navigator.clipboard={read:async()=>{richReads++;throw Error('rich read unavailable')},readText:async()=>{textReads++;return 'https://example.test/direct'}}
await elements.capture.onclick({detail:1})
assert.equal(richReads,1);assert.equal(textReads,1);assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).type,'link');assert.equal(elements.captureNotice.hidden,true)
console.log('PASS iOS immediate rich API rejection retries text read within explicit activation and avoids modal')
init();richReads=textReads=0;context.navigator.userActivation.isActive=false
context.navigator.clipboard={read:async()=>{richReads++;throw Error('permission denied')},readText:async()=>{textReads++;return '直接文字'}}
await elements.capture.onclick({detail:1})
assert.equal(textReads,0);assert.equal(elements.captureNotice.hidden,false);assert.equal(elements.quickComposer.hidden,true)
assert.equal(elements.editor.open,false)
await elements.capture.onclick({detail:1})
assert.equal(textReads,1);assert.equal(noteCount(),5);assert.equal(elements.captureNotice.hidden,true)
console.log('PASS if rich read loses activation, a new tap on the same control tries direct text without a modal or keyboard')
init();context.navigator.userActivation.isActive=true
context.navigator.clipboard={read:async()=>{const e=Error('cancelled');e.name='AbortError';throw e},readText:async()=>{throw Error('must not auto retry')}}
await elements.capture.onclick({detail:1});assert.equal(noteCount(),4);assert.equal(elements.captureNotice.hidden,false);assert.equal(run('clipboardRetry'),null)
run('clearCaptureNotice()');delete context.navigator.userAgent;delete context.navigator.userActivation
console.log('PASS cancelled clipboard request is not automatically retried')

init();nav.children[1].click();elements.quickText.value='タッチで単体'
elements.quickSend.ontouchstart(touch(352,556));elements.quickSend.ontouchend(touch(352,556,247,true));elements.quickSend.onclick()
assert.equal(noteCount(),5);assert.equal(elements.quickComposer.hidden,true)
nav.children[1].click();elements.quickText.value='タッチで連投'
elements.quickSend.ontouchstart(touch(352,556));advance(15);elements.quickSend.ontouchmove(touch(352,475));elements.quickSend.ontouchend(touch(352,475,247,true))
assert.equal(noteCount(),6);assert.equal(elements.quickComposer.hidden,false)
console.log('PASS touch tap closes while touch upward flick keeps the input open')
init();nav.children[1].click();elements.quickText.value='短い速いフリック'
let buzzes=0;context.navigator.vibrate=ms=>{assert.equal(ms,10);buzzes++}
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(32)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,524))
assert.equal(run('pullAction(composePull)'),'drop');assert.equal(buzzes,1)
advance(8);elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,524))
assert.equal(noteCount(),5);assert.equal(elements.quickComposer.hidden,false);assert.equal(elements.quickText.value,'')
assert.equal(animations.at(-1).options.duration,210)
assert.equal(buzzes,1)
frames(15);assert.equal(run('activeArrivals.size'),1);frames(12);assert.equal(run('activeArrivals.size'),0)
console.log('PASS short fast flick qualifies at 550px/s and refills immediately while flight continues')
init();nav.children[1].click();elements.quickText.value='遅い短いフリック'
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(160)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,524));advance(120)
assert.equal(run('pullAction(composePull)'),'cancel')
elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,524))
assert.equal(noteCount(),4);assert.equal(elements.quickText.value,'遅い短いフリック')
frames(17);assert.equal(body.children.filter(el=>el.classList?.contains('capture-flight')).length,0)
console.log('PASS slow short gesture cancels and returns in 230ms without losing text')
init();nav.children[1].click();elements.quickText.value='下に弾く'
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(45)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,594));advance(6)
elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,594))
assert.equal(noteCount(),5);assert.equal(saved.notes.at(-1).text,'下に弾く')
assert.equal(elements.quickComposer.hidden,false);assert.equal(elements.quickText.value,'')
console.log('PASS downward flick sends and preserves composer')
init();nav.children[1].click();elements.quickText.value='引き返し'
elements.quickSend.onpointerdown(quickEvent(elements.quickSend,352,556));advance(20)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,460));advance(25)
elements.quickSend.onpointermove(quickEvent(elements.quickSend,352,526));advance(2)
elements.quickSend.onpointerup(quickEvent(elements.quickSend,352,526))
assert.equal(noteCount(),4);assert.equal(elements.quickText.value,'引き返し')
console.log('PASS reversing toward input cancels short flick after crossing the threshold')
assert.ok(Math.abs(run('cubicTravel(0,300,850,.00001,330)/(.00001*.330)')-850)<.1)
assert.equal(run('cubicTravel(0,300,850,1,330)'),300)
console.log('PASS composed flight inherits release tangent and ends at exact destination')
delete context.navigator.vibrate

init();context.navigator.clipboard={read:async()=>{throw Error('permission denied')}}
await run('fromClipboard()');assert.equal(elements.captureNotice.hidden,false);assert.equal(elements.quickComposer.hidden,true)
await document.onpaste({target:main,clipboardData:{files:[],types:['text/plain'],getData:t=>t==='text/plain'?'ネイティブ貼り付け':''},preventDefault(){}})
assert.equal(noteCount(),5);assert.equal(elements.captureNotice.hidden,true)
console.log('PASS system paste on the board still directly adds without needing any input field')
init();context.navigator.clipboard={read:async()=>[]}
await run('fromClipboard()');assert.equal(elements.captureNotice.hidden,false);assert.equal(noteCount(),4)
assert.equal(elements.captureNotice.textContent,'クリップボードが空です');assert.equal(elements.quickComposer.hidden,true)
console.log('PASS empty clipboard leaves the board alone and does not ask for text entry')
init();clipboardReads=0;context.navigator.clipboard={read:async()=>{clipboardReads++;return [{types:['text/plain'],getType:async()=>({text:async()=> '実際の内容'})}]}}
run("clipboardPermission={state:'granted'}")
elements.capture.onpointerdown(quickEvent(elements.capture,77,742));advance(30);elements.capture.onpointermove(quickEvent(elements.capture,120,620))
await run('capturePull.prepared');await Promise.resolve()
assert.equal(run('capturePull.preview.text'),'実際の内容');assert.equal(clipboardReads,1)
await elements.capture.onpointerup(quickEvent(elements.capture,120,620));assert.equal(noteCount(),5);assert.equal(clipboardReads,1)
run('clipboardPermission=null')
console.log('PASS an already-granted explicit pull previews real clipboard content and never reads it twice')
assert.equal(nav.children.length,5);assert.equal(nav.children[0],elements.capture);assert.deepEqual(nav.children.slice(1).map(b=>b.title),['メモを追加','画像を追加','リンクを追加','引用を追加']);console.log('PASS clipboard joins the four creation controls in the toolbar')
elements.boardTools.click();assert.equal(elements.boardControls.classList.contains('is-open'),true);elements.boardTools.click();assert.equal(elements.boardControls.classList.contains('is-open'),false);console.log('PASS mobile board controls open and close from the compact button')

init();c=card(0);const pinTarget=c.note;
down(c);move(c,310,200);up(c,310,200);finishAnimations();
assert.equal(pinTarget.spiked,true);assert.equal(run('notes.length'),4);
assert.ok(card(0).classList.contains('is-spiked'));
swipe(card(0),120);assert.equal(noteCount(),4);assert.equal(pinTarget.spiked,true);
c=card(0);down(c);move(c,310,200);up(c,310,200);
assert.equal(pinTarget.spiked,false);elements.undo.click();assert.equal(pinTarget.spiked,true);
console.log('PASS right swipe spikes and unspikes; protected swipe and undo are safe');
init();c=card(0);const moving=c.note,target=card(1).note;down(c);advance(151);move(c,508,196);up(c,508,196);finishAnimations();
assert.equal(noteCount(),4);assert.equal(run('bundles.length'),1);assert.equal(run('bundles[0].ids.length'),2);
assert.equal(run('visibleCards().length'),3);assert.ok(saved.bundles.length);
assert.ok(run('materialFor(notes.find(n=>n.id===bundles[0].ids.at(-1))).mass')>2);
console.log('PASS deliberate hold overlap creates one heavier bundle with all members intact');
let head=elements.board.children.find(e=>e.classList.contains('bundle-folded'));
const beforeFan=run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))')
assert.ok(!head.children.some(c=>c.classList?.contains('bundle-toggle')))
down(head);up(head,200,200);assert.equal(run('bundles[0].open'),true);
assert.equal(run('visibleCards().length'),4);assert.equal(run('bundles[0].home.length'),2);
assert.notEqual(moving.x,target.x);assert.equal(run('fanCards(bundles[0]).every(c=>c.classList.contains("bundle-fanned"))'),true);
assert.equal(elements.editor.open,false);
finishAnimations()
down(main,40,500);up(main,40,500);assert.equal(run('visibleCards().length'),3);
assert.equal(run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))'),beforeFan)
console.log('PASS chain opens with individual positions and no card buttons; tapping background returns exact layout')
head=elements.board.children.find(e=>e.classList.contains('bundle-folded'));
swipe(head,120);assert.equal(noteCount(),2);assert.equal(run('bundles.length'),0);elements.undo.click()
assert.equal(noteCount(),4);assert.equal(run('bundles[0].open'),false)
console.log('PASS left swipe deletes a folded bundle rather than opening it; undo restores the whole bundle')
head=elements.board.children.find(e=>e.classList.contains('bundle-folded'));down(head);up(head,200,200);finishAnimations()
let member=elements.board.children.find(e=>e.note===moving);
down(member);advance(220);assert.equal(run('gesture.mode'),'fan-touch');move(member,200,130);assert.equal(run('gesture.mode'),'fan-pull');move(member,800,840);up(member,800,840);finishAnimations();
assert.equal(run('bundles.length'),0);assert.equal(noteCount(),4);
elements.undo.click();assert.equal(run('bundles.length'),1);assert.equal(run('bundles[0].open'),true);
console.log('PASS dragging a member out separates it; undo restores membership');
run('toggleBundle(bundles[0])');
head=elements.board.children.find(e=>e.classList.contains('bundle-folded'));
down(head);move(head,320,200);up(head,320,200);assert.equal(moving.spiked,true);assert.equal(target.spiked,true);
assert.equal(run('deleteBundle(bundles[0])'),false);assert.equal(noteCount(),4);assert.equal(run('bundles.length'),1);
elements.undo.click();assert.equal(moving.spiked,false);assert.equal(target.spiked,false);
head=elements.board.children.find(e=>e.classList.contains('bundle-folded'));swipe(head,120);
assert.equal(noteCount(),2);assert.equal(run('bundles.length'),0);elements.undo.click();assert.equal(noteCount(),4);assert.equal(run('bundles.length'),1);
console.log('PASS protected bundles cannot be deleted; folded bundle removal and undo preserve other cards');


init();
let heldCard=card(0),other1=card(1),other2=card(2)
const heldNote=heldCard.note,firstPicked=other1.note,secondPicked=other2.note
const beforeCollection=run('JSON.stringify(notes.map(n=>n.id))')
down(heldCard,200,200,1);advance(151);move(heldCard,220,210,1)
down(other1,450,220,2);advance(35);up(other1,450,220,2)
assert.equal(run('gesture.mode'),'hold');assert.equal(run('points.size'),1)
assert.equal(run('bundles.length'),0);assert.equal(noteCount(),4);assert.equal(run('gesture.pickedIds.size'),1)
assert.ok(heldCard.classList.contains('is-collecting'));assert.equal(run('gesture.collectBadge.textContent'),'2')
advance(70);move(heldCard,235,240,1)
down(other2,510,290,2);advance(30);up(other2,510,290,2)
assert.equal(run('gesture.collectBadge.textContent'),'3');assert.ok(run('materialFor(gesture.card.note).mass')>3)
frames(18);assert.equal(other1.classList.contains('is-collected'),true);assert.equal(other2.classList.contains('is-collected'),true)
assert.equal(run('bundles.length'),0)
up(heldCard,235,240,1);finishAnimations()
assert.equal(heldNote.x,35);assert.equal(heldNote.y,48)
assert.equal(run('bundles.length'),1);assert.equal(run('bundles[0].ids.length'),3);assert.equal(run('visibleCards().length'),2)
assert.equal(run('bundles[0].ids.at(-1)'),heldNote.id)
assert.ok(saved.bundles[0].ids.includes(firstPicked.id));assert.ok(saved.bundles[0].ids.includes(secondPicked.id))
elements.undo.click()
assert.equal(run('bundles.length'),0);assert.equal(run('visibleCards().length'),4);assert.equal(run('JSON.stringify(notes.map(n=>n.id))'),beforeCollection)
assert.equal(heldNote.x,0);assert.equal(heldNote.y,8)
console.log('PASS iOS-style multi-touch collection flies into the held stack, follows the primary finger and commits only on release; undo restores layout and order')

init();heldCard=card(0);other1=card(1)
down(heldCard,200,200,1);advance(151);down(other1,420,200,2);advance(30);up(other1,420,200,2)
up(heldCard,200,200,1);finishAnimations()
assert.equal(run('bundles.length'),1);assert.equal(noteCount(),4);assert.equal(elements.editor.open,false)
console.log('PASS a floated card can collect another without first being moved')

init();heldCard=card(0);other1=card(1)
down(heldCard,200,200,1);advance(151);down(other1,420,200,2);move(other1,470,200,2);up(other1,470,200,2)
assert.equal(run('gesture.pickedIds?.size||0'),0);assert.equal(other1.classList.contains('is-collected'),false)
down(other1,420,200,2);advance(30);up(other1,420,200,2);assert.equal(run('gesture.pickedIds.size'),1)
cancel(heldCard,200,200,1);finishAnimations()
assert.equal(run('bundles.length'),0);assert.equal(run('visibleCards().length'),4);assert.equal(noteCount(),4)
assert.equal(other1.classList.contains('is-collecting-away'),false);assert.equal(other1.classList.contains('is-collected'),false)
console.log('PASS moving the secondary finger cancels its tap; primary cancellation restores every collected card')

init();run("bundles=[{ids:[notes[1].id,notes[0].id],open:false},{ids:[notes[3].id,notes[2].id],open:false}];render()")
heldCard=elements.board.children.find(el=>el.note===run('notes[0]'))
other1=elements.board.children.find(el=>el.note===run('notes[2]'))
down(heldCard,200,200,1);advance(151);down(other1,450,220,2);advance(30);up(other1,450,220,2)
assert.equal(run('gesture.collectBadge.textContent'),'4')
up(heldCard,200,200,1);finishAnimations()
assert.equal(run('bundles.length'),1);assert.equal(run('bundles[0].ids.length'),4);assert.equal(run('visibleCards().length'),1)
console.log('PASS tapping a folded bundle collects every member without nesting or duplicates')

init();run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.slice(0,3).map(n=>n.id),open:true}];render()")
heldCard=card(3);other1=card(0)
down(heldCard,200,200,1);advance(151);down(other1,450,220,2);advance(30);up(other1,450,220,2);up(heldCard,200,200,1);finishAnimations()
assert.equal(run('bundles.length'),2);assert.equal(run('bundles[0].ids.length'),2);assert.equal(run('bundles[1].ids.length'),2);assert.equal(noteCount(),6)
assert.equal(run('new Set(bundles.flatMap(g=>g.ids)).size'),4)
console.log('PASS collecting an individual open-bundle card leaves unselected members together')

init();run("bundles=[{ids:notes.slice(0,3).map(n=>n.id),open:true}];render()")
const unbundleBefore=run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))')
run('unbundle(bundles[0])')
assert.equal(run('bundles.length'),0);assert.equal(run('visibleCards().length'),4)
assert.equal(run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))'),unbundleBefore)
elements.undo.click();assert.equal(run('bundles.length'),1);assert.equal(run('bundles[0].open'),true)
console.log('PASS one action dissolves the entire open bundle without deleting or rearranging anything; undo restores it')

// Bundle ownership is unchanged: a second thumb on the board, including
// at small zoom, pulls the stack rather than resizing or editing it.
{
 init(.45);run("bundles=[{ids:[notes[2].id,notes[1].id,notes[0].id],open:false}];render()")
 const foldedHead=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 const a=run("(()=>{const n=topOf(bundles[0]),c=fanCards(bundles[0]).at(-1),m=cardMetrics(c);return {x:X+(n.x+m.w*.3)*z,y:60+Y+(n.y+m.h*.8)*z}})()")
 const b={x:a.x+6,y:a.y-76}
 down(foldedHead,a.x,a.y,1);advance(180);move(foldedHead,a.x+4,a.y+2,1)
 down(main,b.x,b.y,2);assert.equal(run('gesture.mode'),'fan-angle')
 move(main,b.x+70,b.y,2);assert.ok(run('gesture.amount*z')>40);assert.equal(run('z'),.45)
 assert.ok(run('notes.every(n=>noteSize(n)===1)'))
 up(main,b.x+70,b.y,2);up(foldedHead,a.x+4,a.y+2,1);finishAnimations()
 assert.equal(run('bundles[0].open'),true)
 const c=elements.board.children.find(e=>e.note===run('notes[0]'))
 down(c,a.x,a.y,1);down(main,b.x+70,b.y,2);assert.equal(run('gesture.mode'),'fan-angle')
 move(main,b.x-120,b.y,2);up(main,b.x-120,b.y,2);up(c,a.x,a.y,1);finishAnimations()
 assert.equal(run('bundles[0].open'),false);assert.equal(run('z'),.45)
 console.log('PASS low zoom and first-thumb tremor: linear pull and return never resize')
}
{
 init(.62);run("bundles=[{ids:[notes[2].id,notes[1].id,notes[0].id],open:false}];render()")
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 const a=run("(()=>{const n=topOf(bundles[0]),c=fanCards(bundles[0]).at(-1),m=cardMetrics(c);return {x:X+(n.x+m.w*.2)*z,y:60+Y+(n.y+m.h)*z+12}})()")
 down(main,a.x,a.y,1);down(c,a.x+5,a.y-68,2);assert.equal(run('gesture.mode'),'fan-angle')
 move(c,a.x+59,a.y-35,2);assert.ok(run('gesture.amount*z')>30)
 cancel(c,a.x+59,a.y-35,2);up(main,a.x,a.y,1);finishAnimations()
 assert.equal(run('z'),.62);assert.equal(run('bundles[0].open'),false)
 down(main,5,400,1);down(main,180,400,2);assert.equal(run('gesture.mode'),'pinch')
 move(main,230,400,2);up(main,230,400,2);up(main,5,400,1)
 assert.ok(run('z')>.62)
 console.log('PASS near-edge first contact owns the bundle; two background contacts still zoom normally')
}
{
 init();run("bundles=[{ids:[notes[1].id,notes[0].id],open:false}];render()")
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded')),other=elements.board.children.find(e=>e.note===run('notes[2]'))
 down(c,140,205,1);advance(180);down(other,150,105,2)
 assert.ok(run('gesture.collectTap.fanGroup'))
 move(other,220,105,2);assert.equal(run('gesture.mode'),'fan-angle');assert.ok(run('gesture.amount*z')>30)
 up(other,220,105,2);up(c,140,205,1);finishAnimations()
 assert.equal(run('bundles[0].open'),true);assert.equal(run('bundles[0].ids.length'),2);assert.equal(run('z'),1)
 console.log('PASS moving a held secondary contact starts a chain; held-tap collection remains available')
}
{
 init();run("bundles=[{ids:[notes[1].id,notes[0].id],open:false}];render()")
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 down(c,140,205,1);down(main,145,205,2)
 assert.equal(run('gesture.mode'),'fan-angle')
 assert.equal(run("(()=>{let prevented=false;preventNativeBoardZoom({cancelable:true,preventDefault(){prevented=true}});return prevented})()"),true)
 move(main,145,125,2);assert.ok(run('gesture.amount*z')>20)
 up(main,145,125,2);up(c,140,205,1);assert.equal(run('z'),1)
 assert.equal(run("(()=>{let prevented=false;preventNativeBoardZoom({cancelable:true,preventDefault(){prevented=true}});return prevented})()"),false)
 console.log('PASS even close contacts pull the chain; native Safari gesture cancellation is scoped to the board')
}
// A straight drag follows the leading sheet pixel-for-pixel until the
// next sheet is pulled out. Reversing a stroke takes up the same slack.
{
 init(.8);run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.map(n=>n.id),open:false}];render()")
 const shape=()=>run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))')
 const original=shape(),c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 const a={x:150,y:300},b={x:210,y:260}
 const poses=()=>run('gesture.cards.map(c=>{const p=paperFor(c);return [p.x,p.y,p.r,p.a]})')
 down(c,a.x,a.y,1);down(main,b.x,b.y,2);assert.equal(run('gesture.mode'),'fan-angle')
 const at0=poses()
 move(main,b.x+4,b.y,2);assert.equal(run('gesture.amount'),0)
 move(main,b.x+20,b.y,2);const early=poses()
 assert.ok(Math.abs((early.at(-1)[0]-at0.at(-1)[0])*.8-20)<.001)
 assert.deepEqual(early.slice(0,-1).map(p=>p.slice(0,3)),at0.slice(0,-1).map(p=>p.slice(0,3)))
 const gap=run('gesture.layout.step*z')
 move(main,b.x+gap*1.5,b.y,2);const middle=poses()
 assert.ok(middle.at(-2)[0]>early.at(-2)[0])
 assert.deepEqual(middle.slice(0,-2).map(p=>p.slice(0,3)),at0.slice(0,-2).map(p=>p.slice(0,3)))
 assert.deepEqual(Array.from(middle[0]).slice(0,3),Array.from(at0[0]).slice(0,3))
 move(main,b.x+20,b.y,2);assert.deepEqual(poses(),early)
 move(c,a.x+3,a.y+1,1);assert.deepEqual(poses(),early)
 move(main,b.x+gap*1.5,b.y,2);advance(100);up(main,b.x+gap*1.5,b.y,2);finishAnimations()
 assert.equal(run('bundles[0].open'),true);assert.equal(run('gesture.mode'),'fan-rest')
 assert.ok(Math.abs(run('bundles[0].fanAmount*z')-gap*1.5)<.001)
 assert.ok(run('visibleCards().length')<6);assert.equal(run('bundles[0].fanShape'),4)
 const partial=shape()
 // Re-grip after release with the same first contact, cancel and retry.
 down(main,b.x+gap*1.5,b.y,2);assert.equal(run('gesture.mode'),'fan-angle')
 move(main,b.x+gap*.5,b.y,2);cancel(main,b.x+gap*.5,b.y,2);up(c,a.x,a.y,1);finishAnimations()
 assert.equal(shape(),partial)
 const front=run('fanCards(bundles[0]).at(-1)')
 down(front,a.x,a.y,1);down(main,b.x,b.y,2);move(main,b.x-gap*2,b.y,2)
 up(main,b.x-gap*2,b.y,2);up(front,a.x,a.y,1);finishAnimations()
 assert.equal(run('bundles[0].open'),false);assert.equal(shape(),original)
 console.log('PASS finger-exact front sheet, sequential slack, reversible partial chain, re-grip, cancellation and exact home')
}
// Direction is chosen by the pulling finger, not an angular sweep. The
// saved axis and travel remain fixed if the board is zoomed before closing.
for(const [dx,dy] of [[-110,0],[0,110],[72,-96]]){
 init(.8);run("bundles=[{ids:notes.slice(0,3).map(n=>n.id),open:false}];render()")
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded')),a={x:140,y:310},b={x:190,y:260}
 const original=run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))')
 down(c,a.x,a.y,1);down(main,b.x,b.y,2);move(main,b.x+dx,b.y+dy,2)
 const d=run('gesture.direction'),length=Math.hypot(dx,dy)
 assert.ok(Math.abs(d.x-dx/length)<1e-8&&Math.abs(d.y-dy/length)<1e-8)
 const projected=run('gesture.cards.map((c,i)=>{const p=paperFor(c),a=gesture.layout.closed[i],d=gesture.direction;return (p.x-a.x)*d.x+(p.y-a.y)*d.y})')
 assert.ok(projected.every((v,i)=>!i||v>=projected[i-1]-.0001))
 up(main,b.x+dx,b.y+dy,2);up(c,a.x,a.y,1);finishAnimations()
 const persisted=run('copyBundles()[0]');assert.deepEqual(persisted.fanDirection,d)
 run('z=.55;transform();render()')
 assert.equal(run('fanLayout(bundles[0]).travel'),persisted.fanTravel)
 run('closeOpenFans()');finishAnimations();assert.equal(run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))'),original)
}
console.log('PASS left, vertical and diagonal spread; stored direction and spacing survive zoom and closing')
// Equal displacement at different speeds produces different release
// distances. A pause removes inertia; there is no binary full-open flick.
{
 const pull=(ms,wait=5,dist=31)=>{
  init();run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.map(n=>n.id),open:false}];render()")
  const c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
  down(c,150,300,1);down(main,190,250,2);advance(ms);move(main,190+dist,250,2);advance(wait)
  assert.ok(Math.abs(run('gesture.amount*z')-dist)<.001)
  up(main,190+dist,250,2);up(c,150,300,1)
  const result={amount:run('bundles[0].fanAmount'),travel:run('bundles[0].fanTravel'),gliding:run('!!chainGlide')}
  if(result.gliding){
   assert.equal(run('chainGlide.amount'),dist)
   advance(16);const first=run('chainGlide?.amount??bundles[0].fanAmount')
   assert.ok(first>dist&&first<=result.amount)
   advance(16);const second=run('chainGlide?.amount??bundles[0].fanAmount')
   assert.ok(second>=first&&second-first<=first-dist+.001)
  }
  finishAnimations();assert.equal(run('chainGlide'),null)
  return result
 }
 const paused=pull(100,80),slow=pull(80),medium=pull(40),fast=pull(18),hard=pull(10,2,48)
 assert.equal(paused.amount,31)
 assert.ok(slow.amount>paused.amount&&medium.amount>slow.amount&&fast.amount>medium.amount&&fast.amount<fast.travel)
 assert.equal(hard.amount,hard.travel)
 assert.equal(paused.gliding,false);assert.equal(fast.gliding,true)
 assert.equal(run('visibleCards().length'),6)
 console.log('PASS equal pulls coast different distances, with immediate velocity and continuous deceleration; paused and bounded')
 // Reverse the chain with a medium stroke: it travels farther than the
 // finger but does not automatically close. A strong reverse closes.
 const full=run('bundles[0].fanAmount'),front=run('fanCards(bundles[0]).at(-1)')
 down(front,150,300,1);down(main,190,250,2);advance(40);move(main,159,250,2);advance(5)
 up(main,159,250,2);up(front,150,300,1)
 assert.ok(run('bundles[0].fanAmount')<full-31&&run('bundles[0].fanAmount')>0)
 assert.ok(run('chainGlide.amount')>run('bundles[0].fanAmount'));finishAnimations()
 const front2=run('fanCards(bundles[0]).at(-1)')
 down(front2,150,300,1);down(main,190,250,2);advance(10);move(main,142,250,2);advance(2)
 up(main,142,250,2);up(front2,150,300,1);assert.equal(run('bundles[0].open'),false)
 finishAnimations();assert.equal(run('chainGlide'),null);assert.equal(run('visibleCards().length'),1)
 console.log('PASS variable reverse inertia reaches partial and full closure without changing bundle membership')
}
{
 init();run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.map(n=>n.id),open:false}];render()")
 const before=run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))')
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 down(c,150,300,1);down(main,190,250,2);advance(18);move(main,221,250,2);advance(7);up(main,221,250,2)
 assert.equal(run('gesture.mode'),'fan-rest')
 const predicted=run('bundles[0].fanAmount');advance(32)
 const moving=run('chainGlide.amount'),visual=run('chainGlide.cards.at(-1)._paper.x')
 assert.ok(moving>31&&moving<predicted)
 down(main,230,250,2);assert.equal(run('chainGlide'),null)
 assert.equal(run('gesture.mode'),'fan-angle')
 assert.ok(Math.abs(run('gesture.startAmount')-moving)<.001)
 assert.ok(Math.abs(run('gesture.cards.at(-1)._paper.x')-visual)<.001)
 move(main,248,250,2);assert.ok(Math.abs(run('gesture.amount')-moving-18)<.001)
 cancel(main,248,250,2);up(c,150,300,1);finishAnimations()
 assert.ok(Math.abs(run('bundles[0].fanAmount')-moving)<.001)
 elements.undo.click();assert.equal(run('bundles[0].open'),false)
 assert.equal(run('JSON.stringify(notes.map(n=>[n.x,n.y,n.r,n.size]))'),before)
 console.log('PASS regrip interrupts active coast at its actual coordinates; cancellation and undo preserve the exact home')
}
{
 init();run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.map(n=>n.id),open:false}];render();toggleBundle(bundles[0])");finishAnimations()
 const front=run('fanCards(bundles[0]).at(-1)'),full=run('bundles[0].fanAmount')
 down(front,150,300,1);down(main,190,250,2);advance(10);move(main,142,250,2);advance(2)
 up(main,142,250,2);up(front,150,300,1)
 assert.equal(run('bundles[0].open'),false);assert.ok(run('chainGlide'))
 advance(16)
 const current=run('chainGlide.amount')
 assert.ok(current>0&&current<full)
 // A plain board touch also stops a closing coast, not just a regrip.
 down(main,30,500,1);assert.equal(run('chainGlide'),null)
 assert.equal(run('bundles[0].open'),true);assert.ok(Math.abs(run('bundles[0].fanAmount')-current)<.001)
 cancel(main,30,500,1);finishAnimations()
 assert.equal(run('bundles[0].ids.length'),6)
 console.log('PASS a fresh board touch catches a closing chain before it reaches the folded destination')
}
{
 init();run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.map(n=>n.id),open:false}];render()")
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 down(c,150,300,1);down(main,190,250,2);advance(80);move(main,310,250,2)
 advance(18);move(main,280,250,2);advance(3);up(main,280,250,2);up(c,150,300,1)
 assert.ok(run('bundles[0].fanAmount')<90||!run('bundles[0].open'))
 finishAnimations()
 init();reduced=true;run("notes=samples.map(n=>({...n}));render();bundles=[{ids:notes.map(n=>n.id),open:false}];render()")
 const c2=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 down(c2,150,300,1);down(main,190,250,2);advance(14);move(main,230,250,2);advance(5);up(main,230,250,2);up(c2,150,300,1)
 assert.equal(run('bundles[0].fanAmount'),40);assert.equal(run('chainGlide'),null)
 console.log('PASS last-moment reversal governs inertia; reduced motion suppresses gliding')
}
{
 init();run("bundles=[{ids:notes.slice(0,3).map(n=>n.id),open:false}];render()")
 run("(()=>{const g=bundles[0];g.home=bundleNotes(g).map(n=>({id:n.id,x:n.x,y:n.y,r:n.r}));g.open=true;g.fanAngle=-76;bundleNotes(g).forEach((n,i)=>{n.x=-i*20;n.y=i*35;n.r=-i*12});render();normalizeLegacyOpenFans()})()")
 assert.equal(run('bundles[0].fanShape'),4);assert.equal(run('bundles[0].fanAmount'),run('bundles[0].fanTravel'))
 run('closeOpenFans()');finishAnimations();assert.equal(run('bundles[0].open'),false)
 console.log('PASS legacy angular fan migrates to chain and can still close')
}
// Vertical chain uses horizontal extraction, while along-chain movement
// browses sheets without arming swipe-to-delete.
{
 init();run("bundles=[{ids:notes.slice(0,3).map(n=>n.id),open:false}];render()")
 const c=elements.board.children.find(e=>e.classList.contains('bundle-folded'))
 down(c,140,205,1);down(main,190,160,2);move(main,190,420,2);up(main,190,420,2);up(c,140,205,1);finishAnimations()
 const member=run('fanCards(bundles[0])[0]')
 down(member,180,240);move(member,180,296);assert.equal(run('gesture.mode'),'fan-scrub')
 move(member,247,296);assert.equal(run('gesture.mode'),'fan-pull');assert.equal(run('gesture.pullArmed'),true)
 up(member,247,296);finishAnimations();assert.equal(noteCount(),4);assert.equal(run('bundles[0].ids.length'),2)
 console.log('PASS a vertical chain browses along its axis and extracts across it without deletion')
}
// Restore the original three-card fixture for the one-finger fan tests.
init();run("bundles=[{ids:notes.slice(0,3).map(n=>n.id),open:false}];render()")
head=elements.board.children.find(e=>e.classList.contains('bundle-folded'));down(head);up(head,200,200);finishAnimations()
fanA=elements.board.children.find(e=>e.note===run('notes[0]'))
const rim=run("(()=>{const n=notes[0],c=fanCards(bundles[0])[0],a=n.r*Math.PI/180,m=cardMetrics(c),dy=-m.h*.43*noteSize(n);return {x:X+n.x+m.w/2-Math.sin(a)*dy,y:60+Y+n.y+m.h/2+Math.cos(a)*dy}})()")
down(fanA,rim.x,rim.y);move(fanA,rim.x+45,rim.y);assert.equal(run('gesture.mode'),'fan-scrub');assert.ok(run('gesture.preview.classList.contains("is-fan-preview")'))
up(fanA,rim.x+45,rim.y);finishAnimations();assert.equal(run('notes.length'),4);assert.equal(run('bundles[0].open'),true);assert.ok(!elements.board.children.some(e=>e.classList.contains('is-fan-preview')))
console.log('PASS sliding the fan rim lifts the chosen sheet without deleting, spiking or moving the board')
// All of the exposed sheet, not just the top edge, is isolated from the ordinary gestures.
const isolatedFan=run('JSON.stringify({notes,bundles,X,Y,z})')
const center=run("(()=>{const c=fanCards(bundles[0])[0],n=c.note;return {x:X+n.x+c.offsetWidth/2,y:60+Y+n.y+c.offsetHeight/2}})()")
down(fanA,center.x,center.y);move(fanA,center.x-125,center.y);assert.equal(run('gesture.mode'),'fan-scrub');up(fanA,center.x-125,center.y);finishAnimations()
assert.equal(run('JSON.stringify({notes,bundles,X,Y,z})'),isolatedFan)
down(fanA,center.x,center.y);advance(320);assert.equal(run('gesture.mode'),'fan-touch');move(fanA,center.x+125,center.y);assert.equal(run('gesture.mode'),'fan-scrub');up(fanA,center.x+125,center.y);finishAnimations()
assert.equal(run('JSON.stringify({notes,bundles,X,Y,z})'),isolatedFan)
console.log('PASS fast swipes and slow holds anywhere on an expanded sheet only browse; never delete, spike, move or pan')
down(fanA,center.x,center.y);move(fanA,center.x,center.y-75);assert.equal(run('gesture.pullArmed'),true)
assert.equal(run('JSON.stringify({notes,bundles,X,Y,z})'),isolatedFan)
move(fanA,center.x,center.y-4);assert.equal(run('gesture.pullArmed'),false);up(fanA,center.x,center.y-4);finishAnimations()
assert.equal(run('JSON.stringify({notes,bundles,X,Y,z})'),isolatedFan)
down(fanA,center.x,center.y);move(fanA,center.x,center.y-80);cancel(fanA,center.x,center.y-80);finishAnimations()
assert.equal(run('JSON.stringify({notes,bundles,X,Y,z})'),isolatedFan)
console.log('PASS an upward pull is provisional until release, and reversal or pointer cancellation restores the fan')
down(fanA,center.x,center.y);move(fanA,center.x+30,center.y);const chosen=run('gesture.preview.note.id')
move(fanA,center.x+30,center.y-65);assert.equal(run('gesture.mode'),'fan-pull');assert.equal(run('gesture.pullArmed'),true)
up(fanA,center.x+30,center.y-65);finishAnimations()
assert.equal(run('bundles[0].ids.includes('+JSON.stringify(chosen)+')'),false);assert.equal(noteCount(),4)
elements.undo.click();assert.equal(run('JSON.stringify({notes,bundles,X,Y,z})'),isolatedFan)
console.log('PASS scrub then pull up extracts the selected card in one continuous gesture; undo restores fan')

// Full v25 UI in an independent board, ensuring old tests remain exact.
const api=require('../card-sharing.js')
const rearIds=['splitDrop','shareDrop','backDialog','backCancel','backDate','backOriginal','backSource','backText','shareDialog','shareClose','shareTitle','sharePreview','shareStatus','shareCopy','shareNative','shareImages','shareDownloads']
const e2=Object.fromEntries([...ids,...rearIds].map(id=>[id,new El(id.endsWith('Dialog')||id==='guide'||id==='editor'?'dialog':'div')]))
const main2=new El('main'),area2=new El('textarea'),nav2=new El('nav');main2.append(e2.board);e2.quickComposer.hidden=true;nav2.append(e2.capture)
e2.shareDrop.hidden=true;e2.splitDrop.hidden=true;e2.shareDrop.getBoundingClientRect=()=>({left:nav2.classList.contains('is-bundle-drag')?206:70,right:330,top:700,bottom:754,width:260,height:54});e2.splitDrop.getBoundingClientRect=()=>({left:70,right:194,top:700,bottom:754,width:124,height:54});nav2.append(e2.shareDrop,e2.splitDrop)
const body2=new El('body');body2.append(main2,nav2,e2.quickComposer)
const d2={body:body2,querySelector:q=>({main:main2,textarea:area2,nav:nav2,...Object.fromEntries([...ids,...rearIds].map(id=>['#'+id,e2[id]]))})[q],createElement:t=>new El(t)}
const shared=[],navi={share:async data=>{shared.push(data)},canShare:()=>true,clipboard:{writeText:async text=>shared.push({copied:text})}}
const ctx2=vm.createContext({...e2,document:d2,location:{href:'https://local.test/shrike/'},navigator:navi,URL,File,AbortController,innerWidth:390,indexedDB:{open:()=>({})},
 window:{matchMedia:()=>({matches:reduced}),ShrikeShare:api},requestAnimationFrame:fn=>later(()=>fn(clock),16),cancelAnimationFrame:id=>timers.delete(id),setTimeout:later,clearTimeout:id=>timers.delete(id),console,crypto:require('node:crypto').webcrypto,confirm:()=>true,saveData:x=>{saved=JSON.parse(JSON.stringify(x))}})
vm.runInContext(js,ctx2)
const r2=s=>vm.runInContext(s,ctx2)
r2("boardReady=true;notes=samples.slice(0,4).map(n=>({...n}));X=Y=0;z=1;db={transaction:()=>({objectStore:()=>({put:x=>saveData(x)})})};render();transform()")
const first=()=>e2.board.children.find(el=>el.note===r2('notes[0]'))
let sheet=first(),corner=sheet._corner
const pos=[sheet.note.x,sheet.note.y,sheet.note.r,sheet.note.size]
function cornerEvent(x,y){return {button:0,pointerId:1,clientX:x,clientY:y,preventDefault(){},stopPropagation(){}}}
corner.onpointerdown(cornerEvent(220,220));corner.onpointerup(cornerEvent(198,185))
assert.equal(sheet.classList.contains('is-flipped'),true);assert.ok(sheet._backPanel)
assert.equal(sheet._frontContent[0].inert,true);assert.equal(r2('gesture'),null);assert.deepEqual([sheet.note.x,sheet.note.y,sheet.note.r,sheet.note.size],pos)
corner.onclick({detail:1,stopPropagation(){}});assert.equal(sheet.classList.contains('is-flipped'),true)
console.log('PASS corner swipe flips once without changing card geometry or moving the board')
assert.ok(!sheet._backPanel.children.some(el=>el.classList.contains('back-actions')))
console.log('PASS rear face has no visible buttons; the full paper remains tappable for editing')
// The front's own intrinsic geometry stays in the layout on the reverse.
const initialFaceHeight=sheet.offsetHeight
corner.onpointerdown(cornerEvent(220,220));corner.onpointerup(cornerEvent(220,220))
sheet.offsetHeight=80
corner.onpointerdown(cornerEvent(220,220));corner.onpointerup(cornerEvent(220,220))
assert.equal(sheet.classList.contains('is-compact-back'),true)
assert.equal(sheet.offsetHeight,80);assert.deepEqual([sheet.note.x,sheet.note.y,sheet.note.r,sheet.note.size],pos)
assert.ok(!/article\.is-flipped\s*\{[^}]*min-height/.test(fs.readFileSync(require('node:path').join(__dirname,'../style.css'),'utf8')))
sheet.offsetHeight=initialFaceHeight
console.log('PASS short reverse face uses compact controls without imposing a new minimum height')
const beforeCopy=r2('JSON.stringify(notes)'),beforeShare=shared.length
const dock=e2.shareDrop
function down2(el,x=180,y=160,id=1){main2.onpointerdown(event(el,x,y,id))}
function move2(el,x,y,id=1){main2.onpointermove(event(el,x,y,id))}
function up2(el,x,y,id=1){return main2.onpointerup(event(el,x,y,id))}
function hold2(el,x=180,y=160){down2(el,x,y);advance(150)}
hold2(sheet);assert.equal(dock.hidden,false);assert.ok(nav2.classList.contains('is-share-drag'))
move2(sheet,200,727);assert.ok(dock.classList.contains('is-ready'))
assert.equal(shared.length,beforeShare)
await up2(sheet,200,727)
assert.equal(shared.length,beforeShare+1);assert.equal(dock.hidden,true)
assert.equal(r2('JSON.stringify(notes)'),beforeCopy);assert.equal(first().classList.contains('is-flipped'),true)
assert.equal(e2.shareDialog.open,false);assert.equal(r2('gesture'),null)
console.log('PASS held drag opens a share drop zone, shares once on release, and restores face, geometry and order')
sheet=first();corner=sheet._corner
const prevShares=shared.length
hold2(sheet);move2(sheet,200,727);assert.ok(dock.classList.contains('is-ready'))
move2(sheet,180,160);assert.ok(!dock.classList.contains('is-ready'));await up2(sheet,180,160)
assert.equal(shared.length,prevShares);assert.equal(dock.hidden,true);assert.deepEqual([sheet.note.x,sheet.note.y],pos.slice(0,2))
console.log('PASS moving away from the dock disarms it and regular card movement still works')
// A normal move raises the paper; return it to the original order for these independent share cases.
r2('notes.unshift(notes.pop());render()')
sheet=first()
const beforeCancel=r2('JSON.stringify(notes)')
hold2(sheet);move2(sheet,200,727)
main2.onpointercancel(event(sheet,200,727))
assert.equal(dock.hidden,true);assert.equal(shared.length,prevShares);assert.equal(r2('JSON.stringify(notes)'),beforeCancel)
console.log('PASS cancelling the pointer in the dock restores all coordinates without sharing')
sheet=first();const shareSaved=navi.share;navi.share=async()=>{const e=new Error('user cancelled');e.name='AbortError';throw e}
hold2(sheet);await up2(sheet,200,727)
assert.equal(dock.hidden,true);assert.equal(e2.shareDialog.open,false);assert.equal(r2('JSON.stringify(notes)'),beforeCancel)
navi.share=shareSaved
console.log('PASS dismissed native share and a coalesced drop return the original unchanged')
sheet=first();corner=sheet._corner
corner.onpointerdown(cornerEvent(220,220));corner.onpointerup(cornerEvent(220,110))
assert.equal(shared.length,prevShares);assert.equal(dock.hidden,true);assert.equal(sheet.classList.contains('is-flipped'),false)
corner.onpointerdown(cornerEvent(220,220));corner.onpointerup(cornerEvent(220,220))
assert.equal(sheet.classList.contains('is-flipped'),true)
console.log('PASS corner only flips and never shares')
main2.onpointerdown(event(sheet,180,160));main2.onpointerup(event(sheet,180,160))
assert.equal(e2.backDialog.open,true)
e2.backSource.value='https://example.test/reference';e2.backText.value='裏面に追記した補足'
e2.backDialog.form.onsubmit({preventDefault(){}})
assert.equal(saved.notes[0].backSource,'https://example.test/reference');assert.equal(saved.notes[0].backText,'裏面に追記した補足')
assert.equal(first().classList.contains('is-flipped'),true);assert.equal(first().note.text,sheet.note.text)
e2.undo.click();assert.equal(first().note.backText,'')
console.log('PASS back face edits persist and undo without rewriting the front')
r2("notes[0].backText='感想';notes[0].backSource='https://example.test/reference';render()")
await r2('shareCards([notes[0]])')
assert.ok(shared.at(-1).text.includes('週末のやること'));assert.ok(shared.at(-1).text.includes('感想'));assert.ok(shared.at(-1).text.includes('https://example.test/reference'))
assert.equal(e2.shareDialog.open,false)
console.log('PASS single memo shares the front, provenance and reverse note in one native action')
r2("notes[1].extra='data:image/png;base64,AAAA';render()")
let photo=e2.board.children.find(el=>el.note===r2('notes[1]'))
hold2(photo);move2(photo,200,727)
await r2('gesture.sharePreparation.promise')
await up2(photo,200,727)
assert.equal(e2.shareDialog.open,false);assert.equal(shared.at(-1).files.length,1)
assert.deepEqual([...new Uint8Array(await shared.at(-1).files[0].arrayBuffer())],[0,0,0])
assert.equal(dock.hidden,true);assert.equal(r2('notes.length'),4)
console.log('PASS ready image drop opens native sharing with original file bytes during release')
photo=e2.board.children.find(el=>el.note===r2('notes[1]'))
hold2(photo);await up2(photo,200,727)
assert.equal(e2.shareDialog.open,true);assert.equal(r2('shareSession.files.length'),1)
e2.shareDialog.close();assert.equal(dock.hidden,true);assert.equal(r2('notes.length'),4)
console.log('PASS image still preparing at release uses the existing file share panel, without losing the card')

r2("notes[1].extra='data:image/png;base64,AAAA';notes[1].backText='写真の補足';bundles=[{ids:[notes[0].id,notes[1].id],open:true}];render()")
assert.ok(!e2.board.children.find(el=>el.note===r2('notes[1]')).children.some(el=>el.classList.contains('bundle-share')))
await r2('shareCards(bundleNotes(bundles[0]))')
assert.equal(e2.shareDialog.open,true);assert.equal(r2('shareSession.files.length'),1)
assert.ok(e2.sharePreview.value.includes('写真の補足'));assert.ok(e2.sharePreview.value.includes('週末のやること'))
await r2('sendPrepared(false)')
assert.ok(shared.at(-1).files[0].name==='shrike-image-01.png');assert.equal(shared.at(-1).files[0].type,'image/png')
assert.deepEqual([...new Uint8Array(await shared.at(-1).files[0].arrayBuffer())],[0,0,0])
assert.equal(e2.shareDialog.open,false);assert.equal(r2('notes.length'),4)
console.log('PASS bundle share includes all members, actual original image bytes, captions and back information')
r2("bundles=[{ids:[notes[0].id,notes[2].id],open:false}];render()")
const foldedBefore=r2('JSON.stringify({notes,bundles})')
let shareHead=e2.board.children.find(el=>el.note===r2('notes[2]'))
hold2(shareHead);assert.equal(e2.splitDrop.hidden,false);move2(shareHead,265,727);await up2(shareHead,265,727)
assert.equal(r2('JSON.stringify({notes,bundles})'),foldedBefore)
assert.ok(shared.at(-1).text.includes('週末のやること'));assert.ok(shared.at(-1).text.includes('旅の楽しみ'))
console.log('PASS a folded bundle shares every member and returns to its original position, order and grouping')
r2("bundles=[];render()")
const collectBefore=r2('JSON.stringify({notes,bundles})')
sheet=first();let other=e2.board.children.find(el=>el.note===r2('notes[2]'))
hold2(sheet);down2(other,230,260,2);await up2(other,230,260,2);assert.equal(r2('carriedIds(gesture).length'),2)
move2(sheet,200,727);await up2(sheet,200,727)
assert.equal(r2('JSON.stringify({notes,bundles})'),collectBefore)
assert.ok(shared.at(-1).text.includes('週末のやること'));assert.ok(shared.at(-1).text.includes('旅の楽しみ'))
assert.equal(dock.hidden,true)
console.log('PASS multiple collected cards share together without creating or changing any bundle')
// The split drop is distinct from sharing and doesn't move notes to the tray.
r2("bundles=[{ids:[notes[0].id,notes[1].id,notes[2].id],open:false}];render()")
const splitBefore=r2('JSON.stringify({notes,bundles})'),shareTotal=shared.length
let splitStack=e2.board.children.find(el=>el.note===r2('notes[2]'))
hold2(splitStack);assert.equal(dock.hidden,false);assert.equal(e2.splitDrop.hidden,false)
move2(splitStack,130,727);assert.ok(e2.splitDrop.classList.contains('is-ready'));assert.ok(!dock.classList.contains('is-ready'))
await up2(splitStack,130,727);assert.equal(shared.length,shareTotal)
assert.equal(r2('bundles.length'),0);assert.equal(r2('notes.length'),4);assert.equal(e2.splitDrop.hidden,true)
e2.undo.click();assert.equal(r2('JSON.stringify({notes,bundles})'),splitBefore)
console.log('PASS folded bundle splits through toolbar drop; no card is shared or lost; undo restores exact stack')
const failedPlan=api.format([{type:'photo',text:'取得できない画像',extra:'data:text/plain,not-an-image'},{type:'quote',text:'引用',extra:'https://example.test/book',backText:'補足'}])
const prepared=await api.prepare(failedPlan,'https://local.test/shrike/',new AbortController().signal)
assert.deepEqual(prepared.unavailable,[1]);assert.equal(prepared.files.length,0);assert.ok(prepared.text.includes('引用'));assert.ok(prepared.text.includes('https://example.test/book'))
console.log('PASS unavailable images do not discard text, sources, or other cards')

})().catch(e=>{console.error(e);process.exitCode=1})
