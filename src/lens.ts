import { byId } from './interface.ts'
import { icon } from './icons.ts'
import { circle, type Pen } from './illustration.ts'
import { clamp, smooth } from './model.ts'
import { oscillation, pulseAt, phaseTimes, components, flux, type Family, type Pulse } from './pulses.ts'

const TAU=2*Math.PI
const violet='#b799ff', rose='#ff789b'
const color=(f:Family)=>f===1?violet:rose
const labels=[
  ['A tiny push seeds a ripple all the way around the core.',
   'The disturbance starts extremely small. The lens enlarges its arrows so you can see their direction.'],
  ['Neighboring layers slide past one another and feed the ripple energy.',
   'The inner layer turns faster, pulling the ripples closer together across the ring.'],
  ['Viscosity smooths the tightly packed ripples away.',
   'The closer the ripples get, the faster viscosity weakens them. The pulse fades.'],
  ['Two pulse families carry different mixes of spin and upward momentum.',
   'Switch between top and side views to compare the arrows, then average them around the ring.'],
  ['Just as much fluid moves in as out, but the fluid moving out carries more spin.',
   'This transfer fills a gap in the momentum balance at the edge of the core. Finer corrections keep the external force smooth.'],
  ['The two families carry upward momentum in opposite directions across the ring.',
   'Together they fill a gap in the momentum balance. Finer corrections keep the external force smooth.'],
]

function strokeCircle(p:Pen,x:number,y:number,r:number,line:string,width=1){
  p.beginPath();p.arc(x,y,r,0,TAU)
  p.strokeStyle=line;p.lineWidth=width;p.stroke()
}
function arrow(p:Pen,x:number,y:number,angle:number,length:number,weight:number){
  const c=Math.cos(angle),s=Math.sin(angle),tip=length*.53
  p.beginPath()
  p.moveTo(x-c*tip,y-s*tip);p.lineTo(x+c*tip,y+s*tip)
  p.lineWidth=weight
  p.stroke()
  p.beginPath()
  const h=Math.min(length*.52,3.2*weight)
  p.moveTo(x+c*(tip+.5),y+s*(tip+.5))
  p.lineTo(x+c*(tip-h)+s*h*.62,y+s*(tip-h)-c*h*.62)
  p.lineTo(x+c*(tip-h)-s*h*.62,y+s*(tip-h)+c*h*.62)
  p.closePath();p.fill()
}

function kernel(ctx:Pen,x:number,y:number,r:number,t:number,side:boolean){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,'#2b7d9840');g.addColorStop(1,'#0c2a4226')
  ctx.fillStyle=g
  ctx.beginPath()
  if(side) ctx.roundRect(x-r,y-1.3*r,r*2,r*2.6,6)
  else ctx.arc(x,y,r,0,TAU)
  ctx.fill()
  for(let i=0;i<64;i++) {
    const a=i*2.39996+t*.18, k=.28+(i*.739%1)*.68
    ctx.beginPath()
    ctx.strokeStyle='rgba(98,202,248,'+(.08+.5*(i*.17%1))+')'
    ctx.lineWidth=.75
    if(!side) ctx.arc(x,y,k*r,a,a+.18+.68*(i*.82%1))
    else {
      const sign=i%2===0?1:-1
      const u=(i*.312+t*.28)%1
      const left=i%4<2?1:-1
      ctx.moveTo(x+left*k*r*(1-.73*u),y+sign*r*u)
      ctx.lineTo(x+left*k*r*(1-.73*(u+.18)),y+sign*r*(u+.18))
    }
    ctx.stroke()
  }
  ctx.fillStyle='#c3e9f6'
  ctx.textAlign='center'
  ctx.font='500 '+clamp(r*.2,10,14)+'px DM,sans-serif'
  ctx.fillText('Core',x,y+4)
}

