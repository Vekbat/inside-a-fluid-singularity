import { ANNULUS, BETA, H, HALF_HEIGHT, clamp, field, omega, pathThrough, sample, scales, seedRandom, smooth } from './model.ts'
import { project, speedColor, type Frame, type View } from './geometry.ts'
import { type Seeds, MAX_SPEED } from './seeds.ts'

export type Pen = CanvasRenderingContext2D
const PI2 = 2 * Math.PI
const rand = seedRandom(23757355)
const stationary = Array.from({length:3150},()=>({
  radius:1.95 + (rand()**.72)*6.2, z:(rand()-.5)*6.8, angle:rand()*PI2,
  size: .28+.83*rand()**3, opacity:.13+.42*rand()**2,
}))
const outside = Array.from({length:4450},()=>({
  radius: Math.exp(Math.log(.000014) + rand()*Math.log(6/.000014)), angle:rand()*PI2,
  z:(rand()-.5)*.85*(.1+rand()**3*1.4), size: .35+.94*rand()**3, len:rand()**3,
}))
export function circle(ctx: Pen,x:number,y:number,r:number,color:string){
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.arc(x,y,r,0,PI2)
  ctx.fill()
}
function ring(ctx: Pen,v:View,r:number,y:number,color:string,width:number,dash:number[]=[]) {
  ctx.beginPath()
  ctx.ellipse(v.cx, v.cy - y * Math.cos(v.pitch), r, Math.max(.15,r*Math.abs(Math.sin(v.pitch))), 0, 0, PI2)
  ctx.strokeStyle=color
  ctx.setLineDash(dash)
  ctx.lineWidth=width
  ctx.stroke()
  ctx.setLineDash([])
}
function fixedDots(ctx: Pen,v:View){
  if (v.mag>6) return
  ctx.fillStyle='#6ba4c7'
  const cos=Math.cos(v.pitch),sin=Math.sin(v.pitch)
  for(const p of stationary){
    const a = p.angle-v.yaw
    const x = v.cx + v.unit * p.radius * Math.cos(a)
    const y = v.cy - v.unit * (p.z*cos + p.radius*Math.sin(a)*sin)
    if (x < v.x || x>v.x+v.w || y<v.y || y>v.y+v.h) continue
    const size=p.size*(v.mini?.6:1)
    ctx.globalAlpha=p.opacity * (.25+.75*smooth(.8,2.45,Math.hypot(x-v.cx,y-v.cy)/v.unit))
    ctx.fillRect(x-size,y-size,size*2,size*2)
  }
  ctx.globalAlpha=1
}

function halo(ctx:Pen,v:View, strength:number){
  const r=v.radius
  ctx.save()
  ctx.translate(v.cx,v.cy)
  ctx.scale(r,r*Math.max(.29,Math.abs(Math.sin(v.pitch))))
  ctx.globalCompositeOperation='lighter'
  function glow(radius:number,color:string,alpha:number){
    const g=ctx.createRadialGradient(0,0,0,0,0,radius)
    g.addColorStop(0,color)
    g.addColorStop(1,'transparent')
    ctx.globalAlpha=strength*alpha
    ctx.fillStyle=g
    ctx.fillRect(-radius,-radius,radius*2,radius*2)
  }
  glow(2.7,'#155aaa',.15)
  glow(1.31,'#269fff',.07)
  glow(.69,'#ff8130',.08)
  ctx.restore()
}
function edge(ctx: Pen,v:View,f:Frame){
  if(v.radius<3) return
  const w=v.radius, sin=Math.sin(v.pitch), cos=Math.cos(v.pitch)
  // Exterior tracers stay at fixed radii. The angle uses a slowed illustrative
  // circulation outside the rapidly shrinking core.
  for(const p of outside){
    const r=p.radius*v.unit/w
    if(r<1.38 || r>6) continue
    const near = smooth(1.38,1.66,r)*(1-smooth(1.8,5.7,r))
    const angle = p.angle-v.yaw + (f.time-f.s)*omega(p.radius)+
      (23 * Math.log((1+ .1024/(p.radius*p.radius)) / (1+ .1024/(r*r))))
    const x = v.cx + r*w*Math.cos(angle), y = v.cy-r*w*(sin*Math.sin(angle)+p.z*cos)
    if (x < v.x-80 || x>v.x+v.w+80 || y<v.y-80 || y>v.y+v.h+80) continue
    ctx.globalAlpha=near*(.31+p.size*.38)*Math.min(1,w/30)
    if(p.len>.08 && f.force>.05) {
      const len = p.len * f.force * .43*omega(r)
      ctx.beginPath()
      for(let i=0;i<16;++i) {
        const az = angle-len*(1-i/15)
        ctx.lineTo(v.cx+r*w*Math.cos(az),v.cy-r*w*(sin*Math.sin(az)+p.z*cos))
      }
      ctx.lineWidth=v.mini?.5:.67
      ctx.strokeStyle='rgba(52,136,231,.5)'
      ctx.stroke()
    }
    circle(ctx,x,y,p.size*(v.mini?.55:1),'#459ae6')
  }
  ctx.globalAlpha=1
}
function annulus(ctx: Pen,v:View,f:Frame){
  const r=v.radius*ANNULUS
  if(r<7 || v.mode==='vertical') return
  const selected=f.ringHover && !v.mini
  ctx.save()
  ctx.globalAlpha = (v.mini?.5:1)*f.force
  ring(ctx,v,r*.95,0,selected?'#9defff99':'#90eaff28',.8)
  ring(ctx,v,r*1.05,0,selected?'#9defff99':'#90eaff28',.8)
  ring(ctx,v,r,0,selected?'#b0f7ffcc':'#93ecff80',selected?1.6:1.1,[1.2,4])
  ctx.restore()
}

