import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { CLOTHES, CLOTHES_IDS } from '../../src/data/clothes'
import files from '../../src/world/art/files.json'
import { deep, goAlong, hiddenBelow, lay, newCover, seenOf, ways } from '../../src/world/character/covered'
import { fitted, reachOf } from '../../src/world/character/fit'
import shapes from '../../src/world/character/wear.json'

const ROBES = ['robe', 'blue', 'red', 'yellow', 'brown', 'master'] as const
const { axis } = shapes
/** A sheet of points round him, `out` metres beyond the first robe, between two heights and within an angle on either side of his front. */
function sheet(half: number, low: number, high: number, out: number): { at: Float32Array; arms: Uint8Array } {
  const at: number[] = []
  for (let y = low; y <= high + 1e-6; y += 0.02)
    for (let a = -half; a <= half + 1e-6; a += 0.05) {
      const r = reachOf('robe', a, y) + out
      at.push(Math.sin(a) * r, y, axis + Math.cos(a) * r)
    }
  return { at: Float32Array.from(at), arms: new Uint8Array(at.length / 3) }
}
const far = (at: ArrayLike<number>, i: number) => Math.hypot(at[i]!, at[i + 2]! - axis)

describe('an apron over any robe', () => {
  it('lies farther out than the robe everywhere, however wide that is', () => {
    const { at, arms } = sheet(0.5, 0.6, 1.0, 0.012)
    const out = new Float32Array(at.length)
    for (const robe of ROBES) {
      fitted('apron', at, arms, robe, 'canvas', out)
      for (let i = 0; i < out.length; i += 3) expect(far(out, i), robe).toBeGreaterThan(reachOf(robe, Math.atan2(out[i]!, out[i + 2]! - axis), out[i + 1]!) + 0.005)
    }
  })
  it('lets the robe step back below it, and leaves sleeves alone', () => {
    const { at, arms } = sheet(0.2, 0.8, 0.9, 0)
    const out = new Float32Array(at.length)
    fitted('robe', at, arms, 'robe', 'canvas', out)
    const back = [...out].filter((_, i) => i % 3 === 0).map((_, k) => far(at, k * 3) - far(out, k * 3))
    expect(Math.max(...back)).toBeGreaterThan(0.005)
    fitted('robe', at, arms.fill(1), 'robe', 'canvas', out)
    expect(out).toEqual(at)
  })
})

describe('what lies well below something', () => {
  const cover = newCover()
  const apron = sheet(0.8, 0.5, 1.2, 0.02)
  lay(cover, apron.at, apron.arms)
  const below = deep(cover, { aside: 0.2, top: 0.05, bottom: 0.1 })
  it('is hidden in the middle, and seen near the edges and beside it', () => {
    const robe = sheet(1.4, 0.3, 1.3, 0)
    const hidden = hiddenBelow([below], robe.at, robe.arms)!
    let [some, all] = [0, 0]
    for (let i = 0; i < hidden.length; i++) {
      const [x, y, z] = [robe.at[i * 3]!, robe.at[i * 3 + 1]!, robe.at[i * 3 + 2]!]
      const a = Math.abs(Math.atan2(x, z - axis))
      if (a > 0.72 || y < 0.56 || y > 1.17) expect(hidden[i]).toBe(0)
      if (a < 0.45 && y > 0.68 && y < 1.08) expect(hidden[i]).toBe(1)
      some += hidden[i]!
      all++
    }
    expect(some).toBeGreaterThan(0)
    expect(some).toBeLessThan(all)
  })
  it('is not hidden when it lies above, and arms never are', () => {
    const cloak = sheet(0.3, 0.8, 0.9, 0.09)
    expect(hiddenBelow([below], cloak.at, cloak.arms)).toBeNull()
    const robe = sheet(0.3, 0.8, 0.9, 0)
    expect(hiddenBelow([below], robe.at, robe.arms.fill(1))).toBeNull()
  })
  it('takes its triangles away only when all three corners are hidden', () => {
    const out = new Uint16Array(9)
    expect(seenOf([0, 1, 2, 1, 2, 3, 2, 3, 4], Uint8Array.from([1, 1, 1, 0, 1]), out)).toBe(6)
    expect(Array.from(out.subarray(0, 6))).toEqual([1, 2, 3, 2, 3, 4])
    expect(seenOf([0, 1, 2], null, out)).toBe(3)
  })
})

describe('what hangs over a robe', () => {
  it('moves by the same bones below his belt, and by its own above it', () => {
    const robe = sheet(3.1, 0.3, 1.3, 0)
    const n = robe.arms.length
    // On his left the robe goes with one leg, on his right with the other.
    const hold = { bones: new Uint8Array(n * 4), much: new Float32Array(n * 4) }
    for (let i = 0; i < n; i++) {
      hold.bones[i * 4] = robe.at[i * 3]! > 0 ? 7 : 9
      hold.much[i * 4] = 1
    }
    const cloak = sheet(1.2, 0.5, 1.3, 0.04)
    const m = cloak.arms.length
    const own = { bones: new Uint8Array(m * 4).fill(3), much: new Float32Array(m * 4).map((_, i) => (i % 4 ? 0 : 1)) }
    const out = { bones: new Uint8Array(m * 4), much: new Float32Array(m * 4) }
    goAlong(cloak.at, cloak.arms, ways(robe.at, robe.arms, hold), own, out)
    for (let i = 0; i < m; i++) {
      const [x, y] = [cloak.at[i * 3]!, cloak.at[i * 3 + 1]!]
      expect([0, 1, 2, 3].reduce((s, k) => s + out.much[i * 4 + k]!, 0)).toBeCloseTo(1, 4)
      if (y > 1.13) expect(out.bones[i * 4]).toBe(3)
      if (y < 0.9 && Math.abs(x) > 0.12) expect(out.bones[i * 4]).toBe(x > 0 ? 7 : 9)
    }
  })
})

describe('the files of the clothes', () => {
  const own = new Set(['cap', 'journeyman', 'robe', 'gloves'])
  it('are there for everything that has to be fetched, with all colours, and small', () => {
    const paint = shapes.paint as Record<string, { picture: string; color: number[] }>
    for (const id of CLOTHES_IDS) {
      if (own.has(id)) continue
      const path = `public/art/wear/${id}.glb.gz`
      expect(existsSync(path), id).toBe(true)
      const bytes = gunzipSync(readFileSync(path))
      const { nodes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number }[] }
      const names = nodes.filter((n) => n.mesh !== undefined).map((n) => n.name)
      const fine = names.filter((n) => !n.startsWith('low/'))
      expect(fine.length, id).toBeGreaterThan(0)
      for (const name of fine) {
        expect(paint[name], name).toBeDefined()
        // Nobody looks for `low/` in the middle of a name any more. A yellow coat has it there.
        expect(names).toContain(`low/${name}`)
      }
      if (CLOTHES[id].slot === 'robe') expect(shapes.reach).toHaveProperty(id)
      if (CLOTHES[id].slot === 'apron') expect(shapes.covers).toHaveProperty(id)
    }
    expect(readdirSync('public/art/wear').length).toBe(Object.keys(files.wear).length)
    for (const [name, size] of Object.entries(files.wear)) expect(size, name).toBeLessThan(320_000)
  })
})
