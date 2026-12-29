import { describe, expect, it } from 'vitest'
import { BALANCE, FIRST_POTIONS, POTION_IDS, type IngredientId } from '../../src/data/balance'
import { setFlame, stepAlembic, takeBrew as takeStill } from '../../src/sim/alembic'
import { addLog, stepCauldron, takeBrew as takePot } from '../../src/sim/cauldron'
import { grind } from '../../src/sim/mortar'
import { scoreBrew } from '../../src/sim/scoring'
import { carefulFever, carefulRust, carefulTonic, portion, potWith, STEP, stillWith } from './helpers'

/**
 * A lazy strategy is one fixed routine, repeated without thought for every potion:
 * same grinding time, same proportions, same fire, same wait, same vessel.
 */
interface Routine {
  grindSeconds: number
  measures: number
  water: number
  vessel: 'cauldron' | 'alembic'
  /** Logs or flame, set once. `feed` keeps the fire topped up. */
  heat: number
  feed: boolean
}

const DT = 0.1
const CHECK_EVERY = 5
const LAST = 180

function grindFor(ingredient: IngredientId, measures: number, seconds: number) {
  let p = portion(ingredient, measures)
  for (let t = 0; t < seconds; t += DT) p = grind(p, 1, DT)
  return p
}

/** Quality at every waiting time from 5 s to 180 s. */
function qualities(ingredient: IngredientId, r: Routine): number[] {
  const p = grindFor(ingredient, r.measures, r.grindSeconds)
  const out: number[] = []
  if (r.vessel === 'cauldron') {
    let s = potWith(p, r.water, r.heat)
    for (let t = DT; t <= LAST + 1e-9; t += DT) {
      if (r.feed && s.fuel < r.heat - 0.5) s = addLog(s)
      s = stepCauldron(s, DT)
      if (out.length < Math.floor(t / CHECK_EVERY + 1e-6)) out.push(scoreBrew(takePot(s).brew!).quality)
    }
  } else {
    let s = setFlame(stillWith(p, r.water), r.heat)
    for (let t = DT; t <= LAST + 1e-9; t += DT) {
      s = stepAlembic(s, DT)
      if (out.length < Math.floor(t / CHECK_EVERY + 1e-6)) {
        const { brew } = takeStill(s)
        out.push(brew ? scoreBrew(brew).quality : 0)
      }
    }
  }
  return out
}

function* routines(): Generator<Routine> {
  for (const grindSeconds of [0, 1.5, 3, 5, 8, 14]) {
    for (const [measures, water] of [[1, 1], [2, 1], [4, 1], [2, 3], [3, 4], [4, 3], [6, 2], [3, 3]] as const) {
      for (const logs of [1, 2, 3, 4, 5]) {
        for (const feed of [false, true]) yield { grindSeconds, measures, water, vessel: 'cauldron', heat: logs, feed }
      }
      for (const flame of [0.4, 0.5, 0.6, 0.8, 1]) yield { grindSeconds, measures, water, vessel: 'alembic', heat: flame, feed: false }
    }
  }
}

describe('balance', () => {
  /** Those of Elsa are in craft.test.ts. */
  it('no lazy routine scores above 70 on all three old potions, nor a fine grade on two', () => {
    let bestAll = { score: 0, what: '' }
    let bestPair = { score: 0, what: '' }
    for (const r of routines()) {
      const runs = FIRST_POTIONS.map((id) => qualities(BALANCE.potions[id].ingredient, r))
      for (let i = 0; i < runs[0]!.length; i++) {
        const sorted = runs.map((q) => q[i]!).sort((a, b) => b - a)
        const what = `${JSON.stringify(r)} for ${(i + 1) * CHECK_EVERY} s: ${runs.map((q) => q[i]).join(' / ')}`
        if (sorted[2]! > bestAll.score) bestAll = { score: sorted[2]!, what }
        if (sorted[1]! > bestPair.score) bestPair = { score: sorted[1]!, what }
      }
    }
    console.info(`best lazy routine on all three: ${bestAll.score}\n  ${bestAll.what}\nbest on any two: ${bestPair.score}\n  ${bestPair.what}`)
    expect(bestAll.score).toBeLessThanOrEqual(70)
    expect(bestPair.score).toBeLessThan(BALANCE.grades.fine)
  })

  it('the right technique for one potion is wrong for the others', () => {
    // Fine grind and a simmer, on wood ash.
    let s = potWith(portion('woodAsh', 4, 0.8), 3, 3)
    for (let t = 0; t < 65; t += STEP) s = stepCauldron(s, STEP)
    expect(scoreBrew(takePot(s).brew!).quality).toBeLessThan(60)
    // Coarse grind and a rolling boil, on willow bark.
    let w = potWith(portion('willowBark', 3, 0.3), 4, 5)
    for (let t = 0; t < 65; t += STEP) w = stepCauldron(w, STEP)
    expect(scoreBrew(takePot(w).brew!).quality).toBeLessThan(60)
  })

  it('each potion can reach a masterful grade with its own technique', () => {
    for (const make of [carefulFever, carefulTonic, carefulRust]) {
      expect(scoreBrew(make()).quality).toBeGreaterThanOrEqual(90)
    }
  })

  it('every recipe refers to a real ingredient, inside the limits', () => {
    for (const id of POTION_IDS) {
      const p = BALANCE.potions[id]
      expect(BALANCE.ingredients[p.ingredient].potion).toBe(id)
      expect(p.measures).toBeLessThanOrEqual(BALANCE.limits.measures)
      expect(p.water).toBeLessThanOrEqual(BALANCE.limits.water)
    }
  })
})
