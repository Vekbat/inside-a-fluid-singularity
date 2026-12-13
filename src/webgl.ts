import {
  WebGLRenderer, Scene, OrthographicCamera, InstancedBufferGeometry, InstancedBufferAttribute,
  Float32BufferAttribute, DataTexture, ShaderMaterial, Mesh, Points, AdditiveBlending,
  FloatType, RGBAFormat, RedFormat, NearestFilter, DoubleSide, Vector2, Vector4, BufferGeometry,
  WebGLRenderTarget, HalfFloatType, UnsignedByteType, PlaneGeometry,
} from 'three'
import { type Frame, type View, colors } from './geometry.ts'
import { SAMPLES, type Seeds } from './seeds.ts'
import { HALF_HEIGHT, H, BETA, ANNULUS, END } from './model.ts'

// The legend is a display-space ramp. Accumulate emitted light in linear
// RGB, before the optical blur and highlight rolloff.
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
  uniform float trailGain;
  uniform float plunge;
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
    return pow(color,vec3(2.08));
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
    float exposure = pow(1.0 - position.x,1.21);
    float lift = smoothstep(.07,.52,abs(p.y));
    float footprint=1.-smoothstep(1.2,1.62,p.x);
    vColor = mix(vec3(.032,.18,.44),ramp(speed),force);
    float twinkle = sin(1.7*time+parcel.y*73.)*.5+.5;
    float fresnel = smoothstep(.75,1.,speed);
    vColor *= 1. + plunge*(.28+1.04*lift+.43*fresnel);
    vColor *= .9+.3*twinkle*twinkle;
    vAlpha = .74 * brush.y * exposure * fadeIn * fadeOut * density * (.48+.52*force);
    vec3 pos = world(p,angleScale,past);
    vec4 eye = modelViewMatrix * vec4(pos,1.);
    float depth = clamp(1.0+(eye.z+16.)*.43, .39, 1.45);
    vAlpha *= footprint*depth*mix(1.,.58,smoothstep(.58,.97,speed));
    vAlpha *= mix(1.,1.54,lift);
    gl_Position = projectionMatrix * eye;
    side=position.y;
    #ifdef DOT
      float spark = pow(twinkle,9.)*smoothstep(.67,.96,parcel.y);
      gl_PointSize = max(1.,ratio * lineScale * (2.63 + brush.z*2.58 + spark*2.3)*sqrt(depth));
      vAlpha *= 2.05 + spark*3.4;
    #else
      float dt=.0015;
      vec3 next = world(path(t+dt),angleScale,past-dt);
      vec3 dir = mat3(modelViewMatrix)*(next-pos);
      vec2 n = vec2(-dir.y,dir.x);
      n /= max(.000001,length(n));
      float w = brush.z * lineScale * sqrt(depth) * (1.-.89*pow(position.x,1.1));
      gl_Position.xy += 2.0 / viewport * n * side * (3.9*w);
      vAlpha *= force*trailGain;
    #endif
  }