function wholeRing(ctx:Pen,x:number,y:number,r:number,p:Pulse,mean:number,side:boolean) {
  const multiple=p.stage===3
  const strength=clamp(.14+.86*p.strength)
  const bands:Array<[number,Family]> = multiple?[[.593,-1],[.728,1],[.862,1],[1,-1]]:[[.786,1]]
  const s=r/155
  if(side){
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x-r*1.07,y-r*.92,r*2.14,r*1.84,r*.04)
    ctx.fillStyle='#11213770'
    ctx.fill()
    ctx.strokeStyle='#b2d6fc36';ctx.lineWidth=1;ctx.stroke()
    ctx.setLineDash([2,6])
    ctx.beginPath()
    ctx.moveTo(x-r*1.07,y);ctx.lineTo(x+r*1.07,y)
    ctx.stroke()
    ctx.restore()
  } else {
    strokeCircle(ctx,x,y,r*1.09,'#132239',r*.018)
    strokeCircle(ctx,x,y,r*.757,'#0d1b30',r*.614)
    strokeCircle(ctx,x,y,r*1.068,'#35425f',.75)
  }
  kernel(ctx,x,y,r*.44,p.angle,side)
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  for(const [k,family] of bands){
    const col=color(family),radius=k*r,width=(multiple?.074:.172)*r
    ctx.strokeStyle=col
    if(side) {
      for(const sign of [-1,1]){
        for(const h of multiple?[-1,0,1]:[0]){
          for(let i=-10;i<=10;i++){
            const d=i/20
            const xx=x+sign*(radius+width*d)
            const yy=y-h*r*.63
            const size=r*.18
            const grad=ctx.createLinearGradient(xx,yy-size,xx,yy+size)
            grad.addColorStop(0,'transparent')
            grad.addColorStop(.5,col)
            grad.addColorStop(1,'transparent')
            ctx.fillStyle=grad
            const wave=oscillation(p,family,d,0,h)
            ctx.globalAlpha=strength*Math.exp(-12*d*d)*(.1+.86*wave*wave)
            ctx.fillRect(xx,yy-size,Math.max(.8,width/20),size*2)
          }
        }
      }
      continue
    }
    ctx.globalAlpha=strength*.12
    strokeCircle(ctx,x,y,radius,col,width*1.4)
    // A full annulus of samples, with the *radial* frequency increasing.
    const steps = Math.round(clamp(r*3.6,190,650))
    for(let j=0;j<steps;j++){
      const a=TAU*j/steps, co=Math.cos(a), si=Math.sin(a)
      for(let i=-10;i<=10;i++){
        const d=i/20
        const wave=oscillation(p,family,d,a,0)
        const rr=radius+d*width
        const w=wave*wave*(1-mean)+.7*mean
        ctx.globalAlpha=strength*(.13+.8*w)*Math.exp(-14*d*d)*(multiple ? .57*k:.95)
        const size=clamp(1.68*s,.82,2.55)
        ctx.fillStyle=col
        ctx.fillRect(x+rr*co-size/2,y-rr*si-size/2,size,size)
      }
    }
    ctx.globalAlpha=strength*.6
    strokeCircle(ctx,x,y,radius,col,Math.max(.55,s*.76))
    for(let i=0;i<34;i++){
      const a=TAU*i/34 + .014*Math.sin(i)
      const w=oscillation(p,family,0,a,0)
      const dx = Math.cos(a),dy = -Math.sin(a)
      ctx.globalAlpha=(.16+.69*Math.abs(w))*(1-mean)*strength
      const u=components(w,family)
      arrow(ctx,x+radius*dx,y+radius*dy,-a-Math.atan2(u.around,u.radial),r*.06,.94)
      if(mean>.01 && i%2===0) {
        ctx.globalAlpha=mean*.85
        arrow(ctx,x+radius*dx,y+radius*dy,-a,r*.098,1.18)
      }
    }
  }
  ctx.restore()
}

