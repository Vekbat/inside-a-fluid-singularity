import { makeSeeds } from './seeds.ts'
import { makeFlow } from './webgl.ts'
import { drawView } from './illustration.ts'
import { getView, type Frame, type Settings, type Probe } from './geometry.ts'
import { drawSlice } from './slices.ts'

export type SceneState = Settings & {
  s: number
  intro: number
  previous: number|null
  follow: number|null
  probes: Probe[]
  ringHover: boolean
}

export function stage(root: HTMLElement) {
  const layers = root.querySelector<HTMLCanvasElement>('#flow')!
  const ink = root.querySelector<HTMLCanvasElement>('#ink')!
  const bank = makeSeeds()
  // Three.js restores its renderer in place. Recreating it on every restore
  // would leave an extra renderer attached to the same canvas each time.
  const webgl = makeFlow(layers, bank)
  const pen = ink.getContext('2d')!
  const focus = root.querySelector<HTMLElement>('#focus')!
  const inset = root.querySelector<HTMLElement>('#inset')!
  let width=0,height=0
  let mainBox:DOMRect, miniBox:DOMRect
  function resize(){
    width=root.clientWidth
    height=root.clientHeight
    const dpr=Math.min(window.devicePixelRatio||1, width*height>2300000 ? 1.5 : 2)
    ink.width=Math.round(width*dpr)
    ink.height=Math.round(height*dpr)
    pen.setTransform(dpr,0,0,dpr,0,0)
    if(!layers.hidden) webgl?.resize(width,height,dpr)
    mainBox=focus.getBoundingClientRect()
    miniBox=inset.getBoundingClientRect()
  }
  // Adapt only the number of faint trails, retaining every particle head,
  // the same path table and a fixed display geometry on slower renderers.
  let quality=1, measured=0, elapsed=0
  function render(item:SceneState,dt=0):Frame{
    if(root.dataset.mode!==item.mode) {
      root.dataset.mode=item.mode
      mainBox=focus.getBoundingClientRect()
    }
    if(dt>0 && dt<.15 && item.mode==='volume' && quality>.32){
      ++measured
      elapsed+=dt
      if(measured>=14){
        const cost=elapsed/measured
        if(cost>.042) quality=Math.max(.32,quality*.032/cost)
        measured=0
        elapsed=0
      }
    }
    const {s, previous, follow, probes, ringHover, intro} = item
    const ramp = Math.min(1,Math.max(0,intro))
    const force = ramp*ramp*(3-2*ramp)
    const f:Frame={
      main:getView(item,s,mainBox,false,width,height,force),
      inset:getView(item,s,miniBox,true,width,height,force),
      s, previous, follow, probes, ringHover, force,
      time:s+.72*(ramp*ramp*ramp*(1-ramp*.5)-.5),
    }
    const flow=layers.hidden ? null : webgl
    flow?.draw(f,quality)
    pen.clearRect(0,0,width,height)
    drawView(pen,f.main,f,flow?null:bank,drawSlice)
    pen.clearRect(miniBox.x,miniBox.y,miniBox.width,miniBox.height)
    drawView(pen,f.inset,f,flow?null:bank,drawSlice)
    return f
  }
  layers.addEventListener('webglcontextlost', e=>{
    e.preventDefault()
    layers.hidden=true
    root.dispatchEvent(new Event('redraw'))
  })
  layers.addEventListener('webglcontextrestored', ()=>{
    layers.hidden=false
    resize()
    root.dispatchEvent(new Event('redraw'))
  })
  resize()
  // iOS settles the visual viewport and safe areas asynchronously when the
  // screen changes shape. Update the projection after those layout changes.
  const observer=new ResizeObserver(()=>{
    if(root.hidden) return
    resize()
    root.dispatchEvent(new Event('redraw'))
  })
  observer.observe(root)
  observer.observe(focus)
  observer.observe(inset)
  return {render,resize}
}
