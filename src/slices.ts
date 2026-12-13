import { circle, type Pen } from './illustration.ts'
import { ANNULUS, H, HALF_HEIGHT, clamp, field, seedRandom, smooth } from './model.ts'
import { type Frame, type View, project, speedColor } from './geometry.ts'
import { MAX_SPEED } from './seeds.ts'

const TURN = 2*Math.PI
const rand=seedRandom(40577)
type Point = {x:number,y:number}
function arrow(ctx:Pen, from:Point, to:Point, length:number, color='#e7faff') {
  const a=Math.atan2(to.y-from.y,to.x-from.x)
  ctx.save()
  ctx.translate(to.x,to.y)
  ctx.rotate(a)
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.moveTo(length*.7,0)
  ctx.lineTo(-length*.74,length*.48)
  ctx.lineTo(-length*.44,0)
  ctx.lineTo(-length*.74,-length*.48)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}
const speedLut=Array.from({length:101},(_,i)=>speedColor(i/100))
function tint(r:number,z:number,aspect:number) {
  const u=field(r,z)
  return speedLut[Math.round(100*clamp(Math.hypot(u.radial/aspect, u.angular*r, u.axial*HALF_HEIGHT)/MAX_SPEED))]
}

// Frozen-time streamlines of the velocity projected onto the selected
// plane. The 3D tracked parcel never pretends to stay inside a slice.
type Vertex = {r:number,z:number,angle:number}
const DT=.006
function trace(p: Vertex, dt:number, horizontal:boolean):Vertex {
  const u=field(p.r,p.z)
  const next=field(p.r+u.radial*dt/2, horizontal ? 0:p.z+u.axial*dt/2)
  return {
    r: p.r + next.radial*dt,
    z: horizontal ? 0:p.z+next.axial*dt,
    angle: p.angle+next.angular*dt,
  }
}
function streamline(r0:number, sign:number) {
  const horizontal=sign===0
  const init={r:r0,z:horizontal ? 0:.24*sign-.024,angle:0}
  const row:Vertex[]=[init]
  for(const step of [-1,1]) {
    let p=init
    for(let i=0;i<900;i++){
      p=trace(p,DT*step,horizontal)
      if(p.r>1.61 || p.r<.018 || Math.abs(p.z)>1.63)break
      if(step===-1) row.unshift(p)
      else row.push(p)
    }
  }
  return row
}
function at(path: Vertex[],phase:number):Vertex {
  const i=clamp(phase,0,path.length-1.001)
  const j=Math.floor(i),l=path[j], r=path[j+1], f=i-j
  return {r:l.r+f*(r.r-l.r),z:l.z+f*(r.z-l.z),angle:l.angle+f*(r.angle-l.angle)}
}
const topPath=streamline(.37,0)
const flat = Array.from({length:1230},(_,i)=>({
  phase:rand(), az:rand()*TURN, duration:i%6===0 ? 30+75*rand():2+26*rand()**2,
  width:.44+rand()*.9, power:.2+.79*rand(),
}))

function top(ctx:Pen,v:View,f:Frame) {
  const step = v.mini ? 3 : 1
  const radius=v.radius
  const size=clamp((radius/180)**.6,.45,1.55)
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  for (let j=0;j<flat.length;j+=step){
    const seed=flat[j]
    const time = (f.time/DT + (seed.phase+1)*topPath.length) % topPath.length
    const head=at(topPath,time)
    const a=seed.az-v.yaw
    const decay=smooth(.065,.35,head.r)*(1-smooth(1.3,1.61,head.r))
    ctx.globalAlpha=Math.min(1,seed.power*decay*size)*f.force
    if(decay<.02)continue
    const t0=Math.max(0,time-seed.duration)
    const color=tint(head.r,0,v.aspect)
    ctx.strokeStyle=color
    ctx.lineWidth=seed.width*size
    ctx.beginPath()
    for(let t=t0;t<time;t+=1.35){
      const p=topPath[Math.floor(t)]
      const angle=a+p.angle*v.aspect
      ctx.lineTo(v.cx+radius*p.r*Math.cos(angle),v.cy-radius*p.r*Math.sin(angle))
    }
    const pos=project(v,head.r,seed.az+head.angle*v.aspect,0)
    ctx.lineTo(pos.x,pos.y)
    ctx.stroke()
    circle(ctx,pos.x,pos.y,1.39*size*seed.width,color)
  }
  ctx.restore()
  if(!v.mini && radius>42){
    for(let i=0;i<14;i++){
      const r=i%2===0?.66:1.03
      const a=i/14*TURN+f.time*.3
      const u=field(r,0)
      const b=project(v,r,a,0)
      const start=project(v,r-u.radial*.012,a-u.angular*v.aspect*.012,0)
      arrow(ctx,start,b,6*size)
    }
  }
  ctx.save()
  ctx.setLineDash([3,5])
  ctx.strokeStyle='#b8d5f36b'
  ctx.lineWidth=.85
  ctx.beginPath()
  ctx.arc(v.cx,v.cy,radius,0,TURN)
  ctx.stroke()
  ctx.restore()

  // Both probes measure the same instantaneous equatorial profile.
  f.probes.forEach((point,i)=>{
    const pos=project(v,point.r,point.angle,0)
    const r=point.r*radius
    const color=i===0?'#c8f6ff':'#fff1ca'
    ctx.save()
    ctx.strokeStyle='#060c14c7'
    ctx.beginPath()
    ctx.arc(v.cx,v.cy,r,0,TURN)
    ctx.lineWidth=3.5
    ctx.stroke()
    ctx.strokeStyle=color
    ctx.lineWidth=1.35
    ctx.stroke()
    if(!v.mini && r>6){
      const a=point.angle+(Math.expm1(H*f.s)/H+f.time-f.s)*field(point.r,0).angular
      const q=project(v,point.r,a,0)
      circle(ctx,q.x,q.y,4.7,'#05101a')
      circle(ctx,q.x,q.y,3.2,color)
    }
    circle(ctx,pos.x,pos.y,v.mini?3.8:14,'#020812')
    circle(ctx,pos.x,pos.y,v.mini?2.9:12,color)
    if(!v.mini){
      ctx.font='bold 14px DM, sans-serif'
      ctx.fillStyle='#06101b'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.fillText(i===0?'A':'B',pos.x,pos.y+.4)
    }
    ctx.restore()
  })
}