export function outlines(ctx: Pen,v:View,f:Frame){
  const before=f.previous ?? f.follow
  if(before===null) return
  const scale=scales(before)
  const r=v.unit*scale.width, h=v.unit*HALF_HEIGHT*scale.height
  if (r<1) return
  const color=v.mini?'rgba(182,221,245,.65)':'rgba(182,221,245,.37)'
  const dash=v.mini?[2,2]:[5,5]
  if(v.mode!=='vertical') ring(ctx,v,r,0,color,1.25,dash)
  if(v.mode==='horizontal') return
  ctx.save()
  ctx.lineWidth=v.mini?.85:1.15
  ctx.strokeStyle=color
  ctx.setLineDash(dash)
  for (const side of [-1,1]) {
    ctx.setLineDash(dash)
    const y0=h*Math.cos(v.pitch)
    for(const sign of [-1,1]){
      ctx.beginPath()
      ctx.moveTo(v.cx+r*sign,v.cy)
      ctx.bezierCurveTo(v.cx+r*sign*.63, v.cy-side*y0*.06,
        v.cx+r*sign*.10, v.cy-side*y0*.23, v.cx+sign*r*.3,v.cy-side*y0)
      ctx.stroke()
    }
    ring(ctx,v,r*.3,side*h,color,1,dash)
  }
  ctx.restore()
}

function locator(ctx:Pen,v:View) {
  ctx.save()
  ctx.translate(v.cx,v.cy)
  ctx.strokeStyle='#bbeaff'
  ctx.shadowColor='#3cc9ff'
  ctx.lineWidth=1
  ctx.shadowBlur=6
  ctx.beginPath()
  const len=v.mini?7:11
  ctx.arc(0,0,len*.61,0,PI2)
  for(let i=0;i<4;i++){
    const a = i*Math.PI/2
    ctx.moveTo(len*.38*Math.cos(a),len*.38*Math.sin(a))
    ctx.lineTo(len*1.25*Math.cos(a),len*1.25*Math.sin(a))
  }
  ctx.stroke()
  circle(ctx,0,0,1.3,'#fff')
  ctx.restore()
}

function fallback(ctx:Pen,v:View,f:Frame,bank:Seeds){
  const num=v.mini?220:760
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  for (let i=0;i<num;++i) {
    const seed=bank.seeds[i], orbit=bank.rows[seed.orbit]
    const period=orbit.duration+seed.len
    const age=(f.time+seed.phase*period+period)%period, m=Math.exp(H*(f.s-age))
    const detail=3+Math.ceil(seed.len*46)
    const head=sample(orbit,age)
    const flow=field(head.r,head.z)
    const speed=Math.hypot(flow.radial/v.aspect,flow.axial*HALF_HEIGHT,head.r*flow.angular)/MAX_SPEED
    const color=speedColor(speed)
    ctx.globalAlpha=seed.opacity*smooth(0,.38,age)*(1-smooth(.78,1.65,Math.abs(head.z)))*.78
    ctx.lineWidth=seed.size*(v.mini?.48:1)
    ctx.strokeStyle=color
    ctx.beginPath()
    for(let j=0;j<=detail;j++){
      const past = seed.len*f.force*(1-j/detail)
      if(age-past<0 || age-past>orbit.duration) continue
      const p=sample(orbit,age-past)
      const pos=project(v,p.r*Math.exp(.5*past),p.angle*m+seed.angle,p.z*Math.exp(BETA*past))
      ctx.lineTo(pos.x,pos.y)
    }
    ctx.stroke()
    const pos=project(v,head.r,head.angle*m+seed.angle,head.z)
    circle(ctx,pos.x,pos.y,ctx.lineWidth*1.25,color)
  }
  ctx.restore()
}

