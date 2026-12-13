import chapters from './assets/voice/cues.json' with { type: 'json' }
import { END, H, LN10, clamp, omega, smooth, scales } from './model.ts'
import { DEFAULT } from './geometry.ts'
import { FOLLOW_STOP, type Playback } from './control.ts'
import type { Lens } from './lens.ts'
import { byId, spotlight } from './interface.ts'
import { icon } from './icons.ts'
import type { Soundtrack } from './audio/voice.ts'

export { chapters }
export const LEAD=.72, TAIL=.82
export const duration=(i:number)=>LEAD+chapters[i].seconds+TAIL
const flightStart=2*LN10
const flightEnd=flightStart+FOLLOW_STOP
// The probe dots move by Ω(r) × Δ(exp(hs))/h. In the comparison shot
// choose the elapsed model time so the outer dot makes exactly one lap.
const pairStart=flightEnd+.72
const outerRadius=.92
const sliceEnd=Math.log(Math.exp(H*pairStart)+2*Math.PI*H/omega(outerRadius))/H
const number=(i:number)=>String(i+1).padStart(2,'0')

export function sentence(i:number,t:number) {
  const lines=chapters[i].cues
  const next=lines.findIndex(line=>line.at>t)
  return lines[next<0?lines.length-1:Math.max(0,next-1)].text
}

// A sentence can compare two quantities. Change the light at the spoken
// clause boundary, leaving the final takeaway lit until the cut.
export function metricCue(i:number,t:number) {
  const at=(line:number)=>chapters[i].cues[line].at
  if(i===1){
    if(t>=at(4))return 'energy'
    if(t>=at(3)+1.6)return 'swirl'
    if(t>=at(2))return 'width'
  }
  if(i===2){
    if(t>=at(7))return 'energy'
    if(t>=at(6)+2.15)return 'width'
    if(t>=at(4)+3.48)return 'swirl'
    if(t>=at(4))return 'energy'
    if(t>=at(1) && t<at(3))return 'width'
  }
  return ''
}

// Every shot is a function of elapsed narration time. Resuming after a
// manual edit, seeking a chapter and playing through yield the same pose.
export function direct(p:Playback, i:number, seconds:number, freeCamera=false, freeZoom=false) {
  const f=p.scene
  const t=Math.max(0,seconds)
  const at=(line:number)=>chapters[i].cues[line].at
  const u=clamp(t/chapters[i].seconds)
  const move=(a:number,b:number)=>p.reduced?Number(t>=(a+b)/2):smooth(a,b,t)
  if(i===0){
    f.intro=p.reduced?1:clamp(t/(at(5)+2))
    if(!freeCamera)f.yaw=DEFAULT.yaw-(p.reduced?0:.56*(1-u))
  }
  if(i===1 || i===2){
    const start=i===1?0:LN10
    const step=i===1?move(at(1)+.45,at(2)-.25):move(at(1)+.45,at(2)-.5)
    f.previous=step>0?start:null
    f.s=start+LN10*step
    if(!freeCamera)f.yaw=DEFAULT.yaw+(p.reduced?0:.39*(i===1?u:1-u))
    if(i===2){
      // Return the world ruler to 1× before the second step. The plunge
      // back in magnifies both axes equally and lands on the Ride ruler.
      const out=move(.1,at(1))
      const back=move(at(3),at(4)-.4)
      f.camera=out===0 || back===1?'ride':'world'
      if(!freeZoom || back===1)f.worldZoom=back===1?1:Math.exp((1-out)*LN10*.5+back*f.s*.5)
    }
  }
  if(i===3){
    // The last quarter of the table contains most of the vertical climb.
    // Overlap smooth ramps so the parcel never stops at the throat.
    const flight=p.reduced ? (t<at(2)?0:t<at(3)?.5:1) : t>=at(4)?1:
      .49*smooth(at(1)-.2,at(2)+1.67,t)+.455*smooth(at(2)+.02,at(3)-.25,t)
        +.055*smooth(at(3)-.85,at(4),t)
    f.s=flightStart+flight*FOLLOW_STOP
    p.followComplete=flight>=1
  }
  if(i===4){
    f.mode=t<at(3)?'vertical':'horizontal'
    const pair=at(4)-.16
    f.s=t<pair ? flightEnd+(pairStart-flightEnd)*move(0,pair)
      : pairStart+(sliceEnd-pairStart)*move(pair,at(5)+.8)
    if(t>=at(3)+.56 && !f.probes.length)f.probes.push({r:.28,angle:f.yaw+2.82})
    if(t>=pair && f.probes.length===1)f.probes.push({r:outerRadius,angle:f.yaw-.33})
  }
  if(i===5)f.s=sliceEnd
  if(i===6){
    // Replay the ten decades from τ₀. The 1× World inset is still a
    // resolvable disk when the narration calls attention to the crosshair.
    const plunge=p.reduced ? (t>=at(4)?1:t>=at(3)?.56:t>=at(2)?.23:0)
      : smooth(at(1)-.58,at(4)-.3,t)**1.42
    f.s=END*plunge
    if(!p.reduced && !freeCamera){
      f.yaw=DEFAULT.yaw+1.12*Math.sin(Math.PI*plunge)
      f.pitch=DEFAULT.pitch+.28*Math.sin(Math.PI*plunge)
    }
  }
  if(i===7)f.s=END
}

