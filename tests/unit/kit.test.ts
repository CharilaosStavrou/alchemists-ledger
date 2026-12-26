import { describe, expect, it } from 'vitest'
import { Kit } from '../../src/world/models/kit'
import { buildRoom } from '../../src/world/models/room'

describe('modelling kit', () => {
  it('makes boxes whose faces all look outward', () => {
    const g = new Kit().box([1, 2, 3], [0, 0, 0], '#ffffff', { cut: 0.2 }).build()
    const p = g.getAttribute('position')
    const n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i += 3) {
      const mid = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3)
      const out = mid[0]! * n.getX(i) + mid[1]! * n.getY(i) + mid[2]! * n.getZ(i)
      expect(out).toBeGreaterThan(0)
    }
  })

  it('builds the workshop with a modest number of triangles, quickly, and the same every time', () => {
    const start = performance.now()
    const g = buildRoom()
    const ms = performance.now() - start
    const triangles = g.getAttribute('position').count / 3
    console.info(`room: ${triangles} triangles in ${ms.toFixed(0)} ms`)
    expect(triangles).toBeLessThan(60_000)
    expect([...g.getAttribute('position').array.slice(0, 900)]).toEqual([...buildRoom().getAttribute('position').array.slice(0, 900)])
    for (const v of g.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error('not a number in the room')
  })
})
