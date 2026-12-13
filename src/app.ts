import { paintCover } from './cover.ts'
import { decorate, icon } from './icons.ts'
import { stage } from './stage.ts'
import { legend, type Frame } from './geometry.ts'
import { LN10, scales } from './model.ts'
import { Playback, gestures } from './control.ts'
import { createUi, byId } from './interface.ts'

import { Lens } from './lens.ts'
import { reading } from './format.ts'

decorate(document)
const cover=byId('cover')
const start=byId('begin')
const canvas=byId<HTMLCanvasElement>('particles')
const lab=byId('lab')
lab.style.setProperty('--ramp',legend)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const p=new Playback(reduced.matches)
const ui=createUi(p)
const lens=new Lens(change)
const notes=byId<HTMLDialogElement>('notes')
byId('closeNotes').onclick=()=>notes.close()
notes.onclose=()=>{last=0;change()}
notes.addEventListener('click',e=>{
  if(e.target===notes && e.clientX<notes.getBoundingClientRect().left) notes.close()
})
let screen:ReturnType<typeof stage>
let frame:Frame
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
  if(!active) paintCover(canvas)
  else { screen.resize(); change() }
}
window.addEventListener('resize',resize)
window.visualViewport?.addEventListener('resize',resize)
lab.addEventListener('redraw',change)
document.addEventListener('visibilitychange',()=>{last=0;if(!document.hidden)change()})
function tick(now:number){
  pending=false
  if(!active || document.hidden)return
  const dt=last ? Math.max(0, Math.min(.1,(now-last)*.001)) : 0
  last=now
  if(notes.open){last=0;return}
  const inLens=lens.active
  const moving=p.moving && (!inLens || lens.playing)
  if(moving) p.tick(inLens?dt/8:dt)
  if(inLens) lens.tick(dt,p.moving)
  if((moving && (!inLens || now-lastBackdrop>=125)) || dirty){
    frame=screen.render(p.scene,moving && !inLens?dt:0)
    lastBackdrop=now
    ui.update(frame)
    dirty=false
  }
  if(inLens?lens.moving:p.moving) request()
  else last=0
}

function begin(){
  if(active) return
  active=true
  lab.hidden=false
  if(!screen)screen=stage(lab)
  else screen.resize()
  p.reduced=reduced.matches
  p.restart()
  cover.classList.add('out')
  cover.inert=true
  clearTimeout(timeout)
  timeout=window.setTimeout(()=>{cover.hidden=true},reduced.matches?0:1150)
  start.blur()
  change()
}
function opening(){
  clearTimeout(timeout)
  active=false
  last=0
  cover.inert=false
  cover.hidden=false
  cover.classList.remove('out')
  lab.hidden=true
  paintCover(canvas)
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
  begin,titleButton:opening, play:()=>p.toggle(),restart:()=>p.restart(),step:()=>p.step(),
  world:()=>p.camera('world'),ride:()=>p.camera('ride'),inset:()=>p.swap(),
  volume:()=>p.switchMode('volume'),horizontal:()=>p.switchMode('horizontal'),vertical:()=>p.switchMode('vertical'),
  in:()=>p.zoom(1.22),out:()=>p.zoom(1/1.22),home:()=>p.resetCamera(),
  captions:()=>{p.captions=!p.captions}, full:fullscreen,
  follow:()=>p.follow(),target:openLens,lens:openLens,math:openMath,
  clear:()=>{p.scene.probes=[]},
}
function invoke(name:string) {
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
range.oninput=()=>{p.scrub(range.valueAsNumber*LN10);change()}
range.onpointerdown=()=>{p.scrub(range.valueAsNumber*LN10);change()}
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
    p.scrub(p.scene.s+LN10*dx*(e.shiftKey?1:.025))
    change()
  }
}
gestures(byId('surface'),p,()=>frame,change,openLens)
byId('probes').addEventListener('click',()=>change())
const shortcuts: Record<string,string> = {
  ' ':'play','1':'volume','2':'vertical','3':'horizontal',
  't':'follow','r':'lens','m':'math','c':'captions','f':'full',
  '0':'home','+':'in','=':'in','-':'out','v':'inset','d':'step',
}
document.addEventListener('keydown', e=>{
  if(e.defaultPrevented || e.metaKey||e.ctrlKey||e.altKey || document.querySelector('dialog[open]')) return
  const key=e.key.toLowerCase()
  if(!active){
    if(['enter',' '].includes(key)){
      e.preventDefault()
      if(!e.repeat)begin()
    }
    return
  }
  if(e.key===' ' && e.target instanceof HTMLButtonElement)return
  if(Object.hasOwn(shortcuts,key)) {
    e.preventDefault()
    if(!e.repeat || '+-='.includes(key)) invoke(shortcuts[key])
    return
  }
  if(key==='escape' && lab.classList.contains('focus-mode')) invoke('full')
  if(key.startsWith('arrow')){
    e.preventDefault()
    const dx=key==='arrowright'?1:key==='arrowleft'?-1:0
    const dy=key==='arrowup'?1:key==='arrowdown'?-1:0
    if(p.scene.mode==='horizontal'){
      if(p.scene.probes.length>=2)p.scene.probes=[]
      const r=dx<0?.28:dx>0?.92:dy>0?.65:1.45
      p.scene.probes.push({r,angle:dx<0?2.62:dx>0?-.38:dy>0?Math.PI/2:-Math.PI/2})
    }else p.rotate(dx*15,dy*15)
    change()
  }
})
resize()
