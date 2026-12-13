import {
  WebGLRenderer, Scene, OrthographicCamera, InstancedBufferGeometry, InstancedBufferAttribute,
  Float32BufferAttribute, DataTexture, ShaderMaterial, Mesh, Points, AdditiveBlending,
  FloatType, RGBAFormat, RedFormat, NearestFilter, DoubleSide, Vector2, BufferGeometry,
} from 'three'
import { type Frame, type View, colors } from './geometry.ts'
import { SAMPLES, type Seeds } from './seeds.ts'
import { HALF_HEIGHT, H, BETA } from './model.ts'

// In these materials the gradient is expressed directly in display sRGB.
// Additive subpixel filaments and tiny, feathered heads share the same scale.
const palette = colors.map(([x,r,g,b],i)=>{
  const c = `vec3(${r}.0,${g}.0,${b}.0)/255.0`
  if(i===0) return `vec3 color = ${c};`
  return `color=mix(color, ${c},clamp((s-${colors[i-1][0].toFixed(3)})/${(x-colors[i-1][0]).toFixed(3)},0.0,1.0));`
}).join('\n')

const common = `
  uniform sampler2D paths;
  uniform sampler2D inwards;
  uniform float time;
  uniform float sNow;
  uniform float force;
  uniform float aspect;
  uniform float ratio;
  uniform float density;
  uniform float lineScale;
  uniform vec2 viewport;
  attribute vec4 parcel; // normalized table row, birth offset, angle at entry, lifespan
  attribute vec3 brush;  // exposure, opacity, width
  varying vec3 vColor;
  varying float vAlpha;
  varying float side;
  const float HEIGHT = ${HALF_HEIGHT};
  const float H = ${H};
  const float BETA = ${BETA};
  vec3 ramp(float s){
    ${palette}
    return color;
  }
  vec4 path(float age) {
    float index = clamp(age/parcel.w,0.0,1.0)*${SAMPLES-1}.0;
    vec2 at = vec2((floor(index)+0.5)/${SAMPLES}.0,parcel.x);
    vec4 a = texture2D(paths,at);
    vec4 b = texture2D(paths,at+vec2(1.0/${SAMPLES}.0,0.0));
    return mix(a,b,fract(index));
  }
  vec3 world(vec4 p, float angleScale, float past){
    float az = p.z * angleScale + parcel.z;
    // Recover past positions at their own physical scale in the current frame.
    float radius = p.x * exp(0.5 * past);
    return vec3(radius*cos(az), p.y*aspect*HEIGHT*exp(BETA * past), -radius*sin(az));
  }
`
const vertex = `
  void main(){
    float period = parcel.w + brush.x;
    float age = mod(time + parcel.y*period, period);
    float past = position.x * brush.x * force;
    float t = age-past;
    float angleScale = exp(H * (sNow - age));
    vec4 p = path(t);
    float speedR = texture2D(inwards,vec2(clamp(t/parcel.w,0.0,1.0),parcel.x)).r/aspect;
    float speed = length(vec2(p.w,speedR));
    float fadeIn = smoothstep(0.0,.41,t);
    float fadeOut = 1.0 - smoothstep(.78,1.65,abs(p.y));
    float exposure = pow(1.0 - position.x,1.44);
    float lift = smoothstep(.07,.52,abs(p.y));
    vColor = mix(vec3(.20,.49,.76),ramp(speed),force);
    vAlpha = brush.y * exposure * fadeIn * fadeOut * density * (.48+.52*force);
    vec3 pos = world(p,angleScale,past);
    vec4 eye = modelViewMatrix * vec4(pos,1.);
    vAlpha *= clamp(1.0 + (eye.z + 16.)*.45, .42, 1.36);
    vAlpha *= mix(1.48,1.05,smoothstep(.58,.97,speed));
    vAlpha *= mix(1.0,2.75,lift);
    gl_Position = projectionMatrix * eye;
    side=position.y;
    #ifdef DOT
      gl_PointSize = max(1.,ratio * lineScale * (2.9 + brush.z*2.65));
      vAlpha *= 1.75;
    #else
      float dt=.0015;
      vec3 next = world(path(t+dt),angleScale,past-dt);
      vec3 dir = mat3(modelViewMatrix)*(next-pos);
      vec2 n = vec2(-dir.y,dir.x);
      n /= max(.000001,length(n));
      float w = brush.z * lineScale * (1.-.53*position.x);
      gl_Position.xy += 2.0 / viewport * n * side * (3.9*w);
      vAlpha *= force;
    #endif
  }
`
const fragment = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float side;
  void main(){
    #ifdef DOT
    float d=length(gl_PointCoord*2.-1.);
    float a=exp(-18.*d*d)+.19*exp(-4.*d*d);
    #else
    float d = abs(side);
    float a=exp(-55.*d*d) + .167*exp(-4.78*d*d);
    #endif
    gl_FragColor = vec4(vColor, min(1.,a*vAlpha));
  }