export function lensTime(t:number,reduced:boolean){
  const times=chapters[5].cues
  const knots=[0,2.7,7.2,10.8,13.4,15.8,18.7]
  const line=times.findIndex(cue=>cue.at>t)
  const i=line<0?times.length-1:Math.max(0,line-1)
  const span=clamp((t-times[i].at)/((times[i+1]?.at??chapters[5].seconds)-times[i].at))
  return reduced ? [1,6.65,8.8,12.3,13,14,15][i]
    : knots[i]+((knots[i+1]??21.5)-knots[i])*span
}

export class Story {
  index=-1
  active=false
  playing=false
  elapsed=0
  private last=0
  private chimed=false
  private freeCamera=false
  private freeZoom=false
  private readonly lab=byId('lab')
  private readonly dock=byId('guideDock')
  private readonly select=byId<HTMLSelectElement>('chapters')
  private readonly line=byId('subtitle')
  private readonly p:Playback
  private readonly lens:Lens
  private readonly sound:Soundtrack
  private readonly refresh:()=>void
  private readonly finish:()=>void

  constructor(p:Playback,lens:Lens,sound:Soundtrack,refresh:()=>void,finish:()=>void){
    this.p=p
    this.lens=lens
    this.sound=sound
    this.refresh=refresh
    this.finish=finish
    this.select.replaceChildren(...chapters.map((c,i)=>new Option(number(i)+' · '+c.title,String(i))))
    this.select.onchange=()=>this.go(Number(this.select.value))
    const delta=scales(LN10)
    const volume=delta.width**2*delta.height, squared=delta.swirl**2
    byId('energyProof').textContent=volume.toFixed(5)+' × '+squared.toFixed(3)+' ≈ '+delta.energy.toFixed(3)
    // Each amber block is one whole multiple. The two continuous tracks
    // share a 0–100% scale, relative to the preceding tenfold step.
    const factor=(id:string,value:number,units=1)=>{
      const label=byId(id)
      label.textContent=units===1?(value*100).toFixed(1)+'%':value.toFixed(1)+'×'
      label.parentElement!.style.setProperty('--amount',100*value/units+'%')
    }
    factor('volumeShare',volume)
    factor('speedSquared',squared,11)
    factor('energyShare',delta.energy)
    const end=scales(END)
    byId('narrower').textContent=Math.round(1/end.width).toLocaleString('en-US')+'×'
    byId('faster').textContent=Number(end.swirl.toPrecision(2)).toLocaleString('en-US')+'×'
    byId('remainingEnergy').textContent=(100*end.energy).toFixed(4)+'%'
    this.controls()
  }
  get seconds(){return this.elapsed-LEAD}
  get chapter(){return this.active?this.index:-1}

