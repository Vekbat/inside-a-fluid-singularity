import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {chapters, direct, duration, lensTime, metricCue, sentence} from '../src/story.ts'
import {Playback, FOLLOW_STOP} from '../src/control.ts'
import {END, H, LN10, omega, scales} from '../src/model.ts'
import {DEFAULT,getView} from '../src/geometry.ts'
import {followPosition, scaleRings} from '../src/illustration.ts'
import {pulseAt} from '../src/pulses.ts'
import {DUCK, harmony, themes} from '../src/audio/music.ts'

test('the light follows each spoken quantity, then clears away',()=>{
  const cues=(i,times)=>times.map(t=>metricCue(i,t))
  assert.deepEqual(cues(1,[0,5.3,8.5,10,13.2]),['','width','width','swirl','energy'])
  assert.deepEqual(cues(2,[2,5.7,9,12.3,16,20,22.4,24.4]),['width','width','','energy','swirl','swirl','width','energy'])
  for(const i of [0,3,4,5,6,7])assert.equal(metricCue(i,14),'')
})

test('the plunge holds four harmonies, reserving the major third for the singularity line',()=>{
  for(const reduced of [false,true]){
    const p=new Playback(reduced), changes=[]
    for(let ms=0;ms<=chapters[6].seconds*1000;ms+=10){
      const t=ms/1000
      direct(p,6,t)
      const chord=harmony(p.scene,6,t)
      if(chord!==changes.at(-1)?.chord)changes.push({chord,t})
    }
    assert.deepEqual(changes.map(c=>c.chord),['minor9','flat6','overA','suspended'])
    for(let i=1;i<changes.length;i++)assert(changes[i].t-changes[i-1].t>3.7)
    assert.equal(p.scene.s,END)
    const resolve=chapters[7].cues[3]
    assert.match(resolve.text,/singularity/)
    assert.equal(harmony(p.scene,7,resolve.at-.001),'suspended')
    assert.equal(harmony(p.scene,7,resolve.at),'major9')
    assert.equal(harmony(p.scene,-1,0),'major9')
  }
  assert.deepEqual(themes[0].notes,[50,57,53,52,50])
  assert.deepEqual(themes[3].notes,themes[0].notes.map(n=>n+12))
  assert.deepEqual(themes[7].notes,[62,69,66,64,74])
  assert.equal(themes[7].times[2],chapters[7].cues[3].at)
})

test('the drop leaves the throat and climbs high before the fourth caption',()=>{
  const p=new Playback(false)
  p.seek(2*LN10)
  p.follow()
  const f=p.scene,cues=chapters[3].cues
  const altitude=t=>{
    direct(p,3,t)
    const view=getView(f,f.s,{left:200,top:80,width:880,height:540},false,1280,800)
    return (view.cy-followPosition(view,f.follow,f.s-f.follow).y)/view.radius
  }
  assert(Math.abs(altitude(cues[2].at))<.15)
  assert(altitude(cues[3].at-.4)>1.5)
  assert(altitude(cues[3].at)>1.55)
  let last=f.follow
  for(let t=0;t<13;t+=.016){
    direct(p,3,t)
    assert(f.s>=last-1e-12 && f.s<=f.follow+FOLLOW_STOP)
    last=f.s
  }
  assert.equal(p.followComplete,true)
})

test('eight voice recordings and the matching cue table are fully offline',async()=>{
  const read=path=>readFile(new URL('../'+path,import.meta.url))
  const html=String(await read('index.html'))
  const mp3s=[...html.matchAll(/data:audio\/mpeg;base64,([\w+/=]+)/g)].map(m=>Buffer.from(m[1],'base64'))
  assert.equal(chapters.length,8)
  assert.equal(mp3s.length,chapters.length)
  assert(!html.includes('speechSynthesis'))
  let seconds=0
  for(const [i,chapter] of chapters.entries()){
    const source=await read('src/assets/voice/'+String(i+1).padStart(2,'0')+'.mp3')
    assert(mp3s.some(clip=>clip.equals(source)),'missing inlined bytes for '+chapter.title)
    // MPEG-2 Layer III, 48 kb/s, 24 kHz, mono. Each 576-sample frame is 144 bytes.
    assert.equal(source.length,Math.round(chapter.seconds*6000))
    for(let n=0;n<source.length;n+=144){
      assert.equal(source[n],255)
      assert.equal(source[n+1]&254,242)
      assert.equal(source[n+2]>>2,0x19)
      assert.equal(source[n+3]>>6,3)
    }
    assert(chapter.cues.length>=4)
    let previous=-1
    for(const {at,text} of chapter.cues){
      assert(at>previous && at<chapter.seconds)
      assert.equal(sentence(i,at),text)
      previous=at
    }
    assert.equal(sentence(i,-.7),chapter.cues[0].text)
    assert.equal(sentence(i,duration(i)),chapter.cues.at(-1).text)
    seconds+=duration(i)
  }
  assert(seconds>=150 && seconds<=210)
  assert.equal(Math.round(20*Math.log10(DUCK)),-8)
})

