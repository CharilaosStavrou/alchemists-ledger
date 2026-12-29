import { describe, expect, it } from 'vitest'
import { TAUGHT } from '../../src/data/balance'
import { TRADE } from '../../src/data/trade'
import { dueOf, levelOf, movedUp, pointsFor, pointsOf, rankOf, worth } from '../../src/trade/levels'

const LEVELS = Array.from({ length: TRADE.levels.last }, (_, i) => i + 1)

describe('levels', () => {
  it('need 100 points for the first step, more for each next one, and 10,900 in all', () => {
    const steps = LEVELS.slice(1).map((l) => pointsFor(l) - pointsFor(l - 1))
    expect(steps[0]).toBe(100)
    // Between 4 and 8 stands what the three recipes of Elsa teach. After that each step is 50 longer than the last.
    for (const s of steps.slice(1)) expect(s).toBeGreaterThanOrEqual(150)
    steps.slice(8).forEach((s, i) => expect(s - steps[7 + i]!).toBe(50))
    expect(pointsFor(20)).toBe(10_450 + TAUGHT.length * TRADE.lesson)
  })
  it('take nothing away from whoever has played before there was anything to learn', () => {
    const once = (level: number) => (level - 1) * 100 + (50 * (level - 1) * (level - 2)) / 2
    for (const l of LEVELS.slice(0, -1))
      for (const share of [0, 0.01, 0.4, 0.99]) {
        const before = Math.floor(once(l) + share * (once(l + 1) - once(l)))
        const now = movedUp(before)
        expect(worth(now), `level ${l}, ${share}`).toBe(l)
        expect(now).toBeGreaterThanOrEqual(before)
        expect((now - pointsFor(l)) / (pointsFor(l + 1) - pointsFor(l))).toBeCloseTo((before - once(l)) / (once(l + 1) - once(l)), 1)
      }
    expect(worth(movedUp(20_000))).toBe(20)
  })
  it('are reached exactly at their points, and never beyond 20', () => {
    for (const l of LEVELS.slice(1)) expect([worth(pointsFor(l) - 1), worth(pointsFor(l))]).toEqual([l - 1, l])
    expect(worth(1e9)).toBe(20)
  })
  it('belong to five ranks', () => {
    expect(Object.fromEntries(TRADE.levels.ranks.map(({ id }) => [id, LEVELS.filter((l) => rankOf(l) === id)]))).toEqual({ apprentice: [1, 2, 3], journeyman: [4, 5, 6, 7], adept: [8, 9, 10, 11, 12], master: [13, 14, 15, 16, 17], grand: [18, 19, 20] })
  })
  it('wait at the end of a rank for the masterpiece, and keep the points', () => {
    expect(levelOf(1e6, 0)).toBe(3)
    expect(dueOf(pointsFor(4) - 1, 0)).toBeNull()
    expect(dueOf(pointsFor(4), 0)?.rank).toBe('journeyman')
    expect(dueOf(pointsFor(4), 1)).toBeNull()
    // Whoever has collected more than he needed goes on from where his points are.
    expect(levelOf(pointsFor(6), 1)).toBe(6)
    expect([0, 1, 2, 3, 4].map((made) => levelOf(1e6, made))).toEqual([3, 7, 12, 17, 20])
    expect(dueOf(1e6, 4)).toBeNull()
  })
  it('count the quality of each bottle, 50 more for a perfect one, and 25 more in a storm', () => {
    expect(pointsOf(72, false)).toBe(72)
    expect(pointsOf(99, true)).toBe(124)
    expect(pointsOf(100, false)).toBe(150)
    expect(pointsOf(100, true)).toBe(175)
  })
  it('promise something only where something comes', () => {
    expect(Object.keys(TRADE.levels.rewards).map(Number)).toEqual([2, 3, 4, 5, 6, 7, 8, 13])
  })
})
