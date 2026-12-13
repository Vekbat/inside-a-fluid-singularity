import first from '../assets/voice/01.mp3'
import second from '../assets/voice/02.mp3'
import third from '../assets/voice/03.mp3'
import fourth from '../assets/voice/04.mp3'
import fifth from '../assets/voice/05.mp3'
import sixth from '../assets/voice/06.mp3'
import seventh from '../assets/voice/07.mp3'
import eighth from '../assets/voice/08.mp3'
import { master, Music, type SoundField } from './music.ts'

const clips = [first, second, third, fourth, fifth, sixth, seventh, eighth]

class Narrator {
  private readonly c:AudioContext
  private readonly input:BiquadFilterNode
  private readonly sound:(speaking:boolean)=>void
  private cache = new Map<number,AudioBuffer | 'loading' | 'unavailable'>()
  private source?:AudioBufferSourceNode
  private fade?:GainNode
  private index=-1
  private start=0
  private speaking=false
  constructor(c:AudioContext, destination:AudioNode, sound:(speaking:boolean)=>void){
    this.c=c
    this.sound=sound
    const high=this.input=c.createBiquadFilter()
    high.type='highpass'
    high.frequency.value=72
    high.Q.value=.63
    const presence=c.createBiquadFilter()
    presence.type='peaking'
    presence.frequency.value=2900
    presence.gain.value=1.65
    presence.Q.value=.86
    const glue=c.createDynamicsCompressor()
    glue.threshold.value=-18
    glue.knee.value=9
    glue.ratio.value=1.65
    glue.attack.value=.012
    glue.release.value=.16
    const level=c.createGain()
    level.gain.value=1.22
    high.connect(presence).connect(glue).connect(level).connect(destination)
  }
  prepare(index:number){
    if(!clips[index] || this.cache.has(index))return
    // The bytes are already in the document. Do not fetch even a data URL.
    this.cache.set(index,'loading')
    const bytes=Uint8Array.from(atob(clips[index].split(',')[1]),s=>s.charCodeAt(0))
    this.c.decodeAudioData(bytes.buffer).then(
      decoded=>this.cache.set(index,decoded),
      ()=>this.cache.set(index,'unavailable'),
    )
  }
  private setSpeaking(value:boolean){
    if(this.speaking===value)return
    this.speaking=value
    this.sound(value)
  }
  stop(){
    if(!this.source)return
    const t=this.c.currentTime
    this.fade!.gain.setTargetAtTime(0,t,.005)
    this.source.stop(t+.025)
    this.source=undefined
    this.index=-1
    this.setSpeaking(false)
  }
  sync(index:number,seconds:number){
    if(this.index!==index)this.stop()
    this.prepare(index)
    const buffer=this.cache.get(index)
    if(!buffer || typeof buffer==='string')return buffer!=='unavailable'
    if(seconds<-.18 || seconds>=buffer.duration) { this.stop(); return true }
    const now=this.c.currentTime
    // The caption clock survives interrupted audio hardware, muted sections,
    // pausing, chapter jumps and a slow first decode.
    if(index===this.index && Math.abs(now-this.start-seconds)<.22){
      if(seconds>=0)this.setSpeaking(true)
      return true
    }
    this.stop()
    // Schedule from sample zero during the lead-in. The audio clock can
    // start the first word even if the next rendered frame is late.
    const at=now+Math.max(0,-seconds)
    const source=this.source=this.c.createBufferSource()
    const fade=this.fade=this.c.createGain()
    fade.gain.setValueAtTime(0,at)
    fade.gain.linearRampToValueAtTime(1,at+.012)
    source.buffer=buffer
    source.connect(fade).connect(this.input)
    source.onended=()=>{
      if(this.source!==source)return
      this.source=undefined
      this.index=-1
      this.setSpeaking(false)
    }
    this.index=index
    this.start=now-seconds
    if(seconds>=0)this.setSpeaking(true)
    source.start(at,Math.max(0,seconds))
    this.prepare(index+1)
    // Keep the two adjacent clips for stepping back and forth on phones.
    for(const key of this.cache.keys()) if(Math.abs(key-index)>1)this.cache.delete(key)
    return true
  }
}

export class Soundtrack {
  voice=true
  music=false
  private musicChosen=false
  private c?:AudioContext
  private bus?:AudioNode
  private score?:Music
  private narrator?:Narrator
  private awake=false
  private speaking=false
  private unavailable=false
  private suspended=0
  private readonly root:HTMLElement

  constructor(root:HTMLElement){ this.root=root;this.status() }

  // Called synchronously within the trusted tap/key activation, before any
  // async decoding. Free exploration starts silently unless music was chosen.
  unlock(guided=false,chapter=0){
    if(this.unavailable)return
    if(guided && !this.musicChosen)this.music=true
    if(!this.music && !(this.voice && guided))return
    try {
      if(!this.c){
        this.c=new AudioContext()
        this.bus=master(this.c)
        this.c.onstatechange=()=>this.status()
      }
      if(this.c.state!=='running') this.c.resume().catch(()=>this.status())
      if(!this.narrator && this.voice && guided){
        this.narrator=new Narrator(this.c,this.bus!,on=>{
          this.speaking=on
          this.score?.duck(on)
          this.status()
        })
      }
      if(guided && this.voice)this.narrator?.prepare(chapter)
      if(!this.score && this.music) this.score=new Music(this.c,this.bus!)
    } catch {
      this.unavailable=true
      this.voice=this.music=false
      this.narrator?.stop()
      this.score?.setEnabled(false)
    }
    this.status()
  }
  private status(){
    this.root.dataset.audio=this.unavailable?'unavailable':this.c?.state??'idle'
    this.root.dataset.speaking=String(this.speaking)
    this.root.dataset.ducking=String(this.speaking && this.music)
  }
  toggleMusic(guided:boolean){
    if(this.unavailable)return
    this.musicChosen=true
    this.music=!this.music
    this.unlock(guided,-1)
    this.score?.duck(this.speaking)
  }
  toggleVoice(guided:boolean){
    if(this.unavailable)return
    this.voice=!this.voice
    if(!this.voice)this.narrator?.stop()
    this.unlock(guided,-1)
  }
  chime(){this.score?.step()}
  sync(field:SoundField, audible:boolean, index:number, seconds:number, event=false){
    const c=this.c
    if(!c) return
    const speaking=audible && this.voice && index>=0
    const playing=audible && this.music
    if(this.awake!==(playing || speaking)){
      this.awake=playing || speaking
      clearTimeout(this.suspended)
      if(this.awake && c.state==='suspended')c.resume().catch(()=>this.status())
      if(!this.awake)this.suspended=window.setTimeout(()=>c.suspend().catch(()=>{}),350)
    }
    this.score?.setEnabled(playing)
    if(speaking && this.narrator){
      const mode=this.narrator.sync(index,seconds)?'recording':'captions'
      if(this.root.dataset.voice!==mode)this.root.dataset.voice=mode
    } else this.narrator?.stop()
    if(playing)this.score?.update(field,event,index,seconds)
  }
}
