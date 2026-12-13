import { END, clamp, scales, seedRandom } from '../model.ts'
import chapters from '../assets/voice/cues.json' with { type: 'json' }

export interface SoundField {
  s: number
  intro: number
  tracer: number | null
  ring: boolean
  average: boolean
}

// The low D pedal continues through the changes of harmony. Reserve F♯
// (the major third) and C♯ (the major seventh) for the resolution.
const chords = {
  minor9: [50,57,65,72,76], dorian: [50,55,59,65,69], openC: [48,55,62,64,69],
  flat6: [46,53,62,69,72], minor7: [50,57,62,65,72], cMajor7: [48,55,59,62,67],
  openD: [50,57,64,69,76], overA: [45,57,62,67,76], suspended: [50,57,64,67,74,81],
  major9: [50,57,66,73,76,81],
}
type Chord = keyof typeof chords
const labChords: Chord[] = ['minor9','dorian','openC','flat6','minor7','cMajor7','openD']
const plunge=chapters[6].cues, finale=chapters[7], flight=chapters[3].cues
// The same five-note contour in three registers/colours. Times are in
// narration seconds, so a pause or a late chapter entry cannot shift them.
export const themes:Partial<Record<number, {times:number[], notes:number[]}>>={
  0:{times:[1.32,3.5,5.97,7.53,9.71],notes:[50,57,53,52,50]},
  3:{times:[flight[1].at,flight[2].at,6.05,7.68,flight[3].at],notes:[62,69,65,64,62]},
  7:{times:[finale.cues[2].at-.4,7.53,finale.cues[3].at,finale.cues[4].at,finale.cues[5].at],notes:[62,69,66,64,74]},
}

export function harmony(field:SoundField, chapter:number, seconds:number):Chord{
  if(field.ring)return field.average?'openD':'dorian'
  // Use the spoken beats, independent of the camera's accelerating zoom
  // and of the discrete poses in reduced motion. Minimum dwell is 3.75 s.
  if(chapter===6)return seconds<plunge[2].at?'minor9':seconds<plunge[3].at?'flat6':
    seconds<plunge[4].at-.3?'overA':'suspended'
  if(chapter===7)return seconds<finale.cues[3].at?'suspended':'major9'
  if(field.s>=END-1e-8)return 'major9'
  if(field.tracer!==null)return 'openC'
  return labChords[Math.min(6,Math.floor(clamp(field.s/END)*7.4))]
}
const note = (midi:number) => 440 * 2 ** ((midi - 69) / 12)
const pedal = note(38)
export const DUCK = 10 ** (-8 / 20)

function gain(c:BaseAudioContext, amount:number, into:AudioNode | AudioParam) {
  const node = c.createGain()
  node.gain.value = amount
  if (into instanceof AudioParam) node.connect(into)
  else node.connect(into)
  return node
}
function wave(c:BaseAudioContext, partials:number[]) {
  return c.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0,...partials]))
}
function oscillator(c:BaseAudioContext, frequency:number, output:AudioNode, color?:PeriodicWave) {
  const tone = c.createOscillator()
  if (color) tone.setPeriodicWave(color)
  tone.frequency.value = frequency
  tone.connect(output)
  return tone
}

// Stereo early reflections followed by individually diffused, darkening
// tails. Build once after a user gesture. No downloaded impulse response.
function observatory(c:BaseAudioContext) {
  const rand = seedRandom(8351)
  const impulse = c.createBuffer(2, Math.ceil(c.sampleRate * 4.7), c.sampleRate)
  for (let channel=0;channel<2;channel++){
    const out=impulse.getChannelData(channel)
    let low=0
    for(let i=0;i<out.length;i++){
      const t=i/c.sampleRate - .026
      if (t<0) continue
      const n=rand()*2-1
      low+=(n-low)*(.38/(1+3*t))
      out[i]=low * Math.exp(-1.42*t) * Math.min(1,t*18)
    }
    for(const t of [.028,.041,.053,.087,.113,.165]){
      out[Math.round(c.sampleRate*(t+rand()*.008))]=1.8+rand()
    }
  }
  const space=c.createConvolver()
  space.buffer=impulse
  return space
}

