import test from 'node:test'
import assert from 'node:assert/strict'
import { H, HALF_HEIGHT, scales, field, advance, omega, swirl, sample, LN10, pathThrough, END, ANNULUS } from '../src/model.ts'
import { getView, DEFAULT, project, insideRing, positionProbe } from '../src/geometry.ts'
import { Playback, FOLLOW_STOP, START_TIME } from '../src/control.ts'
import { followPosition } from '../src/illustration.ts'
import { components, flux, oscillation, pulseAt } from '../src/pulses.ts'
import { reading, timeString, ruler } from '../src/format.ts'
import { makeSeeds } from '../src/seeds.ts'

function near(a,b,tol=1e-10){
  assert(Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-10),a+' vs '+b)
}
const box={left:300,top:80,width:800,height:580}
const camera=(s,name='ride',view={})=>getView({...DEFAULT,camera:name,...view},s,box,false,1400,900)
test('permitted h and all four powers, including energy = volume × squared speed',()=>{
  assert(H>0 && H<.01)
  const first=scales(0)
  assert.deepEqual(first,{tau:.01,width:1,height:1,swirl:1,energy:1,aspect:1})
  for(let i=0;i<=1000;i++){
    const s=END*i/1000, q=Math.exp(-s)
    const v=scales(s)
    near(v.tau, .01*q)
    near(v.width, q**.5)
    near(v.height, q**.492)
    near(v.swirl, q**-.508)
    near(v.energy, q**.476)
    near(v.energy,v.width*v.width*v.height*v.swirl*v.swirl)
    near(v.aspect,v.height/v.width)
    const next=scales(s+LN10)
    near(next.width/v.width,.31622776601683794)
    near(next.height/v.height,.3221068791283434)
    near(next.swirl/v.swirl,3.221068791283435)
    near(next.energy/v.energy,.3341950400261142)
  }
  near(scales(END).tau,1e-12)
  near(scales(END).aspect,1.202264434617413)
  assert.equal(timeString(0),'10⁻²')
  assert.equal(timeString(END),'10⁻¹²')
  assert.equal(reading(scales(END).energy),'1.74·10⁻⁵')
})

