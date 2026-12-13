import assert from 'node:assert/strict'
import {chapters} from '../src/story.ts'

const state=(page,key)=>page.getAttribute('#lab','data-'+key)
const text=(page,id)=>page.textContent('#'+id)
const enabled=(page,id)=>page.getAttribute('#'+id,'aria-pressed')
const digits=async page=>Number(await page.inputValue('#remaining'))

// Drive the public chapter controls and RAF clock. No app state is injected.
// This run also tests a browser with no audio hardware or Web Audio API.
export async function silentClock(page){
  const now=new Date(2025,0,1)
  await page.clock.install({time:now})
  await page.clock.pauseAt(new Date(now.getTime()+2000))
  await page.addInitScript(()=>{
    Object.defineProperty(window,'AudioContext',{value:undefined})
    window.presentedFrames=0
    const proto=WebGL2RenderingContext.prototype
    const draw=proto.drawElements
    proto.drawElements=function(...args){
      if(this.canvas.id==='flow' && !this.getParameter(this.FRAMEBUFFER_BINDING))window.presentedFrames++
      return draw.apply(this,args)
    }
  })
}

export async function journey(page){
  const advance=async(ms=0)=>{
    if(ms)await page.clock.fastForward(ms)
    await page.clock.runFor(40)
  }
  const click=async id=>{
    await page.evaluate(id=>document.getElementById(id).click(),id)
    await advance()
  }
  async function shot(n,ms,cue){
    await advance(ms)
    assert.equal(await state(page,'chapter'),'0'+n)
    assert.equal(await text(page,'chapterName'),chapters[n-1].title)
    assert.equal(await text(page,'subtitle'),chapters[n-1].cues[cue].text)
    assert(await page.isVisible('#subtitle'))
  }
  await advance()
  await page.evaluate(()=>document.getElementById('begin').click())
  // Move off the opening button before the first lab frame. Hit testing
  // must not read a projection that doesn't exist yet.
  await page.mouse.move(2,page.viewportSize().height/2)
  await advance()
  await shot(1,890,0)
  assert.equal(await state(page,'audio'),'unavailable')
  assert.equal(await state(page,'speaking'),'false')
  assert.equal(await state(page,'phase'),'opening')
  assert.equal(await page.isDisabled('#voice'),true)
  assert.equal(await page.isDisabled('#music'),true)
  await shot(1,7500,2)
  await click('guidePause')
  const before=await text(page,'subtitle')
  await advance(10500)
  assert.equal(await state(page,'guide'),'paused')
  assert.equal(await text(page,'subtitle'),before)
  await click('guidePause')
  await shot(1,11900,5)
  assert.equal(await text(page,'width'),'1.00')
  // An ordinary chapter boundary advances automatically.
  await shot(2,2550,0)
  await shot(2,9700,3)
  assert.equal(await state(page,'outline'),'true')
  assert.equal(await page.getAttribute('#meters','data-spotlight'),'width')
  await shot(2,1600,3)
  assert.equal(await page.getAttribute('#meters','data-spotlight'),'swirl')
  assert.deepEqual(await page.locator('.ratio').allTextContents(),['0.316×','3.22×','0.334×'])
  await click('prevChapter')
  assert.equal(await state(page,'chapter'),'01')
  await click('nextChapter')
  await click('nextChapter')
  await shot(3,7400,2)
  assert.equal(await enabled(page,'world'),'true')
  assert.equal(await digits(page),2)
  await shot(3,7300,4)
  assert.equal(await enabled(page,'ride'),'true')
  assert.equal(await page.getAttribute('#meters','data-spotlight'),'energy')
  assert.deepEqual(await page.locator('.factors b').allTextContents(),['3.2%','10.4×','33.4%'])
  const lengths=await page.locator('.factors i').evaluateAll(els=>els.map(e=>{
    const bar=parseFloat(getComputedStyle(e,'::before').width)
    return bar/e.getBoundingClientRect().width
  }))
  for(const [i,expected] of [.03221,10.375/11,.3342].entries())assert(Math.abs(lengths[i]-expected)<.005)
  assert.equal(await text(page,'energyProof'),'0.03221 × 10.375 ≈ 0.334')
  await click('guidePause')
  assert(await page.isVisible('#energyLesson'),'Pausing should leave the arithmetic visible')
  await click('nextChapter')
  await shot(4,6050,2)
  assert.equal(await page.getAttribute('#meters','data-spotlight'),'')
  assert.equal(await page.isVisible('#energyLesson'),false)
  assert.equal(await enabled(page,'world'),'true')
  assert.equal(await enabled(page,'follow'),'true')
  assert.equal(await text(page,'magnification'),'10.0×')
  await shot(4,7300,4)
  assert.equal(await enabled(page,'follow'),'false')
  assert.equal(await text(page,'magnification'),'10.0×')
  await click('nextChapter')
  await shot(5,6700,2)
  assert.equal(await state(page,'mode'),'vertical')
  await shot(5,6200,4)
  assert.equal(await state(page,'mode'),'horizontal')
  assert.equal(await page.locator('#probes b').count(),2)
  assert.match(await text(page,'probes'),/5\.25×/)
  await click('nextChapter')
  for(const [stage,ms] of [1200,5300,3650,3800].entries()){
    await shot(6,ms,stage)
    assert.equal(await enabled(page,'stage'+stage),'true')
    assert(await page.isVisible('#pulse[open] #guidePause'))
  }
  await shot(6,4650,5)
  assert.equal(await page.getAttribute('#average','aria-checked'),'true')
  assert.equal(await text(page,'lensField'),'Net transport')
  // A lab control inside the modal must release the director, too.
  await click('fromSide')
  assert.equal(await state(page,'guide'),'interrupted')
  assert.equal(await enabled(page,'fromSide'),'true')
  assert(await page.isVisible('#pulse #guide'))
  await click('guide')
  assert.equal(await enabled(page,'fromTop'),'true')
  assert.equal(await page.getAttribute('#average','aria-checked'),'true')
  await click('nextChapter')
  assert.equal(await digits(page),0)
  await shot(7,7350,2)
  assert.equal(await page.isVisible('#pulse'),false)
  assert.equal(await enabled(page,'ride'),'true')
  const mid=await digits(page)
  assert(mid>1 && mid<3)
  assert(await page.isVisible('#lab.watch-world #inset'))
  await shot(7,9600,4)
  assert.equal(await digits(page),10)
  assert.equal(await text(page,'tau'),'10⁻¹²')
  assert.equal(await text(page,'magnification'),'100,000×')
  await click('nextChapter')
  await shot(8,1500,0)
  const count=()=>page.evaluate(()=>window.presentedFrames)
  const held=await count()
  assert(held>0,'A real frame reached the WebGL back buffer')
  const ink=()=>page.evaluate(()=>document.querySelector('#ink').toDataURL())
  const marks=await ink()
  await shot(8,5500,2)
  assert.equal(await count(),held,'Cutoff must stay still as the narration advances')
  assert(await ink()===marks,'Scale markers changed at the cutoff')
  await advance(18500)
  assert(await page.isVisible('#epilogue[open]'))
  assert.equal(await page.locator('#epilogue li').count(),4)
  assert.match(await page.textContent('#epilogue ol'),/ripples carry spin outward.*balance momentum/is)
  assert.deepEqual(await page.locator('.final-stats b').allTextContents(),['100,000×','120,000×','0.0017%'])
  assert(await page.locator('.afterword').evaluate(e=>e.scrollHeight<=e.clientHeight+1),'Desktop epilogue needs scrolling')
  assert.match(await page.textContent('.scope'),/normalized scaling predictions/)
  await click('replayGuide')
  await shot(1,1300,0)
  for(const id of ['finalMath','closeEnd','finish','Escape']){
    if(await state(page,'guide')==='off')await click('guide')
    await page.selectOption('#chapters','7')
    await advance()
    await click('nextChapter')
    if(id==='Escape'){await page.keyboard.press(id);await advance()}
    else await click(id)
    assert(!await page.isVisible('#epilogue[open]'))
    if(id==='finalMath'){
      assert(await page.isVisible('#notes[open]'))
      await click('closeNotes')
    }
    assert.equal(await state(page,'guide'),'off')
    assert.equal(await digits(page),10)
  }
  return {chapters:8,cutoffHoldSeconds:5.5}
}