  go(i:number, resume=false){
    if(i>=chapters.length){
      this.p.seek(END)
      Object.assign(this.p.scene,DEFAULT)
      // Release the audio clock to the lab while the outgoing instruments
      // are still in their last positions under the modal. Reconfigure
      // the controls when it closes, without flashing the lab controls.
      this.active=this.playing=false
      this.index=-1
      this.lab.dataset.guide='ended'
      this.finish()
      this.refresh()
      return
    }
    this.index=Math.max(0,i)
    this.sound.unlock(true,this.index)
    this.active=true
    this.playing=true
    this.last=performance.now()
    this.freeCamera=false
    this.freeZoom=false
    if(!resume)this.elapsed=0
    this.chimed=resume && this.seconds>chapters[this.index].cues[2].at-.48
    this.p.seek(this.index===3?flightStart:0)
    Object.assign(this.p.scene,DEFAULT,{probes:[],ringHover:false})
    this.p.stepMode='volume'
    if(this.index===3)this.p.follow()
    this.p.playing=false
    if(this.index===5) {
      if(!this.lens.active)this.lens.open(this.p.reduced)
      this.lens.playing=false
      this.lens.side=false
    } else if(this.lens.active)this.lens.dialog.close()
    this.controls()
    this.pose()
    this.refresh()
  }
  toggle(){
    if(!this.active)this.go(Math.max(0,this.index),this.index>=0)
    else {
      this.playing=!this.playing
      this.last=performance.now()
      if(this.playing)this.sound.unlock(true,this.index)
      this.controls()
      this.refresh()
    }
  }
  inspect(zoom=false){
    if(!this.active)return
    if(zoom)this.freeZoom=true
    else this.freeCamera=true
  }
  resetView(){
    this.freeCamera=false
    this.freeZoom=false
    if(this.active)this.pose()
  }
  leave(forget=false){
    this.active=this.playing=false
    if(forget)this.index=-1
    this.controls()
    this.refresh()
  }
  private controls(){
    const lab=this.lab
    lab.classList.toggle('guided',this.active)
    lab.dataset.chapter=this.active?number(this.index):''
    lab.dataset.guide=this.playing?'playing':this.active?'paused':this.index>=0?'interrupted':'off'
    this.lens.dialog.classList.toggle('guided',this.active && this.index===5)
    this.dock.hidden=this.line.hidden=!this.active
    byId('guide').hidden=this.active
    byId('exitGuide').hidden=!this.active
    const label=this.index<0?'Guide':'Resume Guide'
    byId('guideLabel').textContent=label
    byId('guide').setAttribute('aria-label',label)
    byId('guide').title=label+' (G)'
    if(!this.active){
      spotlight('')
      lab.classList.remove('watch-world')
      lab.style.removeProperty('--scene-opacity')
      byId('energyLesson').hidden=true
      return
    }
    const name=chapters[this.index].title
    this.select.value=String(this.index)
    byId('chapterNo').textContent=number(this.index)+' / 08'
    byId('chapterName').textContent=name
    this.select.title=name+' · Choose a chapter'
    const play=byId('guidePause')
    play.innerHTML=icon(this.playing?'pause':'play')
    play.setAttribute('aria-label',this.playing?'Pause guide':'Resume guide')
    play.title=(this.playing?'Pause':'Resume')+' (Space)'
    byId('prevChapter').setAttribute('aria-label',this.index?'Previous chapter':'Restart chapter')
    const end=this.index===chapters.length-1
    byId('nextChapter').setAttribute('aria-label',end?'Show epilogue':'Next chapter')
    byId('nextChapter').title=end?'Show epilogue':'Next chapter'
  }
  private pose(){
    const i=this.index,t=this.seconds
    direct(this.p,i,t,this.freeCamera,this.freeZoom)
    spotlight(metricCue(i,t))
    this.lab.classList.toggle('watch-world',i===6 && t>=chapters[6].cues[2].at-.5 && t<chapters[6].cues[3].at)
    // Dip just the illustration through darkness when the section changes.
    // Keep the text, clock and touch controls steady throughout the cut.
    if(!this.p.reduced && (i===3 || i===4)){
      const toCut=i===3 ? duration(3)-this.elapsed
        : Math.min(this.elapsed,Math.abs(t-chapters[4].cues[3].at))
      this.lab.style.setProperty('--scene-opacity',String(.1+.9*smooth(0,.41,toCut)))
    }else this.lab.style.removeProperty('--scene-opacity')
    if(i===5){
      this.lens.time=lensTime(t,this.p.reduced)
      this.lens.average=t>=chapters[5].cues[4].at+1.25
      const begin=chapters[5].cues[4].at+1.25
      this.lens.mix=this.p.reduced?Number(this.lens.average):smooth(begin,begin+.57,t)
    }
    if((i===1 || i===2) && !this.chimed && this.p.scene.s>=i*LN10-.001){
      this.chimed=true
      this.sound.chime()
    }
    byId('energyLesson').hidden=!(i===2 && t>=chapters[2].cues[4].at)
    const text=sentence(i,t)
    if(this.line.textContent!==text)this.line.textContent=text
    this.dock.style.setProperty('--progress',(this.elapsed/duration(i)*100).toFixed(2)+'%')
  }
  tick(now:number){
    if(!this.playing)return
    this.elapsed+=Math.max(0,now-this.last)*.001
    this.last=now
    if(this.elapsed>=duration(this.index))this.go(this.index+1)
    else this.pose()
  }
}
