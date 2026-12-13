import { ANNULUS, BETA, END, H, HALF_HEIGHT, clamp, field, omega, pathThrough, sample, scales, seedRandom, smooth } from './model.ts'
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
// Fixed radii separated by a quarter-decade in length. As magnification
// increases they sweep across the camera plane. These are scale marks,
// separate from the projected annulus and the physical tracer table.
export function scaleRings(v:View){
  if(v.mini || v.camera!=='ride' || v.mode!=='volume')return []
  const rings=[]
  for(let i=-3;i<=20;i++){
    const radius=v.unit*.758*10**(-i/4)
    const distance=radius/v.radius
    if(distance>.93 && distance<5.6)rings.push({i,radius,distance})
  }
  return rings
}
function plunge(ctx:Pen,v:View,f:Frame){
  const rings=scaleRings(v)
  if(!rings.length || !f.force)return
  ctx.save()
  ctx.translate(v.cx,v.cy)
  const depth=f.s/END
  // A second, very sparse depth cue with the same fixed world coordinates.
  // These points are reference dust, independent of the moving parcels.
  for(let j=0;j<outside.length;j+=2){
    const dust=outside[j],r=dust.radius*v.unit
    const k=r/v.radius
    if(k<1.15 || k>7)continue
    const a=dust.angle, x=Math.cos(a)*r, y=Math.sin(a)*r
    if(x < -v.cx-2 || x>v.w-v.cx+2 || y < -v.cy-2 || y>v.h-v.cy+2)continue
    ctx.globalAlpha=(.15+.56*depth)*smooth(1.15,1.68,k)*(1-smooth(4.5,7,k))*dust.len**.3*f.force
    const size=dust.size*.94
    ctx.fillStyle=j%6===0?'#b0e9ff':'#70acfa'
    ctx.fillRect(x-size,y-size,2*size,2*size)
    if(dust.len>.52){
      ctx.strokeStyle='#5d9bff9c'
      ctx.lineWidth=.73
      ctx.beginPath()
      ctx.moveTo(x,y)
      const trail=1-(.016+.094*depth)*dust.len
      ctx.lineTo(x*trail,y*trail)
      ctx.stroke()
    }
  }
  const weight=(f.previous===null?1:.51)*f.force*(.35+.65*depth)
  // Fade only the scale marks at the edges of the framing box, just
  // before the camera and subtitle. Leave the equatorial ticks crisp.
  const extent=v.focusHeight/2+14
  const ink=ctx.createLinearGradient(0,-extent,0,extent)
  ink.addColorStop(0,'#658fff00')
  ink.addColorStop(.12,'#667aff1a')
  ink.addColorStop(.4,'#6996ff57')
  ink.addColorStop(.56,'#69ceff65')
  ink.addColorStop(.84,'#716fff25')
  ink.addColorStop(1,'#617fff00')
  for(const {i,radius:r,distance:d} of rings){
    const rail=v.focusWidth*.5
    const sideFade=1-.96*smooth(.9*rail,rail+46,r)
    const gain=weight*sideFade*smooth(.93,1.5,d)*(1-smooth(3.15,5.6,d))
    ctx.globalAlpha=gain
    ctx.lineWidth=i%2===0?1:.68
    ctx.strokeStyle=ink
    ctx.beginPath()
    ctx.arc(0,0,r,0,PI2)
    ctx.stroke()
    ctx.lineWidth=.75
    ctx.beginPath()
    for(let j=0;j<96;j++){
      const a=PI2*j/96
      const extent=j%12===0?11:j%4===0?5:1.75
      const x=Math.cos(a),y=Math.sin(a)
      ctx.moveTo(r*x,r*y)
      ctx.lineTo((r+extent)*x,(r+extent)*y)
    }
    ctx.stroke()
    // Two opposed platinum ticks distinguish full decades of remaining
    // time from the quieter half-decade circles.
    if(i%2===0){
      ctx.strokeStyle='#e3f3ffba'
      ctx.lineWidth=1.35
      ctx.beginPath()
      for(const sign of [-1,1]){
        ctx.moveTo(sign*(r-3),0)
        ctx.lineTo(sign*(r+12),0)
      }
      ctx.stroke()
    }
    ctx.lineWidth=1
    for(const side of [0,Math.PI]){
      const a=side+.46*Math.sin(i*2.384)
      const fade=1-smooth(.72,1,Math.abs(r*Math.sin(a))/extent)
      ctx.globalAlpha=gain*.58*fade
      ctx.strokeStyle='#98dfff'
      ctx.beginPath()
      ctx.arc(0,0,r,a,a+.11)
      ctx.stroke()
      ctx.globalAlpha=gain*.82*fade
      circle(ctx,r*Math.cos(a),r*Math.sin(a),1.46,'#dbfaff')
    }
  }
  ctx.restore()
}

