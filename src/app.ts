import { createCover } from './cover.ts'
import { decorate, icon } from './icons.ts'
import { stage } from './stage.ts'
import { legend, type Frame } from './geometry.ts'
import { LN10, scales } from './model.ts'
import { Playback, gestures, FOLLOW_STOP } from './control.ts'
import { createUi, byId } from './interface.ts'

import { Story } from './story.ts'
import { Soundtrack } from './audio/voice.ts'
import { Lens } from './lens.ts'
import { reading } from './format.ts'

decorate(document)
const cover=byId('cover')
const start=byId('begin')
const canvas=byId<HTMLCanvasElement>('particles')
const lab=byId('lab')
lab.style.setProperty('--ramp',legend)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ocean=createCover(canvas,reduced)
const p=new Playback(reduced.matches)
const ui=createUi(p)
const lens=new Lens(change)
const notes=byId<HTMLDialogElement>('notes')
const epilogue=byId<HTMLDialogElement>('epilogue')
const audio=new Soundtrack(lab)
const tour=new Story(p,lens,audio,change,()=>{
  if(!epilogue.open)epilogue.showModal()
  epilogue.querySelector('.afterword')!.scrollTop=0
})
const header=lab.querySelector('.header-tools')!
const cinema=byId('cinema')
const tools=byId('guideTools')
function positionGuide(){
  // A modal makes the rest of the document inert. Move the same live
  // controls and caption region into it instead of duplicating state.
  const target=lens.active?byId('pulseTools'):header
  if(tools.parentElement!==target)target.prepend(tools)
  const slot=lens.active && tour.active ? byId('pulseStory') : cinema
  if(byId('guideDock').parentElement!==slot)slot.append(byId('subtitle'),byId('guideDock'))
}
function soundtrack(event=false){
  const {s,follow,intro}=p.scene
  const audible=active && !document.hidden && !notes.open && (!tour.active || tour.playing)
  audio.sync({s,intro,tracer:follow===null?null:(s-follow)/FOLLOW_STOP,
    ring:lens.active,average:lens.active && lens.average},
    audible,tour.chapter,tour.seconds,event)
  for(const key of ['voice','music'] as const){
    const el=byId(key)
    const value=String(audio[key])
    if(el.getAttribute('aria-pressed')!==value)el.setAttribute('aria-pressed',value)
    if(lab.dataset.audio==='unavailable' && !el.hasAttribute('disabled')){
      el.setAttribute('disabled','')
      el.title='Audio unavailable. The guide includes captions.'
      el.setAttribute('aria-label',el.title)
    }
  }
}
function takeControl(){
  if(!tour.active)return
  tour.leave()
  soundtrack(true)
}
function complete(){
  epilogue.close()
  tour.leave(true)
  byId('surface').focus({preventScroll:true})
}
epilogue.oncancel=e=>{e.preventDefault();complete()}
lens.dialog.addEventListener('cancel',takeControl)
lens.dialog.addEventListener('click',e=>{
  const el=e.target as Element
  if(el.closest('#guideDock,#guideTools'))return
  if(el.closest('button') || el===lens.dialog)takeControl()
},true)
lens.dialog.addEventListener('keydown',e=>{
  if(tour.active && e.key===' ' && (e.target===byId('closePulse') || e.target===lens.dialog)){
    e.preventDefault()
    e.stopImmediatePropagation()
    tour.toggle()
  }
},true)
byId('closeNotes').onclick=()=>notes.close()
notes.onclose=()=>{last=0;change()}
notes.addEventListener('click',e=>{
  if(e.target===notes && e.clientX<notes.getBoundingClientRect().left) notes.close()
})
let screen:ReturnType<typeof stage>
let frame:Frame|undefined
let active=false, pending=false, dirty=true, last=0
let timeout=0, lastBackdrop=0
function request(){
  if(!pending && active){
    pending=true
    requestAnimationFrame(tick)
  }
}
function change(){
  dirty=true
  request()
}
function resize(){
  if(!active) ocean.show()
  else { screen.resize(); change() }
}
window.addEventListener('resize',resize)
window.visualViewport?.addEventListener('resize',resize)
lab.addEventListener('redraw',change)
document.addEventListener('visibilitychange',()=>{
  last=0
  if(document.hidden && tour.playing)tour.toggle()
  soundtrack(true)
  if(!document.hidden)resize()
})
reduced.addEventListener('change',()=>{
  p.reduced=reduced.matches
  lens.setReduced(p.reduced)
  if(p.reduced && tour.playing)tour.toggle()
  if(p.reduced && !tour.active && p.moving)p.toggle()
  resize()
})
function tick(now:number){
  pending=false
  if(!active || document.hidden)return
  const dt=last ? Math.max(0, Math.min(.25,(now-last)*.001)) : 0
  last=now
  if(notes.open){last=0;soundtrack(true);return}
  // Narration runs on elapsed time even when the GPU is slow. In the
  // free lab cap individual model steps to keep gestures controllable.
  tour.tick(performance.now())
  positionGuide()
  const inLens=lens.active
  const moving=tour.playing || (p.moving && (!inLens || lens.playing))
  if(moving && !tour.active) p.tick(inLens?dt/8:Math.min(dt,.12))
  if(inLens) lens.tick(dt,p.moving,tour.active)
  soundtrack(dirty)
  const frozen=tour.active && p.cutoff && frame?.s===p.scene.s
  if((moving && !frozen && (!inLens || (!tour.active && now-lastBackdrop>=680))) || dirty){
    frame=screen.render(p.scene,moving?dt:0)
    lastBackdrop=now
    ui.update(frame)
    dirty=false
  }
  if(tour.playing || !tour.active && (inLens?lens.moving:p.moving)) request()
  else last=0
}

