import { seedRandom, smooth } from './model.ts'
import {
  WebGLRenderer, Scene, OrthographicCamera, Mesh, PlaneGeometry, ShaderMaterial,
  DoubleSide, AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, Vector2
} from 'three'

// A crisp, deterministic counterpart for browsers without WebGL.
function still(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  const d = Math.min(window.devicePixelRatio || 1, 2.5)
  canvas.width = Math.round(w * d)
  canvas.height = Math.round(h * d)
  ctx.scale(d,d)
  const rand = seedRandom(564114)
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 1.73
  const small = w/h < .98
  const amplitude = Math.min(w/1320,h/850)
  const scale = Math.min(1.42, Math.max(.78, Math.sqrt(amplitude)))
  ctx.globalCompositeOperation = 'lighter'
  ctx.save()
  ctx.translate(w/2,h/2)
  ctx.rotate(-.16)
  ctx.scale(Math.min(w*.29,h*.46),Math.min(w*.125,h*.173))
  for(const sign of [-1,1]){
    const glow=ctx.createRadialGradient(0,0,0,0,0,1)
    glow.addColorStop(0,sign===1?'#ffa9443b':'#43dbff24')
    glow.addColorStop(1,'transparent')
    ctx.strokeStyle=glow
    ctx.lineWidth=.033
    ctx.beginPath()
    for(let j=0;j<=180;j++){
      const r=.05+j/190,a=4.2*Math.log(.05+r)
      ctx.lineTo(sign*Math.cos(a)*r,sign*Math.sin(a)*r)
    }
    ctx.stroke()
  }
  ctx.restore()
  const palette = ['#2158b5', '#307fea', '#3f9bff', '#58c9ff', '#83e8ff', '#c4f6ff']
  function dot(x: number, y: number, size: number, c: number, a: number) {
    if (x < -2 || x > w+2 || y < -2 || y > h+2) return
    ctx.fillStyle = palette[c]
    ctx.globalAlpha = Math.min(1,a)
    const r = size * scale
    if (r < .62) {
      ctx.fillRect(x-r, y-r, 2*r, 2*r)
    } else {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 6.284)
      ctx.fill()
    }
  }
  for (let i=0; i<Math.max(2600, w*h/134); ++i) {
    const u=rand(), v=rand(), weight = rand() ** 3
    const mask = .2 + .8 * smooth(.05,.45, Math.hypot((u-.5)*.93, v-.5))
    dot(w*u,h*v, .34 + .68*weight, Math.floor(rand()*5)+1, (.14+weight*.56)*mask)
  }

  // Projection of a corrugated ribbon. Different sampling densities give
  // the folded edges the appearance of bright, sharply resolved caustics.
  for (const upper of [true,false]) {
    const shift = upper ? .16 : -.09
    const columns = Math.ceil(w / (small ? 1.93:2.55))
    const rows = Math.ceil(Math.min(226, Math.max(126, h/4.8)))
    for (let row=0;row<rows;row++) {
      const j = row/rows
      const a = j * Math.PI * 2
      const envelope = .72 + .28*Math.sin(a+1.34)
      const strong = Math.pow(rand(),3)
      const offset = rand()
      for (let col=-15;col<columns+15;col++) {
        let u = (col+offset+gauss()*.055)/columns
        const p = u + shift
        const bend = 1.34*Math.sin(p*5.3-1.35)+.54*Math.sin(p*9.6)
        const streak = a + bend + 4.5*p
        const v = j-.5
        const depth = Math.sin(streak + .8*v)
        const edge = Math.pow(.5+.5*Math.cos(streak),3)
        let side = (small?.16:.165)
            + (small?.047:.112)*Math.sin(p*6.34+1.45)
            + (small?.036:.055)*Math.sin(p*10.18-1.38)
            + (small?.117:.164)*Math.sin(streak)
            + (small?.088:.133)*v * (1+Math.sin(6.283*p+1.2))
            + .022*Math.sin(streak*2.2+u*12.4)
        if (!small) side -= .028
        const drift = rand() < .11 ? .019 + .09*rand()**4 : .00055 + .0021*(1-strong)
        let y = side + drift*gauss()
        let x = u + .033*Math.cos(streak+.52) + .13*v + gauss()*drift*.25
        if (!upper) { y = 1-y; x = 1-x }
        const mask = .065 + .935 * smooth(.22,.43, Math.hypot((x-.5)*.86, y-.5))
        const glow = .55 + .45*Math.sin(p*10.6 + a*.5 + (upper?.28:.9))
        const color = Math.min(5, Math.floor(.75 + rand()*1.4 + (1+depth)*.8 + glow*1.25 + .55*strong))
        const size = (.26+.29*rand()+.27*strong+.12*edge) * (.84+.14*depth+.26*glow)
        const light = (.12 + rand()**1.7*.48+.18*strong) * envelope * (.65+.65*glow+.46*edge)
        dot(w*x,h*y,size,color,light*mask)
      }
    }
  }
  ctx.globalAlpha = 1
}

