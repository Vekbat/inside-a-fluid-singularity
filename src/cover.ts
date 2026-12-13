import { seedRandom, smooth } from './model.ts'

// A still sampling of two folded sheets of tracers, with a sparse volume
// around them. Draw once at device resolution. No idle animation loop.
export function paintCover(canvas: HTMLCanvasElement) {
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
