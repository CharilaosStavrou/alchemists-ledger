import { describe, expect, it } from 'vitest'
import { hangStill, inLegs, type Leg, newSkirt, type Skirt, type SkirtShape, swing } from '../../src/world/character/skirt'

/** A skirt like Elsa's: twelve lines, a band at one metre, and a hem that is three times as wide. */
const COLUMNS = 12
const shape: SkirtShape = {
  columns: COLUMNS, rows: 4, thigh: 0.08, calf: 0.052,
  joints: Array.from({ length: COLUMNS }, (_, c) => {
    const a = (c / COLUMNS) * Math.PI * 2
    return Array.from({ length: 5 }, (_, k) => {
      const r = 0.14 + 0.19 * Math.min(1, k * 0.3)
      return [Math.sin(a) * r, 0.997 - k * 0.227, Math.cos(a) * r]
    })
  }),
}
const flat = (dx = 0, dy = 0, dz = 0) => shape.joints.flat().flatMap(([x, y, z]) => [x! + dx, y! + dy, z! + dz])
const band = (dx = 0, dy = 0, dz = 0) => shape.joints.flatMap(([p]) => [p![0]! + dx, p![1]! + dy, p![2]! + dz])
const out = Array.from({ length: COLUMNS }, (_, c) => [Math.sin((c / COLUMNS) * Math.PI * 2), Math.cos((c / COLUMNS) * Math.PI * 2)]).flat()
const standing = (dz = 0): [Leg, Leg] => [[0.09, 0.95, dz, 0.1, 0.5, dz, 0.1, 0.09, dz], [-0.09, 0.95, dz, -0.1, 0.5, dz, -0.1, 0.09, dz]]
/** One foot forward and one back, as far as her steps go. */
const stride = (t: number, z: number): [Leg, Leg] => {
  const leg = (s: number, p: number): Leg => {
    const swing = Math.sin(p) * 0.42
    const bend = Math.max(0, Math.cos(p)) * 0.7
    const knee = [s * 0.1, 0.95 - Math.cos(swing) * 0.45, z + Math.sin(swing) * 0.45] as const
    return [s * 0.09, 0.95, z, ...knee, s * 0.1, knee[1] - Math.cos(swing - bend) * 0.41, knee[2] + Math.sin(swing - bend) * 0.41]
  }
  return [leg(1, t), leg(-1, t + Math.PI)]
}
const longest = (s: Skirt): number => {
  let worst = 0
  for (let i = 0; i < s.long.length; i++) {
    if (!s.long[i]) continue
    const [a, b] = [i * 3, i * 3 - 3]
    worst = Math.max(worst, Math.abs(Math.hypot(s.at[a]! - s.at[b]!, s.at[a + 1]! - s.at[b + 1]!, s.at[a + 2]! - s.at[b + 2]!) / s.long[i]! - 1))
  }
  return worst
}
const still = { out, falls: 0, wind: [0, 0] as const }