// Two translucent sheets fold over themselves. The projected density rises
// at a fold, as do the hundreds of fine striations embedded in the surface.
const fold = `
  uniform float t, lower, portrait, dpr;
  varying vec3 coord;
  varying float depth;
  vec2 current(vec2 uv){
    float u=uv.x*1.55-.275;
    float v=uv.y*2.-1.;
    float b=u+lower*.20+.092*v;
    float breath=.075*sin(t*.44);
    float a=3.6*v+5.7*b+.72*sin(7.4*b-1.5+.31*t)+.28*cos(v*4.1+11.*b-t*.29)+.18*t;
    float curl=sin(a+breath+v*.38)+.32*sin(a*1.87+b*4.9+t*.26);
    float swell=.086*cos(5.75*u-.78+.21*sin(t*.45)+lower*.63)
      +.046*sin(12.6*u-1.15+t*.12+lower*.38);
    float y=.126+swell+.161*curl+.068*v*(1.-cos(u*6.28+t*.16))+.043*cos(2.3*v+7.2*u+t*.25);
    float x=u+.076*v+.065*cos(a-.27)+.026*sin(a*2.3-u*4.11);
    y=mix(y,y*.64+.055-.063*sin(x*3.14),portrait);
    depth=.5+.5*cos(a);
    coord=vec3(u,v,a);
    return mix(vec2(x,y),vec2(1.-x,1.-y),lower);
  }
`
const ripple = `
  uniform float t, lower, portrait;
  varying vec3 coord;
  varying float depth;
  varying vec2 point;
  uniform vec2 size;
  float filament(float x,float freq,float sharp){
    float atten=1.-smoothstep(1.3,5.8,fwidth(x)*freq);
    return pow(.5+.5*cos(x*freq),sharp)*atten;
  }
  void main(){
    float u=coord.x, v=coord.y, a=coord.z;
    float warp=v+.015*sin(14.*u+9.*v-t*.3)+.006*sin(29.*u-14.*v+t*.26);
    float flow=warp+.0046*sin(a*5.+t*.35)+.006*sin(7.*a-13.*u+t*.4);
    float ridge=clamp(length(vec2(dFdx(v),dFdy(v)))*size.y*.047,0.,1.);
    float ribs=filament(flow,69.,9.)+.92*filament(warp,161.,13.)+1.25*filament(flow,318.,5.);
    float thread=filament(flow,22.,29.);
    float gather=.5+.5*sin(4.1*a+2.64*v-9.*u+.18*t);
    float foam=.36+.64*pow(.5+.5*sin(13.*flow+2.*u+t*.26),2.);
    float caustic=pow(gather,2.)*(.37+.63*depth);
    float braids=.5+.5*cos(7.*a+9.*flow+sin(5.*u+t*.24));
    float pool=(.22+.93*caustic+.67*braids*braids);
    float light=(.049+.17*caustic+.214*pool*ribs+.18*thread*pool)*foam
      +ridge*ridge*(.135+.73*braids)+.031*pow(braids,5.)*depth;
    float hue=.5+.5*sin(2.65*v+5.4*u+1.63*lower+1.2*depth+.25*sin(t*.73));
    vec3 blue=mix(vec3(.052,.24,1.),vec3(.055,.85,1.),hue);
    vec3 color=mix(blue,vec3(.77,1.,1.),max(ridge*ridge*braids,thread*caustic*.7));
    float gild=pow(.5+.5*cos(warp*4.4+u*1.6+lower*1.4),14.)*pow(hue,1.8);
    color=mix(color,vec3(1.,.62,.24),gild*.58);
    float margin=length((point-.5)*mix(vec2(.81,1.12),vec2(.59,1.),portrait));
    float fade=smoothstep(.16,.47,margin)*(.07+.93*smoothstep(.20,.38,margin));
    float alpha=light*fade*(.5+.76*depth)*(1.-smoothstep(.65,1.,abs(v)));
    gl_FragColor=vec4(color,alpha);
  }
`
const velvet = `
  varying vec2 point;
  uniform float t, portrait;
  void main(){
    vec2 p=point-.5;
    p.y+=p.x*.235;
    p*=mix(vec2(.92,1.5),vec2(.72,1.),portrait);
    float r=length(p);
    float a=atan(p.y,p.x);
    float curl=3.*a+13.*log(.12+r)-t*.31+.17*sin(6.*a-t*.21);
    float spiral=.5+.5*sin(curl);
    float ripples=pow(.5+.5*sin(curl*4.+2.3*cos(2.*a+.2*t)),7.);
    float clouds=exp(-5.7*abs(r-.41))*(.4+.6*spiral*spiral);
    float wall=exp(-10.*abs(r-.51))*(.41+.59*spiral);
    vec3 night=vec3(.006,.018,.047)+vec3(.018,.082,.16)*clouds;
    night+=vec3(.015,.083,.17)*wall*(1.+.43*ripples);
    night+=vec3(.0,.066,.136)*pow(spiral,4.)*smoothstep(.055,.32,r)*(1.-smoothstep(.26,.61,r));
    // A very dim pair of arms beneath the caustics, in the plane of
    // the core to come. The same clock freezes at zero in reduced motion.
    vec2 q=(point-.5)*mix(vec2(.81,1.94),vec2(.73,2.44),portrait);
    q.y-=q.x*.41;
    float dist=length(q);
    float tide=.85+.15*sin(.5*t);
    float az=atan(q.y,q.x)+4.6*log(.034+dist)-.126*t;
    float arm=.5+.5*cos(2.*az+.19*sin(az*3.+dist*16.));
    float dusk=smoothstep(.012,.062,dist)*(1.-smoothstep(.078,.291,dist));
    float stria=pow(.5+.5*cos(az*12.+dist*81.),7.);
    vec3 tint=mix(vec3(.06,.68,.94),vec3(1.,.56,.14),.5+.5*cos(az));
    night+=tide*(dusk*tint*(.041*arm*arm+.081*pow(arm,12.)*(.42+.58*stria))
      +vec3(.15,.084,.022)*exp(-27.*dist));
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    gl_FragColor=vec4(night+(grain-.5)*.012,1.);
  }
`