test('the director uses the lab clock, a fixed-scale flight and the actual two-probe profile',()=>{
  for(const reduced of [false,true]){
    const p=new Playback(reduced)
    const f=p.scene
    direct(p,0,0)
    assert.equal(f.intro,Number(reduced))
    direct(p,0,chapters[0].seconds)
    assert.equal(f.intro,1)
    direct(p,1,8)
    assert.equal(f.s,LN10)
    assert.equal(f.previous,0)
    direct(p,2,7)
    assert.equal(f.camera,'world')
    assert.equal(f.worldZoom,1)
    assert.equal(f.s,2*LN10)
    assert.equal(f.previous,LN10)
    direct(p,2,14)
    assert.equal(f.camera,'ride')
    p.follow()
    const zoom=f.worldZoom
    assert(Math.abs(zoom-10)<1e-10)
    direct(p,3,6)
    assert.equal(f.camera,'world')
    assert(f.s>f.follow && f.s<f.follow+FOLLOW_STOP)
    direct(p,3,14)
    assert.equal(f.worldZoom,zoom)
    assert.equal(f.s,f.follow+FOLLOW_STOP)
    assert(p.followComplete)
    p.release()
    assert.equal(f.worldZoom,1)
    direct(p,4,7)
    assert.equal(f.mode,'vertical')
    direct(p,4,chapters[4].cues[4].at-.16)
    const startLap=f.s
    direct(p,4,14)
    assert.equal(f.mode,'horizontal')
    assert.equal(f.probes.length,2)
    assert(Math.abs(omega(f.probes[0].r)/omega(f.probes[1].r)-5.25)<.01)
    direct(p,4,chapters[4].seconds)
    const turns=(Math.exp(H*f.s)-Math.exp(H*startLap))*omega(f.probes[1].r)/(2*Math.PI*H)
    assert(Math.abs(turns-1)<1e-10)
    const lastComparison=f.s
    direct(p,5,5)
    assert.equal(f.s,lastComparison)
    assert.deepEqual([1,6,9,13,21].map(t=>pulseAt(lensTime(t,reduced)).stage),[0,1,2,3,3])
    direct(p,6,0)
    assert.equal(f.s,0,'Replay the full interval for the plunge')
    let previous=f.s
    for(let t=0;t<25;t+=.1){
      direct(p,6,t)
      assert(f.s>=previous && f.s<=END)
      previous=f.s
    }
    assert.equal(f.s,END)
    direct(p,7,2)
    assert.equal(f.s,END)
    assert(Math.abs(1/scales(f.s).width-100000)<1e-7)
    assert(scales(f.s).energy*100<.002)
  }
})

test('plunge guides are fixed world distances and expand continuously in Ride only',()=>{
  const box={left:150,top:90,width:680,height:480}
  const view=(s,settings={},mini=false)=>getView({...DEFAULT,...settings},s,box,mini,1000,800)
  const s=LN10*4.99
  const rings=scaleRings(view(s))
  assert(rings.length>=2)
  for(const ring of rings){
    const q=scaleRings(view(s+.02*LN10)).find(n=>n.i===ring.i)
    assert(q)
    assert(Math.abs(q.radius/ring.radius-10**.01)<1e-12)
  }
  assert.deepEqual(scaleRings(view(s,{camera:'world'})),[])
  assert.deepEqual(scaleRings(view(s,{mode:'horizontal'})),[])
  assert.deepEqual(scaleRings(view(s,{camera:'world'},true)),[])
})

test('examining the fluid keeps the viewer camera angle and zoom while the director advances',()=>{
  const p=new Playback(false)
  const f=p.scene
  direct(p,1,3)
  p.rotate(90,-40)
  p.zoom(1.5)
  const {yaw,pitch,rideZoom}=f
  direct(p,1,9,true,true)
  assert.equal(f.yaw,yaw)
  assert.equal(f.pitch,pitch)
  assert.equal(f.rideZoom,rideZoom)
  assert.equal(f.s,LN10)
  direct(p,2,7)
  assert.equal(f.camera,'world')
  p.zoom(1.6)
  const wz=f.worldZoom
  direct(p,2,8.5,true,true)
  assert.equal(f.worldZoom,wz)
  direct(p,6,12)
  p.rotate(-60,30)
  const plungeYaw=f.yaw, plungePitch=f.pitch
  direct(p,6,15,true,true)
  assert.equal(f.yaw,plungeYaw)
  assert.equal(f.pitch,plungePitch)
  assert(f.s>0)
})
