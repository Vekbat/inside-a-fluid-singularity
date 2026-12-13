import { chromium, webkit } from 'playwright'
import { mkdir } from 'node:fs/promises'
const [,, action = 'cover',size='1440x900',engine='chromium', suffix='', dpr='1'] = process.argv
const [width,height]=size.split('x').map(Number)
const type = engine==='webkit'?webkit:chromium
const browser=await type.launch({headless:true})
try{
 const phone=width<760 || height<530
 const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,deviceScaleFactor:+dpr})
 page.on('pageerror',e=>console.error(e))
 page.on('console',m=> {if(m.type()!=='debug') console.log(m.type(),m.text().slice(0,1350))})
 await page.goto('http://127.0.0.1:4173/')
 await page.evaluate(()=>document.fonts.ready)
 await mkdir('test-output',{recursive:true})
 if(action!=='cover'){
   await page.locator('#exploreFree').click()
   await page.waitForTimeout(4150)
   if(action!=='moving') await page.keyboard.press('Space')
   for (const id of action.split(',')) {
     if (['moving','start'].includes(id)) continue
     if (id.startsWith('wait')) {await page.waitForTimeout(Number(id.slice(4)));continue}
     await page.locator('#'+id).click({timeout:4500})
     await page.waitForTimeout(400)
   }
   await page.waitForTimeout(220)
 }
 await page.screenshot({path:'test-output/'+(suffix||action+'-'+size)+'.png',scale:'css'})
}finally{await browser.close()}