export function master(c:BaseAudioContext) {
  const limiter=c.createDynamicsCompressor()
  limiter.threshold.value=-7
  limiter.knee.value=5
  limiter.ratio.value=14
  limiter.attack.value=.003
  limiter.release.value=.27
  limiter.connect(c.destination)
  return limiter
}

export class Music {
  private readonly output: GainNode
  private readonly narration: GainNode
  private readonly mix: GainNode
  private readonly strings: PeriodicWave
  private readonly horn: PeriodicWave
  private readonly warmth: BiquadFilterNode
  private readonly bed: GainNode
  private readonly current: BiquadFilterNode
  private readonly air: GainNode
  private readonly thread: OscillatorNode
  private readonly flight: GainNode
  private readonly fifth: OscillatorNode
  private readonly beating: GainNode
  private readonly c: BaseAudioContext
  private bank?: {tones: OscillatorNode[], level: GainNode}
  private chord?:Chord
  private chordAt=-Infinity
  private pendingLabChord?:Chord
  private chapter=-1
  private seconds=-1
  private cadence=false
  private accents: GainNode
  private beat=0
  private nextNote=0
  private lastUpdate=-1
  private resolution=false
  private enabled=false
  private timer?:number
  private speaking=false
  private depth=0

  constructor(c:BaseAudioContext, destination:AudioNode){
    this.c=c
    this.output=gain(c,0,destination)
    this.narration=gain(c,1,this.output)
    this.mix=gain(c,.79,this.narration)
    this.accents=gain(c,1,this.mix)
    const space=observatory(c)
    this.mix.connect(space)
    space.connect(gain(c,.53,this.narration))
    this.warmth=c.createBiquadFilter()
    this.warmth.type='lowpass'
    this.warmth.Q.value=-2
    this.warmth.frequency.value=500
    this.bed=gain(c,.5,this.mix)
    this.warmth.connect(this.bed)
    this.strings=wave(c,[1,.48,.34,.19,.22,.12,.084,.058,.066,.03,.028,.012])
    this.horn=wave(c,[1,.52,.24,.12,.043,.026,.012])
    const cello=wave(c,[1,.59,.24,.39,.23,.11,.07,.11,.03,.06,.025])
    const sub=oscillator(c,pedal/2,gain(c,.064,this.bed))
    const bow=oscillator(c,pedal,gain(c,.069,this.warmth),cello)
    const vibrato=oscillator(c,4.61,gain(c,2.7,bow.detune))
    const breath=oscillator(c,.085,gain(c,53,this.warmth.frequency))
    for(const tone of [sub,bow,vibrato,breath]) tone.start()

    const mist=c.createBuffer(1,Math.ceil(c.sampleRate*3.7),c.sampleRate)
    const samples=mist.getChannelData(0),rand=seedRandom(9307)
    for(let i=0;i<samples.length;i++) samples[i]=rand()*2-1
    const source=c.createBufferSource()
    source.buffer=mist
    source.loop=true
    this.current=c.createBiquadFilter()
    this.current.type='bandpass'
    this.current.Q.value=2.8
    this.air=gain(c,.025,this.mix)
    source.connect(this.current).connect(this.air)
    source.start()

    this.flight=gain(c,0,this.mix)
    this.thread=oscillator(c,pedal*3,this.flight,wave(c,[1,.26,.13,.08]))
    this.thread.start()
    this.beating=gain(c,0,this.mix)
    this.fifth=oscillator(c,pedal*3+1.1,this.beating)
    oscillator(c,pedal*2,this.beating).start()
    oscillator(c,pedal*3,this.beating).start()
    this.fifth.start()
  }

  setEnabled(on:boolean){
    if(this.enabled===on) return
    this.enabled=on
    this.output.gain.setTargetAtTime(on?.84:0,this.c.currentTime,on?.34:.035)
    if(on){
      this.nextNote=this.c.currentTime+.42
      this.timer=window.setInterval(()=>this.phrase(),300)
    } else {
      clearInterval(this.timer)
    }
  }
  duck(speaking:boolean) {
    if(this.speaking===speaking) return
    this.speaking=speaking
    // Duck both the direct sound and the reverberant tail.
    // At the last word, restore the full room before the card arrives.
    const release=this.chapter===7?.135:.46
    this.narration.gain.setTargetAtTime(speaking?DUCK:1,this.c.currentTime,speaking?.055:release)
  }

