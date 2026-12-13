// Compare identical performances through the real compressor, filters and
// stereo room. Only the voice ducking differs between the two renders.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {END} from '../src/model.ts'
import {chapters} from '../src/story.ts'
import {themes} from '../src/audio/music.ts'
const out=new URL('../test-output/offline/',import.meta.url)
await mkdir(out,{recursive:true})
const lib=await build({entryPoints:['src/audio/music.ts'],format:'iife',globalName:'audio',bundle:true,write:false})
const browser=await chromium.launch()
try{
  const page=await browser.newPage({offline:true})
  await page.addScriptTag({content:lib.outputFiles[0].text})
  const result=await page.evaluate(async({end,chapter,times})=>{
    const rate=48000
    const field={s:end,intro:1,tracer:null,ring:false,average:false}
    const render=async(duck,lab=false)=>{
      const ctx=new OfflineAudioContext(2,rate*(lab?6:28),rate)
      const score=new audio.Music(ctx,audio.master(ctx))
      score.setEnabled(true)
      score.update(field,true,lab?-1:7,0)
      if(duck)score.duck(true)
      // Advance past note lookahead boundaries and change harmony on its
      // spoken cue. All suspends align to native 128-sample rendering blocks.
      const changes=lab?[]:[...times.map(t=>t-.05),chapter.cues[3].at,chapter.seconds,chapter.seconds+.82].sort((a,b)=>a-b)
      const events=changes.map(t=>ctx.suspend(t).then(()=>{
        if(t===chapter.seconds)score.duck(false)
        score.update(field,true,t>chapter.seconds?-1:7,t)
        return ctx.resume()
      }))
      const [buffer]=await Promise.all([ctx.startRendering(),...events])
      score.setEnabled(false)
      return buffer
    }
    const measure=(b,start,stop)=>{
      const db=v=>+(20*Math.log10(v)).toFixed(3)
      const l=b.getChannelData(0),r=b.getChannelData(1)
      const first=Math.round(rate*start),last=Math.round(rate*stop)
      let peak=0,squares=0,side=0
      for(let i=first;i<last;i++){
        peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
        squares+=(l[i]**2+r[i]**2)*.5
        side+=((l[i]-r[i])*.5)**2
      }
      return {rms:db(Math.sqrt(squares/(last-first))),peak:db(peak),side:db(Math.sqrt(side/(last-first)))}
    }
    const natural=await render(false),guided=await render(true),lab=await render(false,true)
    const t=chapter.seconds
    const windows={}
    for(const [name,a,b] of [['suspension',2,5.5],['major',9.474,12.474],['lastLine',18.371,t-.04],['release',t+.32,t+.46],['epilogue',t+.82,t+4.5]]){
      const reference=measure(natural,a,b),underVoice=measure(guided,a,b)
      windows[name]={from:a,to:b,reference,guided:underVoice,deltaDb:+(underVoice.rms-reference.rms).toFixed(3)}
    }
    return {rate,channels:2,windows,whole:measure(guided,0,28),freeLab:measure(lab,0,6)}
  },{end:END,chapter:chapters[7],times:themes[7].times})
  await writeFile(new URL('score.json',out),JSON.stringify(result,null,2))
  for(const [name,window] of Object.entries(result.windows))console.log(name,window.guided,'Δ dB',window.deltaDb)
  for(const name of ['suspension','major','lastLine'])assert(Math.abs(result.windows[name].deltaDb+8)<.03)
  assert(Math.abs(result.windows.epilogue.deltaDb)<.04)
  assert(result.windows.epilogue.guided.rms>result.windows.lastLine.guided.rms+6)
  for(const mix of [result.whole,result.freeLab]){
    assert(mix.peak<-.1 && mix.peak>-35)
    assert(mix.side>-55)
  }
  console.log('PASS offline score',result.whole,'free-lab finale',result.freeLab)
}finally{await browser.close()}
