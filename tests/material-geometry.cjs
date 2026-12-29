const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const world={window:{},Image:class{},module:{exports:{}}}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../archive-mesh.js'),'utf8'),world)
const {vertices,positions}=world.module.exports
const plane={w:260,h:154,pad:70},anchor={x:.25,y:.5}
const p=(i,j)=>(j*29+i)*5
const checkAnchor=()=>{
 const k=p(7,11)
 assert.ok(Math.abs(positions[k]-(plane.pad+plane.w*anchor.x))<.0001)
 assert.ok(Math.abs(positions[k+1]-(plane.pad+plane.h*anchor.y))<.0001)
 assert.ok(Array.from(positions).every(Number.isFinite))
}
const rest=vertices(plane,anchor,0,0,.96,0)
assert.equal(rest.maxDelta,0);checkAnchor()
const quote=vertices(plane,anchor,1.4,-1.1,.96,24);checkAnchor()
const memo=vertices(plane,anchor,1.4,-1.1,.51,22);checkAnchor()
const tag=vertices(plane,anchor,1.4,-1.1,.12,18);checkAnchor()
assert.ok(quote.maxDelta>memo.maxDelta&&memo.maxDelta>tag.maxDelta&&tag.maxDelta>0)
console.log('PASS continuous mesh holds the anchor and distinguishes material stiffness')
for(const [x,y] of [[0,1.7],[0,-1.7],[1.7,0],[-1.7,0],[50,-50]]) {
 const result=vertices(plane,anchor,x,y,.96,28)
 checkAnchor();assert.ok(result.turn<=1.65)
}
console.log('PASS mesh bends in every direction with bounded curvature and finite vertices')
