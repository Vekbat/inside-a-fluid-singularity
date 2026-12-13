import assert from 'node:assert/strict'

export async function optics(page,normalized=false){
  await page.addInitScript(normalized=>{
    const proto=WebGL2RenderingContext.prototype
    if(normalized){
      const original=proto.getExtension
      proto.getExtension=function(name){
        if(/^EXT_color_buffer_(half_)?float$/.test(name))return null
        return original.call(this,name)
      }
    }
    window.passes=[]
    window.guides=[]
    const arc=CanvasRenderingContext2D.prototype.arc
    CanvasRenderingContext2D.prototype.arc=function(x,y,r,a,b,...args){
      if(this.canvas.id==='ink' && x===0 && y===0 && r>100 && a===0 && b===Math.PI*2)window.guides.push(r)
      return arc.call(this,x,y,r,a,b,...args)
    }
    const draw=proto.drawElements
    proto.drawElements=function(...args){
      // The four Kawase targets are real offscreen draws using successively
      // smaller viewports. The final quad must return to the back buffer.
      if(this.canvas.id==='flow' && args[1]===6){
        const [, , w,h]=this.getParameter(this.VIEWPORT)
        window.passes.push([w,h,!!this.getParameter(this.FRAMEBUFFER_BINDING)])
      }
      return draw.apply(this,args)
    }
  },normalized)
}

// Read the flow canvas in the same frame as the draw. Its WebGL back buffer
// need not survive presentation, and the overlaid 2D guides must not count.
async function movingTrails(page){
  const stats=await page.evaluate(async()=>{
    const canvas=document.querySelector('#flow')
    const gl=canvas.getContext('webgl2')
    if(!gl) return null
    const box=document.querySelector('#focus').getBoundingClientRect()
    const radius=Math.min(box.width/3.48,box.height/3.87)
    const mini=document.querySelector('#inset').getBoundingClientRect()
    const x=Math.round(box.x+box.width/2)-110
    const y=canvas.height-Math.round(box.y+box.height/2)-110
    const lit=(cx,cy,w,h)=>{
      const pixels=new Uint8Array(w*h*4)
      gl.readPixels(Math.round(cx-w/2),canvas.height-Math.round(cy+h/2),w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let count=0
      for(let n=1;n<pixels.length;n+=4)if(pixels[n]>40)count++
      return count
    }
    async function sample(button){
      document.getElementById(button).click()
      await new Promise(requestAnimationFrame)
      const rgba=new Uint8Array(220*220*4)
      gl.readPixels(x,y,220,220,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
      return rgba.filter((_,i)=>i%4===1)
    }
    // Recovery leaves the model at the user's last position. Set the
    // same reference frame before each comparison so the 1× inset still
    // has a resolvable radius, and is not already below the crosshair.
    const clock=document.querySelector('#remaining')
    clock.value='0'
    clock.dispatchEvent(new Event('input'))
    const first=await sample('home')
    const cx=box.x+box.width/2,cy=box.y+box.height/2
    const jets=[-1,1].map(sign=>lit(cx,cy+sign*1.32*radius,112,55))
    window.guides=[]
    const next=await sample('step')
    const inset=lit(mini.x+mini.width/2,mini.y+mini.height/2,80,80)
    return {
      pipeline:canvas.dataset.pipeline,
      passes:window.passes.slice(-5),jets,inset,rings:window.guides.map(r=>r/radius),
      first:first.filter(v=>v>90).length,
      next:next.filter(v=>v>90).length,
      changed:next.filter((v,i)=>Math.abs(v-first[i])>30).length,
      error:gl.getError()
    }
  })
  assert(stats,'This check requires Chromium with WebGL 2. The Canvas fallback runs separately.')
  assert.equal(stats.error,0,'WebGL error reading the flow layer')
  assert.deepEqual(stats.passes,[[640,400,true],[320,200,true],[160,100,true],[80,50,true],[1280,800,false]])
  assert(stats.rings.length>=2 && stats.rings.some(r=>Math.abs(r-.758*Math.sqrt(10))<.0001),
    'The Ride scale rings must expand by the current magnification: '+JSON.stringify(stats.rings))
  assert(stats.jets.every(count=>count>100) && stats.inset>25,
    'Non-finite sheet normals must not extinguish a jet or the World inset: '+JSON.stringify(stats))
  assert(stats.first>1000 && stats.next>1000 && stats.changed>1000,
    'Expected lit trails changing between steps: '+JSON.stringify(stats))
  return stats
}
export async function rgba(page,press){
  await press('begin')
  const stats=await movingTrails(page)
  assert.equal(stats.pipeline,'rgba8')
  return stats
}

export async function canvasTrails(page){
  const lit=await page.evaluate(()=>{
    const c=document.querySelector('#ink')
    const pixels=c.getContext('2d').getImageData(c.width/2-75,c.height/2-75,150,150).data
    let sum=0
    for(let i=0;i<pixels.length;i+=4) if(pixels[i+1]>135)sum++
    return sum
  })
  assert(lit>300,'Canvas fallback should draw a bright core')
}

export async function webgl(page,press){
  await press('begin')
  const stats=await movingTrails(page)
  assert.equal(stats.pipeline,'rgba16f')
  const lose=await page.locator('#flow').evaluateHandle(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context'))
  if(!await lose.evaluate(ext=>!!ext)){
    console.warn('UNAVAILABLE: WEBGL_lose_context. Only WebGL rendering was checked.')
    return {contextRecovery:'unavailable'}
  }

  // Two interruptions must not leave extra renderer listeners behind.
  const session=await page.context().newCDPSession(page)
  const {result:{objectId}}=await session.send('Runtime.evaluate',{expression:'document.getElementById("flow")'})
  async function listeners(){
    const result=await session.send('DOMDebugger.getEventListeners',{objectId})
    return result.listeners.map(e=>e.type).filter(type=>type.startsWith('webgl')).sort()
  }
  const initial=await listeners()
  for(let i=0;i<2;i++){
    await lose.evaluate(ext=>ext.loseContext())
    await page.locator('#flow[hidden]').waitFor({state:'attached'})
    await press('step')
    await canvasTrails(page)
    const time=await page.locator('#remaining').inputValue()
    await lose.evaluate(ext=>ext.restoreContext())
    await page.locator('#flow:not([hidden])').waitFor()
    assert.equal(await page.locator('#remaining').inputValue(),time)
    await movingTrails(page)
    assert.deepEqual(await listeners(),initial,'Restoring the context must not retain extra renderers')
  }
  await session.detach()
  await lose.dispose()
  return {contextRecovery:'passed',...stats}
}