`
const fragment = `
  uniform float storageGain;
  varying vec3 vColor;
  varying float vAlpha;
  varying float side;
  void main(){
    #ifdef DOT
    float d=length(gl_PointCoord*2.-1.);
    float a=exp(-15.*d*d)+.11*exp(-4.*d*d);
    #else
    float d = abs(side);
    float a=exp(-39.*d*d) + .105*exp(-5.*d*d);
    #endif
    gl_FragColor = vec4(vColor * (storageGain*a*vAlpha),1.);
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

// Each surface is a revolution of one trajectory table's (r, z) profile.
// Colour follows entry azimuth, recovered from the same angular integral as
// the particles. No second velocity field or artist-adjusted radial scale.
function sheets(collection:Seeds, uniforms:ShaderMaterial['uniforms'],compact=false){
  const rows=collection.rows
  const geometry=new InstancedBufferGeometry()
  const points=[], indices=[], width=compact?40:88,height=compact?85:138
  for(let j=0;j<=height;++j){
    for(let i=0;i<=width;++i){
      points.push(j/height,i/width,0)
      if(!i || !j)continue
      const k=j*(width+1)+i
      indices.push(k-width-2,k-width-1,k-1,k,k-1,k-width-1)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  const profiles=[]
  for(const id of [8,24,40,52,66,76]){
    for(const i of [id,id+1]){
      profiles.push((i+.5)/rows.length,rows[i].duration,id/80,i%2)
    }
  }
  geometry.setAttribute('profile',new InstancedBufferAttribute(new Float32Array(profiles),4))
  geometry.instanceCount=profiles.length/4
  const mat=new ShaderMaterial({
    uniforms,vertexShader:`
      attribute vec4 profile;
      uniform sampler2D paths;
      uniform float aspect,sNow;
      varying vec4 surface;
      varying vec3 facing;
      varying float strand;
      void main(){
        const float n=${SAMPLES}.;
        // At the final knot use the last real segment. Sampling beyond
        // it makes a zero normal and contaminates the whole bloom pyramid.
        float k=min(position.x*(n-1.),n-1.001);
        vec2 uv0=vec2((floor(k)+.5)/n,profile.x);
        vec4 p=texture2D(paths,uv0),q=texture2D(paths,uv0+vec2(1./n,0.));
        vec2 tangent=(q.xy-p.xy)*vec2(1.,aspect*${HALF_HEIGHT});
        p=mix(p,q,fract(k));
        float a=position.y*6.2831853;
        vec2 axis=vec2(cos(a),-sin(a));
        vec3 pos=vec3(axis.x*p.x,p.y*aspect*${HALF_HEIGHT},axis.y*p.x);
        vec4 eye=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*eye;
        vec3 normal=vec3(-axis.x*tangent.y,tangent.x,-axis.y*tangent.y)/max(length(tangent),.000001);
        facing=vec3((normalMatrix*normal).z,eye.z+16.,profile.z);
        surface=vec4(p.xy,p.w,position.x);
        strand=a-p.z*exp(${H}*(sNow-position.x*profile.y))+profile.z*3.7+profile.w*.5;
      }
    `,
    fragmentShader:`
      uniform float time,force,plunge,storageGain;
      varying vec4 surface;
      varying vec3 facing;
      varying float strand;
      float crest(float a,float power){
        return pow(.5+.5*cos(a),power);
      }
      void main(){
        float r=surface.x,h=abs(surface.y),k=facing.z;
        float lip=pow(max(0.,1.-abs(facing.x)),2.4);
        float front=clamp(.85+facing.y*.88,.34,1.24);
        float lift=smoothstep(.05,.7,h);
        float edge=exp(-pow(abs(r-${ANNULUS})*13.,2.));
        float heat=smoothstep(.66,.99,surface.z);
        float phase=strand-.62*time+3.2*k;
        float fold=phase+.15*sin(phase*3.+r*3.+h*2.-time*.4)
          +.095*cos(phase*5.+h*7.-r*4.+time*.48);
        float lobe=crest(fold*3.+k*4.,3.);
        float rate=fwidth(fold);
        float fibre=crest(9.*fold,5.)*(1.-smoothstep(1.,3.2,rate*9.))
          +.65*crest(19.*fold+surface.w*7.,12.)*(1.-smoothstep(1.,3.2,rate*19.));
        float fine=crest(42.*fold+2.*sin(7.*phase+time),17.)*(1.-smoothstep(.9,3.2,rate*42.));
        float ribbon=crest(fold*2.+k*5.,9.);
        // Two wider, off-axis folds give the transparent curtains depth.
        // Their radius and twist still come from the parcel integrals.
        float broad=crest(phase+.77*sin(3.*h+fold+k*17.)-2.1*k,3.);
        float folds=crest(2.*phase+.74*sin(fold*3.+h*3.)+k*7.1,7.);
        float veil=.002+.02*lobe+.021*fibre+.044*fine+.062*ribbon;
        float curtain=exp(-180.*(k-.30)*(k-.30))+.79*exp(-108.*(k-.65)*(k-.65));
        veil+=lift*curtain*(.017+.169*broad+.092*folds);
        // The outermost sheet is a discrete sample of a continuous jet.
        // As it turns edge-on, feather its emission instead of tracing
        // a hard cylindrical rim. Preserve the table and the equator.
        float column=smoothstep(.075,.42,h);
        float face=smoothstep(.035,.49,abs(facing.x));
        float radial=1.-smoothstep(.24,.58,r);
        float silk=crest(13.*fold+3.2*h+1.5*sin(phase*2.+h*2.6),8.)
          *(1.-smoothstep(.9,3.2,rate*13.));
        veil+=column*silk*(.055+.068*folds)*(.36+.64*broad);
        float edgeLight=lip*(.007+.053*lobe+.087*fibre);
        float attenuation=smoothstep(.0,.185,surface.w)*(1.-smoothstep(.46,1.62,h));
        float density=(veil+edgeLight)*front*attenuation*force;
        density*=mix(1.,(.04+.96*face)*(.19+.81*radial),column);
        vec3 current=mix(vec3(.01,.115,.73),vec3(.014,.71,.97),smoothstep(.36,.67,surface.z));
        vec3 heatColor=mix(vec3(1.,.24,.026),vec3(1.,.69,.27),heat);
        current=mix(current,heatColor,smoothstep(.62,.85,surface.z));
        vec3 polar=mix(vec3(.054,.071,.83),vec3(.023,.88,1.),.55*lobe+.38*(1.-k));
        polar=mix(polar,vec3(.062,.88,1.),ribbon*.67);
        polar=mix(polar,vec3(.042,.27,.93),curtain*(1.-broad)*.56);
        polar=mix(polar,vec3(.63,.98,1.),min(.77,lip*(.42+.43*plunge)));
        current=mix(current,polar,lift);
        density*=mix(.21,.89,lift)*(.18+1.07*(1.-k));
        density*=1.+plunge*(.37+.4*heat+1.42*lift);
        vec3 shear=mix(vec3(.032,.49,1.),vec3(.4,.096,.96),crest(phase*4.,2.));
        float iridescence=front*(.036+.36*fibre+.96*ribbon)*(.46+.94*broad);
        vec3 color=current*density+edge*shear*(.007+.046*plunge)*iridescence*force*attenuation;
        color+=lip*edge*vec3(.085,.4,1.)*(.012+.131*plunge)*(.25+.92*lobe)*force*attenuation;
        gl_FragColor=vec4(color*storageGain,1.);
      }
    `,transparent:true,depthWrite:false,depthTest:false,side:DoubleSide,forceSinglePass:true,blending:AdditiveBlending,
  })
  const body=new Mesh(geometry,mat)
  body.frustumCulled=false
  body.renderOrder=-1
  return body
}

// One linear-light target and four successively wider Kawase kernels.
// Half-float colour is optional. Store scaled light in RGBA8 on WebGL 2
// devices without a renderable float format, including older mobile GPUs.
function optics(renderer:WebGLRenderer, hdr:boolean){
  const target=()=>new WebGLRenderTarget(1,1,{
    type:hdr?HalfFloatType:UnsignedByteType,format:RGBAFormat,
    depthBuffer:false,stencilBuffer:false,generateMipmaps:false,
  })
  const field=target(), chain=[target(),target(),target(),target()]
  const camera=new OrthographicCamera(-1,1,1,-1,0,1)
  const plane=new PlaneGeometry(2,2)
  const pass=new Scene()
  const common={
    depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  }
  const storageGain=hdr?1:.18
  const blur=new ShaderMaterial({
    ...common,
    uniforms:{source:{value:field.texture}, stride:{value:new Vector2()}, knee:{value:1}},
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D source;
      uniform vec2 stride;
      uniform float knee;
      void main(){
        vec2 d=stride;
        vec3 color=texture2D(source,coord+d).rgb + texture2D(source,coord-d).rgb
          +texture2D(source,coord+vec2(-d.x,d.y)).rgb+texture2D(source,coord+vec2(d.x,-d.y)).rgb;
        color*=.25;
        float light=max(max(color.r,color.g),color.b);
        color*=mix(1.,smoothstep(.024,.47,light/${storageGain.toFixed(3)}),knee);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const uniform={
    image:{value:field.texture}, small:{value:chain[0].texture}, soft:{value:chain[1].texture},
    haze:{value:chain[2].texture}, air:{value:chain[3].texture},
    size:{value:new Vector2()}, miniature:{value:new Vector4()},
    origin:{value:new Vector4()}, auxiliary:{value:new Vector4()}, plunge:{value:0}, force:{value:1},
  }
  const composite=new ShaderMaterial({
    ...common, uniforms:uniform,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D image,small,soft,haze,air;
      uniform vec2 size;
      uniform vec4 miniature,origin,auxiliary;
      uniform float plunge,force;
      vec3 film(vec3 x){
        // A soft shoulder rolls the brightest overlapping filaments to white.
        return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
      }
      void main(){
        vec2 frag=vec2(coord.x,1.-coord.y)*size;
        vec2 rel=frag-miniature.xy;
        bool mini=all(greaterThanEqual(rel,vec2(0.)))&&all(lessThan(rel,miniature.zw));
        vec4 center=mini?auxiliary:origin;
        vec2 xy=(frag-center.xy)/max(1.,center.z);
        float r=length(xy),d=length(xy*vec2(1.,1./max(.001,center.w)));
        float visible=smoothstep(2.,13.,center.z)*force;
        vec3 base=texture2D(image,coord).rgb;
        vec3 close=texture2D(small,coord).rgb;
        vec3 veil=texture2D(soft,coord).rgb;
        vec3 mist=texture2D(haze,coord).rgb;
        vec3 wide=texture2D(air,coord).rgb;
        float zoom=plunge*plunge;
        float bloom=(mini?.22:.43+.035*zoom);
        vec3 radiance=(base+bloom*(.21*close+.24*veil+.26*mist+.24*wide))/${storageGain.toFixed(3)};
        vec3 blue=mix(vec3(.008,.09,.37),vec3(.016,.14,.62),plunge);
        float corona=exp(-abs(d-.315)*(5.4+4.2*plunge));
        radiance+=visible*(blue*.042*exp(-1.85*d)+vec3(1.,.32,.041)*(.048+.15*zoom)*corona);
        // Cool scattered light in the outer shear layer. The warm throat
        // tightens optically with magnification, without resizing the field.
        float shear=exp(-abs(d-${ANNULUS})*5.)*smoothstep(.01,.14,center.w);
        shear*=.68+.28*sin(3.*xy.x+4.2*xy.y+plunge*6.);
        shear*=.57+.22*clamp(xy.y/max(.001,center.w),-1.,1.);
        float ambient=exp(-abs(xy.y)*4.8-abs(xy.x)*.74);
        float throat=exp(-abs(xy.x)*mix(4.,8.,plunge)-abs(xy.y)*2.8);
        radiance+=visible*(vec3(.003,.08,.47)*shear*(.035+.13*zoom)
          + vec3(.008,.34,.95)*ambient*(.032+zoom*.081)
          + vec3(1.,.32,.069)*throat*(.013+.38*zoom));
        vec3 dark=mix(vec3(.009,.025,.052),vec3(.003,.008,.028),plunge);
        float halo=exp(-.72*r);
        vec3 space=dark+vec3(.018,.075,.158)*halo*visible;
        space+=visible*zoom*(vec3(.11,.032,.235)*exp(-abs(r-2.42)*1.7)*(.24+.53*abs(xy.x)/max(.1,r))
          +vec3(.001,.11,.24)*exp(-abs(xy.x)*2.-abs(xy.y)*.49));
        if(mini)space=vec3(.019,.046,.079);
        vec3 tone=pow(film(max(radiance,vec3(0.))*.63),vec3(.5));
        tone=mix(vec3(dot(tone,vec3(.2126,.7152,.0722))),tone,1.12);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        gl_FragColor=vec4(tone+space*(1.-tone)+.009*(grain-.5),1.);
      }`,
  })
  const quad=new Mesh(plane,blur)
  quad.frustumCulled=false
  pass.add(quad)
  function resize(w:number,h:number,d:number){
    let x=Math.max(1,Math.floor(w*d)),y=Math.max(1,Math.floor(h*d))
    field.setSize(x,y)
    uniform.size.value.set(w,h)
    for(const layer of chain){
      x=Math.max(1,x>>1)
      y=Math.max(1,y>>1)
      layer.setSize(x,y)
    }
  }
  function finish(frame:Frame){
    let last=field
    quad.material=blur
    for(const [i,layer] of chain.entries()){
      const radius=[.66,1.27,1.61,1.79][i]
      blur.uniforms.stride.value.set(radius/last.width,radius/last.height)
      blur.uniforms.source.value=last.texture
      blur.uniforms.knee.value=Number(i===0)
      renderer.setRenderTarget(layer)
      renderer.render(pass,camera)
      last=layer
    }
    const {main:a,inset:b}=frame
    uniform.miniature.value.set(b.x,b.y,b.w,b.h)
    uniform.origin.value.set(a.cx,a.cy,a.radius,Math.abs(Math.sin(a.pitch)))
    uniform.auxiliary.value.set(b.cx,b.cy,b.radius,Math.abs(Math.sin(b.pitch)))
    uniform.plunge.value=frame.s/END
    uniform.force.value=frame.force
    quad.material=composite
    renderer.setRenderTarget(null)
    renderer.setViewport(0,0,a.w,a.h)
    renderer.render(pass,camera)
  }
  return {field,storageGain,resize,finish}
}

export function makeFlow(canvas: HTMLCanvasElement, collection: Seeds) {
  const ctx = canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'default'})
  if(!ctx) return null
  const renderer = new WebGLRenderer({canvas,context:ctx,alpha:true,antialias:false})
  renderer.setClearColor(0,0)
  renderer.autoClear=false
  const hdr=!!(ctx.getExtension('EXT_color_buffer_float') || ctx.getExtension('EXT_color_buffer_half_float'))
  const optical=optics(renderer,hdr)
  canvas.dataset.pipeline=hdr?'rgba16f':'rgba8'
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
    force:{value:0}, aspect:{value:1}, ratio:{value:1}, density:{value:1}, trailGain:{value:1},
    lineScale:{value:1}, viewport:{value:new Vector2()},
    plunge:{value:0},storageGain:{value:optical.storageGain},
  }
  const material = (dot:boolean) => new ShaderMaterial({
    defines:dot?{DOT:1}:{}, uniforms, vertexShader:common+vertex, fragmentShader:fragment,
    transparent:true, depthTest:false, depthWrite:false, blending:AdditiveBlending,side:DoubleSide,
    forceSinglePass:true,
  })
  const body=sheets(collection,uniforms)
  const mobileBody=sheets(collection,uniforms,true)
  scene.add(body,mobileBody)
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

  let width=1, height=1, dpr=1, native=1
  function resolution(d:number){
    dpr=d
    renderer.setPixelRatio(d)
    renderer.setSize(width,height,false)
    optical.resize(width,height,d)
  }
  function resize(w:number,h:number,d:number){
    width=w
    height=h
    native=Math.min(d,Math.sqrt(3840000/(w*h)))
    resolution(native)
  }
  let quality = 1
  function renderView(v:View, frame:Frame) {
    if(v.radius < 1.3 || v.mode !== 'volume') return
    renderer.setViewport(v.x*dpr,(height-v.h-v.y)*dpr,v.w*dpr,v.h*dpr)
    renderer.setScissor(v.x*dpr,(height-v.h-v.y)*dpr,v.w*dpr,v.h*dpr)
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
    uniforms.plunge.value=frame.s/END
    const show=!v.mini && v.radius>=5 && frame.force>.001
    body.visible=show && quality>=.63
    mobileBody.visible=show && quality<.63
    mobileBody.geometry.instanceCount=quality<.32?8:12
    uniforms.viewport.value.set(v.w,v.h)
    uniforms.ratio.value=dpr
    uniforms.lineScale.value=Math.max(.43,Math.min(1.66,Math.pow(v.radius / 185,.43)))
    uniforms.density.value=Math.min(1.6,Math.max(.17,Math.pow(v.radius/170,.58)))
    const balance=(v.mini ? .5 : v.radius<24 ? .6 : 1) * quality
    // The point cloud keeps every head at every quality setting. Only
    // compensate for the ribbons omitted from the instanced geometry.
    uniforms.trailGain.value=Math.min(2.6, (1/quality)**.69)
    for(const geometry of geometries){
      const n=geometry.getAttribute('parcel').count
      geometry.instanceCount=Math.round(n*balance)
    }
    renderer.render(scene,cam)
  }
  function draw(frame:Frame, qualityFactor=1){
    quality=qualityFactor
    const floor=quality<.32?.72:.91
    const d=quality<.63?Math.min(native,Math.max(floor,native*.74)):native
    if(Math.abs(d-dpr)>.001)resolution(d)
    renderer.setScissorTest(false)
    if(frame.main.mode!=='volume'){renderer.clear();return}
    renderer.setRenderTarget(optical.field)
    renderer.clear()
    renderView(frame.main,frame)
    const v=frame.inset
    renderer.setScissor(v.x*dpr,(height-v.h-v.y)*dpr,v.w*dpr,v.h*dpr)
    renderer.setScissorTest(true)
    renderer.clear()
    renderView(v,frame)
    renderer.setScissorTest(false)
    optical.finish(frame)
  }
  return { draw, resize, renderer }
}