test('illustrative field is regular on axis, biased up, enters radially and exits at each pole',()=>{
  for(let z=-3;z<3;z+=.025){
    assert.equal(swirl(0,z),0)
    near(field(0,z).radial,0)
  }
  for(const r of [.001,.1,.25,.5,.9,1,1.2]){
    assert(field(r,0).radial<0)
    assert(field(r,0).axial>0)
    assert(field(r,-.04).axial<0)
    assert(field(r,1.2).radial>0)
    assert(omega(r)>omega(r+.1))
    assert(field(r,.4).axial>-field(r,-.4).axial)
  }
  for (const r of [2.1,3,7]){
    near(field(r,.5).radial,0)
    near(field(r,-.5).axial,0)
    near(omega(r,.61),omega(r,0))
  }
})
test('instantaneous cylindrical divergence is zero to finite-difference error',()=>{
  const dr=1e-5
  let residual=0
  for(let r=.04;r<2.2;r+=.063)for(let z=-1.3;z<1.4;z+=.079){
    const radial=x=>x*field(x,z).radial
    const div=(radial(r+dr)-radial(r-dr))/(r*2*dr) + (field(r,z+dr).axial-field(r,z-dr).axial)/(2*dr)
    residual=Math.max(residual,Math.abs(div))
  }
  assert(residual<1e-7,String(residual))
})
test('same magnification on all axes, fixed world and shrinking world radius',()=>{
  for(const pitch of [0,.34,.63,1.4]){
    const initial=camera(0,'world',{pitch})
    for (let s=0;s<=END;s+=.05){
      const world=camera(s,'world',{pitch}), ride=camera(s,'ride',{pitch})
      near(world.unit,initial.unit)
      near(ride.radius,initial.radius)
      near(ride.mag,1/scales(s).width)
      for(const v of [world,ride]){
        const side=project(v,1,v.yaw,0),up=project(v,0,0,1)
        near((v.cy-up.y)/Math.cos(pitch)/(side.x-v.cx),HALF_HEIGHT*scales(s).aspect,1e-7)
        assert.deepEqual(ruler(world.unit,74),ruler(initial.unit,74))
      }
    }
  }
  assert(camera(END,'world').radius<.01)
})
test('hit tests work on the projected annulus and recover tapped radii after rotating',()=>{
  for(const yaw of [-2.8,-1,0,3.2]){
    const v=camera(7,'ride',{yaw})
    for(let i=0;i<100;i++){
      const a=i/50*Math.PI
      const p=project(v,ANNULUS,a,0)
      assert(insideRing(v,p.x,p.y,ANNULUS))
      const h=camera(7,'ride',{yaw,mode:'horizontal'})
      const q=project(h,.63,a,0)
      near(positionProbe(h,q.x,q.y).r,.63)
      assert.equal(positionProbe(h,h.cx+.5,h.cy-.5).r,0)
    }
    assert(!insideRing(v,v.cx,v.cy,ANNULUS))
  }
})
test('tracked path runs out of the shrinking core and retraces exactly',()=>{
  const first=followPosition(camera(0,'world'),0,0)
  const end=followPosition(camera(FOLLOW_STOP,'world'),0,FOLLOW_STOP)
  assert(end.y<first.y-80)
  assert.equal(JSON.stringify(end),JSON.stringify(followPosition(camera(FOLLOW_STOP,'world'),0,FOLLOW_STOP)))
  assert(scales(FOLLOW_STOP).width<.5)
  const branch=pathThrough(.195,1)
  const p=sample(branch,2.07+FOLLOW_STOP)
  assert(p.z>1.5 && p.r<.24)
  const a=sample(branch,2)
  const b=sample(branch,2+1/128)
  const advanced=advance(a,2,1/128)
  near(advanced.r,b.r)
  near(advanced.z,b.z)
  near(advanced.angle,b.angle)
})
test('path lookup data are finite and reflect the actual swirl law',()=>{
  const bank=makeSeeds()
  assert(bank.data.every(Number.isFinite))
  assert(bank.radial.every(Number.isFinite))
  assert(bank.rows.every(x=>x.duration>2 && x.duration<6))
  assert(bank.seeds.length>=1500)
})
test('opening, jump, zoom, pause, replay and exact finite cutoff',()=>{
  const p=new Playback(false)
  p.tick(START_TIME*.7);assert(p.scene.intro>0&&p.scene.intro<1);assert.equal(p.scene.s,0)
  p.toggle()
  const before=p.scene.intro
  p.tick(1)
  assert.equal(p.scene.intro,before)
  p.step()
  p.tick(.6)
  assert.equal(p.scene.previous,0);near(p.scene.s,LN10)
  assert(!p.moving)
  p.step();p.step();p.tick(.6)
  near(p.scene.s,3*LN10);near(p.scene.previous,2*LN10)
  p.zoom(3.6);near(p.scene.rideZoom,3.6)
  p.swap();near(p.scene.worldZoom,1)
  p.seek(8*LN10)
  p.toggle();p.tick(30)
  assert(p.cutoff);assert(!p.moving)
  p.rotate(20,80);p.zoom(1.5)
  assert.equal(p.scene.s,END);assert(p.scene.yaw!==DEFAULT.yaw)
  p.toggle();assert.equal(p.scene.s,0);assert(p.moving)
  p.seek(END-.0001)
  p.step();p.tick(.6);assert(p.cutoff);assert(!p.moving)
})
test('tracking freezes the framing and switches back cleanly including at cutoff',()=>{
  const p=new Playback(false)
  for(const start of [0,LN10*4,END]){
    p.seek(start)
    p.follow()
    const s0=p.scene.s, frozenZoom=p.scene.worldZoom
    near(frozenZoom,Math.exp(.5*s0))
    p.tick(4)
    near(p.scene.worldZoom,frozenZoom)
    assert(!p.followComplete)
    p.tick(7)
    assert(p.followComplete)
    assert(!p.moving)
    near(p.scene.s-s0,FOLLOW_STOP)
    p.follow()
    near(p.scene.s,s0)
    p.release()
    assert.equal(p.scene.follow,null)
    near(p.scene.worldZoom,1)
  }
})
test('pulse fluctuations vanish on averaging, both fluxes survive with the correct family signs',()=>{
  assert(pulseAt(.1).strength<.01)
  assert(pulseAt(6.8).strength>.99)
  assert(pulseAt(9.9).strength<.02)
  assert(pulseAt(10).waveCount>pulseAt(5).waveCount)
  for(const family of [-1,1]){
    for(const t of [.3,2.7,6.7,8.4,12,34]){
      const pulse=pulseAt(t)
      const n=512, mean=[0,0,0,0,0]
      for(let j=0;j<n;++j){
        const {radial:r,around:a,along:z}=components(oscillation(pulse,family,.27,2*Math.PI*j/n,.6)*pulse.strength,family)
        ;[r,a,z,r*a,r*z].forEach((v,i)=>mean[i]+=v/n)
      }
      for(const m of mean.slice(0,3)) assert(Math.abs(m)<1e-12)
      const result=flux(pulse.strength,family)
      near(mean[3],result.angular)
      near(mean[4],result.axial)
      assert(result.angular>0 && result.axial*family>0)
    }
  }
})

test('exact slider endpoints take priority over rounding a nearby tracer frame',()=>{
  const p=new Playback(true)
  for(const edge of [0,END]){
    // A flight that misses the endpoint by less than half a slider increment.
    const start=edge===0 ? .0006 : END-FOLLOW_STOP-.0006
    p.seek(start)
    p.follow()
    p.scrub(edge)
    assert.equal(p.scene.s,edge)
    assert.equal(p.cutoff,edge===END)
    assert.equal(p.scene.follow,null)

    // Keep the parcel selected when the endpoint really is on its path.
    p.seek(edge)
    p.follow()
    p.scrub(edge)
    assert.equal(p.scene.s,edge)
    assert.notEqual(p.scene.follow,null)
    assert.equal(p.followComplete,edge===END)
  }
})

test('scrubbing within a tracked trajectory preserves the starting frame',()=>{
  const p=new Playback(true)
  p.seek(8)
  p.follow()
  p.tick(4)
  p.scrub(8.35)
  assert(!p.moving)
  near(p.scene.follow,8)
  near(p.scene.worldZoom,Math.exp(4))
  p.scrub(8+FOLLOW_STOP)
  assert(p.followComplete)
  p.scrub(8.22)
  assert(!p.followComplete)
  p.scrub(3)
  assert.equal(p.scene.follow,null)
  assert.equal(p.scene.camera,'ride')
  near(p.scene.worldZoom,1)
})