describe('a skirt', () => {
  it('hangs still when she stands still', () => {
    const s = newSkirt(shape, flat())
    for (let i = 0; i < 240; i++) swing(s, { ...still, band: band(), rest: flat(), legs: standing() }, 1 / 60)
    const before = Float64Array.from(s.at)
    for (let i = 0; i < 60; i++) swing(s, { ...still, band: band(), rest: flat(), legs: standing() }, 1 / 60)
    expect(Math.max(...s.at.map((v, i) => Math.abs(v - before[i]!)))).toBeLessThan(0.001)
    expect(Math.max(...flat().map((v, i) => Math.abs(v - s.at[i]!)))).toBeLessThan(0.07)
  })

  it('never lets a leg through while she walks, whatever the picture rate', () => {
    for (const rate of [120, 60, 30, 15]) {
      const s = newSkirt(shape, flat())
      let deepest = 0
      let stretched = 0
      for (let i = 0; i < rate * 5; i++) {
        const t = i / rate
        const z = Math.min(1, t) * t * 1.05
        const legs = stride(t * 5.4, z)
        swing(s, { ...still, band: band(0, 0, z), rest: flat(0, 0, z), legs }, 1 / rate)
        deepest = Math.max(deepest, inLegs(s, legs))
        stretched = Math.max(stretched, longest(s))
      }
      expect(deepest, `at ${rate} pictures a second`).toBeLessThan(0.012)
      expect(stretched, `at ${rate} pictures a second`).toBeLessThan(0.2)
    }
  })

  it('hangs down in front of a leg that stands ahead, and does not fold up over it', () => {
    // As Elsa stands: one foot before the other, and well apart. Her skirt was sewn narrower in front than that.
    const apart: [Leg, Leg] = [[0.09, 0.82, 0.01, 0.17, 0.46, 0.16, 0.25, 0.07, 0.15], [-0.1, 0.83, -0.04, -0.2, 0.45, -0.1, -0.2, 0.07, -0.24]]
    const slim: SkirtShape = { ...shape, joints: shape.joints.map((line) => line.map(([x, y, z], k) => (z! > 0.05 ? [x!, y!, 0.14 - k * 0.012] : [x!, y!, z!]))) }
    const rest = slim.joints.flat().flat() as number[]
    const s = newSkirt(slim, rest)
    for (let i = 0; i < 400; i++) swing(s, { ...still, band: slim.joints.flatMap(([p]) => p!) as number[], rest, legs: apart }, 1 / 60)
    for (let c = 0; c < COLUMNS; c++) {
      const y = (k: number) => s.at[(c * 5 + k) * 3 + 1]!
      for (let k = 1; k < 5; k++) expect(y(k), `line ${c}, point ${k}`).toBeLessThan(y(k - 1) - 0.1)
      expect(y(4)).toBeLessThan(0.24)
    }
    expect(inLegs(s, apart)).toBeLessThan(0.012)
  })

  it('trails behind when she sets off, and swings out when she stops', () => {
    const s = newSkirt(shape, flat())
    let z = 0
    const go = (seconds: number, speed: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        z += speed / 60
        swing(s, { ...still, band: band(0, 0, z), rest: flat(0, 0, z), legs: standing(z) }, 1 / 60)
      }
    }
    const hem = () => Array.from({ length: COLUMNS }, (_, c) => s.at[(c * 5 + 4) * 3 + 2]! - z).reduce((a, b) => a + b) / COLUMNS
    go(0.4, 1.1)
    expect(hem()).toBeLessThan(-0.02)
    go(1.5, 1.1)
    go(0.25, 0)
    expect(hem()).toBeGreaterThan(0.004)
    go(3, 0)
    expect(Math.abs(hem())).toBeLessThan(0.03)
  })

  it('lies on the ground when she kneels, and on the bench when she sits', () => {
    /** From standing to there, a second long. */
    const toward = (goal: [Leg, Leg], share: number): [Leg, Leg] => [0, 1].map((l) => goal[l]!.map((v, k) => standing()[l]![k]! * (1 - share) + v * share)) as unknown as [Leg, Leg]
    const kneels: [Leg, Leg] = [[0.09, 0.5, 0, 0.12, 0.09, 0.2, 0.1, 0.08, -0.22], [-0.09, 0.5, 0, -0.1, 0.5, 0.42, -0.1, 0.09, 0.4]]
    const s = newSkirt(shape, flat())
    for (let i = 0; i < 180; i++) swing(s, { ...still, falls: 0.9, band: band(0, -0.45 * Math.min(1, i / 60), 0), rest: flat(0, -0.45 * Math.min(1, i / 60), 0), legs: toward(kneels, Math.min(1, i / 60)) }, 1 / 60)
    for (let c = 0; c < COLUMNS; c++) for (let k = 1; k < 5; k++) expect(s.at[(c * 5 + k) * 3 + 1]!).toBeGreaterThan(0.02)
    expect(inLegs(s, kneels)).toBeLessThan(0.02)

    const sits: [Leg, Leg] = [[0.09, 0.55, 0, 0.11, 0.53, 0.44, 0.1, 0.1, 0.46], [-0.09, 0.55, 0, -0.11, 0.53, 0.44, -0.1, 0.1, 0.46]]
    hangStill(s, flat())
    const seat = { y: 0.46, x: 0, z: 0.12, ahead: [0, 1] as const }
    for (let i = 0; i < 240; i++) swing(s, { ...still, falls: 0.9, band: band(0, -0.42 * Math.min(1, i / 60), 0), rest: flat(0, -0.42 * Math.min(1, i / 60), 0), legs: toward(sits, Math.min(1, i / 60)), seat }, 1 / 60)
    for (let c = 0; c < COLUMNS; c++) for (let k = 1; k < 5; k++) if (s.at[(c * 5 + k) * 3 + 2]! < 0.1) expect(s.at[(c * 5 + k) * 3 + 1]!).toBeGreaterThan(0.455)
    expect(inLegs(s, sits)).toBeLessThan(0.02)
    // Over her knees and down in front of them.
    const front = s.at[(0 * 5 + 4) * 3 + 2]!
    expect(front).toBeGreaterThan(0.45)
  })

  it('is the same every time', () => {
    const run = () => {
      const s = newSkirt(shape, flat())
      for (let i = 0; i < 200; i++) swing(s, { ...still, wind: [Math.sin(i / 9), 0.4], band: band(0, 0, i / 60), rest: flat(0, 0, i / 60), legs: stride(i / 11, i / 60) }, 1 / 60)
      return [...s.at]
    }
    expect(run()).toEqual(run())
  })
})