const tracked = pathThrough(.195, 1)
const entryAge = 2.07
const entryAngle = sample(tracked,entryAge).angle
export const FOLLOW_DURATION = tracked.duration-entryAge
export function followPosition(view:View, start:number, elapsed:number, at=elapsed){
  const observed=clamp(at,0,FOLLOW_DURATION)
  const p=sample(tracked,entryAge+observed)
  const a=(p.angle-entryAngle)*Math.exp(H*(start-entryAge)) + 2.63
  // Recover the earlier radius and height separately before projecting. The
  // last observed position stays fixed in the world once the path ends.
  const past=Math.max(0,elapsed-observed)
  return project(view,p.r*Math.exp(.5*past),a,p.z*Math.exp(BETA*past))
}
export function followTrail(v:View,start:number,elapsed:number){
  const t=Math.min(elapsed,FOLLOW_DURATION)
  const len=Math.min(t,.53)
  const trail = []
  for (let i=0; i<=68; i++){
    trail.push(followPosition(v,start,elapsed,t-i/68*len))
  }
  return trail
}
function follow(ctx:Pen,v:View,frame:Frame){
  if (frame.follow===null) return
  const start=frame.follow, elapsed=frame.s-start
  if(elapsed<0 || elapsed>FOLLOW_DURATION+3.5) return
  const trail=followTrail(v,start,elapsed)
  const pos=trail[0]
  const margin=v.mini?5:15
  const k = v.mini?.52:1
  const x=clamp(pos.x,v.x+margin,v.x+v.w-margin)
  const y=clamp(pos.y,v.y+margin,v.y+v.h-margin)
  ctx.save()
  ctx.lineCap='round'
  // A dark keyline keeps the parcel visible as it crosses the bright center.
  for(const edge of [true,false]){
    for(let i=1;i<trail.length;i++){
      ctx.beginPath()
      ctx.moveTo(trail[i-1].x,trail[i-1].y)
      ctx.lineTo(trail[i].x,trail[i].y)
      ctx.strokeStyle=edge?'#020915':'#fff7ad'
      const fraction=i/(trail.length-1)
      ctx.globalAlpha=(1-fraction)**.81
      ctx.lineWidth=k*(edge ? 6.6:3.7)*(1-.77*fraction)
      ctx.stroke()
    }
  }
  ctx.globalAlpha=1
  if(pos.x!==x || pos.y!==y){
    ctx.translate(x,y)
    ctx.rotate(Math.atan2(pos.y-y,pos.x-x))
    ctx.beginPath()
    ctx.moveTo(6*k,0)
    ctx.lineTo(-6*k,-5*k)
    ctx.lineTo(-6*k,5*k)
    ctx.fillStyle='#fff4b5'
    ctx.fill()
  } else {
    circle(ctx,x,y,k*9,'#07131f')
    ctx.shadowBlur=18*k
    ctx.shadowColor='#fff2ae'
    circle(ctx,x,y,5.8*k,'#fff7b4')
    ctx.shadowBlur=0
    ctx.lineWidth=1.7*k
    ctx.strokeStyle='#fffce6'
    ctx.beginPath()
    ctx.arc(x,y,13.5*k,0,PI2)
    ctx.stroke()
    ctx.strokeStyle='#030912'
    ctx.lineWidth=1*k
    ctx.beginPath()
    ctx.arc(x,y,15*k,0,PI2)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawView(ctx:Pen,v:View,f:Frame,bank:Seeds|null,
  slice:(ctx:Pen,v:View,f:Frame)=>void) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(v.x,v.y,v.w,v.h)
  ctx.clip()
  if(v.mini && bank) {ctx.fillStyle='#060d16';ctx.fillRect(v.x,v.y,v.w,v.h)}
  fixedDots(ctx,v)
  if(v.radius>=1.3) {
    halo(ctx,v,f.force)
    if(v.mode==='volume'){
      edge(ctx,v,f)
      if(bank) fallback(ctx,v,f,bank)
    } else slice(ctx,v,f)
    annulus(ctx,v,f)
  }
  outlines(ctx,v,f)
  if(v.mode==='volume') follow(ctx,v,f)
  if (v.camera==='world' && v.radius< (v.mini?5:13)) locator(ctx,v)
  ctx.restore()
}
