import { describe, expect, it } from 'vitest'
import { BALANCE, POTION_IDS } from '../../src/data/balance'
import { cleanRate } from '../../src/sim/alembic'
import { batchOf, bottlesOf, hoursFor } from '../../src/sim/batch'
import { bottomHeat, stepCauldron, takeBrew } from '../../src/sim/cauldron'
import { grind } from '../../src/sim/mortar'
import { scoreBrew } from '../../src/sim/scoring'
import { carefulFever, carefulTonic, portion, potWith, runPot, STEP, tendPot } from './helpers'

const fever = (bottles: number, logs: number, grain = 0.85) => potWith(portion('willowBark', 3 * bottles, grain), 4 * bottles, logs)
/** Seconds until the pot is so hot. */
const until = (bottles: number, temp: number) => {
  let s = fever(bottles, 5)
  let t = 0
  for (; s.temp < temp && t < 300; t += STEP) s = stepCauldron(s, STEP)
  return t
}

describe('one batch for several bottles', () => {
  it('fills as many bottles as were measured out and watered', () => {
    for (const potion of POTION_IDS) {
      const { ingredient, vessel, measures, water } = BALANCE.potions[potion]
      for (const n of [1, 2, 3]) {
        expect(batchOf({ ingredient, measures: measures * n })).toBe(n)
        expect(bottlesOf({ vessel, ingredient, measures: measures * n, water: water * n })).toBe(n)
      }
    }
  })
  it('counts what is in the pot: with too little water there are fewer bottles, and there is always one', () => {
    const brew = { vessel: 'cauldron', ingredient: 'willowBark', measures: 9 } as const
    expect([1, 4, 5, 6, 7, 8, 10, 11, 12].map((water) => bottlesOf({ ...brew, water }))).toEqual([1, 1, 1, 1, 2, 2, 2, 3, 3])
  })
  it('has room in the pot and in the still for three', () => {
    for (const potion of POTION_IDS) {
      expect(BALANCE.potions[potion].measures * BALANCE.batch.most).toBeLessThanOrEqual(BALANCE.limits.measures)
      expect(BALANCE.potions[potion].water * BALANCE.batch.most).toBeLessThanOrEqual(BALANCE.limits.water)
    }
  })
  it('takes longer on the clock than one bottle, and less than one after the other', () => {
    expect(POTION_IDS.map((p) => hoursFor(p, 1))).toEqual([2, 1.5, 3, 2, 2.5, 3])
    for (const p of POTION_IDS) for (const n of [2, 3]) {
      expect(hoursFor(p, n)).toBeGreaterThan(hoursFor(p, n - 1))
      expect(hoursFor(p, n)).toBeLessThan(hoursFor(p, 1) * n * 0.75)
    }
  })

  it('heats more slowly, and cools more slowly', () => {
    expect(until(3, 78) / until(1, 78)).toBeGreaterThan(1.8)
    const cooled = [1, 3].map((n) => 85 - runPot({ ...fever(n, 0), temp: 85, ironTemp: 85 }, 15).temp)
    expect(cooled[1]! / cooled[0]!).toBeLessThan(0.7)
  })
  it('needs more wood for the same simmer', () => {
    // With two logs a single bottle stays in the mark, and three together do not.
    const held = [1, 3].map((n) => runPot({ ...fever(n, 2), temp: 80, ironTemp: 100 }, 60, (s) => ({ ...s, fuel: 2 })).temp)
    expect(held[0]).toBeGreaterThan(76)
    expect(held[1]).toBeLessThan(held[0]! - 6)
  })
  it('is hotter at the bottom than the glass shows, and more so over a big fire', () => {
    const hot = (n: number, over: number) => bottomHeat({ ...fever(n, 3), temp: 80, ironTemp: 80 + over })
    expect(hot(1, 100)).toBe(0)
    expect(hot(2, 100)).toBeGreaterThan(2)
    expect(hot(3, 100)).toBeGreaterThan(hot(2, 100))
    expect(hot(3, 40)).toBeLessThan(hot(3, 100) / 2)
  })
  it('takes longer to grind', () => {
    const time = (measures: number) => {
      let p = portion('willowBark', measures)
      let t = 0
      for (; p.fineness < 0.8; t += STEP) p = grind(p, 1, STEP)
      return t
    }
    expect(time(9) / time(3)).toBeGreaterThan(1.25)
  })
  it('fills the still, so that it has to drip more slowly to stay clean', () => {
    expect(cleanRate({}, 5)).toBe(1)
    expect(cleanRate({}, 10)).toBeLessThan(0.85)
    expect(cleanRate({}, 15)).toBeLessThan(cleanRate({}, 10))
  })
  it('spoils at the bottom while the glass still shows a heat that a single bottle can bear', () => {
    const hold = (n: number) => runPot({ ...fever(n, 3), temp: 90, ironTemp: 190 }, 12, (s) => ({ ...s, temp: 90, ironTemp: 190 })).scorched
    expect(hold(1)).toBe(0)
    expect(hold(2)).toBeGreaterThan(0)
    expect(hold(3)).toBeGreaterThan(Math.max(0.03, hold(2)))
  })
  it('can be very good all the same', () => {
    for (const n of [2, 3]) {
      expect(scoreBrew(carefulFever(0.88, n)).quality).toBeGreaterThanOrEqual(85)
      expect(scoreBrew(carefulTonic(0.45, n)).quality).toBeGreaterThanOrEqual(75)
    }
  })
})

describe('the last points', () => {
  it('are the hardest: from good to perfect every step counts for more than from bad to fair', () => {
    const brew = carefulFever(0.9)
    const at = (extracted: number) => scoreBrew({ ...brew, extracted, bitter: 0, cloud: 0 }).strength
    expect(at(0.84)).toBe(100)
    expect(at(0.84) - at(0.8)).toBeGreaterThan(15)
    expect(at(0.5) - at(0.46)).toBeLessThan(5)
  })
  it('never come with two pieces of advice that contradict each other', () => {
    for (const potion of ['willowBark', 'woodAsh'] as const) for (const grain of [0.1, 0.3, 0.6, 0.85]) for (const [low, high] of [[68, 74], [78, 88], [99, 102]] as const) for (const seconds of [30, 60, 100, 160]) {
      const { notes } = scoreBrew(takeBrew(runPot(potWith(portion(potion, 3, grain), 4), seconds, tendPot(low, high))).brew!)
      const said = notes.flatMap((n) => [n.reason, n.nearly])
      // Longer on the fire, and not so long.
      expect(said.includes('short') && said.includes('long')).toBe(false)
    }
  })
  it('are always explained: whatever is not perfect says what it is missing', () => {
    for (const grain of [0.3, 0.6, 0.78, 0.86, 0.97]) for (const seconds of [30, 45, 60, 90]) {
      const r = scoreBrew(takeBrew(runPot(potWith(portion('willowBark', 3, grain), 4), seconds, tendPot(76, 86))).brew!)
      for (const note of r.notes) {
        const score = r[note.about]
        if (score >= 100) expect('nearly' in note).toBe(false)
        else if (note.good && note.about !== 'proportions') expect(note.nearly).toBeDefined()
        else if (!note.good) expect(note.reason).not.toBe('right')
      }
    }
  })
})