// Observe native Web Audio scheduling without substituting fake nodes. A
// silent mock or a CSS-only toggle cannot satisfy these assertions.
export async function listen(page){
  await page.context().setOffline(true)
  await page.addInitScript(()=>{
    const log=window.soundEvents={clips:[],targets:[],rooms:[],oscillators:0,banks:[],cascades:0}
    const play=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      const b=this.buffer
      if(b?.duration>10)log.clips.push([b.duration,args[1],b.numberOfChannels])
      return play.apply(this,args)
    }
    const ramp=AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime=function(...args){
      if(args[2]===.055 || args[2]===.46 || args[2]===.135)log.targets.push([args[0],args[2]])
      return ramp.apply(this,args)
    }
    const voice=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){
      log.oscillators++
      const midi=69+12*Math.log2(this.frequency.value/440)
      if(this.type==='custom' && Math.abs(this.detune.value+2.8)<.001)log.banks.push(args[0])
      // The top D of the closing glass run is unique to the cadence.
      if(this.type==='sine' && Math.abs(midi-86)<.005)log.cascades++
      return voice.apply(this,args)
    }
    const buffer=BaseAudioContext.prototype.createBuffer
    BaseAudioContext.prototype.createBuffer=function(...args){
      const b=buffer.apply(this,args)
      if(b.numberOfChannels===2 && b.duration>4){
        setTimeout(()=>{
          const l=b.getChannelData(0),r=b.getChannelData(1)
          log.rooms.push([b.duration,l.some((v,i)=>Math.abs(v-r[i])>.015)])
        },50)
      }
      return b
    }
  })
}
export async function audioGuide(page,press){
  const say=()=>page.waitForSelector('#lab[data-audio=running][data-speaking=true]')
  assert.equal(await state(page,'audio'),'idle')
  assert.deepEqual(await page.evaluate(()=>window.soundEvents.clips),[])
  await press('begin')
  await say()
  assert.equal(await state(page,'ducking'),'true')
  await page.keyboard.press('n')
  await page.waitForSelector('#lab[data-speaking=false][data-ducking=false]')
  assert.equal(await enabled(page,'voice'),'false')
  assert.equal(await enabled(page,'music'),'true')
  assert(await page.isVisible('#subtitle'))
  await page.keyboard.press('u')
  await page.waitForSelector('#music[aria-pressed=false]')
  await page.waitForSelector('#lab[data-audio=suspended]')
  await press('voice')
  await say()
  assert.equal(await state(page,'ducking'),'false')
  await press('music')
  await page.waitForSelector('#lab[data-ducking=true]')
  await page.keyboard.press('g')
  await page.waitForSelector('#lab[data-guide=paused][data-speaking=false]')
  await page.keyboard.press('Space')
  await say()
  // Clicking, orbiting or zooming the fluid to examine it must keep narration playing.
  const box=await page.locator('#focus').boundingBox()
  await page.mouse.click(box.x+box.width*.5,box.y+box.height*.5)
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width*.62,box.y+box.height*.68,{steps:5})
  await page.mouse.up()
  await page.mouse.wheel(0,-160)
  await page.waitForTimeout(120)
  assert.equal(await state(page,'guide'),'playing')
  assert.equal(await state(page,'speaking'),'true')
  await press('nextChapter')
  await say()
  assert.equal(await state(page,'chapter'),'02')
  const events=await page.evaluate(()=>window.soundEvents)
  assert(events.clips.length>=4)
  const [start,resume]=events.clips
  assert(start[2]===1 && Math.abs(start[0]-chapters[0].seconds)<.1)
  assert(resume[1]>start[1]+.3,'Re-enabled voice must seek to the playing caption')
  assert(Math.abs(events.clips.at(-1)[0]-chapters[1].seconds)<.1)
  assert(events.oscillators>=18,'Expected strings, pedal, texture and harmonic oscillators')
  assert(events.rooms.some(([seconds,stereo])=>stereo && Math.abs(seconds-4.7)<.01))
  assert(events.targets.some(([gain,tc])=>Math.abs(20*Math.log10(gain)+8)<.01 && tc===.055))
  assert(events.targets.some(([gain,tc])=>gain===1 && tc===.46))
  await press('exitGuide')
  assert.equal(await state(page,'speaking'),'false')
  assert.equal(await state(page,'ducking'),'false')
  return events
}