  private voiceChord(index:Chord) {
    const c=this.c, now=c.currentTime
    if(this.bank){
      this.bank.level.gain.setTargetAtTime(0,now,.32)
      for(const tone of this.bank.tones) tone.stop(now+2.2)
    }
    const level=gain(c,0,this.warmth)
    const tones:OscillatorNode[]=[]
    chords[index].forEach((key,i)=>{
      for(const side of [-1,1]){
        const pan=c.createStereoPanner()
        pan.pan.value=side*(.19+i*.13)
        pan.connect(level)
        const osc=oscillator(c,note(key),gain(c,[.031,.026,.022,.019,.011,.008][i],pan),this.strings)
        osc.detune.value=side*(i*.63+2.8)
        osc.start(now+.045*i)
        tones.push(osc)
      }
    })
    level.gain.setTargetAtTime(1,now,index==='major9'?.68:this.chapter===6?.74:1.02)
    this.bank={level,tones}
    this.chord=index
    this.chordAt=now
    this.beat=0
  }

  // A soft bow attack, a little pitch settling and a faint octave above
  // the fundamental let the melody sing through the diffuse string bed.
  private melody(key:number,at:number,last:boolean){
    const c=this.c,high=this.chapter===3
    const env=gain(c,0,this.accents)
    const level=high?.057:this.chapter===7?.074:.081
    const rise=high?.14:.31
    const length=last?4.6:high?2.37:3.05
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(level,at+rise)
    env.gain.exponentialRampToValueAtTime(level*.65,at+length*.43)
    env.gain.exponentialRampToValueAtTime(.00001,at+length)
    const voice=oscillator(c,note(key),env,this.horn)
    voice.detune.setValueAtTime(-9,at)
    voice.detune.setTargetAtTime(0,at,.092)
    const octave=oscillator(c,note(key+12)*1.001,gain(c,high?.25:.11,env))
    for(const tone of [voice,octave]){ tone.start(at); tone.stop(at+length+.01) }
  }

