import assert from 'node:assert/strict'

// Read the flow canvas in the same frame as the draw. Its WebGL back buffer
// need not survive presentation, and the overlaid 2D guides must not count.
async function movingTrails(page){
  const stats=await page.evaluate(async()=>{
    const canvas=document.querySelector('#flow')
    const gl=canvas.getContext('webgl2')
    if(!gl) return null
    const box=document.querySelector('#focus').getBoundingClientRect()
    const x=Math.round(box.x+box.width/2)-110
    const y=canvas.height-Math.round(box.y+box.height/2)-110
    async function sample(button){
      document.getElementById(button).click()
      await new Promise(requestAnimationFrame)
      const rgba=new Uint8Array(220*220*4)
      gl.readPixels(x,y,220,220,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
      return rgba.filter((_,i)=>i%4===1)
    }
    const first=await sample('home')
    const next=await sample('step')
    return {
      first:first.filter(v=>v>90).length,
      next:next.filter(v=>v>90).length,
      changed:next.filter((v,i)=>Math.abs(v-first[i])>30).length,
      error:gl.getError()
    }
  })
  assert(stats,'This check requires Chromium with WebGL 2. The Canvas fallback runs separately.')
  assert.equal(stats.error,0,'WebGL error reading the flow layer')
  assert(stats.first>1000 && stats.next>1000 && stats.changed>1000,
    'Expected lit trails changing between steps: '+JSON.stringify(stats))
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
  await movingTrails(page)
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
  return {contextRecovery:'passed'}
}
