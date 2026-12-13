// Normalized leading orders, §2.1. D counts decades since τ₀, s is log(τ₀ / τ).
export const H = 0.008
export const BETA = 0.5 - H
export const FIRST = 2
export const SPAN = 10
export const HALF_HEIGHT = 1.21
export const LN10 = Math.LN10
export const END = LN10 * SPAN
export const RATE = LN10 / 11
export const ANNULUS = 1.25

export function scales(s: number) {
  return {
    tau: 10 ** -FIRST * Math.exp(-s),
    width: Math.exp(-0.5 * s),
    height: Math.exp(-BETA * s),
    swirl: Math.exp((0.5 + H) * s),
    energy: Math.exp(-(0.5 - 3 * H) * s),
    aspect: Math.exp(H * s),
  }
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export function smooth(a: number, b: number, t: number) {
  const v = clamp((t - a) / (b - a))
  return v * v * (3 - 2 * v)
}
export function seedRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Illustrative kinematics, not a Navier–Stokes solver.
// r and z are distances in units of the current radial and axial scales.
// Meridional velocities derive from a stream function proportional to
// r² f(r) g(z); taking both derivatives keeps the instantaneous flow solenoidal.
const A = 1.85
const K = 0.82
export const PEAK_R = 0.32
export const OMEGA = 23
export const SWIRL_MAX = OMEGA * PEAK_R / 2
export function omega(r: number, z = 0) {
  // Smooth at r=0. In the exterior the spin is independent of height.
  return OMEGA / (1 + (r / PEAK_R) ** 2 + 6 * z * z * (1 - smooth(1.35, 2.05, r)))
}
export function swirl(r: number, z = 0) { return r * omega(r, z) }
export function field(r: number, z: number) {
  const u = clamp((r - 1.35) / 0.7)
  const taper = 1 - u * u * u * (10 + u * (-15 + 6 * u))
  const dTaper = -30 * u * u * (u - 1) ** 2 / 0.7
  const den = 1 + K * r * r
  const y = z + 0.024  // The dividing layer is slightly below the mid-plane.
  const q = 1 + 1.4 * y * y
  const t = Math.tanh(2 * y)
  const g = y / q * (1 + 0.075 * t)
  const dg = (1 - 1.4 * y * y) / (q * q) * (1 + 0.075 * t) + y / q * 0.15 * (1 - t * t)
  return {
    radial: -A * r * taper / den * dg,
    axial: A * (2 * taper / (den * den) + r * dTaper / den) * g,
    angular: omega(r, z),
  }
}

export type Coord = { r: number, z: number, angle: number }
type Derivative = { r: number, z: number, angle: number }
function derivative(p: Coord, localTime: number): Derivative {
  const f = field(p.r, p.z)
  // The first terms account for measuring the parcel in contracting coordinates.
  return { r: 0.5 * p.r + f.radial, z: BETA * p.z + f.axial,
    angle: Math.exp(H * localTime) * f.angular }
}
const add = (a: Coord, b: Derivative, dt: number): Coord => ({
  r: a.r + b.r * dt, z: a.z + b.z * dt, angle: a.angle + b.angle * dt,
})
export function advance(p: Coord, t: number, dt: number): Coord {
  const a = derivative(p, t)
  const b = derivative(add(p, a, dt/2), t + dt/2)
  const c = derivative(add(p, b, dt/2), t + dt/2)
  const d = derivative(add(p, c, dt), t + dt)
  const dx = (v: keyof Coord) => (a[v] + 2*b[v] + 2*c[v] + d[v]) * dt / 6
  return { r: p.r + dx('r'), z: p.z + dx('z'), angle: p.angle + dx('angle') }
}

// Integrate both ways from each parcel's turn into one of the two jets.
// Shared tables give continuous paths at any timeline position (including rewind).
export function pathThrough(turnRadius: number, direction: 1|-1, maxRadius = 1.48) {
  const dt = 1/128
  let center: Coord = { r: turnRadius, z: direction * 0.255 - 0.024, angle: 0 }
  const path = [center]
  for (let side of [-1, 1]) {
    let p = center
    let t = 0
    for (let j = 0; j < 640; ++j) {
      p = advance(p, t, side * dt)
      t += side * dt
      if (side > 0) path.push(p)
      else path.unshift(p)
      if (p.r >= maxRadius || Math.abs(p.z) > 1.78) break
    }
  }
  const duration = (path.length - 1) * dt
  const start = path[0].angle
  const t0 = -path.indexOf(center) * dt
  for (const p of path) p.angle = (p.angle - start) * Math.exp(-H * t0)
  return { path, duration }
}

export type Path = ReturnType<typeof pathThrough>
export function sample({path, duration}: Path, age: number) {
  const n = clamp(age / duration) * (path.length - 1)
  const i = Math.min(Math.floor(n), path.length - 2)
  return add(path[i], {
    r: path[i+1].r - path[i].r,
    z: path[i+1].z - path[i].z,
    angle: path[i+1].angle - path[i].angle,
  }, n - i)
}