const turns=[.032,.066,.099,.14,.18,.217,.256,.295,.34,.39,.442,.508,.587,.676,.756,.862,.988,1.12]
const meridians=[1,-1].flatMap(sign=>turns.map((r,i)=>({
  row:streamline(r,sign),index:i,offset:rand(),
})))
function vertical(ctx:Pen,v:View,f:Frame){
  const r=v.radius, h=r*HALF_HEIGHT*v.aspect
  const scale=clamp((v.radius/160)**.56,.37,1.65)
  const toXY=(p:Vertex,side:number)=>({x:v.cx+side*r*p.r,y:v.cy-p.z*h})
  ctx.save()
  ctx.setLineDash([4,6])
  ctx.strokeStyle='#a1e0f741'
  ctx.beginPath()
  ctx.moveTo(v.cx,v.cy-h*1.55)
  ctx.lineTo(v.cx,v.cy+h*1.55)
  ctx.moveTo(v.cx-1.56*r,v.cy)
  ctx.lineTo(v.cx+1.56*r,v.cy)
  ctx.stroke()
  ctx.restore()

  for(const side of [1,-1]){
    for(const {row,index,offset} of meridians) {
      ctx.lineWidth=scale*(index%4===1?1.6:.95)
      const count=row.length
      const visible=index%3===1 && index<15
      for(let j=0;j<count-1;j+=6){
        const p=row[j]
        ctx.strokeStyle=tint(p.r,p.z,v.aspect)
        ctx.globalAlpha=(visible?.52:.23)* (1-smooth(1.03,1.62,Math.abs(p.z))) * f.force * (1-smooth(1.24,1.61,p.r))
        ctx.beginPath()
        for(let k=j;k<=Math.min(j+6,count-1);k+=1) {
          const {x,y}=toXY(row[k],side)
          ctx.lineTo(x,y)
        }
        ctx.stroke()
      }
      const n=v.mini ? 6:15
      for(let i=0;i<n;i++){
        const t=((f.time/DT + (1+offset+i/n)*count + side*12)%count+count)%count
        const p=at(row,t)
        const pos=toXY(p,side)
        const color=tint(p.r,p.z,v.aspect)
        ctx.globalAlpha=(1-smooth(1.01,1.61,Math.abs(p.z)))*smooth(0,34,t)*(.22+.78*f.force)*(1-smooth(1.24,1.61,p.r))
        ctx.strokeStyle=color
        ctx.lineWidth=1.5*scale
        ctx.beginPath()
        for(let k=9;k>=0;k--){
          const {x,y}=toXY(at(row,t-k*f.force),side)
          ctx.lineTo(x,y)
        }
        ctx.stroke()
        circle(ctx,pos.x,pos.y,scale*1.38,'#d2f2ff')
      }
      if(visible && !v.mini && r>30){
        ctx.globalAlpha=f.force
        // Place direction markers by arclength in the projected section.
        let distance=0
        for(let i=1;i<count;i++){
          const a=toXY(row[i-1],side),b=toXY(row[i],side)
          distance+=Math.hypot(b.x-a.x,b.y-a.y)
          if (distance>r*.39) {
            if(Math.abs(row[i].z)<1.13 && (row[i].r<.36 || Math.abs(row[i].z)>.045)){
              arrow(ctx,a,b,7*scale)
            }
            distance=0
          }
        }
      }
    }
    ctx.globalAlpha=1
    ctx.strokeStyle=f.ringHover?'#d6f8ff':'#92def9aa'
    ctx.lineWidth=1
    ctx.setLineDash([2,3])
    ctx.strokeRect(v.cx+side*ANNULUS*r-r*.052,v.cy-.18*h,.104*r,.36*h)
    ctx.setLineDash([])
  }
  if(!v.mini && v.radius>38){
    for(const side of [-1,1]){
      const x = v.cx+side*r*1.04
      arrow(ctx,{x:x+side*8,y:v.cy},{x,y:v.cy+.018*h},10*scale)
      const y = v.cy+h*.88*side
      arrow(ctx,{x:v.cx,y:y-side*8},{x:v.cx,y},10*scale)
    }
  }
}
export function drawSlice(ctx:Pen,v:View,f:Frame) {
  if(v.mode==='horizontal')top(ctx,v,f)
  else vertical(ctx,v,f)
}