  // A short mallet, then a slightly inharmonic glass body. Shorter decay
  // at high frequencies leaves the lower partials ringing in the room.
  private strike(freq:number, at:number, level:number, pan:number, length:number){
    const c=this.c
    const location=c.createStereoPanner()
    location.pan.value=pan
    location.connect(this.accents)
    for (const [ratio,strength,decay] of [[1,1,1],[2.002,.39,.63],[3.008,.15,.44],[5.035,.052,.18]]){
      const env=gain(c,0,location)
      env.gain.setValueAtTime(0,at)
      env.gain.linearRampToValueAtTime(level*strength,at+.018)
      env.gain.exponentialRampToValueAtTime(.00001,at+length*decay)
      const tone=oscillator(c,freq*ratio,env)
      tone.start(at)
      tone.stop(at+length*decay+.01)
    }
  }
  private phrase(){
    // A stopped scrubber may produce no more frames. Let the existing
    // score clock settle on its latest pitch after the short dwell.
    if(this.pendingLabChord && this.c.currentTime-this.chordAt>=2.4){
      this.voiceChord(this.pendingLabChord)
      this.pendingLabChord=undefined
    }
    if(!this.chord || this.c.currentTime+.35<this.nextNote) return
    // Leave the foreground to the soloist and the final cascade.
    const theme=themes[this.chapter]
    if(this.chapter===7 || theme && this.seconds<theme.times[4]+2.4)return
    const i=this.beat++%8
    const at=Math.max(this.nextNote,this.c.currentTime+.01)
    const key=chords[this.chord][[1,2,4,3,2,0,3,1][i]]
    this.strike(note(key+(i%3===0?12:0)),at,.022+.012*this.depth,(i%2===0?-.51:.43),4.75)
    this.nextNote=at+[2,1,3,2,1,4,1,2][i]*(this.chord==='major9'?1.82:1.46-.55*this.depth)
  }
  step(){
    if(!this.enabled)return
    const t=this.c.currentTime
    this.strike(pedal,t,.094,0,2.8)
    this.strike(pedal*6,t+.018,.049,-.22,3.7)
    this.strike(pedal*8,t+.093,.036,.31,4.1)
  }
  update(state:SoundField,force=false,chapter=-1,seconds=0) {
    const {s,intro,tracer,ring,average}=state
    const t=this.c.currentTime
    const next=harmony(state,chapter,seconds)
    const cut=chapter!==this.chapter || seconds<this.seconds
    // A drag through several lab decades shouldn't stack a pad at every
    // boundary. Chapter cues, takeovers and arrival at END are immediate.
    const wait=chapter<0 && !cut && !ring && tracer===null && next!=='major9'
      && this.chord!=='major9' && t-this.chordAt<2.4
    this.pendingLabChord=wait && next!==this.chord?next:undefined
    const changed=next!==this.chord && !wait
    if(cut || this.cadence && next!=='major9'){
      // A chapter skip clears queued strikes. Keep the final notes ringing
      // when the guided camera hands its frozen frame back to the lab.
      if(!(this.chapter===7 && chapter<0 && next==='major9')){
        this.accents.gain.setTargetAtTime(0,t,.08)
        this.accents=gain(this.c,1,this.mix)
      }
      this.chapter=chapter
      this.seconds=seconds-.001
    }
    const theme=themes[chapter]
    if(theme && this.enabled)for(const [i,at] of theme.times.entries()){
      if(at>this.seconds+.09 && at<=seconds+.09 && seconds-at<.35)
        this.melody(theme.notes[i],t+Math.max(0,at-seconds),i===4)
    }
    this.seconds=seconds
    if(changed)this.voiceChord(next)
    if(changed && next==='major9' && chapter===7 && this.enabled){
      for(const [i,key] of [50,57,66,73,76].entries())this.strike(note(key),t+i*.18,.043-i*.003,i%2?-.34:.34,7)
    }
    // One response to the last word, plus the same arrival on a free
    // scrub/step. Check discrete events before throttling continuous colour.
    const arrive=next==='major9' && (chapter<0 || seconds>=finale.seconds && !this.speaking)
    if(arrive && !this.cadence && this.enabled){
      const start=t+(chapter===7?.32:0)
      for(const [i,key] of [38,50,57,66,73,76,81,86].entries()){
        this.strike(note(key),start+i*.139,.067-i*.005,i%2?-.38:.38,10.6)
      }
      this.nextNote=start+5.4
    }
    const swell=arrive!==this.cadence
    this.cadence=arrive
    const resolve=ring&&average
    if(resolve && !this.resolution && this.enabled) {
      for(const [i,k] of [50,57,64,74].entries()) this.strike(note(k),t+i*.1,.041,.2,6)
    }
    this.resolution=resolve
    const cutoff=s>=END-1e-8
    if(!force && !changed && !cut && !swell && (t-this.lastUpdate<.065 || cutoff && !ring))return
    this.lastUpdate=t
    const depth=this.depth=clamp(s/END)
    const speed=Math.log2(scales(s).swirl)/Math.log2(scales(END).swirl)
    const weight=next==='suspended'?.69:arrive?1.09:1
    this.bed.gain.setTargetAtTime((.18+.82*intro)*(.89+.63*depth)*weight,t,.38)
    this.warmth.frequency.setTargetAtTime(312+intro*619+depth**2*1910,t,.34)
    this.air.gain.setTargetAtTime(cutoff?.013:(.024+.074*speed)*intro,t,.37)
    this.current.frequency.setTargetAtTime(150+speed*795,t,.22)
    this.flight.gain.setTargetAtTime(tracer===null?0:.024,t,.28)
    this.thread.frequency.setTargetAtTime(pedal*3*2**(tracer??0),t,.36)
    this.beating.gain.setTargetAtTime(ring?.023:0,t,.44)
    this.fifth.frequency.setTargetAtTime(pedal*3+(resolve?0:1.26),t,.27)
  }
}
