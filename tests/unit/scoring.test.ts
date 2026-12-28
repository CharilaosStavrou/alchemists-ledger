import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { stepAlembic, takeBrew as takeStill } from '../../src/sim/alembic'
import { stepCauldron, takeBrew as takePot } from '../../src/sim/cauldron'
import { gradeOf, scoreBrew } from '../../src/sim/scoring'
import type { Brew } from '../../src/sim/types'
import { carefulFever, carefulRust, carefulTonic, portion, potWith, runPot, STEP, stillWith, tendPot } from './helpers'

const topics = (b: Brew) => Object.fromEntries(scoreBrew(b).notes.map((n) => [n.about, n.reason]))

describe('scoring', () => {
  it.each([
    ['feverDraught', carefulFever],
    ['fieldTonic', carefulTonic],
    ['rustRemover', carefulRust],
  ] as const)('gives a careful %s a fine grade or better', (potion, make) => {
    const report = scoreBrew(make())
    expect(report.potion).toBe(potion)
    expect(report.quality).toBeGreaterThanOrEqual(90)
  })

  it('always stays between 0 and 100 and is a whole number', () => {
    for (const measures of [1, 6]) {
      for (const water of [1, 6]) {
        for (const logs of [0, 5]) {
          const s = runPot(potWith(portion('willowBark', measures, 1), water, logs), 90)
          const { quality, strength, purity, proportions } = scoreBrew(takePot(s).brew!)
          for (const q of [quality, strength, purity, proportions]) {
            expect(Number.isInteger(q)).toBe(true)
            expect(q).toBeGreaterThanOrEqual(0)
            expect(q).toBeLessThanOrEqual(100)
          }
        }
      }
    }
  })

  it('says exactly one thing about strength, purity and proportions', () => {
    expect(scoreBrew(carefulFever()).notes.map((n) => n.about)).toEqual(['strength', 'purity', 'proportions'])
  })

  it('praises everything about a careful brew', () => {
    expect(scoreBrew(carefulFever()).notes.every((n) => n.good)).toBe(true)
  })

  it('blames too little time', () => {
    const s = runPot(potWith(portion('willowBark', 3, 0.8), 4), 28, tendPot(78, 86))
    expect(topics(takePot(s).brew!).strength).toBe('short')
  })

  it('blames a cool pot', () => {
    const s = runPot(potWith(portion('willowBark', 3, 0.8), 4), 90, tendPot(40, 46))
    expect(topics(takePot(s).brew!).strength).toBe('cool')
  })

  it('blames a coarse grind', () => {
    const s = runPot(potWith(portion('willowBark', 3, 0.1), 4), 60, tendPot(78, 86))
    expect(topics(takePot(s).brew!).strength).toBe('coarse')
  })

  it('blames boiling', () => {
    const s = runPot(potWith(portion('willowBark', 3, 0.8), 4, 5), 60)
    expect(topics(takePot(s).brew!).purity).toBe('hot')
  })

  it('blames dust', () => {
    expect(topics(carefulFever(1)).purity).toBe('cloudy')
    expect(topics(carefulTonic(0.95)).purity).toBe('cloudy')
  })

  it('blames a brew left too long', () => {
    const s = runPot(potWith(portion('willowBark', 3, 0.8), 4), 240, tendPot(78, 86))
    expect(topics(takePot(s).brew!).purity).toBe('long')
  })

  it('blames a rushed still', () => {
    let s = stillWith(portion('vinegar', 4), 1, 1)
    while (s.collected < 0.65) s = stepAlembic(s, STEP)
    expect(topics(takeStill(s).brew!).purity).toBe('rushed')
  })

  it('blames the dregs of a still run dry', () => {
    const clean = carefulRust()
    expect(topics({ ...clean, collected: 0.98, carried: 0.3 }).purity).toBe('dregs')
  })

  it('blames the wrong vessel', () => {
    const potted = runPot(potWith(portion('vinegar', 4), 1), 60, tendPot(90, 96))
    expect(topics(takePot(potted).brew!).purity).toBe('vessel')
    const stilled = { ...carefulRust(), ingredient: 'willowBark' as const, extracted: 0.2 }
    expect(topics(stilled).strength).toBe('vessel')
  })

  it('tells too much water from too little', () => {
    const b = carefulFever()
    expect(topics({ ...b, measures: 1, water: 6 }).proportions).toBe('thin')
    expect(topics({ ...b, measures: 6, water: 2 }).proportions).toBe('thick')
    expect(topics({ ...b, measures: 3, water: 4 }).proportions).toBe('right')
  })

  it('forgives a small slip in the proportions', () => {
    const b = carefulFever()
    expect(scoreBrew({ ...b, measures: 2, water: 3 }).quality).toBeGreaterThan(scoreBrew(b).quality - 4)
  })

  it('maps quality to words', () => {
    expect([0, 39, 40, 60, 80, 95, 100].map(gradeOf)).toEqual(['poor', 'poor', 'fair', 'good', 'fine', 'masterful', 'masterful'])
  })

  it('accepts a request from "fair" upward', () => {
    expect(gradeOf(BALANCE.acceptFrom)).toBe('fair')
  })

  it('finds no use for what was brewed in the wrong vessel, however well, and says so', () => {
    const pot = (ingredient: 'vinegar', measures: number, water: number) => {
      let best = { quality: -1 } as ReturnType<typeof scoreBrew>
      let s = potWith(portion(ingredient, measures), water)
      const tend = tendPot(88, 96)
      for (let t = 0; t < 240; t += STEP) {
        s = stepCauldron(tend(s), STEP)
        const report = scoreBrew(takePot(s).brew!)
        if (report.quality > best.quality) best = report
      }
      return best
    }
    const still = (ingredient: 'willowBark' | 'woodAsh', measures: number, water: number, fineness: number) => {
      let best = { quality: -1 } as ReturnType<typeof scoreBrew>
      let s = stillWith(portion(ingredient, measures, fineness), water, 1)
      for (let t = 0; t < 240; t += STEP) {
        s = stepAlembic({ ...s, flame: s.temp < 90 ? 1 : 0.5 }, STEP)
        const { brew } = takeStill(s)
        if (brew && scoreBrew(brew).quality > best.quality) best = scoreBrew(brew)
      }
      return best
    }
    for (const lost of [pot('vinegar', 4, 1), still('willowBark', 3, 4, 0.86), still('woodAsh', 4, 3, 0.45)]) {
      expect(lost.quality).toBeLessThan(BALANCE.acceptFrom)
      expect(lost.notes.map((n) => n.reason)).toContain('vessel')
    }
  })
  it('never loses a brew for one small fault', () => {
    const good = carefulFever()
    const quality = (over: Partial<Brew>) => scoreBrew({ ...good, ...over }).quality
    expect(quality({ fineness: 1, cloud: 0.3 })).toBeGreaterThanOrEqual(50)
    expect(quality({ scorched: 0.4 })).toBeGreaterThanOrEqual(BALANCE.acceptFrom)
    expect(quality({ bitter: 0.4 })).toBeGreaterThanOrEqual(BALANCE.acceptFrom)
    expect(quality({ measures: 2 })).toBeGreaterThanOrEqual(BALANCE.acceptFrom)
    expect(quality({ measures: 4 })).toBeGreaterThanOrEqual(BALANCE.acceptFrom)
    expect(quality({ extracted: 0.5 })).toBeGreaterThanOrEqual(BALANCE.acceptFrom)
    // And what is burnt is burnt.
    expect(quality({ scorched: 0.65 })).toBeLessThan(BALANCE.acceptFrom)
  })
})