export async function freeCadence(page,press){
  await press('exploreFree')
  await press('music')
  await page.waitForSelector('#lab[data-audio=running]')
  const track=page.locator('#remaining')
  await track.focus()
  for(let i=0;i<9;i++){
    await page.keyboard.press('Shift+ArrowRight')
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)))
  }
  assert.equal(await digits(page),9)
  await page.waitForFunction(()=>window.soundEvents.banks.length>=2)
  const {banks,cascades}=await page.evaluate(()=>window.soundEvents)
  assert.equal(cascades,0)
  for(let i=1;i<banks.length;i++)assert(banks[i]-banks[i-1]>=2.39,'Stacked lab chords during fast scrub')
  await page.keyboard.press('End')
  await page.waitForSelector('#lab[data-phase=cutoff]')
  assert.equal(await page.evaluate(()=>window.soundEvents.cascades),1)
  await press('volume')
  await press('world')
  assert.equal(await page.evaluate(()=>window.soundEvents.cascades),1,'Redraw replayed the cascade')
  await track.focus()
  await page.keyboard.press('Shift+ArrowLeft')
  await page.waitForSelector('#lab[data-phase=paused]')
  assert.equal(await digits(page),9)
  await press('step')
  await page.waitForSelector('#lab[data-phase=cutoff]')
  assert.equal(await page.evaluate(()=>window.soundEvents.cascades),2,'A fresh arrival by step must resolve')
  return {arrivals:2,firstDwell: banks[1]-banks[0]}
}

