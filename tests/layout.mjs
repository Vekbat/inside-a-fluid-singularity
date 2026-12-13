import { webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const browser=await webkit.launch()
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
const screens=[
 // Approximate the content insets on phones with home and camera cutouts.
 // These are separate simulated cases, in addition to unpadded viewports.
 [390,844,47,34,0],[844,390,0,21,47],[375,812,44,34,0],[812,375,0,21,44],
 [393,852,59,34,0],[852,393,0,21,59],[382,678,34,21,0],[678,382,0,21,34],
 [594,368,0,21,47],[568,320,0,21,34],[460,320],[480,320],[530,340],[1120,700],[1280,800],
 [320,480],[320,568],[360,610],[375,667],[382,580],[390,650],[390,844],[412,730],[428,926],[466,526],[466,575],[466,678],[504,620],
 [568,274],[568,320],[594,366],[594,368],[601,347],[640,320],[667,375],[678,320],[678,340],[678,380],[678,466],[740,340],[785,375],[812,352],[844,390],[852,393],[932,430],
 [600,736],[610,700],[640,804],[669,951],[669,762],[704,854],[768,1024],[820,1100],[950,610],[951,669],[1000,680],[1024,768],[1050,635],[1100,700],[1141,900],[1170,700],[1194,834],[1280,630],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]
]
const output=new URL('../test-output/',import.meta.url)
await mkdir(output,{recursive:true})
const issues=[]
// Start each guided layout at actual moments in the narration. In reduced
// motion the guide starts only when explicitly requested in the lab.
const guide={
  guideStep:[2,11],guideIntro:[1,4],guideEnergy:[3,14],guideFlight:[4,6],guideJet:[4,9.95],
  guideProbes:[5,12],guideLens:[6,18],guideCutoff:[7,16],epilogue:[8,24],
}
const modes=['cover','step','late','end','worldEnd','probes','lens','math',...Object.keys(guide)]
try{
 await page.goto(new URL('../index.html',import.meta.url).href)
 await page.evaluate(()=>document.fonts.ready)
 for(const mode of modes){
  if(mode==='guideStep'){
    const now=Date.now()
    await page.clock.install({time:new Date(now)})
    await page.clock.pauseAt(new Date(now+1500))
    await page.evaluate(()=>{
      document.querySelector('#closeNotes').click()
      document.querySelector('#guide').click()
    })
  }
  if(mode in guide){
    const [index,t]=guide[mode]
    await page.selectOption('#chapters',String(index-1))
    await page.clock.fastForward(720+t*1000)
    await page.clock.runFor(48)
    if(mode==='epilogue')assert(await page.isVisible('#epilogue[open]'))
    else{
      assert.equal(await page.getAttribute('#lab','data-chapter'),'0'+index)
      await page.evaluate(()=>document.querySelector('#guidePause').click())
    }
  }else await page.evaluate(mode=>{
    const click=id=>document.getElementById(id).click()
    if(mode==='step'){click('begin');click('step')}
    if(mode==='late'||mode==='end'){
      document.getElementById('remaining').value=mode==='late'?8.425:10
      document.getElementById('remaining').dispatchEvent(new Event('input'))
      if(mode==='late')click('step')
    }
    if(mode==='worldEnd')click('world')
    if(mode==='probes'){
      click('step')
      click('ride')
      click('horizontal')
      for(const key of ['ArrowLeft','ArrowRight']) document.dispatchEvent(new KeyboardEvent('keydown',{key}))
    }
    if(mode==='lens'){
      click('lens');click('average')
    }
    if(mode==='math'){click('closePulse');click('math')}
  }, mode)
  for(const [width,height,top=0,bottom=0,side=0] of screens){
    await page.evaluate(([t,b,s])=>{
      for(const [id,value] of Object.entries({t,b,l:s,r:s})){
        document.documentElement.style.setProperty('--safe-'+id,value+'px')
      }
    },[top,bottom,side])
    await page.setViewportSize({width,height})
    if(mode in guide)await page.clock.runFor(64)
    else await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))))
    const failures=await page.evaluate(mode=>{
      const root=document.querySelector('dialog[open]') || document.querySelector(mode==='cover'?'#cover':'#lab')
      const selectors=mode==='cover'?['.intro','#begin','#exploreFree','h1']
        :mode==='math'?['.dialog-head','.scroll-body','table']
        :mode==='epilogue'?['.afterword','.final-actions','#finish','#replayGuide','#finalMath']
        :root.id==='pulse'?['.dialog-head','#lens-visual','.pulse-menu','.pulse-copy','#average','#subtitle','#guideDock']
        :['#titleButton','#camera','.header-tools','#meters','#main-scale','.zoom-tools','#legend','#sliceBar','#caption','#inset','.actions','#probes','#insetMag','#inset .measure','#target',
          ...(root.classList.contains('guided')?['#energyLesson','#subtitle','#guideDock','#remaining','#timeline label','#step']:['footer'])]
      const result=[]
      function rect(e){
        const r=e.getBoundingClientRect()
        if(r.width<1 || r.height<1 || getComputedStyle(e).visibility==='hidden')return null
        return r
      }
      for (const el of root.querySelectorAll('button,input,select')){
        const r=rect(el)
        if(!r) continue
        if(r.left<-.5||r.top<-.5 || r.right>innerWidth+.5 ||r.bottom>innerHeight+.5)result.push(el.id+' outside')
        const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
        if(hit!==el&&!el.contains(hit))result.push(el.id+' blocked by '+(hit?.id||hit?.tagName))
      }
      const els=selectors.map(q=>root.querySelector(q)).filter(x=>x&&rect(x))
      for(let i=0;i<els.length;i++){
        const e=els[i], r=rect(e)
        const name=e.id||e.className||e.tagName
        if(r.left<-.5 || r.right>innerWidth+.5)result.push(name+' beyond page')
        if(e.scrollWidth>e.clientWidth+3&&e.tagName!=='TABLE')result.push(name+' width overflow '+(e.scrollWidth-e.clientWidth))
        for(const b of els.slice(i+1)){
          if(b.contains(e)||e.contains(b))continue
          const t=rect(b)
          const dx=Math.min(r.right,t.right)-Math.max(r.left,t.left),dy=Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)
          if(dx>2&&dy>2)result.push(name+' covers '+(b.id||b.className||b.tagName)+' '+Math.round(dx)+'×'+Math.round(dy))
        }
      }
      if(root.id==='pulse'&&root.querySelector('.lens-content').scrollWidth>root.querySelector('.lens-content').clientWidth+2)result.push('lens horizontal scroll')
      if(mode==='guideEnergy'){
        for(const selector of ['#energyProof','#volumeShare','#speedSquared','#energyShare']){
          const el=root.querySelector(selector),r=rect(el)
          if(!r || r.left<0 || r.right>innerWidth || r.bottom>innerHeight)result.push(selector+' lost or clipped')
        }
        if([...root.querySelectorAll('.factors i')].some(e=>e.offsetWidth<20))result.push('ratio bar too narrow')
      }
      if(mode==='guideJet'){
        const mini=rect(root.querySelector('#inset')),title=document.createRange()
        title.selectNodeContents(root.querySelector('.inset-title'))
        const text=title.getBoundingClientRect()
        if(!mini || text.right>mini.left+mini.width/2-5)result.push('camera title crosses tracer path')
      }
      if(['step','end','worldEnd'].includes(mode) && innerWidth>=460 && innerWidth>innerHeight){
        const slider=rect(root.querySelector('#remaining')),step=rect(root.querySelector('#step'))
        const tick=rect(root.querySelector('#ticks>span:last-child'))
        if(step && slider && Math.min(step.bottom,slider.bottom)>Math.max(step.top,slider.top)){
          if(step.left-slider.right<6 || tick && tick.right>step.left)result.push('slider end crowds step')
        }
      }
      if(mode==='epilogue' && innerWidth>=1100 && innerHeight>=700){
        const card=root.querySelector('.afterword')
        if(card.scrollHeight>card.clientHeight+1)result.push('desktop epilogue scrolls')
      }
      if(mode.startsWith('guide')){
        for(const id of ['subtitle','chapters','guidePause','prevChapter','nextChapter','exitGuide','voice','music']){
          const el=root.querySelector('#'+id),r=el&&rect(el)
          if(!r || r.top<-.5 || r.bottom>innerHeight+.5)result.push(id+' missing or clipped')
        }
        if(mode!=='guideLens'){
          const marks=[...document.querySelectorAll('#ticks>span')].filter(tick=>
            getComputedStyle(tick).display!=='none' && getComputedStyle(tick,'::before').content!=='none')
          if(marks.length!==11)result.push('time ruler lost a decade')
        }
        if(mode==='guideProbes' && document.querySelector('#lab').dataset.probes!=='true')result.push('missing probes')
      }
      if(['end','worldEnd'].includes(mode)&& document.querySelector('#tau').innerText!=='10⁻¹²')result.push('time changed')
      if(mode==='worldEnd' && document.querySelector('#insetMag').innerText!=='100,000×')result.push('lost inset magnification')
      if(mode==='late'){
        for(const el of root.querySelectorAll('.metric>div')){
          const r=rect(el)
          const dock=rect(document.querySelector('footer'))
          if(el.scrollWidth>el.clientWidth+3)result.push(el.firstElementChild.id+' overflows by '+(el.scrollWidth-el.clientWidth))
          if(r.bottom>dock.top+1)result.push(el.firstElementChild.id+' beyond meters')
        }
      }
      if(mode==='step' && document.querySelector('#magnification').innerText!=='3.16×')result.push('lost camera')
      return result
    },mode)
    if(failures.length){
      console.log(mode,width,height,top||side?'safe area':'',failures.join(' / '))
      issues.push({mode,width,height,top,bottom,side,failures})
    }
  }
 }
 console.log(screens.length*modes.length+' layouts checked. '+issues.length+' need review.')
 await writeFile(new URL('layout.json',output),JSON.stringify(issues,null,2))
 assert.equal(issues.length,0)
}finally{await browser.close()}
