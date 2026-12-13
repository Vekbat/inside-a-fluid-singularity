import { ANNULUS, clamp, END, LN10, RATE, smooth } from './model.ts'
import { DEFAULT, type Camera, type Frame, insideRing, type Mode, positionProbe } from './geometry.ts'
import { FOLLOW_DURATION } from './illustration.ts'
import { type SceneState } from './stage.ts'

export const START_TIME = 3.6
export const FOLLOW_STOP = FOLLOW_DURATION - .135
export function initial(reduced:boolean):SceneState {
  return {...DEFAULT,s:0,intro:reduced ? 1:0,previous:null,follow:null,probes:[],ringHover:false}
}

export class Playback {
  readonly scene:SceneState
  playing=true
  captions=true
  followComplete=false
  private savedWorld=1
  private beforeTracking:Camera='ride'
  stepMode:Mode='volume'
  private tween: {start:number, to:number, elapsed:number} | null = null
  get moving(){ return this.playing || !!this.tween }
  get goal(){return this.tween?.to ?? this.scene.s}
  get cutoff(){return this.scene.s>=END-1e-8}
  reduced:boolean
  constructor(reduced:boolean) {
    this.reduced=reduced
    this.scene=initial(reduced)
    this.playing=!reduced
  }
  restart() {
    this.tween=null
    Object.assign(this.scene,initial(this.reduced))
    this.followComplete=false
    this.playing=!this.reduced
  }
  toggle() {
    if(this.tween){this.tween=null;return}
    if (this.cutoff){
      this.seek(0)
      this.playing=true
      return
    }
    if(this.followComplete) this.release()
    if(!this.playing) this.scene.previous=null
    this.playing=!this.playing
  }
  tick(dt:number) {
    const f=this.scene
    if(this.tween){
      const {start,to}=this.tween
      this.tween.elapsed+=dt
      const u=this.tween.elapsed/.52
      f.s = start+(to-start)*smooth(0,1,u)
      if(u>=1) { f.s=to; this.tween=null }
      return
    }
    if(!this.playing) return
    if(f.intro<1){
      f.intro=Math.min(1,f.intro+dt/START_TIME)
      return
    }
    f.s=Math.min(END,f.s+dt*RATE)
    if(f.follow!==null && f.s >= f.follow+FOLLOW_STOP-1e-8) {
      f.s=Math.min(END,f.follow+FOLLOW_STOP)
      this.followComplete=true
      this.playing=false
    }
    if(this.cutoff){f.s=END; this.playing=false}
  }
  scrub(s:number) {
    const start=this.scene.follow
    // Half a slider increment covers rounded positions within a flight. At
    // either end of the timeline the requested time must remain exact.
    const tolerance=s<=0 || s>=END ? 0 : LN10*.0005
    if(start!==null && s>=start-tolerance && s<=start+FOLLOW_STOP+tolerance){
      this.scene.s=clamp(s,start,start+FOLLOW_STOP)
      this.playing=false
      this.followComplete=this.scene.s>=start+FOLLOW_STOP-1e-8
      return
    }
    this.seek(s)
  }
  seek(s:number) {
    this.tween=null
    this.release()
    this.scene.s=clamp(s,0,END)
    this.scene.intro=1
    this.scene.previous=null
    this.playing=false
  }
  step() {
    const from=this.goal
    const to=Math.min(END,from+LN10)
    if(from>=END-1e-8){ this.seek(0);return }
    this.seek(from)
    this.scene.previous=from
    this.stepMode=this.scene.mode
    if(this.reduced) this.scene.s=to
    else this.tween={start:from,to,elapsed:0}
  }
  camera(camera:Camera){
    this.scene.camera=camera
    if(this.scene.follow!==null) this.beforeTracking=camera
  }
  swap(){this.camera(this.scene.camera==='world'?'ride':'world')}
  release() {
    if(this.scene.follow!==null) {
      this.scene.worldZoom=this.savedWorld
      this.scene.camera=this.beforeTracking
    }
    this.scene.follow=null
    this.followComplete=false
  }
  follow() {
    if(this.scene.follow!==null && !this.followComplete){this.release();return}
    const start=this.scene.follow ?? Math.min(END-FOLLOW_STOP,this.goal)
    this.seek(start)
    const f=this.scene
    this.savedWorld=f.worldZoom
    this.beforeTracking=f.camera
    f.worldZoom=Math.exp(start*.5)
    f.camera='world'
    f.mode='volume'
    f.yaw=DEFAULT.yaw
    f.pitch=DEFAULT.pitch
    f.follow=start
    this.playing=true
  }
  switchMode(mode: Mode) {
    const f=this.scene
    if(f.follow!==null && mode!=='volume') {this.release(); f.camera='ride'}
    if(mode!=='volume' && f.camera==='world' && f.worldZoom*Math.exp(-f.s*.5)<.58) f.camera='ride'
    f.mode=mode
  }
  zoom(factor:number) {
    const f=this.scene
    const name=f.camera==='world'?'worldZoom':'rideZoom'
    const reference=f.camera==='world' && f.follow!==null? Math.exp(.5*f.follow):1
    f[name]=clamp(f[name]*factor,reference*.42,reference*4.75)
  }
  resetCamera(){
    const f=this.scene
    f.yaw=DEFAULT.yaw; f.pitch=DEFAULT.pitch
    if(f.camera==='world') f.worldZoom=f.follow===null?1:Math.exp(f.follow*.5)
    else f.rideZoom=1
  }
  rotate(dx:number,dy:number) {
    if(this.scene.mode==='vertical') return
    this.scene.yaw-=dx*.0085
    if(this.scene.mode==='volume')this.scene.pitch=clamp(this.scene.pitch+dy*.0075,-1.48,1.48)
  }
}

