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

// Soft light under the projected streamlines. Sample the field in the
// same normalized coordinates as the paths, then stretch the axial scale
// separately when drawing. This cache contains no animation or path state.
let section:HTMLCanvasElement|undefined
const extent=1.87
function sectionLight(){
  if(section)return section
  section=document.createElement('canvas')
  section.width=section.height=380
  const brush=section.getContext('2d')!
  const image=brush.createImageData(section.width,section.height)
  const colors=speedLut.map(color=>color.match(/\d+/g)!.map(Number))
  for(let i=0;i<section.width;i++){
    const r=Math.abs((2*(i+.5)/section.width-1)*extent)
    for(let j=0;j<section.height;j++){
      const z=(1-2*(j+.5)/section.height)*extent
      const h=Math.abs(z+.024),f=field(r,z)
      const speed=clamp(Math.hypot(f.radial,f.axial*HALF_HEIGHT,r*f.angular)/MAX_SPEED)
      const tint=colors[Math.round(speed*100)]
      const input=Math.exp(-h*(6+5*r)-.7*r)
      const jet=Math.exp(-((r/(.33+.09*h))**2))*(1-Math.exp(-h*6))
      const haze=(.16*input+.15*jet+.06*speed)* (1-smooth(1.17,1.74,h))*(1-smooth(1.15,1.82,r))
      const index=4*(j*section.width+i)
      image.data[index]=tint[0]
      image.data[index+1]=tint[1]
      image.data[index+2]=tint[2]
      image.data[index+3]=Math.round(255*haze)
    }
  }
  brush.putImageData(image,0,0)
  return section
}
function equatorialLight(ctx:Pen,v:View,f:Frame){
  const r=v.radius
  const g=ctx.createRadialGradient(v.cx,v.cy,0,v.cx,v.cy,r*1.85)
  g.addColorStop(0,'#010611ec')
  g.addColorStop(.063,'#1b539b33')
  g.addColorStop(.13,'#ff8b143d')
  g.addColorStop(.176,'#ffc25c80')
  g.addColorStop(.224,'#ff831856')
  g.addColorStop(.303,'#ff933015')
  g.addColorStop(.44,'#2897ea38')
  g.addColorStop(.662,'#1a8efa36')
  g.addColorStop(.72,'#4164ce15')
  g.addColorStop(1,'transparent')
  ctx.globalAlpha=f.force
  ctx.fillStyle=g
  ctx.fillRect(v.cx-2*r,v.cy-2*r,4*r,4*r)
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<42;i++){
    const a=i*2.39996-v.yaw+Math.sin(i*4.2+f.time*.19)*.12
    ctx.beginPath()
    for(let j=0;j<topPath.length;j+=2){
      const p=topPath[j]
      if(p.r<.115)break
      const theta=p.angle*v.aspect+a
      ctx.lineTo(v.cx+r*p.r*Math.cos(theta),v.cy-r*p.r*Math.sin(theta))
    }
    ctx.strokeStyle=i%3===0?'#7ffffa':'#259bff'
    ctx.lineWidth=(.011+.014*Math.cos(i*2.63)**2)*r
    ctx.globalAlpha=f.force*(.01+.021*(1+Math.cos(3*i+f.time))*.5)
    ctx.stroke()
  }
  ctx.restore()
  ctx.globalAlpha=1
}

function explain(ctx:Pen,x:number,y:number,offset:number,label:string,dy=-25,elbow=.32){
  ctx.save()
  ctx.font='500 13px DM,sans-serif'
  ctx.textAlign=offset<0?'right':'left'
  ctx.textBaseline='middle'
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.lineTo(x+offset*elbow,y+dy)
  ctx.lineTo(x+offset,y+dy)
  ctx.strokeStyle='#020b1896'
  ctx.lineWidth=2.4
  ctx.stroke()
  ctx.strokeStyle='#a5ecffac'
  ctx.lineWidth=.85
  ctx.stroke()
  circle(ctx,x,y,3.8,'#020b18bf')
  circle(ctx,x,y,2.5,'#bdf6ff')
  ctx.shadowBlur=6
  ctx.shadowColor='#020b18'
  ctx.fillStyle='#cceeff'
  ctx.fillText(label,x+offset+Math.sign(offset)*8,y+dy)
  ctx.restore()
}

