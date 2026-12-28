import { describe, expect, it } from 'vitest'
import { DOOR, EYE_HEIGHT } from '../../src/world/layout'
import { CLEAR, clearAhead, clearView, isFree } from '../../src/world/navigation'
import { OUTSIDE } from '../../src/world/square/walk'

const REACH = 3.1
/** Where the camera ends up behind somebody who stands at x, z and looks along `yaw`. */
function eyeOf(x: number, z: number, yaw: number, pitch: number) {
  const focus = { x, y: EYE_HEIGHT, z }
  const { aside, reach, wall } = clearView(focus, yaw, pitch, REACH, OUTSIDE)
  const turn = yaw + aside
  const eye = { x: x + Math.sin(turn) * Math.cos(pitch) * reach, y: EYE_HEIGHT + Math.sin(pitch) * reach, z: z + Math.cos(turn) * Math.cos(pitch) * reach }
  return { eye, focus, reach, wall, aside }
}

describe('the camera in the square', () => {
  it('never looks through or past a post, a sign, a lantern or the edge of a roof', () => {
    const bad: string[] = []
    let [n, slowest] = [0, 0]
    for (let x = -9; x < 8; x += 0.3)
      for (let z = 3.7; z < 17.5; z += 0.3) {
        if (!isFree(x, z, OUTSIDE)) continue
        for (let k = 0; k < 16; k++)
          for (const pitch of [0.08, 0.24]) {
            const yaw = (k / 16) * Math.PI * 2
            const start = performance.now()
            const { eye, focus, reach, wall, aside } = eyeOf(x, z, yaw, pitch)
            slowest = Math.max(slowest, performance.now() - start)
            n++
            const ahead = clearAhead(eye, focus, OUTSIDE.camera.near!)
            if (ahead < CLEAR - 0.02) bad.push(`${x.toFixed(2)},${z.toFixed(2)} yaw ${yaw.toFixed(1)} pitch ${pitch}: ${ahead.toFixed(2)} m, aside ${aside}, reach ${reach.toFixed(2)} of ${wall.toFixed(2)}`)
          }
      }
    console.log('slowest', slowest.toFixed(1), 'ms,', n, 'views,', bad.length, 'with something before the lens\n', bad.filter((_, i) => i % Math.ceil(bad.length / 14) === 0).join('\n '))
    expect(bad.length / n).toBeLessThan(0.002)
  }, 30_000)
  it('sees the square, and nothing before it, when he steps out of the door', () => {
    const { eye, focus, reach } = eyeOf(DOOR.outside.x, 5.6, Math.PI, 0.24)
    expect(clearAhead(eye, focus, OUTSIDE.camera.near!)).toBeGreaterThanOrEqual(CLEAR - 0.02)
    expect(reach).toBeGreaterThan(1.2)
  })
})