export interface GestureHooks {
  onRotate?: () => void
  onZoom?: () => void
  allowRing?: () => boolean
}

export function gestures(surface:HTMLElement,p:Playback,frame:()=>Frame|undefined,refresh:()=>void,open:()=>void,hooks:GestureHooks={}){
  type XY={x:number,y:number}
  const pointers=new Map<number,XY>()
  const span=()=>{
    const [a,b]=Array.from(pointers.values())
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  let drag=false
  let origin:XY={x:0,y:0}
  function hover(val:boolean){
    if(val!==p.scene.ringHover){
      p.scene.ringHover=val
      surface.classList.toggle('over-ring',val)
      refresh()
    }
  }
  surface.onpointerdown=e=>{
    if(e.button!==0 || pointers.size>=2) return
    surface.setPointerCapture(e.pointerId)
    const pt={x:e.clientX,y:e.clientY}
    pointers.set(e.pointerId,pt)
    drag=pointers.size>1
    origin=pt
    hover(false)
  }
  surface.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    const point={x:e.clientX,y:e.clientY}
    if(!prev){
      // The cover can release the pointer before the lab's first RAF.
      const v=frame()?.main
      if(v && e.pointerType==='mouse') hover((hooks.allowRing?.()??true) && insideRing(v,point.x,point.y,ANNULUS))
      return
    }
    if(pointers.size===2){
      const before=span()
      pointers.set(e.pointerId,point)
      if(before>5){
        hooks.onZoom?.()
        p.zoom(span()/before)
      }
    } else {
      drag ||= Math.hypot(point.x-origin.x,point.y-origin.y)>4
      if(!drag) return
      hooks.onRotate?.()
      p.rotate(point.x-prev.x,point.y-prev.y)
      pointers.set(e.pointerId,point)
    }
    refresh()
  }
  surface.onpointerleave=()=>hover(false)
  surface.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||drag)return
    const v=frame()?.main, x=e.clientX,y=e.clientY
    if(!v)return
    if((hooks.allowRing?.()??true) && insideRing(v,x,y,ANNULUS)) open()
    else if (v.mode==='horizontal'){
      if(v.radius<35) {p.scene.camera='ride';p.resetCamera()}
      else {
        const point=positionProbe(v,x,y)
        if(p.scene.probes.length>=2) p.scene.probes=[]
        p.scene.probes.push(point)
      }
      refresh()
    }
  }
  surface.onpointercancel=surface.onlostpointercapture=e=>{pointers.delete(e.pointerId)}
  surface.addEventListener('wheel',e=>{
    e.preventDefault()
    const delta=e.deltaY*(e.deltaMode?16:1)
    hooks.onZoom?.()
    p.zoom(Math.exp(-clamp(delta,-120,120)*(e.ctrlKey?.012:.002)))
    refresh()
  },{passive:false})
  surface.addEventListener('gesturestart', e=>e.preventDefault(),{passive:false})
}