function detail(ctx:Pen,x:number,y:number,r:number,p:Pulse,mean:number,side:boolean){
  ctx.save()
  const g=ctx.createRadialGradient(x,y,0,x,y,r*1.04)
  g.addColorStop(0,'#19243a');g.addColorStop(1,'#060d1b')
  ctx.fillStyle=g
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.clip()
  const two=p.stage===3
  const ab=(two?[1,-1]:[1]) as Family[]
  const strength=.15+.85*Math.pow(p.strength,.58)
  for(const family of ab){
    const col=color(family)
    const center=two?-.377*family:0
    const band=two?.35:.8
    const nx=Math.round(clamp(r*.81,58,150)), ny=Math.round(nx*.65)
    const dx=2*r/nx,dy=2*r/ny
    ctx.fillStyle=col
    for(let i=0;i<nx;i++){
      const a=2*i/nx-1
      const d=(a-center)/band*.5
      if(Math.abs(d)>.7)continue
      for(let j=0;j<ny;j++){
        const b=1-2*j/ny
        const wave=oscillation(p,family,d,side?0:b*.38,side?b:0)
        const light=(wave+1)*.5
        ctx.globalAlpha= (1-mean)*(.025+.24*light**3)*Math.exp(-6*d*d)*strength
        ctx.fillRect(x+a*r,y-b*r,dx+.3,dy+.3)
      }
    }
  }
  ctx.globalAlpha=1
  if(two){
    ctx.setLineDash([2,6])
    ctx.strokeStyle='#b8deff77';ctx.lineWidth=1
    ctx.beginPath()
    ctx.moveTo(x,y-r);ctx.lineTo(x,y+r);ctx.stroke()
    ctx.setLineDash([])
  }
  const count=r<112?5:7
  const spacing=r/(count+.15)
  for(let i=-count;i<=count;i++){
    for(let j=-count;j<=count;j++){
      const a=i*spacing/r,b=j*spacing/r
      if(a*a+b*b>.86)continue
      const px=x+a*r, py=y-b*r
      const fam=two && i>0?-1:1
      if(two && !i)continue
      const center=two?-.377*fam:0
      const d=(a-center)/(two?.7:1.6)
      const c=color(fam)
      const amp=Math.exp(-5.4*d*d)
      const wave=oscillation(p,fam,d,side?0:b*.38,side?b:0)
      const u=components(wave,fam)
      const covariance=flux(amp,fam)
      const sz=spacing*(.27+.56*strength)
      ctx.globalAlpha=.27
      circle(ctx,px,py,.9,c)
      ctx.strokeStyle=ctx.fillStyle=c
      ctx.globalAlpha=(1-mean)*(.4+.6*strength)*(.31+.69*amp)
      if(Math.abs(wave)>.065) {
        arrow(ctx,px,py,-Math.atan2(side?u.along:u.around,u.radial),sz*Math.abs(wave)*(.5+.63*amp),clamp(spacing*.084,1.25,2.2))
      }
      if(mean>.01){
        const amount=side?covariance.axial:covariance.angular
        ctx.globalAlpha=mean*(.27+.7*amp)
        arrow(ctx,px,py,amount<0?Math.PI:0,spacing*(.28+1.22*Math.abs(amount)),clamp(spacing*.098,1.3,2.8))
      }
    }
  }
  ctx.restore()
  strokeCircle(ctx,x,y,r,'#829ab5',1.2)
  strokeCircle(ctx,x,y,r+4,'#60738c66',.9)
  const px=clamp(r*.076,9,13)
  ctx.font='400 '+px+'px Plex,monospace'
  ctx.fillStyle='#b9cada';ctx.textAlign='center'
  ctx.fillText(mean>.5?(side?'Axial momentum':'Spin outward →'):(side?'Height ↑':'Around ↑')+'   Outward →',x,y+r+px+11)
}

function draw(canvas:HTMLCanvasElement,pulse:Pulse,avg:number,side:boolean){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(w===0 || h===0) return
  const d=Math.min(2,window.devicePixelRatio||1)
  if (canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
    canvas.width=Math.round(w*d)
    canvas.height=Math.round(h*d)
  }
  const ctx=canvas.getContext('2d')!
  ctx.setTransform(d,0,0,d,0,0)
  ctx.clearRect(0,0,w,h)
  const size=Math.min(w/5.16,(h-58)/2.3)
  const gap=Math.min(size*2.8,w*.508)
  const lx=w/2-gap/2,rx=w/2+gap/2,cy=h*.493
  wholeRing(ctx,lx,cy,size,pulse,avg,side)
  const sector=lx+size*(pulse.stage===3?.926:.786)
  const half=size*(pulse.stage===3?.155:.121)
  ctx.strokeStyle='#cddfff9c'
  ctx.lineWidth=1
  ctx.strokeRect(sector-half,cy-half,half*2,half*2)
  for(const s of [-1,1]){
    ctx.beginPath()
    ctx.moveTo(sector+half,cy+half*s)
    ctx.lineTo(rx-size*.62,cy+size*.81*s)
    ctx.stroke()
  }
  detail(ctx,rx,cy,size*1.045,pulse,avg,side)
  ctx.font='400 '+clamp(size*.076,9,13)+'px Plex,monospace'
  ctx.fillStyle='#b9cada'
  ctx.textAlign='center'
  ctx.fillText(side?'Ring cross-section':'Full ring · 360°',lx,cy+size*1.045+clamp(size*.076,9,13)+11)
}

