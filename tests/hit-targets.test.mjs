import test from 'node:test'
import assert from 'node:assert/strict'
import { gestures, Playback } from '../src/control.ts'
import { DEFAULT, getView, insideRing, project } from '../src/geometry.ts'
import { ANNULUS } from '../src/model.ts'

function view(width,height,focusHeight,settings={}) {
  const box={left:0,top:(height-focusHeight)/2,width,height:focusHeight}
  return getView({...DEFAULT,mode:'horizontal',...settings},0,box,false,width,height)
}

// Route a rounded touch and its mouse hover through the same handlers as the app.
function surfaceFor(main) {
  const p=new Playback(true)
  p.switchMode('horizontal')
  p.camera(main.camera)
  p.zoom(main.zoom)
  const surface={setPointerCapture(){},addEventListener(){},classList:{toggle(){}}}
  let opens=0
  gestures(surface,p,()=>({main}),()=>{},()=>opens++)
  function tap(radius) {
    const event={button:0,pointerId:1,clientX:Math.round(main.cx+radius*main.radius),clientY:Math.round(main.cy)}
    surface.onpointermove({...event,pointerType:'mouse'})
    const hovered=p.scene.ringHover
    surface.onpointerdown(event)
    surface.onpointerup(event)
    return {hovered,opens}
  }
  return {tap,scene:p.scene}
}

for(const [width,height,focusHeight,outer] of [[594,368,211,.97],[382,580,219,1]]) {
  test(`horizontal probes at ${outer}R avoid the lens at ${width}×${height}`,()=>{
    const main=view(width,height,focusHeight)
    const {tap,scene}=surfaceFor(main)
    for(const radius of [.88,outer]){
      assert.deepEqual(tap(.27),{hovered:false,opens:0})
      assert.deepEqual(tap(radius),{hovered:false,opens:0})
      assert.equal(scene.probes.length,2)
      assert(Math.abs(scene.probes[1].r-radius)*main.radius<=1)
    }
    assert.deepEqual(tap(1.25),{hovered:true,opens:1})
    assert.equal(scene.probes.length,2)
  })
}

test('a rounded core edge and the surrounding ring stay distinct across angles and zoom',()=>{
  for(const zoom of [.42,.55,1,1.22,4.75]){
    for(const v of [view(382,580,219,{rideZoom:zoom}),view(1440,900,580,{rideZoom:zoom})]){
      for(let i=0;i<64;i++){
        for(const r of [0,.97,1,1.25,2]){
          const q=project(v,r,i*Math.PI/32,0)
          assert.equal(insideRing(v,Math.round(q.x),Math.round(q.y),ANNULUS),r===1.25)
        }
      }
    }
  }
})

test('a tap on a tiny disk recovers the ride view',()=>{
  const {tap,scene}=surfaceFor(view(382,580,219,{camera:'world',worldZoom:.42}))
  scene.rideZoom=.5
  assert.deepEqual(tap(1),{hovered:false,opens:0})
  assert.equal(scene.camera,'ride')
  assert.equal(scene.rideZoom,1)
  assert.equal(scene.probes.length,0)
})

test('oblique and vertical projections retain their ring targets',()=>{
  for(const mode of ['volume','vertical']){
    const v=view(382,580,219,{mode})
    for(const angle of [v.yaw,v.yaw+Math.PI]){
      const q=project(v,1.25,angle,0)
      assert(insideRing(v,q.x,q.y,ANNULUS))
    }
  }
})
