import type { IngredientId } from '../../src/data/balance'
import { BALANCE } from '../../src/data/balance'
import * as alembic from '../../src/sim/alembic'
import * as cauldron from '../../src/sim/cauldron'
import { scoreBrew } from '../../src/sim/scoring'
import type { AlembicState, Brew, CauldronState, Portion } from '../../src/sim/types'

export const STEP = BALANCE.clock.step

export const portion = (ingredient: IngredientId, measures: number, fineness = 0): Portion => ({ ingredient, measures, fineness })

export function runPot(s: CauldronState, seconds: number, each?: (s: CauldronState, t: number) => CauldronState): CauldronState {
  const n = Math.round(seconds / STEP)
  for (let i = 0; i < n; i++) {
    if (each) s = each(s, i * STEP)
    s = cauldron.stepCauldron(s, STEP)
  }
  return s
}

export function runStill(s: AlembicState, seconds: number, each?: (s: AlembicState, t: number) => AlembicState): AlembicState {
  const n = Math.round(seconds / STEP)
  for (let i = 0; i < n; i++) {
    if (each) s = each(s, i * STEP)
    s = alembic.stepAlembic(s, STEP)
  }
  return s
}

export function potWith(p: Portion | null, water: number, logs = 0): CauldronState {
  let s = cauldron.emptyCauldron()
  for (let i = 0; i < water; i++) s = cauldron.addWater(s)
  if (p) s = cauldron.addCharge(s, p)
  for (let i = 0; i < logs; i++) s = cauldron.addLog(s)
  return s
}

export function stillWith(p: Portion | null, water: number, flame = 0): AlembicState {
  let s = alembic.emptyAlembic()
  if (p) s = alembic.addCharge(s, p)
  for (let i = 0; i < water; i++) s = alembic.addWater(s)
  return alembic.setFlame(s, flame)
}

/**
 * Keeps the pot in a temperature band the way a careful player does:
 * a big fire to warm up, then just enough wood to hold it there.
 */
export function tendPot(low: number, high: number, bottles = 1) {
  const middle = (low + high) / 2
  const { ambient, boilFrom, boilLoss, boilPower, heatPower, firePerLog, maxLogs } = BALANCE.cauldron
  // A fuller pot needs more wood to stay as hot.
  const loss = (middle - ambient) * (1 + BALANCE.batch.loss * (bottles - 1)) + (middle > boilFrom ? boilLoss * (middle - boilFrom) ** boilPower : 0)
  const holding = loss / heatPower / firePerLog
  return (s: CauldronState): CauldronState => {
    const nearly = s.temp + (s.ironTemp - s.temp) * 0.2
    const wanted = nearly < low ? maxLogs : nearly > high ? holding - 1 : holding
    if (s.fuel < wanted - 0.6) return cauldron.addLog(s)
    if (s.fuel > wanted + 0.6) return cauldron.removeLog(s)
    return s
  }
}

/** Keeps the drip slow: strong flame to warm up, then small corrections every two seconds. */
export function tendStill(s: AlembicState, t: number): AlembicState {
  if (Math.round(t / STEP) % 60 !== 0) return s
  if (s.temp < 86) return alembic.setFlame(s, 1)
  if (s.vapour > 1) return alembic.setFlame(s, 0.4)
  if (s.vapour > 0.55) return alembic.setFlame(s, 0.5)
  return alembic.setFlame(s, 0.6)
}

/** Holds the heat, and takes the pot off when it is as strong as it gets: not at a time, but when it looks right. */
function tended(p: Portion, water: number, low: number, high: number, bottles: number): Brew {
  const each = tendPot(low, high, bottles)
  let s = potWith(p, water)
  for (let t = 0; t < 300 && s.extracted < BALANCE.scoring.potStrength[1]; t += STEP) s = cauldron.stepCauldron(each(s), STEP)
  return cauldron.takeBrew(s).brew!
}

export const carefulFever = (fineness = 0.86, bottles = 1): Brew => tended(portion('willowBark', 3 * bottles, fineness), 4 * bottles, 76, 84, bottles)
export const carefulTonic = (fineness = 0.42, bottles = 1): Brew => tended(portion('woodAsh', 4 * bottles, fineness), 3 * bottles, bottles > 1 ? 100.5 : 99.5, 102, bottles)

export function carefulRust(): Brew {
  let s = stillWith(portion('vinegar', 4), 1)
  for (let t = 0; t < 200 && s.collected < 0.795; t += STEP) s = alembic.stepAlembic(tendStill(s, t), STEP)
  return alembic.takeBrew(s).brew!
}

/** The best that anybody could do with bare hands: a few grains, a few ways to keep the heat, and the right moment to stop. */
export function finest(potion: 'feverDraught' | 'fieldTonic' | 'rustRemover'): number {
  let best = 0
  const look = (brew: Brew | null) => void (brew && (best = Math.max(best, scoreBrew(brew).quality)))
  if (potion === 'rustRemover') {
    for (const flame of [0.52, 0.54, 0.56]) {
      let s = stillWith(portion('vinegar', 4), 1, 1)
      for (let t = 0; t < 300 && s.collected < 0.82; t += STEP) {
        s = alembic.stepAlembic(alembic.setFlame(s, s.temp < 90 ? 1 : s.vapour > 0.93 ? 0.4 : flame), STEP)
        if (s.collected > 0.78) look(alembic.takeBrew(s).brew)
      }
    }
    return best
  }
  const [ingredient, measures, water, grains, holds] = potion === 'feverDraught' ? (['willowBark', 3, 4, [0.88, 0.9], [[70, 76], [74, 80]]] as const) : (['woodAsh', 4, 3, [0.45, 0.49], [[101, 102.4], [101.2, 102.3], [101.6, 102.6]]] as const)
  for (const grain of grains)
    for (const [low, high] of holds) {
      const each = tendPot(low, high)
      let s = potWith(portion(ingredient, measures, grain), water)
      for (let t = 0; t < 300 && s.extracted < 0.86; t += STEP) {
        // With the bellows until it is hot, because in lukewarm water it only gets bitter.
        if (s.temp < low - 18 && s.air < 0.35) s = cauldron.pumpBellows(s)
        s = cauldron.stepCauldron(each(s), STEP)
        if (s.extracted > 0.82) look(cauldron.takeBrew(s).brew)
      }
    }
  return best
}
