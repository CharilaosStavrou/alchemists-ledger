import type { IngredientId } from '../../src/data/balance'
import { BALANCE } from '../../src/data/balance'
import * as alembic from '../../src/sim/alembic'
import * as cauldron from '../../src/sim/cauldron'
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
export function tendPot(low: number, high: number) {
  const middle = (low + high) / 2
  const { ambient, boilFrom, boilLoss, boilPower, heatPower, firePerLog, maxLogs } = BALANCE.cauldron
  const loss = middle - ambient + (middle > boilFrom ? boilLoss * (middle - boilFrom) ** boilPower : 0)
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

export function carefulFever(fineness = 0.78): Brew {
  const s = runPot(potWith(portion('willowBark', 3, fineness), 4), 60, tendPot(78, 86))
  return cauldron.takeBrew(s).brew!
}

export function carefulTonic(fineness = 0.32): Brew {
  const s = runPot(potWith(portion('woodAsh', 4, fineness), 3), 75, tendPot(99, 101.5))
  return cauldron.takeBrew(s).brew!
}

export function carefulRust(): Brew {
  let s = stillWith(portion('vinegar', 4), 1)
  for (let t = 0; t < 200 && s.collected < 0.68; t += STEP) s = alembic.stepAlembic(tendStill(s, t), STEP)
  return alembic.takeBrew(s).brew!
}