function begin(guided=true){
  if(active) return
  active=true
  frame=undefined
  ocean.hide()
  const withGuide=guided && !reduced.matches
  audio.unlock(withGuide)
  lab.hidden=false
  if(!screen)screen=stage(lab)
  else screen.resize()
  p.reduced=reduced.matches
  p.restart()
  if(withGuide)tour.go(0)
  else p.scene.intro=1
  cover.classList.add('out')
  cover.inert=true
  clearTimeout(timeout)
  timeout=window.setTimeout(()=>{cover.hidden=true},reduced.matches?0:1150)
  ;(document.activeElement as HTMLElement)?.blur()
  change()
}
function opening(){
  clearTimeout(timeout)
  if(lab.classList.contains('focus-mode')){
    lab.classList.remove('focus-mode')
    onFullChange()
  }
  active=false
  tour.leave(true)
  soundtrack(true)
  last=0
  cover.inert=false
  cover.hidden=false
  cover.classList.remove('out')
  lab.hidden=true
  ocean.show()
  start.focus({preventScroll:true})
}
function openLens(){
  if(lens.active) return
  if(p.scene.intro<1) p.scene.intro=1
  lens.open(reduced.matches)
}
function openMath(){
  const current=scales(p.scene.s)
  for(const name of ['width','height','swirl','energy'] as const){
    byId('now'+name.charAt(0).toUpperCase()+name.slice(1)).textContent=p.scene.intro===1?reading(current[name]):'—'
  }
  byId('aspectNote').textContent=p.scene.intro<1?'The scaling display starts after the opening push.':
    'The ratio of height to width has grown by '+((current.aspect-1)*100).toFixed(2)+'% since the scaling display began. Both dimensions are shrinking.'
  notes.showModal()
  notes.querySelector('.scroll-body')!.scrollTop=0
}
async function fullscreen(){
  if(document.fullscreenElement) await document.exitFullscreen()
  else {
    try{await document.documentElement.requestFullscreen()}
    catch { lab.classList.toggle('focus-mode') }
  }
  onFullChange()
}
function onFullChange(){
  const full=!!document.fullscreenElement || lab.classList.contains('focus-mode')
  const button=byId('full')
  button.innerHTML=icon(full?'exitfull':'full')
  button.setAttribute('aria-label',full?'Exit full screen':'Full screen')
  button.title=button.getAttribute('aria-label')+' (F)'
  resize()
}
document.onfullscreenchange=onFullChange
const actions:Record<string,()=>void>={
  begin, exploreFree:()=>begin(false), titleButton:opening,
  play:()=>tour.active?tour.toggle():p.toggle(), restart:()=>p.restart(),
  step:()=>{if(!p.cutoff)audio.chime();p.step()},
  guide:()=>tour.toggle(), guidePause:()=>tour.toggle(),
  prevChapter:()=>tour.go(tour.index-1),nextChapter:()=>tour.go(tour.index+1),
  exitGuide:()=>{takeControl();if(lens.active)lens.dialog.close()},
  voice:()=>{audio.toggleVoice(tour.active);soundtrack(true)},music:()=>{audio.toggleMusic(tour.active);soundtrack(true)},
  finish:complete,closeEnd:complete,replayGuide:()=>{complete();tour.go(0)},
  finalMath:()=>{complete();openMath()},
  world:()=>p.camera('world'),ride:()=>p.camera('ride'),inset:()=>p.swap(),
  volume:()=>p.switchMode('volume'),horizontal:()=>p.switchMode('horizontal'),vertical:()=>p.switchMode('vertical'),
  in:()=>{tour.inspect(true);p.zoom(1.22)},out:()=>{tour.inspect(true);p.zoom(1/1.22)},home:()=>{p.resetCamera();tour.resetView()},
  captions:()=>{p.captions=!p.captions}, full:fullscreen,
  follow:()=>p.follow(),target:openLens,lens:openLens,math:openMath,
  clear:()=>{p.scene.probes=[]},
}
const guideActions=new Set(['guide','guidePause','play','music','voice','prevChapter','nextChapter','exitGuide','full','in','out','home','captions'])
function invoke(name:string) {
  if(tour.active && !guideActions.has(name))takeControl()
  if(name==='guide' && !tour.active && lab.classList.contains('focus-mode')){
    lab.classList.remove('focus-mode')
    onFullChange()
  }
  actions[name]?.()
  change()
}
document.addEventListener('click',e=>{
  const btn=(e.target as Element).closest('button')
  if(!btn || !Object.hasOwn(actions,btn.id))return
  if(e.detail) btn.blur()
  invoke(btn.id)
})
const range=byId<HTMLInputElement>('remaining')
// Preserve the native range track for the entire gesture. Otherwise the
// guide dock vanishes on pointer-down and changes the value under the hand.
range.onpointerdown=()=>{
  if(tour.active)lab.classList.add('scrubbing')
  takeControl()
  p.scrub(range.valueAsNumber*LN10)
  change()
}
range.oninput=()=>{takeControl();p.scrub(range.valueAsNumber*LN10);change()}
const releaseTrack=()=>lab.classList.remove('scrubbing')
window.addEventListener('pointerup',releaseTrack)
window.addEventListener('pointercancel',releaseTrack)
window.addEventListener('blur',releaseTrack)
// Native range controls can stop one fractional pixel short of an end on
// Safari. Snap only a pointer released on an end cap, preserving fine keys.
range.onpointerup=e=>{
  const box=range.getBoundingClientRect()
  if(e.clientX>=box.right-10 && range.valueAsNumber>9.9) p.scrub(10*LN10)
  else if(e.clientX<=box.left+10 && range.valueAsNumber<.1) p.scrub(0)
  else return
  change()
}
range.onkeydown=e=>{
  if(['ArrowRight','ArrowUp','ArrowDown','ArrowLeft'].includes(e.key)){
    e.preventDefault()
    const dx=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1
    takeControl()
    p.scrub(p.scene.s+LN10*dx*(e.shiftKey?1:.025))
    change()
  }
}
gestures(byId('surface'),p,()=>frame,change,openLens,{
  onRotate:()=>tour.inspect(false),
  onZoom:()=>tour.inspect(true),
  allowRing:()=>!tour.active,
})
byId('probes').addEventListener('click',()=>change())
const shortcuts: Record<string,string> = {
  ' ':'play','1':'volume','2':'vertical','3':'horizontal',
  'g':'guide','u':'music','n':'voice',
  't':'follow','r':'lens','m':'math','c':'captions','f':'full',
  '0':'home','+':'in','=':'in','-':'out','v':'inset','d':'step',
}
document.addEventListener('keydown', e=>{
  if(e.defaultPrevented || e.metaKey||e.ctrlKey||e.altKey || notes.open || epilogue.open)return
  const key=e.key.toLowerCase()
  if((key==='u' || key==='n') && lab.dataset.audio==='unavailable')return
  if(!active){
    if(e.target instanceof HTMLButtonElement)return
    if(['enter',' '].includes(key)){
      e.preventDefault()
      if(!e.repeat)begin()
    }
    return
  }
  if(lens.active && !['u','n','g'].includes(key))return
  if(e.target instanceof HTMLSelectElement && !['u','n','g'].includes(key))return
  if(e.key===' ' && e.target instanceof HTMLButtonElement)return
  if(Object.hasOwn(shortcuts,key)) {
    e.preventDefault()
    if(!e.repeat || '+-='.includes(key)) invoke(shortcuts[key])
    return
  }
  if(key==='escape'){
    if(tour.active)invoke('exitGuide')
    else if(lab.classList.contains('focus-mode'))invoke('full')
  }
  if(key.startsWith('arrow')){
    e.preventDefault()
    const dx=key==='arrowright'?1:key==='arrowleft'?-1:0
    const dy=key==='arrowup'?1:key==='arrowdown'?-1:0
    if(p.scene.mode==='horizontal'){
      if(p.scene.probes.length>=2)p.scene.probes=[]
      const r=dx<0?.28:dx>0?.92:dy>0?.65:1.45
      p.scene.probes.push({r,angle:dx<0?2.62:dx>0?-.38:dy>0?Math.PI/2:-Math.PI/2})
    }else {
      tour.inspect(false)
      p.rotate(dx*15,dy*15)
    }
    change()
  }
})
resize()