export class Lens {
  dialog=byId<HTMLDialogElement>('pulse')
  canvas=byId<HTMLCanvasElement>('pulseCanvas')
  time=0
  playing=true
  side=false
  average=false
  mix=0
  private key=''
  private reduced=false
  get active(){return this.dialog.open}
  get moving(){return this.playing || this.mix!==Number(this.average)}
  constructor(private change:()=>void){
    byId('closePulse').onclick=()=>this.dialog.close()
    byId('fromTop').onclick=()=>{this.side=false;this.change()}
    byId('fromSide').onclick=()=>{this.side=true;this.change()}
    byId('pulsePlay').onclick=()=>this.toggle()
    byId('average').onclick=()=>{
      this.average=!this.average
      if(this.average && this.time<12.6) this.time=12.6
      this.change()
    }
    for(let i=0;i<phaseTimes.length;i++){
      byId('stage'+i).onclick=()=>{
        this.time=phaseTimes[i]+[.4,2.55,1.01,2.3][i]
        this.average=false
        this.change()
      }
    }
    this.dialog.addEventListener('click',e=>{
      if(e.target===this.dialog){
        const r=this.dialog.getBoundingClientRect()
        if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)this.dialog.close()
      }
    })
    this.dialog.addEventListener('keydown',e=>{
      if(e.ctrlKey || e.altKey || e.metaKey) return
      const key=e.key.toLowerCase()
      if (e.key===' ' && (e.target===this.dialog || e.target===byId('closePulse'))) {
        e.preventDefault();this.toggle()
      } else if (key==='a') byId('average').click()
      else if (key==='v') byId(this.side?'fromTop':'fromSide').click()
      else if (key==='arrowleft' || key==='arrowright'){
        const dir=key==='arrowleft'?-1:1
        byId('stage'+clamp(pulseAt(this.time).stage+dir,0,3)).click()
        e.preventDefault()
      }
    })
    this.dialog.addEventListener('close',()=>this.change())
  }
  toggle(){this.playing=!this.playing; this.change()}
  open(reduced:boolean){
    this.reduced=reduced
    this.time=0
    this.playing=!reduced
    this.side=false
    this.average=false
    this.mix=0
    this.dialog.showModal()
    this.change()
  }
  tick(dt:number,flowRunning:boolean){
    if(this.playing)this.time+=dt
    const step=this.reduced?1:dt*2.85
    const delta=clamp(Number(this.average)-this.mix,-step,step)
    this.mix=clamp(this.mix+delta)
    if(Math.abs(this.mix-Number(this.average))<.0001)this.mix=Number(this.average)
    const pulse=pulseAt(this.time)
    draw(this.canvas,pulse,smooth(0,1,this.mix),this.side)
    const key=[pulse.stage,this.average,this.side,this.playing,flowRunning].join('/')
    if(key!==this.key){
      this.key=key
      for(let i=0;i<phaseTimes.length;i++) byId('stage'+i).setAttribute('aria-pressed',String(i===pulse.stage))
      byId('average').setAttribute('aria-checked',String(this.average))
      byId('fromTop').setAttribute('aria-pressed',String(!this.side))
      byId('fromSide').setAttribute('aria-pressed',String(this.side))
      byId('secondKey').hidden=pulse.stage!==3
      const play=byId('pulsePlay')
      play.innerHTML=icon(this.playing?'pause':'play')
      play.setAttribute('aria-label',this.playing?'Pause pulse':'Play pulse')
      byId('lensLabel').textContent=flowRunning&&this.playing?'Schematic · flow at ⅛ speed':'Schematic · flow paused'
      const text=labels[this.average?(this.side?5:4):pulse.stage]
      byId('pulseCaption').textContent=text[0]
      byId('pulseNote').textContent=text[1]
      byId('lensField').textContent=this.average?'Net transport':'Velocity changes'
      this.canvas.setAttribute('aria-label',this.average ?
        (this.side?'The two families carry axial momentum in opposite radial directions.':'Both pulse families move angular momentum outward.') :
        'A complete ring and its magnified ripples, with alternating velocity arrows in the '+(this.side?'vertical':'horizontal')+' slice.')
    }
  }
}
