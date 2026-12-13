import { pathThrough, seedRandom, field, HALF_HEIGHT, sample, type Path } from './model.ts'

export const SAMPLES = 512
export const MAX_SPEED = 3.78
export type Seed = { orbit: number, phase: number, angle: number, len: number, opacity: number, size: number }
export type Seeds = { rows: Path[], data: Float32Array, radial: Float32Array, seeds: Seed[] }

export function makeSeeds(): Seeds {
  const rand = seedRandom(507247)
  const rows = Array.from({length:80}, (_,i) =>
    pathThrough(.039+.46*((Math.floor(i/2)+.5)/40)**1.44, i%2===0 ? 1 : -1, 1.45 + rand()*.07))
  const data = new Float32Array(rows.length * SAMPLES * 4)
  const radial = new Float32Array(rows.length * SAMPLES)
  rows.forEach((path, i)=>{
    for(let j=0; j<SAMPLES; ++j){
      const p = sample(path, path.duration*j/(SAMPLES-1))
      const f = field(p.r,p.z)
      // The radial component has a different scale from the other two.
      const tangential = Math.hypot(p.r*f.angular, f.axial*HALF_HEIGHT)
      radial[i*SAMPLES+j] = f.radial/MAX_SPEED
      data.set([p.r,p.z,p.angle,tangential/MAX_SPEED], (i*SAMPLES+j)*4)
    }
  })
  const seeds = []
  for(let i=0;i<3850;i++){
    const band = i%12
    const orbit = Math.floor(rand()*rows.length)
    const phase = rand()
    const angle = rand()*Math.PI*2
    const strength = rand()**2
    let len:number, opacity:number, size:number
    if(band < 2){
      len = .43+rand()*.61
      opacity = .10+.31*strength
      size = .78+.58*strength
    } else if (band < 7) {
      len = .054+rand()**2*.245
      opacity = .21+.58*strength
      size = .64+.64*strength
    } else {
      len = .009+rand()**2*.055
      opacity = .32+.56*strength
      size = .61+.53*strength
    }
    seeds.push({orbit,phase,angle,len,opacity,size})
  }
  return {rows, data, radial, seeds}
}
