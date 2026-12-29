/* Shrike archive surface renderer. It consumes the existing gesture's anchored
   coordinates; it never changes the stored note, hit area or gesture state. */
(function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const NX=28,NY=22,indices=new Uint16Array(NX*NY*6),positions=new Float32Array((NX+1)*(NY+1)*5),shadows=new Float32Array(positions.length);
for(let j=0,p=0;j<NY;j++)for(let i=0;i<NX;i++){const a=j*(NX+1)+i,b=a+1,c=a+NX+1,d=c+1;indices.set([a,c,b,b,c,d],p);p+=6;}
const outlines={
 memo:[[.004,0],[.996,0],[.998,.974],...Array.from({length:17},(_,i)=>[.998-i*.996/16,.988+.005*Math.sin(i*2.91)+.003*Math.cos(i*4.17)]),[.002,0]],
 quote:[...Array.from({length:17},(_,i)=>[.013+i*.974/16,.017+.006*Math.sin(i*3.17)]),[.989,.17],[.981,.34],[.991,.52],[.981,.69],[.988,.87],...Array.from({length:17},(_,i)=>[.987-i*.974/16,.981+.007*Math.cos(i*3.65)]),[.013,.85],[.005,.68],[.015,.47],[.005,.29],[.014,.12]],
 link:[[.075,0],[.975,0],[.99,.025],[1,.06],[1,.94],[.99,.975],[.975,1],[.075,1],[0,.79],[0,.21]]
};
const colors={
 memo:['#f3eada','#e9d9bd','#b39d7b',[.70,.58,.43],.20],
 quote:['#eee8dc','#dcd5c8','#b9b09c',[.72,.67,.58],.03],
 link:['#cda67d','#b98c60','#82603c',[.51,.35,.19],.66]
};
const cache=new Map();
let active=null, renderer=null, gpuCanvas=null, cpuCanvas=null, cpu=null, gpuTried=false;
const grain=new Image();grain.src='shrike-paper.webp';
function outline(ctx,kind,w,h){ctx.beginPath();outlines[kind].forEach(([u,v],i)=>i?ctx.lineTo(u*w,v*h):ctx.moveTo(u*w,v*h));ctx.closePath();}
function pin(ctx,x,y,r){
 ctx.fillStyle='#21170e60';ctx.beginPath();ctx.ellipse(x+1.5,y+2.5,r+1.4,r*.90,0,0,Math.PI*2);ctx.fill();
 const g=ctx.createRadialGradient(x-r*.35,y-r*.4,.2,x,y,r);g.addColorStop(0,'#b3a18a');g.addColorStop(.52,'#796652');g.addColorStop(1,'#302820');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}
function eyelet(ctx,x,y,r){
 const g=ctx.createLinearGradient(x-r,y-r,x+r,y+r);g.addColorStop(0,'#d7b778');g.addColorStop(.42,'#8a5d37');g.addColorStop(.68,'#c5a66e');g.addColorStop(1,'#725037');
 ctx.fillStyle='#67483155';ctx.beginPath();ctx.ellipse(x+1.4,y+2,r+1,r+1,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#795b3d';ctx.beginPath();ctx.arc(x,y,r*.65,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#473b2e';ctx.beginPath();ctx.arc(x,y,r*.44,0,Math.PI*2);ctx.fill();
}
// Measure the browser's actual wrapped text in an untransformed offscreen
// card. This keeps the user's original Japanese/Latin text, headings and source.
function drawText(ctx,clone){
 const rect=clone.getBoundingClientRect(),walker=document.createTreeWalker(clone,NodeFilter.SHOW_TEXT);
 const range=document.createRange();
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const parent=node.parentElement,st=getComputedStyle(parent);
  const font=st.fontStyle+' '+st.fontWeight+' '+st.fontSize+' '+st.fontFamily;
  ctx.font=font;ctx.fillStyle=st.color;ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.direction=st.direction||'ltr';
  const metrics=ctx.measureText('漢Ag'),descent=Number.isFinite(metrics.fontBoundingBoxDescent)?metrics.fontBoundingBoxDescent:parseFloat(st.fontSize)*.20;
  let run=null,offset=0;
  const flush=()=>{if(!run)return;ctx.fillText(run.text,run.x-rect.left,run.bottom-rect.top-descent);run=null;};
  // Break only at actual browser line boxes, not at approximate character counts.
  for(const ch of node.data){
   const end=offset+ch.length;range.setStart(node,offset);range.setEnd(node,end);offset=end;
   if(ch==='\n'||ch==='\r'){flush();continue;}
   const box=range.getBoundingClientRect();
   if(!box.height){if(run&&ch===' ')run.text+=ch;continue;}
   if(run&&Math.abs(box.top-run.top)<1.2&&Math.abs(box.left-run.right)<3.5){run.text+=ch;run.right=box.right;}
   else{flush();run={text:ch,x:box.left,right:box.right,top:box.top,bottom:box.bottom};}
  }
  flush();
 }
 // Only borders already present in the actual card are rasterized.
 for(const el of clone.querySelectorAll('.has-body,em')){
  const st=getComputedStyle(el),b=el.getBoundingClientRect();
  for(const [name,y] of [['Top',b.top-rect.top],['Bottom',b.bottom-rect.top]]){
   const width=parseFloat(st['border'+name+'Width']);if(!width||st['border'+name+'Style']==='none')continue;
   ctx.strokeStyle=st['border'+name+'Color'];ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(b.left-rect.left,y);ctx.lineTo(b.right-rect.left,y);ctx.stroke();
  }
 }
}
function texture(card,w,h){
 const old=cache.get(card);if(old&&old.w===w&&old.h===h){cache.delete(card);cache.set(card,old);return old.canvas;}
 if(w<1||h<1||h>1400||String(card.note.text||'').length>3500)return null;
 const dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(1800000/(w*h)),2048/Math.max(w,h));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(w*dpr));c.height=Math.max(1,Math.ceil(h*dpr));
 const ctx=c.getContext('2d');if(!ctx)return null;
 ctx.setTransform(c.width/w,0,0,c.height/h,0,0);
 const kind=card.note.type,mat=colors[kind],clone=card.cloneNode(true);
 clone.className=kind+' '+(card.note.color||'');
 clone.querySelectorAll('.paper-flex,.archive-mesh,.card-corner,.card-back,.bundle-share').forEach(el=>el.remove());
 clone.style.cssText='position:absolute;left:-12000px;top:0;width:'+w+'px;height:'+h+'px;transform:none;visibility:hidden;pointer-events:none;box-shadow:none;';
 document.body.append(clone);
 try{
  outline(ctx,kind,w,h);ctx.save();ctx.clip();
  const g=ctx.createLinearGradient(0,0,w,h);
  const peach=kind==='memo'&&card.note.color==='peach';
  g.addColorStop(0,peach?'#e9d2ba':mat[0]);g.addColorStop(1,peach?'#d8b99b':mat[1]);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  if(grain.complete&&grain.naturalWidth){ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.28;for(let y=0;y<h;y+=384)ctx.drawImage(grain,0,y,w,384);ctx.restore();}
  if(kind==='memo'){
   const body=clone.querySelector('.memo-body');
   if(body){const b=body.getBoundingClientRect(),r=clone.getBoundingClientRect(),st=getComputedStyle(body),lh=parseFloat(st.lineHeight);
    if(lh>0){ctx.strokeStyle='#927b5e25';ctx.lineWidth=.65;for(let y=b.top-r.top+lh;y<b.bottom-r.top+1;y+=lh){ctx.beginPath();ctx.moveTo(b.left-r.left,y-.8);ctx.lineTo(b.right-r.left,y-.8);ctx.stroke();}}
   }
  }
  if(kind==='memo')pin(ctx,w/2,11,6);else if(kind==='link')eyelet(ctx,16,h/2,9);
  drawText(ctx,clone);ctx.restore();
 }finally{clone.remove();}
 cache.set(card,{w,h,canvas:c});while(cache.size>5)cache.delete(cache.keys().next().value);
 return c;
}
function getCanvas(){
 if(!gpuTried){
  gpuTried=true;gpuCanvas=document.createElement('canvas');
  try{renderer=makeGL(gpuCanvas);}catch(e){console.warn('Shrike WebGL unavailable',e);renderer=null;}
  gpuCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer=null;detach();});
 }
 if(renderer)return gpuCanvas;
 if(!cpuCanvas){cpuCanvas=document.createElement('canvas');cpu=cpuCanvas.getContext('2d',{alpha:true});}
 return cpu?cpuCanvas:null;
}
function makeGL(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false});if(!gl)return null;
 const vs='attribute vec2 aPos;attribute vec2 aUV;attribute float aLight;uniform vec2 uSize;uniform vec2 uOffset;varying vec2 vUV;varying float vLight;void main(){vec2 p=(aPos+uOffset)/uSize;gl_Position=vec4(p.x*2.0-1.0,1.0-p.y*2.0,0,1);vUV=aUV;vLight=aLight;}';
 const fs='precision mediump float;uniform sampler2D uPaper;uniform float uShadow;uniform float uEdge;uniform vec3 uEdgeColor;varying vec2 vUV;varying float vLight;void main(){vec4 c=texture2D(uPaper,vUV);if(uShadow>0.0)gl_FragColor=vec4(.075,.045,.026,c.a*uShadow);else if(uEdge>0.0)gl_FragColor=vec4(uEdgeColor,c.a);else gl_FragColor=vec4(c.rgb*vLight,c.a);}';
 function compile(type,text){const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 const program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vs));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,positions.byteLength,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 for(const [key,size,offset] of [['aPos',2,0],['aUV',2,8],['aLight',1,16]]){const a=gl.getAttribLocation(program,key);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,size,gl.FLOAT,false,20,offset);}
 const u={};for(const key of ['uSize','uOffset','uShadow','uEdge','uEdgeColor','uPaper'])u[key]=gl.getUniformLocation(program,key);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.uniform1i(u.uPaper,0);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
 return {gl,vb,u,tex,source:null};
}
function detach(){if(!active)return;active.card.classList.remove('is-meshing');active.canvas.remove();active=null;}
function clear(card){if(active?.card===card)detach();}
function drop(card){clear(card);cache.delete(card);}
function setup(card,w,h,priority){
 if(active&&active.card!==card&&active.priority>priority)return 'busy';
 if(active?.card===card&&active.w===w&&active.h===h){active.priority=priority;return active;}
 const source=texture(card,w,h);if(!source)return null;
 const canvas=getCanvas();if(!canvas)return null;
 detach();
 const pad=Math.max(52,Math.min(170,Math.max(w,h)*.21+35)),cw=w+pad*2,ch=h+pad*2;
 const scale=Math.min(1.8,devicePixelRatio||1,Math.sqrt(2500000/(cw*ch)),2048/Math.max(cw,ch));
 canvas.width=Math.max(1,Math.ceil(cw*scale));canvas.height=Math.max(1,Math.ceil(ch*scale));canvas.className='archive-mesh';canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:absolute;left:'+(-pad)+'px;top:'+(-pad)+'px;width:'+cw+'px;height:'+ch+'px;pointer-events:none;';
 card.append(canvas);active={card,w,h,pad,cw,ch,canvas,source,priority};
 if(renderer){const {gl,u,tex}=renderer;gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(u.uSize,cw,ch);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);}
 return active;
}
// Analytic surface shared with the laboratory: cylindrical bending in the
// motion direction, anchored exactly at the user's local touch coordinate.
function vertices(a,anchor,vx,vy,flex,lift){
 const w=a.w,h=a.h,ax=anchor.x,ay=anchor.y,b=Math.hypot(vx,vy),ex=b>.001?vx/b:1,ey=b>.001?vy/b:0;
 const span=Math.max(1,...[0,1].flatMap(u=>[0,1].map(v=>Math.abs((u-ax)*w*ex+(v-ay)*h*ey))));
 const turn=clamp(b*flex,0,1.65),gx=a.pad+ax*w,gy=a.pad+ay*h;let maxDelta=0;
 for(let j=0,p=0;j<=NY;j++)for(let i=0;i<=NX;i++,p+=5){
  const u=i/NX,v=j/NY,dx=(u-ax)*w,dy=(v-ay)*h,s=dx*ex+dy*ey,k=turn*(s<0?1:.44)/span,angle=k*s;
  const along=k>.00001?Math.sin(angle)/k:s,rise=k>.00001?(1-Math.cos(angle))/k:0,xx=dx+(along-s)*ex,yy=dy+(along-s)*ey,depth=lift+rise*.8;
  const projection=650/(650-clamp(depth-lift,-80,170)),slope=Math.sin(angle)*.8,nx=-ex*slope,ny=-ey*slope;
  const light=clamp((1-.22*nx-.38*ny)/Math.sqrt(1+slope*slope),.70,1.13);
  positions.set([gx+xx*projection,gy+yy*projection,u,v,light],p);
  shadows.set([gx+xx+depth*.36+1,gy+yy+depth*.49+2,u,v,1],p);
  maxDelta=Math.max(maxDelta,Math.hypot(dx-xx,dy-yy));
 }
 return {turn,maxDelta,anchorX:gx,anchorY:gy};
}
function glDraw(a,lift,edge,mat){
 const {gl,vb,u,tex}=renderer;
 gl.clear(gl.COLOR_BUFFER_BIT);gl.bindTexture(gl.TEXTURE_2D,tex);gl.bindBuffer(gl.ARRAY_BUFFER,vb);
 gl.bufferSubData(gl.ARRAY_BUFFER,0,shadows);gl.uniform1f(u.uEdge,0);gl.uniform1f(u.uShadow,.047);
 const blur=2+lift*.15;for(const [x,y] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,-.7],[-.7,.7],[.7,-.7]]){gl.uniform2f(u.uOffset,x*blur,y*blur);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);}
 gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);gl.uniform1f(u.uShadow,0);
 if(edge>.15){gl.uniform1f(u.uEdge,1);gl.uniform3fv(u.uEdgeColor,mat[3]);const n=Math.ceil(edge);for(let i=n;i>=1;i--){const d=edge*i/n;gl.uniform2f(u.uOffset,d*.28,d);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);}}
 gl.uniform1f(u.uEdge,0);gl.uniform2f(u.uOffset,0,0);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
}
const pos=(i,j)=>(j*(NX+1)+i)*5;
function at(mesh,u,v){const x=clamp(u,0,1)*NX,y=clamp(v,0,1)*NY,i=Math.min(NX-1,Math.floor(x)),j=Math.min(NY-1,Math.floor(y)),tx=x-i,ty=y-j,p=pos(i,j),q=pos(i+1,j),r=pos(i,j+1),s=pos(i+1,j+1);return[mix(mix(mesh[p],mesh[q],tx),mix(mesh[r],mesh[s],tx),ty),mix(mix(mesh[p+1],mesh[q+1],tx),mix(mesh[r+1],mesh[s+1],tx),ty)];}
function cpuDraw(a,lift,edge,mat){
 const ctx=cpu,img=a.source,dpr=a.canvas.width/a.cw;
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,a.canvas.width,a.canvas.height);ctx.setTransform(dpr,0,0,a.canvas.height/a.ch,0,0);
 function perimeter(mesh,ox,oy){ctx.beginPath();outlines[a.card.note.type].forEach(([u,v],i)=>{const [x,y]=at(mesh,u,v);i?ctx.lineTo(x+ox,y+oy):ctx.moveTo(x+ox,y+oy);});ctx.closePath();}
 perimeter(shadows,0,0);ctx.shadowColor='rgba(24,15,9,.39)';ctx.shadowBlur=(3+lift*.24)*dpr;ctx.fillStyle='rgba(24,15,9,.17)';ctx.fill();ctx.shadowColor='transparent';
 if(edge>.15){ctx.fillStyle=mat[2];for(let i=Math.ceil(edge);i>=1;i--){const z=edge*i/Math.ceil(edge);perimeter(positions,z*.28,z);ctx.fill();}}
 function tri(p,q,r){
  const x0=positions[p],y0=positions[p+1],x1=positions[q],y1=positions[q+1],x2=positions[r],y2=positions[r+1];
  const u0=positions[p+2]*img.width,v0=positions[p+3]*img.height,u1=positions[q+2]*img.width,v1=positions[q+3]*img.height,u2=positions[r+2]*img.width,v2=positions[r+3]*img.height;
  const D=(u1-u0)*(v2-v0)-(u2-u0)*(v1-v0);if(Math.abs(D)<.001)return;
  const A=((x1-x0)*(v2-v0)-(x2-x0)*(v1-v0))/D,B=((y1-y0)*(v2-v0)-(y2-y0)*(v1-v0))/D,C=((u1-u0)*(x2-x0)-(u2-u0)*(x1-x0))/D,E=((u1-u0)*(y2-y0)-(u2-u0)*(y1-y0))/D;
  const X=x0-A*u0-C*v0,Y=y0-B*u0-E*v0,mx=(x0+x1+x2)/3,my=(y0+y1+y2)/3;
  ctx.save();ctx.beginPath();for(const [i,x,y] of [[0,x0,y0],[1,x1,y1],[2,x2,y2]]){const d=Math.hypot(x-mx,y-my)||1,px=x+(x-mx)*.48/d,py=y+(y-my)*.48/d;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.clip();
  ctx.transform(A,B,C,E,X,Y);ctx.drawImage(img,0,0);
  const shade=(positions[p+4]+positions[q+4]+positions[r+4])/3;if(Math.abs(shade-1)>.015){ctx.globalCompositeOperation='source-atop';ctx.fillStyle=shade<1?'rgba(26,20,15,'+((1-shade)*.94)+')':'rgba(255,248,229,'+((shade-1)*.75)+')';ctx.fillRect(0,0,img.width,img.height);}ctx.restore();
 }
 for(let j=0;j<NY;j+=2)for(let i=0;i<NX;i+=2){const p=pos(i,j),q=pos(i+2,j),r=pos(i,j+2),s=pos(i+2,j+2);tri(p,q,r);tri(q,s,r);}
}
function draw(p,flex,lift,priority){
 const card=p.card,mat=colors[card.note.type];if(!mat)return 'unsupported';
 try{
  const a=setup(card,p.w,p.h,priority);if(a==='busy')return 'busy';if(!a)return 'unsupported';
  const angle=p.r*Math.PI/180,x=(p.mx||0)*Math.cos(angle)+(p.my||0)*Math.sin(angle),y=-(p.mx||0)*Math.sin(angle)+(p.my||0)*Math.cos(angle);
  const result=vertices(a,p.anchor||{x:.5,y:.5},x,y,flex,lift);
  const edge=mat[4]*3.7*(p.w/250);
  if(renderer)glDraw(a,lift,edge,mat);else cpuDraw(a,lift,edge,mat);
  card.classList.add('is-meshing');p.meshInfo=result;return 'drawn';
 }catch(e){clear(card);console.warn('Shrike material fallback',e);return 'unsupported';}
}
window.ArchiveMesh={draw,clear,drop};
// Export pure geometry for the regression harness without requiring WebGL.
if(typeof module!=='undefined'&&module.exports)module.exports={vertices,positions,outlines,colors};
})();
