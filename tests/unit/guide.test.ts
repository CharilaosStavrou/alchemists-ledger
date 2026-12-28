import { describe, expect, it } from 'vitest'
import { scoreBrew } from '../../src/sim/scoring'
import { newBrewery } from '../../src/sim/brewery'
import { nextHint, type GuideContext } from '../../src/state/guide'
import { deliver, newProgress, readRequests } from '../../src/state/progress'
import { carefulFever, portion, potWith, stillWith } from './helpers'

const start: GuideContext = { progress: newProgress(), hand: null, brewery: newBrewery() }
const read: GuideContext = { ...start, progress: readRequests(start.progress) }
const holding = (fineness: number): GuideContext => ({ ...read, hand: { kind: 'ingredient', portion: portion('willowBark', 3, fineness) } })

describe('guide', () => {
  it('leads through the first potion, one step at a time', () => {
    const steps: GuideContext[] = [
      start,
      read,
      holding(0),
      { ...read, brewery: { ...read.brewery, mortar: portion('willowBark', 3, 0.3) } },
      { ...read, brewery: { ...read.brewery, mortar: portion('willowBark', 3, 0.8) } },
      holding(0.8),
      { ...read, brewery: { ...read.brewery, cauldron: potWith(portion('willowBark', 3, 0.8), 0) } },
      { ...read, brewery: { ...read.brewery, cauldron: potWith(portion('willowBark', 3, 0.8), 4) } },
      { ...read, brewery: { ...read.brewery, cauldron: potWith(portion('willowBark', 3, 0.8), 4, 3) } },
      { ...read, hand: { kind: 'brew', brew: carefulFever() } },
      { ...read, hand: { kind: 'bottle', brew: carefulFever(), report: scoreBrew(carefulFever()) } },
    ]
    expect(steps.map((s) => nextHint(s)).map((h) => `${h?.id} @ ${h?.station}`)).toEqual([
      'readRequests @ desk',
      'takeIngredient @ shelf',
      'goGrind @ mortar',
      'keepGrinding @ mortar',
      'groundEnough @ mortar',
      'goCauldron @ cauldron',
      'addWater @ cauldron',
      'lightFire @ cauldron',
      'tendPot @ cauldron',
      'goBottle @ bottling',
      'goDeliver @ delivery',
    ])
  })

  it('says when the pot is ready and when it is too hot', () => {
    const cauldron = potWith(portion('willowBark', 3, 0.8), 4, 3)
    const at = (extracted: number, temp: number) =>
      nextHint({ ...read, brewery: { ...read.brewery, cauldron: { ...cauldron, extracted, temp } } })?.id
    expect(at(0.9, 80)).toBe('potReady')
    expect(at(0.3, 97)).toBe('potTooHot')
  })

  it('never praises a spoiled brew', () => {
    const cauldron = { ...potWith(portion('willowBark', 3, 0.8), 4, 3), temp: 80, extracted: 0.95 }
    const pot = (over: object) => nextHint({ ...read, brewery: { ...read.brewery, cauldron: { ...cauldron, ...over } } })?.id
    expect(pot({ scorched: 0.55 })).toBe('potSpoiled')
    expect(pot({ bitter: 0.55 })).toBe('potSpoiled')
    expect(pot({ scorched: 0.05, bitter: 0.05 })).toBe('potReady')
    const alembic = { ...stillWith(portion('vinegar', 4), 1, 0.5), collected: 0.785 }
    const still = (impurity: number) => nextHint({ ...read, brewery: { ...read.brewery, alembic: { ...alembic, impurity } } })?.id
    expect(still(0.45)).toBe('stillSpoiled')
    expect(still(0.01)).toBe('stillReady')
  })

  it('sends vinegar straight to the alembic, without the mortar', () => {
    expect(nextHint({ ...read, hand: { kind: 'ingredient', portion: portion('vinegar', 4) } })).toMatchObject({ id: 'goAlembic', station: 'alembic' })
  })

  it('guides the still: water, flame, patience, stop', () => {
    const at = (alembic: ReturnType<typeof stillWith>) => nextHint({ ...read, brewery: { ...read.brewery, alembic } })?.id
    const v = portion('vinegar', 4)
    expect(at(stillWith(v, 0))).toBe('stillWater')
    expect(at(stillWith(v, 1))).toBe('lightFlame')
    expect(at(stillWith(v, 1, 0.5))).toBe('tendStill')
    expect(at({ ...stillWith(v, 1, 1), vapour: 2.5, collected: 0.2 })).toBe('stillTooFast')
    expect(at({ ...stillWith(v, 1, 0.5), vapour: 0.8, collected: 0.785 })).toBe('stillReady')
  })

  it('moves on to the next open request', () => {
    const { progress } = deliver(read.progress, scoreBrew(carefulFever()))!
    expect(nextHint({ ...read, progress })).toMatchObject({ id: 'takeIngredient', potion: 'fieldTonic' })
  })

  it('goes on to warn somebody who has long learned, but only when something is about to be lost', () => {
    const progress = readRequests(newProgress())
    for (const r of Object.values(progress.requests)) r.fulfilled = true
    const pot = (over: object) => nextHint({ ...read, progress, brewery: { ...read.brewery, cauldron: { ...potWith(portion('willowBark', 3, 0.8), 4, 3), temp: 80, extracted: 0.5, ...over } } })?.id ?? null
    expect(pot({})).toBeNull()
    expect(pot({ extracted: 0.83 })).toBeNull()
    expect(pot({ temp: 96 })).toBe('potTooHot')
    expect(pot({ temp: 96, extracted: 0.83 })).toBe('potTooHot')
    expect(pot({ scorched: 0.6 })).toBe('potSpoiled')
    expect(nextHint({ ...read, progress, brewery: { ...read.brewery, cauldron: potWith(portion('vinegar', 4), 1, 3) } })?.id).toBe('wrongVessel')
    expect(nextHint({ ...read, progress, brewery: { ...read.brewery, alembic: { ...stillWith(portion('vinegar', 4), 1, 1), vapour: 2.5, collected: 0.2 } } })?.id).toBe('stillTooFast')
  })
  it('is silent in free brewing', () => {
    const progress = readRequests(newProgress())
    for (const r of Object.values(progress.requests)) r.fulfilled = true
    expect(nextHint({ ...read, progress })).toBeNull()
  })
})