// Choose a clear diagonal once for the fixed probe anchors. The orbiting
// markers may pass underneath the leader without making the label jump.
function axisLabel(ctx:Pen,v:View,f:Frame){
  const r=v.radius
  if(v.mini || v.w<1040 || v.h<630 || r<103 || r>219 || f.previous!==null)return
  const dx=1.41*r,dy=.87*r
  if(dx+122>v.w/2-f.inset.w-39 || f.probes.some(p=>p.r*r<28))return
  for(const side of [1,-1])for(const up of [-1,1]){
    const x=side*dx*.67,y=up*dy
    const crowded=f.probes.some(probe=>{
      const pos=project(v,probe.r,probe.angle,0)
      const a=pos.x-v.cx,b=pos.y-v.cy
      const u=clamp((a*x+b*y)/(x*x+y*y))
      return Math.hypot(a-u*x,b-u*y)<23 || (a*side>Math.abs(x)-22 && Math.abs(b-y)<23)
    })
    if(!crowded){
      explain(ctx,v.cx,v.cy,side*dx,'Center · 0 swirl',y,.67)
      return
    }
  }
}

function top(ctx:Pen,v:View,f:Frame) {
  equatorialLight(ctx,v,f)
  const step = v.mini ? 3 : 1
  const radius=v.radius
  const size=clamp((radius/180)**.6,.45,1.55)
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  ctx.lineCap='round'
  for (let j=0;j<flat.length;j+=step){
    const seed=flat[j]
    const time = (f.time/DT + (seed.phase+1)*topPath.length) % topPath.length
    const head=at(topPath,time)
    const a=seed.az-v.yaw
    const decay=smooth(.065,.35,head.r)*(1-smooth(1.3,1.61,head.r))
    ctx.globalAlpha=Math.min(1,seed.power*decay*size)*f.force
    if(decay<.02)continue
    const t0=Math.max(0,time-1.4*seed.duration)
    const color=tint(head.r,0,v.aspect)
    ctx.strokeStyle=color
    const pieces=seed.duration>25 && !v.mini?4:1
    const power=ctx.globalAlpha
    let pos={x:0,y:0}
    for(let n=1;n<=pieces;n++){
      const start=t0+(time-t0)*(n-1)/pieces
      const end=t0+(time-t0)*n/pieces
      ctx.lineWidth=seed.width*size*(.22+.99*n/pieces)
      ctx.globalAlpha=power*(n/pieces)**.76
      ctx.beginPath()
      for(let t=start;t<end;t+=1.35){
        const p=at(topPath,t)
        const angle=a+p.angle*v.aspect
        ctx.lineTo(v.cx+radius*p.r*Math.cos(angle),v.cy-radius*p.r*Math.sin(angle))
      }
      const tip=at(topPath,end)
      pos=project(v,tip.r,seed.az+tip.angle*v.aspect,0)
      ctx.lineTo(pos.x,pos.y)
      ctx.stroke()
    }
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

  axisLabel(ctx,v,f)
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
    ctx.shadowBlur=v.mini?3:15
    ctx.shadowColor=color
    circle(ctx,pos.x,pos.y,v.mini?3.8:14,'#020812')
    ctx.shadowBlur=0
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
  ctx.globalAlpha=f.force
  ctx.drawImage(sectionLight(),v.cx-extent*r,v.cy-extent*h,2*extent*r,2*extent*h)
  ctx.restore()
  ctx.lineCap='round'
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
      const count=row.length
      const visible=index%4===1 && index<15
      const from=toXY(row[0],side),to=toXY(row[count-1],side)
      const light=ctx.createLinearGradient(from.x,from.y,to.x,to.y)
      light.addColorStop(0,'transparent')
      light.addColorStop(.16,'#259fff')
      light.addColorStop(.28,'#73eeff')
      light.addColorStop(.4,index<10?'#ffa839':'#73f7ff')
      light.addColorStop(.57,'#60efff')
      light.addColorStop(.72,'#257eff')
      light.addColorStop(1,'transparent')
      ctx.globalAlpha=f.force*(visible?.093:.052)
      ctx.lineWidth=scale*(visible?12:7)
      ctx.strokeStyle=light
      ctx.beginPath()
      for(let k=0;k<count;k+=3){
        const a=toXY(row[k],side)
        ctx.lineTo(a.x,a.y)
      }
      ctx.stroke()
      ctx.lineWidth=scale*(visible?1.25:.88)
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
      const n=v.mini ? 5:9+index%5
      for(let i=0;i<n;i++){
        const t=((f.time/DT + (1+offset+(i+.29*Math.sin(i*31+index))/n)*count + side*12)%count+count)%count
        const p=at(row,t)
        const pos=toXY(p,side)
        const color=tint(p.r,p.z,v.aspect)
        ctx.globalAlpha=(1-smooth(1.01,1.61,Math.abs(p.z)))*smooth(0,34,t)*(.22+.78*f.force)*(1-smooth(1.24,1.61,p.r))
        ctx.strokeStyle=color
        const alpha=ctx.globalAlpha
        const length=12+Math.round(9*Math.sin(index+i*7)**2)
        for(let k=3;k>=1;k--){
          ctx.globalAlpha=alpha*(4-k)/3
          ctx.lineWidth=scale*(.46+(4-k)*.39)
          ctx.beginPath()
          for(let n=4;n>=0;n--){
            const sample=t-(k-1+n/4)*length*f.force/3
            const {x,y}=toXY(at(row,sample),side)
            ctx.lineTo(x,y)
          }
          ctx.stroke()
        }
        circle(ctx,pos.x,pos.y,scale*1.27,'#d2f2ff')
      }
      if(visible && !v.mini && r>30){
        ctx.globalAlpha=f.force
        // Place direction markers by arclength in the projected section.
        let distance=0
        for(let i=1;i<count;i++){
          const a=toXY(row[i-1],side),b=toXY(row[i],side)
          distance+=Math.hypot(b.x-a.x,b.y-a.y)
          if (distance>r*.55) {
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
  if(!v.mini && v.w>=990 && r>=85 && r<=175 && v.h>580 && f.previous===null){
    explain(ctx,v.cx-r*1.22,v.cy,-r*.58,'Fluid in')
    explain(ctx,v.cx+r*.26,v.cy-h*.83,r*.68,'Jet out')
    if(r*1.72+113<v.w/2-f.inset.w-35){
      const y=v.cy+.024*h
      ctx.save()
      ctx.lineWidth=1
      ctx.strokeStyle='#dff7ffd4'
      ctx.beginPath()
      ctx.moveTo(v.cx+r*.92,y)
      ctx.lineTo(v.cx+r*1.17,y)
      ctx.stroke()
      ctx.restore()
      explain(ctx,v.cx+r*1.17,y,r*.55,'Dividing layer',Math.max(35,r*.39),.52)
    }
  }
  if(!v.mini && v.radius>38){
    const inflow=field(1.04,0)
    const rise=8*inflow.axial*h/(-inflow.radial*r)
    for(const side of [-1,1]){
      const x = v.cx+side*r*1.04
      arrow(ctx,{x:x+side*8,y:v.cy+rise},{x,y:v.cy},10*scale)
      const y = v.cy+h*.88*side
      arrow(ctx,{x:v.cx,y:y-side*8},{x:v.cx,y},10*scale)
    }
  }
}
export function drawSlice(ctx:Pen,v:View,f:Frame) {
  if(v.mode==='horizontal')top(ctx,v,f)
  else vertical(ctx,v,f)
}
