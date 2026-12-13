import { ANNULUS, END, FIRST, LN10, SPAN, scales, omega, swirl, OMEGA, SWIRL_MAX } from './model.ts'
import { type Frame, project, type Probe } from './geometry.ts'
import { icon } from './icons.ts'
import { magnification, power, reading, ruler, timeString } from './format.ts'
import { type Playback, FOLLOW_STOP } from './control.ts'

export const byId = <T extends HTMLElement = HTMLElement>(id:string)=>document.getElementById(id) as T
function setText(el:HTMLElement,value:string) {
  if(el.textContent!==value) el.textContent=value
}
function attr(el:HTMLElement,key:string,value:string|boolean) {
  if(el.getAttribute(key)!==String(value)) el.setAttribute(key,String(value))
}
export function spotlight(name:'width'|'swirl'|'energy'|''){
  attr(byId('meters'),'data-spotlight',name)
}
function buttonIcon(id:string,key:string,label:string,hotkey:string) {
  const el=byId(id)
  if(el.dataset.icon!==key){
    el.dataset.icon=key
    el.innerHTML=icon(key)
  }
  attr(el,'title',label+' ('+hotkey+')')
  attr(el,'aria-label',label)
}
const END_NOTE = 'Frozen just before t = 1. In the limit, speed has no upper bound, core energy falls to zero, and total fluid energy stays bounded.'
const LESSON = 'The shrinking core holds so little fluid that it has less energy even though it spins faster.'
export function caption(p:Playback) {
  const f=p.scene
  if(p.cutoff) return END_NOTE
  if(f.follow!==null){
    if(p.followComplete) return 'The parcel has left the fast region. The core is still centered at the origin.'
    if(f.s-f.follow>=FOLLOW_STOP*.57) return 'The parcel turns upward and escapes as the fast region shrinks behind it.'
    return f.camera==='world'
      ? 'Watch the bright dot spiral inward. The camera now holds a fixed scale.'
      : 'Watch the bright dot spiral inward as the camera zooms in.'
  }
  if(f.previous!==null && p.stepMode===f.mode) return LESSON
  if(f.mode==='vertical') return 'Fluid flows in from both sides and escapes up and down. The dividing layer sits just below the middle.'
  if(f.mode==='horizontal'){
    if(f.probes.some(point=>point.r===0))return 'The center lies on the axis. The fluid there has no circle to travel, so its swirl speed is zero.'
    if(f.probes.length<2) return 'Tap two distances from the center to compare how fast the fluid circles the axis.'
    if(Math.abs(f.probes[0].r-f.probes[1].r)<.002)return 'These points are the same distance from the axis. Both turn at the same rate.'
    return 'The inner layer turns more often. At the very center there is no swirl.'
  }
  if(f.intro<1) return 'A smooth, localized push sets the resting fluid in motion.'
  if(f.camera==='world' && f.s>5.2) return 'The fast region is shrinking toward the crosshair. Ride the core to see what is happening inside.'
  if(f.s<1.15) return 'Fluid spirals inward, then streams out above and below. A little more flows upward.'
  if(f.s<2.5) return 'The fastest region gets narrower and shorter. Follow a tracer to see where the fluid goes.'
  if(f.s<5.3) return LESSON
  if(f.s<8) return 'The two views show the same instant. Watch the magnification climb as the core contracts.'
  if(f.s<11.6) return 'Around the core, neighboring layers slide past each other. Inspect the ring to see what grows there.'
  if(f.s<15) return 'The core shrinks a little faster across than it does from top to bottom.'
  if(f.s<19) return 'Core energy counts only what is inside the shrinking region. The energy of the whole fluid stays bounded.'
  return LESSON
}
function probeText(probes:Probe[]){
  const details = probes.map(({r},i)=>
    `<div><b>${i?'B':'A'}</b><span> ${r.toFixed(2)} R </span><strong>${r<.0001?'axis':reading(omega(r)/OMEGA)+'×'}</strong><span class="linear"> · ${reading(swirl(r)/SWIRL_MAX)}×</span></div>`)
  let line = 'Tap two radii'
  if(probes.length===1) line=probes[0].r===0?'Zero swirl here. Tap another point.':'Tap a second radius'
  if(probes.length===2){
    const [a,b]=probes.map(p=>p.r)
    if(Math.min(a,b)<.0001) line='Swirl speed is zero on the axis'
    else if(Math.abs(a-b)<.002) line='Same rate at this radius'
    else line= (a < b ? 'A' : 'B')+' circles '+reading(omega(Math.min(a,b))/omega(Math.max(a,b)))+'× as often as '+(a < b ? 'B':'A')
  }
  const html=`<div class="probe-top"><span>${line}</span>
    <button id="clear" aria-label="Clear points" title="Clear points">${icon('reset')}</button></div>
    <small>Radius · turn rate<span class="linear"> · swirl</span> (relative)</small>
    ${details.join('')}`
  // Give the live region a complete comparison independent of the columns
  // visible at this screen size. Read the axis as a location, not a rate.
  const positions=probes.map(({r},i)=>(i?'B':'A')+(r===0 ? ' is on the axis.'
    : ' is at '+Math.round(r*100)+' percent of the core radius.'))
  const spoken=[line.replace('×',' times')+'.',...positions].join(' ')
  return {html,spoken}
}
export function createUi(p:Playback) {
  const root=byId('lab')
  const range=byId<HTMLInputElement>('remaining')
  const action=byId('step')
  const play=byId('play')
  const ratios=Array.from(root.querySelectorAll<HTMLElement>('.ratio'))
  const metrics=['width','swirl','energy'] as const
  const rulers=Array.from(root.querySelectorAll<HTMLElement>('.measure'))
  const insetName=document.querySelector<HTMLElement>('.inset-title')!
  const followLong=document.querySelector<HTMLElement>('.follow-long')!
  const followShort=document.querySelector<HTMLElement>('.follow-short')!
  const probes=byId('probes')
  const target=byId('target')
  let probeKey=''
  let lastResult=''
  let stepKey=''
  let lastStep:number|null=null
  byId('ticks').innerHTML=Array.from({length:SPAN+1},(_,i)=>'<span style="left:'+100*i/SPAN+'%">'+power(-i-FIRST)+'</span>').join('')
  function update(f:Frame) {
    const state=p.scene
    const {s,previous,follow,mode,camera}=state
    const started=state.intro>=1
    if(previous!==lastStep){
      lastStep=previous
      if(previous!==null && !p.reduced && !root.classList.contains('guided')){
        byId('meters').animate([
          {filter:'brightness(1)'},{filter:'brightness(1.65)',offset:.47},{filter:'brightness(1)'}
        ],{duration:1430,easing:'ease-in-out'})
      }
    }
    const ratio=previous===null ? null:scales(s-previous)
    const value=scales(s)
    attr(root,'data-mode',mode)
    attr(byId('surface'),'aria-label',mode==='horizontal'
      ? 'Horizontal slice. Tap two radii or use the arrow keys to compare turn rates.'
      : mode==='vertical' ? 'Vertical slice. Pinch or use plus and minus to zoom.'
      : 'Interactive vortex. Drag or use arrow keys to turn. Pinch or use plus and minus to zoom.')
    attr(root,'data-phase',p.cutoff?'cutoff':!started?'opening':p.moving?'playing':'paused')
    for(const name of ['volume','horizontal','vertical','ride','world']){
      attr(byId(name),'aria-pressed',name===camera || name===mode)
    }
    attr(byId('captions'),'aria-pressed',p.captions)
    const other = camera==='ride'?'World view':'Ride the core'
    setText(insetName,other)
    attr(byId('inset'),'aria-label','Enlarge '+other)
    attr(byId('inset'),'title',other+' · '+magnification(f.inset.mag)+' · Tap to swap')
    setText(byId('magnification'),magnification(f.main.mag))
    setText(byId('insetMag'),magnification(f.inset.mag))
    rulers.forEach((el,i)=>{
      const rulerView=i===0?f.inset:f.main
      if(!rulerView.unit)return // The inset is hidden in the fullscreen fallback.
      const bar=ruler(rulerView.unit,i===0?Math.min(46,f.inset.w*.165):window.innerWidth<800?42:71)
      const width=bar.pixels.toFixed(2)+'px'
      const child=el.firstElementChild as HTMLElement
      if(child.style.width!==width) child.style.width=width
      setText(el.lastElementChild as HTMLElement,bar.label)
    })
    setText(byId('phaseLabel'),started?'Scaling predictions':'Starting flow')
    setText(byId('reference'),started?'Normalized to the start':'Before the scaling regime')
    metrics.forEach((name,i)=>{
      const el=byId(name)
      setText(el,started ? reading(value[name]):'—')
      const span=ratios[i]
      const content=ratio ? reading(ratio[name])+'×':''
      if(span.dataset.ratio!==content){
        span.dataset.ratio=content
        span.innerHTML=ratio?icon(i===1?'up':'down')+content:''
        attr(span,'aria-label',ratio?content+' the previous value':'')
      }
    })
    byId('compareNote').hidden=previous===null && follow===null
    setText(byId('compareNote'),follow===null?'Ratios vs. previous step':'Outline at start')
    const hasGhost=previous!==null || follow!==null
    attr(root,'data-outline',hasGhost)
    attr(root,'data-follow',follow!==null)
    const stepLabel=p.goal>=END-1e-8?'Back to start':p.goal>END-LN10+1e-8?'To cutoff':'10× less time left'
    if(stepKey!==stepLabel) {
      stepKey=stepLabel
      action.innerHTML='<span class="step-label">'+stepLabel+'</span>'+icon(stepLabel==='Back to start'?'reset':'next')
      attr(action,'aria-label',stepLabel)
    }
    if(p.cutoff) buttonIcon('play','reset','Replay','Space')
    else if(p.moving)buttonIcon('play','pause','Pause','Space')
    else buttonIcon('play','play','Play','Space')
    attr(play,'aria-pressed',p.moving)
    const tau=started?timeString(s):'Setting up'
    setText(byId('tau'),tau)
    const position=(s/LN10).toFixed(3)
    if(Number(range.value)!==Number(position)) range.value=position
    range.style.setProperty('--elapsed',(s/END*100).toFixed(3)+'%')
    attr(range,'aria-valuetext',started?value.tau.toExponential(3)+' time units remaining':'Opening, before scaling')
    const replay=p.followComplete || s>END-FOLLOW_STOP && follow===null
    setText(followLong,replay?'Replay tracer':follow!==null?'Stop following':'Follow a tracer')
    setText(followShort,replay?'Replay':follow!==null?'Release':'Tracer')
    attr(byId('follow'),'aria-label',followLong.textContent!)
    attr(byId('follow'),'aria-pressed',follow!==null && !p.followComplete)
    byId('captionArea').hidden=!p.captions
    setText(byId('caption'),caption(p))
    attr(root,'data-probes',state.probes.length>0)
    // Announce discrete results, without reciting moving readouts on each frame.
    const result=p.moving || root.classList.contains('guided') ? '' : p.cutoff ? 'end' : ratio ? 'step'+s : p.followComplete ? 'escape' : ''
    if(result && result!==lastResult) {
      const status=p.cutoff ? END_NOTE : ratio ?
        'Time remaining '+value.tau.toExponential(3)+'. Core width '+reading(ratio.width)+', swirl speed '+reading(ratio.swirl)+
        ', core energy '+reading(ratio.energy)+' times the previous values. '+LESSON :
        p.followComplete ? caption(p) : ''
      if(status) setText(byId('announce'),status)
    }
    lastResult=result
    const {main:v}=f
    const point=project(v,ANNULUS,v.yaw-(v.h<544&&v.w<=385?1.03:.62),0)
    target.hidden=mode!=='volume' || v.radius<26 || !started || point.x>innerWidth-48 || point.y>v.cy+v.h*.23
    if(!target.hidden) {
      target.style.left=point.x+'px'
      target.style.top=point.y+'px'
    }
    probes.hidden=mode!=='horizontal'
    if(!probes.hidden){
      const key=JSON.stringify(state.probes)
      if(key!==probeKey){
        const {html,spoken}=probeText(state.probes)
        probes.innerHTML=html
        if(state.probes.length || probeKey) setText(byId('announce'),spoken)
        probeKey=key
      }
    }
  }
  return {update}
}