// The lens has its own playback clock. A live change to reduced motion
// must also stop the partially obscured free-lab scene under the dialog.
export async function lensMotion(page,press){
  const canvas=()=>page.locator('#pulseCanvas').evaluate(c=>c.toDataURL())
  const frozen=async()=>{
    const first=await canvas()
    await page.waitForTimeout(480)
    assert(first===await canvas(),'Paused mean transport changed')
  }
  await press('exploreFree')
  await press('lens')
  await press('average')
  await page.waitForTimeout(530)
  assert.equal(await text(page,'lensField'),'Net transport')
  const first=await canvas()
  await page.waitForTimeout(325)
  assert(first!==await canvas(),'Averaged flow should travel when playing')
  await press('pulsePlay')
  await frozen()
  await press('fromSide')
  assert.match(await page.getAttribute('#pulseCanvas','aria-label'),/opposite radial directions/)
  await frozen()
  await press('pulsePlay')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('#pulsePlay[aria-label="Play pulse"]')
  await frozen()
  await press('closePulse')
  await page.waitForSelector('#lab[data-phase=paused]')
  const saved=await digits(page)
  await page.waitForTimeout(1000)
  assert.equal(await digits(page),saved)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await press('play')
  await page.waitForSelector('#lab[data-phase=playing]')
}