export function createCover(canvas:HTMLCanvasElement, reduced:MediaQueryList){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'})
  if(!gl) return {show:()=>still(canvas),hide:()=>{}}
  const renderer=new WebGLRenderer({canvas,context:gl,alpha:false,antialias:false})
  const scene=new Scene(), camera=new OrthographicCamera(-1,1,1,-1,.1,8)
  const u={t:{value:0},portrait:{value:0},size:{value:new Vector2()},dpr:{value:1}}
  const sky=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,fragmentShader:velvet,
    vertexShader:`varying vec2 point;void main(){point=uv;gl_Position=vec4(position.xy,0.,1.);}`
  }))
  sky.frustumCulled=false
  scene.add(sky)
  const geometry=new PlaneGeometry(2,2,165,145)
  const random=seedRandom(90471)
  for(const lower of [0,1]){
    const material={
      uniforms:{...u,lower:{value:lower}},blending:AdditiveBlending,
      depthTest:false,depthWrite:false,transparent:true,
    }
    const silk=new Mesh(geometry,new ShaderMaterial({
      ...material,side:DoubleSide,forceSinglePass:true,fragmentShader:ripple,
      vertexShader:fold+`
      varying vec2 point;
      void main(){
        point=current(uv);
        gl_Position=vec4((point-.5)*vec2(2.,-2.),0.,1.);
      }`,
    }))
    silk.frustumCulled=false
    scene.add(silk)
    const points=new BufferGeometry()
    const stars=Float32Array.from({length:32500*3},()=>random())
    points.setAttribute('position',new Float32BufferAttribute(stars,3))
    const flecks=new Points(points,new ShaderMaterial({
      ...material,
      vertexShader:fold+`
        varying float energy, tint;
        void main(){
          float s=position.z;
          vec2 point=current(position.xy);
          float scatter=fract(s*849.232);
          point+=vec2(.32*sin(45.*s+t*.18),sin(s*294.+t*.23))*(.002+.17*pow(scatter,6.));
          if(s<.13)point=position.xy+vec2(sin(8.*s+t*.31),cos(s*7.+t*.3))*.006;
          gl_Position=vec4((point-.5)*vec2(2.,-2.),0.,1.);
          float sparkle=pow(fract(s*272.514),7.);
          float gate=smoothstep(.12,.46,length((point-.5)*mix(vec2(.8,1.),vec2(.49,1.),portrait)));
          energy=(.11+.68*sparkle+.32*depth)*gate*(.65+.35*sin(t*1.1+s*500.));
          tint=fract(s*47.);
          gl_PointSize=dpr*(1.35+sparkle*3.8);
        }`,
      fragmentShader:`
        varying float energy, tint;
        void main(){
          float q=length(gl_PointCoord*2.-1.);
          vec3 color=mix(vec3(.17,.52,1.),vec3(.61,.96,1.),tint);
          if(tint>.971)color=vec3(1.,.72,.35);
          gl_FragColor=vec4(color,(exp(-8.*q*q)+.16*exp(-3.*q*q))*energy);
        }`,
    }))
    flecks.frustumCulled=false
    scene.add(flecks)
  }
  let raf=0, last=0, visible=false
  function draw(now:number){
    if(!visible || document.hidden || reduced.matches)return
    if(now-last>=1000/30-1){
      u.t.value+=Math.min(.075,(now-last)/1000)
      renderer.render(scene,camera)
      last=now
    }
    raf=requestAnimationFrame(draw)
  }
  function show(){
    cancelAnimationFrame(raf)
    visible=true
    const w=canvas.clientWidth,h=canvas.clientHeight
    const d=Math.min(window.devicePixelRatio,2,Math.sqrt(3600000/(w*h)))
    renderer.setPixelRatio(d)
    renderer.setSize(w,h,false)
    u.size.value.set(w*d,h*d)
    u.dpr.value=d
    u.portrait.value=smooth(1.25,.7,w/h)
    if(reduced.matches)u.t.value=0
    renderer.render(scene,camera)
    if(!reduced.matches)raf=requestAnimationFrame(draw)
  }
  canvas.addEventListener('webglcontextrestored',()=>{if(visible)show()})
  return {show,hide(){visible=false;cancelAnimationFrame(raf)}}
}