function edge(ctx: Pen,v:View,f:Frame){
  if(v.radius<3) return
  const w=v.radius, sin=Math.sin(v.pitch), cos=Math.cos(v.pitch)
  const depth=f.s/END
  const tint=`rgba(${52+28*depth},${136+21*depth},${231+24*depth},.55)`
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
    ctx.globalAlpha=near*(.28+p.size*.35)*Math.min(1,w/30)
    if(p.len>.08 && f.force>.05) {
      const len = p.len * f.force * (.78+1.57*depth)*omega(r)
      ctx.beginPath()
      for(let i=0;i<16;++i) {
        const az = angle-len*(1-i/15)
        ctx.lineTo(v.cx+r*w*Math.cos(az),v.cy-r*w*(sin*Math.sin(az)+p.z*cos))
      }
      ctx.lineWidth=v.mini?.5:.65+p.size*.24
      ctx.strokeStyle=tint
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
  if(!v.mini && v.mode==='volume'){
    ctx.shadowColor='#279bff'
    ctx.shadowBlur=9
    ring(ctx,v,r,0,selected?'#e8fbffcd':'#a8eaff57',selected?2:.96)
    ctx.shadowBlur=0
  }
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

// A lightweight optical layer for Canvas-only renderers. Paint a few
// translucent meridians from the same trajectory rows as the WebGL sheets.
// Draw the glow in screen space so it stays soft when the camera turns.
function luminousProfiles(ctx:Pen,v:View,f:Frame,bank:Seeds){
  const r=v.radius,depth=f.s/END
  if(v.mini || r<5 || f.force<.01)return
  ctx.save()
  ctx.lineJoin=ctx.lineCap='round'
  ctx.globalCompositeOperation='screen'
  function haze(x:number,y:number,w:number,h:number,color:string,power:number){
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(w,h)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,color)
    g.addColorStop(1,'transparent')
    ctx.fillStyle=g
    ctx.globalAlpha=power*f.force
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  const sin=Math.abs(Math.sin(v.pitch)),cos=Math.abs(Math.cos(v.pitch))
  const height=HALF_HEIGHT*r*v.aspect*cos
  haze(v.cx,v.cy,1.57*r,r*(.13+1.34*sin),'#087bf5',.27+.25*depth)
  haze(v.cx,v.cy,.81*r,r*(.09+.68*sin),'#ff9e26',.35+.42*depth)
  haze(v.cx,v.cy,.32*r,r*(.15+.23*sin),'#ffddb0',.15+.48*depth)
  for(const sign of [-1,1]){
    haze(v.cx,v.cy+sign*height*.7,r*.4,r*.22+height*.92,'#0dbbff',cos*(.24+.31*depth))
  }
  for(const id of [8,9,24,25,40,41,52,53,66,67,76,77]){
    const row=bank.rows[id]
    const knots=Array.from({length:117},(_,j)=>{
      const t=j/116*row.duration
      const p=sample(row,t)
      return {r:p.r,z:p.z,a:p.angle*Math.exp(H*(f.s-t))}
    })
    for(let j=0;j<4;j++){
      const angle=j*1.57+id*.34+.6*f.time
      ctx.beginPath()
      for(const pt of knots){
        const q=project(v,pt.r,angle+pt.a,pt.z)
        ctx.lineTo(q.x,q.y)
      }
      const tip=project(v,knots.at(-1)!.r,angle+knots.at(-1)!.a,knots.at(-1)!.z)
      const g=ctx.createLinearGradient(v.cx,v.cy,tip.x,tip.y)
      g.addColorStop(0,id<52?'#ffb0421f':'#29baff12')
      g.addColorStop(.1,id<52?'#ffb04246':'#29baff49')
      g.addColorStop(.24,'#54f8ff')
      g.addColorStop(.53,'#0c98ff')
      g.addColorStop(1,'transparent')
      ctx.strokeStyle=g
      const intensity=(.75+.55*depth)*f.force
      ctx.globalAlpha=.032*intensity
      ctx.lineWidth=.088*r
      ctx.stroke()
      ctx.globalAlpha=.18*intensity
      ctx.lineWidth=Math.max(.65,.009*r)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function fallback(ctx:Pen,v:View,f:Frame,bank:Seeds){
  const num=v.mini?220:980
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  luminousProfiles(ctx,v,f,bank)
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
    if(!v.mini && seed.len>.05){
      ctx.save()
      ctx.lineWidth*=6.4
      ctx.globalAlpha*=.115
      ctx.stroke()
      ctx.restore()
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
export function followTrail(v:View,start:number,elapsed:number,exposure=.53){
  const t=Math.min(elapsed,FOLLOW_DURATION)
  const len=Math.min(t,exposure)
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
  // Keep the last turn visible as the parcel climbs. Every point is
  // still a projected sample of its actual earlier world position.
  const lift=smooth(.9,1.53,elapsed)
  const trail=followTrail(v,start,elapsed,.53+.42*lift)
  const pos=trail[0]
  const launch=v.camera==='world'?v.radius*Math.exp(.5*elapsed):v.radius
  const k=v.mini?.52:.66+.34*smooth(42,113,launch)
  const margin=v.mini?5:15*k
  const x=clamp(pos.x,v.x+margin,v.x+v.w-margin)
  const y=clamp(pos.y,v.y+margin,v.y+v.h-margin)
  ctx.save()
  ctx.lineCap='round'
  if(!v.mini && lift>0){
    const tip=trail[trail.length-1]
    const gold=ctx.createLinearGradient(pos.x,pos.y,tip.x,tip.y)
    gold.addColorStop(0,'#ffcf6edd')
    gold.addColorStop(.64,'#ffad376e')
    gold.addColorStop(1,'#ffbc5100')
    ctx.globalAlpha=.62*lift
    ctx.strokeStyle=gold
    ctx.lineWidth=8*k
    ctx.shadowBlur=11*k
    ctx.shadowColor='#ffb23a'
    ctx.beginPath()
    for(const point of trail)ctx.lineTo(point.x,point.y)
    ctx.stroke()
    ctx.shadowBlur=0
  }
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
    if(bank || v.mode!=='volume')halo(ctx,v,f.force)
    if(v.mode==='volume'){
      plunge(ctx,v,f)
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