export async function takeover(page,press,clear){
  await press('begin')
  await page.waitForSelector('#cover[hidden]',{state:'attached'})
  await page.selectOption('#chapters','2')
  await page.waitForSelector('#lab[data-chapter="03"]')
  const range=page.locator('#remaining'),box=await range.boundingBox()
  await page.mouse.move(box.x+10,box.y+box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x+8+.64*(box.width-16),box.y+box.height/2,{steps:6})
  assert.equal(await state(page,'guide'),'interrupted')
  assert.deepEqual(await range.boundingBox(),box,'The native track moved during a drag')
  await page.mouse.up()
  await page.waitForTimeout(140)
  assert(Math.abs(await digits(page)-6.4)<.05)
  assert.equal(await text(page,'guideLabel'),'Resume Guide')
  await clear(page)
  await press('guide')
  assert.equal(await state(page,'chapter'),'03')
  assert(await digits(page)<2.01)
  const {x,y,width,height}=await page.locator('#focus').boundingBox()
  const magBefore=await text(page,'magnification')
  // Clicking, orbiting and zooming the fluid keep the guide running without snapping back.
  await page.mouse.click(x+width*.5,y+height*.5)
  await page.mouse.move(x+width*.5,y+height*.5)
  await page.mouse.down()
  await page.mouse.move(x+width*.6,y+height*.75,{steps:6})
  await page.mouse.up()
  await page.mouse.wheel(0,-240)
  await page.waitForTimeout(160)
  assert.equal(await state(page,'guide'),'playing')
  assert.notEqual(await text(page,'magnification'),magBefore)
  const zoomedMag=await text(page,'magnification')
  await page.waitForTimeout(160)
  assert.equal(await text(page,'magnification'),zoomedMag)
  await page.keyboard.press('0')
  await page.waitForTimeout(100)
  assert.equal(await state(page,'guide'),'playing')
  await page.keyboard.press('2')
  await page.waitForSelector('#lab[data-guide=interrupted][data-mode=vertical]')
  await press('guide')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#lab[data-guide=interrupted]')
  assert(!await page.isVisible('#subtitle'))
}

export async function touchGuide(page,press,clear){
  await press('exploreFree')
  assert.equal(await state(page,'guide'),'off')
  assert.equal(await enabled(page,'music'),'false')
  await press('voice')
  await press('guide')
  await page.waitForSelector('#lab[data-guide=playing][data-audio=running]')
  assert.equal(await enabled(page,'voice'),'false')
  assert.equal(await state(page,'speaking'),'false')
  await press('voice')
  await page.waitForSelector('#lab[data-speaking=true][data-ducking=true]')
  await clear(page)
  await press('guidePause')
  assert.equal(await state(page,'guide'),'paused')
  await page.evaluate(()=>{document.documentElement.requestFullscreen=undefined})
  await press('full')
  await page.waitForSelector('#lab.focus-mode.guided')
  for(const [width,height] of [[390,844],[844,390],[594,368],[382,580]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(140)
    await clear(page)
    for(const id of ['subtitle','guidePause','chapters','voice','music','exitGuide','full']){
      assert(await page.isVisible('#'+id),id+' missing in guided fullscreen')
    }
  }
  await press('full')
  await press('nextChapter')
  await page.waitForSelector('#lab[data-chapter="02"]')
  for(const [width,height] of [[390,844],[844,390],[382,580],[594,368]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(150)
    await clear(page)
    const ring=await page.locator('#remaining').boundingBox()
    await page.touchscreen.tap(ring.x+8+.75*(ring.width-16),ring.y+ring.height*.5)
    await page.waitForSelector('#lab[data-guide=interrupted]')
    assert(Math.abs(await digits(page)-7.5)<.13,'Slider tap landed at '+await digits(page))
    await clear(page)
    await press('guide')
    assert.equal(await state(page,'chapter'),'02')
  }
  await page.selectOption('#chapters','5')
  await page.waitForSelector('#pulse[open] #guidePause')
  await clear(page)
  await press('music')
  assert.equal(await enabled(page,'music'),'false')
  await press('average')
  assert.equal(await state(page,'guide'),'interrupted')
  await press('guide')
  assert.equal(await state(page,'chapter'),'06')
  await press('exitGuide')
  assert(!await page.isVisible('#pulse'))
  await clear(page)
  await page.setViewportSize({width:390,height:844})
  await press('guide')
  await page.selectOption('#chapters','7')
  await press('nextChapter')
  await clear(page)
  await press('replayGuide')
  assert.equal(await state(page,'chapter'),'01')
  await press('exitGuide')
  assert.equal(await state(page,'speaking'),'false')
}
