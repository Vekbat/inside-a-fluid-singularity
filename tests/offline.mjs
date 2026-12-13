// Real wall-clock run. Copy only the standalone file, turn networking off
// and observe the public UI and native Web Audio nodes without seeking.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {copyFile,mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {webkit} from 'playwright'
import {chapters,LEAD,duration} from '../src/story.ts'
import {themes} from '../src/audio/music.ts'
import {listen} from './guided.mjs'

const out=new URL('../test-output/offline/',import.meta.url)
const dist=new URL('./dist/',out),file=new URL('index.html',dist)
await mkdir(dist,{recursive:true})
await copyFile(new URL('../index.html',import.meta.url),file)
assert.deepEqual(await readdir(dist),['index.html'])
const bundle=createHash('sha256').update(await readFile(file)).digest('hex')
const browser=await webkit.launch()
try{
  const viewport={width:390,height:844}
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2})
  const issues=[]
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,250))})
  page.on('pageerror',e=>issues.push(String(e)))
  page.on('request',r=>{if(r.url()!==file.href && !r.url().startsWith('data:'))issues.push(r.url().slice(0,100))})
  await listen(page)
  await page.addInitScript(()=>{
    const events=window.performanceLog={notes:[],voice:[],decode:[],gain:[]}
    const chapter=()=>Number(document.getElementById('lab')?.dataset.chapter)
    const decode=BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData=function(...args){
      const event={start:performance.now()}
      events.decode.push(event)
      return decode.apply(this,args).then(b=>{
        event.ready=performance.now()
        event.duration=b.duration
        return b
      })
    }
    const play=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration>10)events.voice.push({chapter:chapter(),time:performance.now(),at:args[0],offset:args[1],now:this.context.currentTime})
      return play.apply(this,args)
    }
    const start=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){
      const midi=69+12*Math.log2(this.frequency.value/440)
      events.notes.push({chapter:chapter(),at:args[0]??this.context.currentTime,midi:+midi.toFixed(3),type:this.type,cents:+this.detune.value.toFixed(2)})
      return start.apply(this,args)
    }
    const target=AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime=function(...args){
      const [value,at,tc]=args
      if([.055,.46,.135].includes(tc))events.gain.push({chapter:chapter(),value,at,tc})
      return target.apply(this,args)
    }
  })
  await page.goto(file.href)
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  await page.exposeFunction('chapterProgress',i=>console.log('Started chapter',i))
  await page.evaluate(()=>{
    const lab=document.querySelector('#lab'),cap=document.querySelector('#subtitle')
    const log=window.tourLog={trace:[],errors:[],frames:0,over250:0,maxFrame:0,ducked:[]}
    let last='',previous=0
    const observe=t=>{
      const ch=lab.dataset.chapter
      if(ch && ch+cap.textContent!==last){
        last=ch+cap.textContent
        if(log.trace.at(-1)?.chapter!==ch)window.chapterProgress(ch)
        const r=cap.getBoundingClientRect()
        log.trace.push({chapter:ch,caption:cap.innerText,t})
        if(!cap.innerText || !r.height || r.width<100 || r.bottom>innerHeight || r.top<0)log.errors.push(['lost caption',ch,t])
      }
      if(lab.dataset.ducking==='true' && !log.ducked.includes(ch))log.ducked.push(ch)
      if(previous>0){
        log.maxFrame=Math.max(log.maxFrame,t-previous)
        if(t-previous>250)log.over250++
      }
      previous=t
      log.frames++
      if(document.querySelector('#epilogue').open){
        log.end=t
        log.duckAtEnd=lab.dataset.ducking
        log.cutoff=document.getElementById('tau').textContent
        return
      }
      requestAnimationFrame(observe)
    }
    document.getElementById('begin').addEventListener('click',()=>{
      log.begin=performance.now()
      requestAnimationFrame(observe)
    },{capture:true})
  })
  await page.locator('#begin').tap()
  await page.waitForFunction(()=>window.tourLog.end,null,{timeout:218000})
  await page.waitForTimeout(1600)
  const log=await page.evaluate(()=>({...window.tourLog,sound:window.soundEvents,...window.performanceLog,renderer:document.getElementById('flow').dataset.pipeline}))
  const voices=log.voice
  Object.assign(log,{bundle,issues,viewport,engine:'WebKit '+browser.version(),isolated:true,offline:true,
    seconds:(log.end-log.begin)/1000,expected:chapters.reduce((t,_,i)=>t+duration(i),0)})
  const save=()=>writeFile(new URL('tour.json',out),JSON.stringify(log,null,2))
  await save()
  assert.deepEqual(issues,[])
  assert.deepEqual(log.errors,[])
  assert.deepEqual(log.trace.map(row=>row.caption),chapters.flatMap(c=>c.cues.map(cue=>cue.text)))
  assert.equal(log.ducked.length,8)
  assert.equal(log.duckAtEnd,'false')
  assert.equal(log.cutoff,'10⁻¹²')
  assert(Math.abs(log.seconds-log.expected)<3)
  assert.equal(voices.length,8,'Expected one continuous recording per chapter')
  assert(voices.every(v=>v.offset===0),'Each clip should start on sample zero')
  log.maxDrift=0
  for(const [i,ch] of chapters.entries()){
    assert(Math.abs(log.sound.clips[i][0]-ch.seconds)<.1)
    const lines=log.trace.filter(row=>Number(row.chapter)===i+1)
    for(const [j,row] of lines.entries())if(j>0){
      const drift=Math.abs((row.t-lines[0].t)/1000-LEAD-ch.cues[j].at)
      log.maxDrift=Math.max(log.maxDrift,drift)
    }
  }
  log.firstDecodeMs=log.decode[0].ready-log.decode[0].start
  log.firstScheduledLeadMs=(voices[0].at-voices[0].now)*1000
  assert(log.firstScheduledLeadMs>0 && voices[0].time>log.decode[0].ready)
  const notes=i=>log.notes.filter(n=>n.chapter===i)
  const banks=i=>notes(i).filter(n=>n.type==='custom' && n.cents===-2.8)
  const plunge=banks(7)
  log.plunge=plunge.map(n=>({midi:n.midi,seconds:n.at-voices[6].at}))
  assert.deepEqual(plunge.map(n=>n.midi),[50,46,45,50])
  for(let i=1;i<plunge.length;i++)assert(plunge[i].at-plunge[i-1].at>3.6)
  assert(!notes(7).some(n=>n.type==='custom' && n.midi===66),'Major third during plunge')
  assert.equal(banks(8).length,1)
  log.resolution=banks(8)[0].at-voices[7].at
  assert(Math.abs(log.resolution-chapters[7].cues[3].at)<.18)
  log.melodies={}
  for(const i of [1,4,8]){
    const melody=notes(i).filter(n=>n.type==='custom' && [0,-9].includes(n.cents))
    log.melodies[i]=melody.map(n=>({midi:n.midi,seconds:n.at-voices[i-1].at}))
    assert.deepEqual(melody.map(n=>n.midi),themes[i-1].notes)
  }
  const release=log.gain.findLast(g=>g.value===1 && g.tc===.135)
  assert(release)
  const cascade=notes(8).filter(n=>n.at>=release.at && n.type==='sine')
  const keys=cascade.filter((n,i)=>i%4===0)
  log.cascade=keys.map(n=>({midi:n.midi,afterRelease:n.at-release.at}))
  assert.deepEqual(keys.map(n=>n.midi),[38,50,57,66,73,76,81,86])
  assert(log.cascade[0].afterRelease>=.31)
  assert.equal(banks(0).length,0,'The free lab must inherit the ringing final chord')
  await save()
  console.log('PASS uninterrupted WebKit offline tour',JSON.stringify({bundle,seconds:log.seconds,cues:log.trace.length,frames:log.frames,maxDrift:log.maxDrift,firstDecodeMs:log.firstDecodeMs,firstScheduledLeadMs:log.firstScheduledLeadMs,plunge:log.plunge,resolution:log.resolution,cascade:log.cascade}))
}finally{await browser.close()}
