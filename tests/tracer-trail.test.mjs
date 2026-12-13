import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT, getView } from '../src/geometry.ts'
import { FOLLOW_DURATION, followPosition, followTrail } from '../src/illustration.ts'
import { END } from '../src/model.ts'

const box = {left:0, top:0, width:1440, height:900}
const view = (options,s) => getView({...DEFAULT,...options},s,box,false,box.width,box.height)

test('highlighted trail passes through the parcel’s earlier world positions', () => {
  for (const start of [0, 7.4, END - FOLLOW_DURATION]) {
    for (const pitch of [0, DEFAULT.pitch, -.93, 1.48]) {
      for (const camera of ['world','ride']) {
        for (const elapsed of [.17, .53, 1.1, 1.66, FOLLOW_DURATION]) for (const exposure of [.53,.74,.95]) {
          const now = view({camera,pitch,worldZoom:Math.exp(.5*start)},start+elapsed)
          const trail = followTrail(now,start,elapsed,exposure)
          assert(trail.length > 1)
          // Freeze this camera's scale and rewind the entire scene. Each earlier
          // head must coincide with the corresponding point on the current trail.
          const fixed = {camera:'world',pitch,worldZoom:now.mag}
          for (const [i,point] of trail.entries()) {
            const t = elapsed - Math.min(exposure,elapsed)*i/(trail.length-1)
            const earlier = view(fixed,start+t)
            const head = followPosition(earlier,start,t)
            const error = Math.hypot(point.x-head.x,point.y-head.y)
            assert(error < 1e-9, JSON.stringify({camera,start,pitch,elapsed,i,error}))
          }
        }
      }
    }
  }
})

test('the tracked trail starts at the head and rewinds exactly', () => {
  const start = 4.2
  const at = elapsed => view({camera:'world',worldZoom:Math.exp(.5*start)},start+elapsed)
  const trail = elapsed => followTrail(at(elapsed),start,elapsed)
  const first = followPosition(at(0),start,0)
  for (const point of trail(0)) assert.deepEqual(point,first)
  const before = trail(.76)
  assert.deepEqual(before[0],followPosition(at(.76),start,.76))
  assert.notDeepEqual(trail(1.6),before)
  assert.deepEqual(trail(.76),before)
})

test('the last observed trail stays fixed when the tracked path ends', () => {
  const start = 8, fixed = {camera:'world',worldZoom:Math.exp(.5*start)}
  const trail = t => followTrail(view(fixed,start+t),start,t)
  const last = trail(FOLLOW_DURATION)
  const later = trail(FOLLOW_DURATION+.35)
  for (const [i,point] of last.entries()) {
    assert(Math.hypot(point.x-later[i].x,point.y-later[i].y) < 1e-9)
  }
})
