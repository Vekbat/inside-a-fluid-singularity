import { HALF_HEIGHT, clamp, scales, smooth } from './model.ts'

export type Mode = 'volume' | 'vertical' | 'horizontal'
export type Camera = 'ride' | 'world'
export interface View {
  x: number
  y: number
  w: number
  h: number
  cx: number
  cy: number
  focusWidth: number
  focusHeight: number
  radius: number     // CSS pixels per current radius, same in every direction
  unit: number       // CSS pixels per initial radius
  mag: number
  zoom: number
  aspect: number
  yaw: number
  pitch: number
  camera: Camera
  mini: boolean
  mode: Mode
}

export interface Frame {
  main: View
  inset: View
  s: number
  time: number
  force: number
  previous: number | null
  follow: number | null
  probes: Probe[]
  ringHover: boolean
}
export interface Probe { r: number, angle: number }

export interface Rectangle { left: number, top: number, width: number, height: number }
export interface Settings {
  camera: Camera
  mode: Mode
  yaw: number
  pitch: number
  rideZoom: number
  worldZoom: number
}
export const DEFAULT: Settings = {
  camera:'ride', mode:'volume', yaw:-.52, pitch:.328, rideZoom:1, worldZoom:1,
}

export function getView(params: Settings, s: number, box: Rectangle, mini: boolean,
                        width: number, height: number, intro = 1): View {
  const camera = mini ? (params.camera === 'ride' ? 'world' : 'ride') : params.camera
  const {width: scale, aspect} = scales(s)
  const { mode, yaw } = params
  const pitch = mode === 'vertical' ? 0 : mode === 'horizontal' ? Math.PI / 2
    : clamp(params.pitch + .76 * (1 - smooth(0, 1, intro)), -1.5, 1.5)
  const zoom = camera === 'ride' ? params.rideZoom : params.worldZoom
  const mag = zoom * (camera === 'ride' ? 1 / scale : 1)
  // Fit the same reference scene into each physical viewport before scaling.
  // There is no automatic adjustment for the height/radius ratio.
  const fit = Math.min(box.width / (mini ? 3.7 : 3.48), box.height /
    (mode === 'horizontal' ? 3.2 : (mini ? 4.1 : 3.87)))
  const unit = fit * mag
  return {
    x:mini ? box.left : 0, y:mini ? box.top : 0,
    w:mini ? box.width : width, h:mini ? box.height : height,
    cx:box.left + box.width / 2, cy:box.top + box.height / 2,
    focusWidth:box.width,focusHeight:box.height,
    radius:unit * scale, unit, mag, zoom, aspect,
    yaw:yaw - .5 * (1 - intro), pitch, camera, mini, mode,
  }
}
export function project(v: View, r: number, a: number, z: number) {
  const az = a - v.yaw
  return {
    x: v.cx + v.radius * r * Math.cos(az),
    y: v.cy - v.radius * (z * HALF_HEIGHT * v.aspect * Math.cos(v.pitch) +
      r * Math.sin(az) * Math.sin(v.pitch)),
  }
}
export function insideRing(view: View, x: number, y: number, annulus: number) {
  const dx = Math.abs(x - view.cx), dy = Math.abs(y - view.cy)
  const rr = view.radius * annulus, thickness = (view.mini ? 6 : 14) + view.radius*.073
  if (rr < 9) return false
  if (view.mode === 'horizontal') {
    // Keep the entire probe disk, plus one CSS pixel for rounded taps, outside
    // the ring's touch target even when the two circles are very close.
    const distance = Math.hypot(dx,dy)
    return distance > view.radius + 1 && Math.abs(distance - rr) <= thickness
  }
  const sin = Math.abs(Math.sin(view.pitch))
  if (view.mode === 'vertical') return Math.hypot(dx - rr, dy) < thickness + 6
  if (sin < .075) return dx < rr+thickness && dy < thickness && dx>rr*.53
  // Closest distance to the projected ring. A screen-space tolerance keeps
  // the band touchable at oblique angles without stealing the whole center.
  let min = Infinity
  for(let i=0;i<=64;i++){
    const t=i*Math.PI/128
    min=Math.min(min,(dx-rr*Math.cos(t))**2+(dy-rr*sin*Math.sin(t))**2)
  }
  return min <= thickness**2
}
export function positionProbe(v: View, x: number, y: number): Probe {
  const dx = (x-v.cx)/v.radius, dz = (v.cy-y)/v.radius
  // A fingertip or a rounded pixel can straddle the axis of a tiny disk.
  // Give the axis itself a target, while keeping the surrounding profile continuous.
  const r = Math.hypot(dx,dz)
  return { r: r < Math.min(.05,4/v.radius) ? 0 : Math.min(r,1.62), angle: Math.atan2(dz,dx)+v.yaw }
}

export const colors = [
  [0.00, 26, 53, 149],
  [0.33, 31, 102, 239],
  [0.48, 20, 183, 255],
  [0.61, 49, 230, 255],
  [0.71, 159, 244, 245],
  [0.80, 255, 151, 54],
  [0.92, 255, 198, 94],
  [1.00, 255, 245, 208],
]
export const legend = 'linear-gradient(90deg,' + colors.map(([f,r,g,b]) =>
    'rgb(' + r + ',' + g + ',' + b + ') ' + f*100 + '%').join(',') + ')'
export function speedColor(x: number) {
  const i = Math.max(1,colors.findIndex(row=>row[0]>=clamp(x)))
  const a = colors[i-1], b = colors[i]
  const u = clamp((x-a[0])/(b[0]-a[0]))
  const ch=(j:number)=>Math.round(a[j] + u*(b[j]-a[j]))
  return `rgb(${ch(1)},${ch(2)},${ch(3)})`
}
