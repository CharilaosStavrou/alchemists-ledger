import { describe, expect, it } from 'vitest'
import { DOOR, EYE_HEIGHT } from '../../src/world/layout'
import { CLEAR, clearAhead, clearView, isFree } from '../../src/world/navigation'
import { OUTSIDE } from '../../src/world/square/walk'

const REACH = 3.1
/** Where the camera ends up behind somebody who stands at x, z and looks along `yaw`. */
function eyeOf(x: number, z: number, yaw: number, pitch: number) {
  const focus = { x, y: EYE_HEIGHT, z }
  const { aside, reach } = clearView(focus, yaw, pitch, REACH, OUTSIDE)
  const turn = yaw + aside
  const eye = { x: x + Math.sin(turn) * Math.cos(pitch) * reach, y: EYE_HEIGHT + Math.sin(pitch) * reach, z: z + Math.cos(turn) * Math.cos(pitch) * reach }
  return { eye, focus, reach }
}

describe('the camera in the square', () => {
  it('never looks through or past a post, a sign, a lantern or the edge of a roof', () => {
    const bad: string[] = []
    let n = 0
    for (let x = -9; x < 8; x += 0.3)
      for (let z = 3.7; z < 17.5; z += 0.3) {
        if (!isFree(x, z, OUTSIDE)) continue
        // With his back right against the wall of his own house there is no room for a camera. Even there nothing covers the picture.
        const least = z < 4.5 ? 0.3 : CLEAR - 0.02
        for (let k = 0; k < 16; k++)
          for (const pitch of [0.08, 0.24]) {
            const yaw = (k / 16) * Math.PI * 2
            const { eye, focus, reach } = eyeOf(x, z, yaw, pitch)
            const ahead = clearAhead(eye, focus, OUTSIDE.camera.near!)
            n++
            if (ahead < least) bad.push(`${x.toFixed(2)}, ${z.toFixed(2)}, yaw ${yaw.toFixed(1)}, pitch ${pitch}: ${ahead.toFixed(2)} m before the lens, ${reach.toFixed(2)} m behind him`)
          }
      }
    expect(n).toBeGreaterThan(50_000)
    expect(bad).toEqual([])
  }, 30_000)
  it('sees the square, and nothing before it, when he steps out of the door', () => {
    const { eye, focus, reach } = eyeOf(DOOR.outside.x, 5.6, Math.PI, 0.24)
    expect(clearAhead(eye, focus, OUTSIDE.camera.near!)).toBeGreaterThanOrEqual(CLEAR - 0.02)
    expect(reach).toBeGreaterThan(1.2)
  })
})
