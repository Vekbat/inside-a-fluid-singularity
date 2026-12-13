// Optional silent walkthrough. Requires ffmpeg with libx264. Capture the same
// standalone document with a deterministic animation clock and a tap halo.
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
const fps=30
const at=t=>Math.round(t*fps)
const draft=process.argv.includes('--contact')
const output=fileURLToPath(new URL('../test-output/movie/',import.meta.url))
await mkdir(output,{recursive:true})
const filename=fileURLToPath(new URL('../walkthrough.mp4',import.meta.url))
const recording=output+'capture.mp4'
const browser=await (process.env.DESKTOP_ENGINE==='webkit'?webkit:chromium).launch()
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1})
page.on('pageerror',error=>console.error('Capture error',error))
let video
try {
 await page.clock.install({time:new Date('2026-12-01T00:00:00Z')})
 await page.clock.pauseAt(new Date('2026-12-01T00:00:04Z'))
 await page.goto(new URL('../index.html',import.meta.url).href)
 await page.evaluate(()=>document.fonts.ready)
 await page.evaluate(()=>{
   let raf=[]
   window.requestAnimationFrame=cb=>raf.push(cb)
   const tip=document.createElement('i')
   tip.style.cssText='position:fixed;pointer-events:none;z-index:1500;display:none;width:28px;height:28px;translate:-50% -50%;border-radius:50%;border:2px solid #e9fbff;box-shadow:0 0 0 2px #06172a90,0 0 16px #50beff99;background:#9cdeff42'
   const point=(x,y,time)=>{
     const parent=document.querySelector('dialog[open]')||document.body
     parent.append(tip)
     const r=parent.getBoundingClientRect()
     tip.style.position=parent===document.body?'fixed':'absolute'
     tip.style.left=(x-r.x)+'px'
     tip.style.top=(y-r.y)+'px'
     tip.dataset.t=String(time)
   }
   window.indicate=(id,t)=>{
     const el=document.getElementById(id)
     const r=el.getBoundingClientRect()
     point(r.x+r.width*.5,r.y+r.height*.5,t)
     el.click()
     if(id==='exploreFree'){
        document.getElementById('restart').click()
        tip.style.display='none'
      }
   }
   window.gesture=point
   window.frameAt=(t)=>{
     const draw=raf
     raf=[]
     draw.forEach(f=>f(6000+t*1000))
     for(const animation of document.getAnimations()){
       if(animation.clipStart===undefined){
         animation.pause()
         animation.clipStart=t
       }
       animation.currentTime=(t-animation.clipStart)*1000
     }
     const u=(t-Number(tip.dataset.t))/.48
     if(u>=0&&u<=1){
       tip.style.display='block'
       tip.style.opacity=String(.95*(1-u)**.8)
       tip.style.transform='scale('+(.43+u*1.42)+')'
     }else tip.style.display='none'
   }
 })
 if(!draft){
   video=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','png','-i','pipe:0','-an','-c:v','libx264','-crf','17','-preset','fast','-vf','format=yuv420p','-movflags','+faststart',recording],{stdio:['pipe','ignore','inherit']})
   await once(video,'spawn')
 }
 const actions=new Map([[1.55,'exploreFree'],[7.3,'follow'],[16.47,'step'],[19.53,'vertical'],[19.68,'play'],[22.05,'horizontal'],[26.26,'volume'],[26.95,'target'],[39.55,'average'],[43,'closePulse']].map(([t,id])=>[at(t),id]))
 const keep=new Set([0,2.25,4,5.8,7.22,7.8,12.4,15.6,17.4,20.5,24.4,26.6,27.4,30,33,35.5,38.9,41,43.8,44.6,46.2].map(at))
 const ease=t=>t*t*(3-2*t)
 let time=0,lastImage
 const center=async()=>page.evaluate(()=>{
   const r=document.getElementById('focus').getBoundingClientRect()
   return [r.x+r.width/2,r.y+r.height/2]
 })
 for(let i=0;i<at(48);i++){
   const t=i/fps
   const delta=Math.round(1000*t)-time
   time+=delta
   if(delta>0)await page.clock.fastForward(delta)
   if(actions.has(i)) await page.evaluate(([id,t])=>window.indicate(id,t),[actions.get(i),t])
   if(i>=at(5.57)&&i<=at(7.10)){
     const u=ease((i-at(5.57))/(at(7.10)-at(5.57)))
     const [cx,cy]=await center()
     const x=cx-228+240*u,y=cy-36+50*Math.sin(u*Math.PI)
     await page.mouse.move(x,y)
     if(i===at(5.57))await page.mouse.down()
     if(i===at(7.1))await page.mouse.up()
     await page.evaluate(([x,y,t])=>window.gesture(x,y,t-.055),[x,y,t])
   }
   if(i===at(22.81)||i===at(23.57)){
     const [cx,cy]=await center()
     const x=cx+(t<23?-60:173),y=cy+(t<23?-8:14)
     await page.mouse.click(x,y)
     await page.evaluate(([x,y,t])=>window.gesture(x,y,t),[x,y,t])
   }
   if(i>=at(43.66)&&i<=at(45.06)){
     const u=ease((i-at(43.66))/(at(45.06)-at(43.66)))
     const r=await page.locator('#remaining').boundingBox()
     const x=r.x+8+(r.width-16)*(.28+.729*u),y=r.y+r.height/2
     await page.mouse.move(x,y)
     if(i===at(43.66))await page.mouse.down()
     if(i===at(45.06))await page.mouse.up()
     await page.evaluate(([x,y,t])=>window.gesture(x,y,t-.06),[x,y,t])
   }
   await page.evaluate(t=>window.frameAt(t),t)
   if(i===at(24.4) && !/circles/.test(await page.locator('#probes').innerText())) throw new Error('Missing radius comparison in recording')
   if(i%(5*fps)===0){
     const summary=await page.evaluate(()=>[document.querySelector('#lab').dataset.phase,document.querySelector('#tau').textContent,document.querySelector('dialog[open]')?document.querySelector('#pulseCaption').textContent:document.querySelector('#caption').textContent].join(' '))
     console.log(t+'s',summary)
   }
   const still=t<1.55 || (t>15.55 && t<16.47) || (t>17.24&&t<19.53) || t>45.76
   if(keep.has(i)|| (!draft && (!still || !lastImage))) lastImage=await page.screenshot({type:'png',timeout:10000})
   if(keep.has(i))await writeFile(output+i+'.png',lastImage)
   if(video && !video.stdin.write(lastImage))await once(video.stdin,'drain')
 }
 if(await page.locator('#lab').getAttribute('data-phase')!=='cutoff') throw new Error('Missing cutoff in recording')
 if(video){
   video.stdin.end()
   const [code]=await once(video,'close')
   if(code!==0)throw new Error('ffmpeg stopped with status '+code)
   await rename(recording,filename)
 }
}finally{
 if(video?.stdin?.writable)video.stdin.end()
 await browser.close()
}
