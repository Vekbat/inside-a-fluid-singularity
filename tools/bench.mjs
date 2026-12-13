import {chromium, webkit} from 'playwright'
const engine = process.argv[2] === 'chromium'?chromium:webkit
const [width,height]=(process.argv[3]||'1440x900').split('x').map(Number)
const browser=await engine.launch()
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:width>900?1:3,hasTouch:width<900,isMobile:width<900})
page.on('pageerror',error=>console.log(error))
await page.goto('http://127.0.0.1:4173/')
await page.locator('#exploreFree').click()
await page.waitForTimeout(4500)
for (const [action,key] of [['volume','1'],['horizontal','3'],['vertical','2'],['lens','r']]){
 await page.keyboard.press(key)
 await page.waitForTimeout(300)
 console.log(engine.name(),width,height,action,await page.evaluate(async()=>{
   const samples=[]
   const start=performance.now()
   let now=start
   while(now<start+2400){
     const next=await new Promise(r=>requestAnimationFrame(r))
     samples.push(next-now)
     now=next
   }
   const sorted=samples.slice(1).sort((a,b)=>a-b)
   return {fps:(samples.length*1000/(now-start)).toFixed(1),p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)]}
 }))
}
await browser.close()