`

function makeStrip(segments: number) {
  const g = new InstancedBufferGeometry()
  const positions = [], indices=[]
  for(let i=0;i<=segments;i++){
    positions.push(i/segments,-1,0, i/segments,1,0)
    const a = i*2
    if (i) indices.push(a-2,a-1,a, a,a-1,a+1)
  }
  g.setIndex(indices)
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  return g
}

export function makeFlow(canvas: HTMLCanvasElement, collection: Seeds) {
  const ctx = canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'default'})
  if(!ctx) return null
  const renderer = new WebGLRenderer({canvas,context:ctx,alpha:true,antialias:false})
  renderer.setClearColor(0,0)
  renderer.autoClear=false
  const scene = new Scene()
  const cam = new OrthographicCamera(-1,1,1,-1,.1,64)
  const {rows,data,seeds,radial} = collection
  const paths = new DataTexture(data,SAMPLES,rows.length,RGBAFormat,FloatType)
  const inwards = new DataTexture(radial,SAMPLES,rows.length,RedFormat,FloatType)
  for(const tex of [paths,inwards]){
    tex.minFilter = tex.magFilter = NearestFilter
    tex.needsUpdate=true
  }
  const uniforms = {
    paths:{value:paths}, inwards:{value:inwards}, time:{value:0}, sNow:{value:0},
    force:{value:0}, aspect:{value:1}, ratio:{value:1}, density:{value:1},
    lineScale:{value:1}, viewport:{value:new Vector2()},
  }
  const material = (dot:boolean) => new ShaderMaterial({
    defines:dot?{DOT:1}:{}, uniforms, vertexShader:common+vertex, fragmentShader:fragment,
    transparent:true, depthTest:false, depthWrite:false, blending:AdditiveBlending,side:DoubleSide,
    forceSinglePass:true,
  })
  const lines = material(false), dots = material(true)
  const geometries: InstancedBufferGeometry[] = []
  for(const [steps,lo,hi] of [[70,.43,5],[24,.05,.43],[7,0,.05],[0,0,5]]){
    const members = seeds.filter(s=>s.len>=lo && s.len<hi)
    const g: BufferGeometry = steps ? makeStrip(steps) : new BufferGeometry()
    const parcels = [], brush = []
    for (const seed of members) {
      parcels.push((seed.orbit+.5)/rows.length,seed.phase,seed.angle,rows[seed.orbit].duration)
      brush.push(seed.len,seed.opacity,seed.size)
    }
    if(g instanceof InstancedBufferGeometry){
      g.setAttribute('parcel', new InstancedBufferAttribute(new Float32Array(parcels),4))
      g.setAttribute('brush', new InstancedBufferAttribute(new Float32Array(brush),3))
      g.instanceCount = members.length
      geometries.push(g)
    } else {
      g.setAttribute('parcel',new Float32BufferAttribute(parcels,4))
      g.setAttribute('brush',new Float32BufferAttribute(brush,3))
      g.setAttribute('position',new Float32BufferAttribute(new Float32Array(3*members.length),3))
    }
    const obj = steps ? new Mesh(g,lines) : new Points(g,dots)
    obj.frustumCulled = false
    scene.add(obj)
  }

  let height = 1, dpr = 1
  function resize(w:number,h:number,d:number){
    height=h
    dpr=d
    renderer.setPixelRatio(d)
    renderer.setSize(w,h,false)
  }
  let quality = 1
  function renderView(v:View, frame:Frame) {
    if(v.radius < 1.3 || v.mode !== 'volume') return
    renderer.setViewport(v.x,height-v.h-v.y,v.w,v.h)
    renderer.setScissor(v.x,height-v.h-v.y,v.w,v.h)
    renderer.setScissorTest(true)
    cam.left = (v.x - v.cx)/v.radius
    cam.right = cam.left + v.w/v.radius
    cam.top = (v.cy - v.y)/v.radius
    cam.bottom = cam.top - v.h/v.radius
    cam.position.set(16*Math.sin(v.yaw)*Math.cos(v.pitch),16*Math.sin(v.pitch),16*Math.cos(v.yaw)*Math.cos(v.pitch))
    cam.lookAt(0,0,0)
    cam.updateProjectionMatrix()
    uniforms.time.value=frame.time
    uniforms.sNow.value=frame.s
    uniforms.aspect.value=v.aspect
    uniforms.force.value=frame.force
    uniforms.viewport.value.set(v.w,v.h)
    uniforms.ratio.value=dpr
    uniforms.lineScale.value=Math.max(.43,Math.min(1.66,Math.pow(v.radius / 185,.43)))
    uniforms.density.value=Math.min(1.6,Math.max(.17,Math.pow(v.radius/170,.58)))
    const balance=(v.mini ? .5 : v.radius<24 ? .6 : 1) * quality
    uniforms.density.value*=Math.min(2.6, (1/quality)**.69)
    for(const geometry of geometries){
      const n=geometry.getAttribute('parcel').count
      geometry.instanceCount=Math.round(n*balance)
    }
    renderer.render(scene,cam)
  }
  function draw(frame:Frame, qualityFactor=1){
    quality=qualityFactor
    renderer.setScissorTest(false)
    renderer.clear()
    renderView(frame.main,frame)
    const v=frame.inset
    renderer.setScissor(v.x,height-v.h-v.y,v.w,v.h)
    renderer.setScissorTest(true)
    renderer.setClearColor(0x060d16,1)
    renderer.clear()
    renderer.setClearColor(0,0)
    renderView(v,frame)
    renderer.setScissorTest(false)
  }
  return { draw, resize, renderer }
}
