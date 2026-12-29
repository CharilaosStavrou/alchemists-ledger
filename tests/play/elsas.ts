/** Somebody who makes the three recipes of Elsa with care, and somebody who does not. The real simulation, step by step. */
import { BALANCE, type ExtraId, type IngredientId, type PotionId } from '../../src/data/balance'
import * as cauldron from '../../src/sim/cauldron'
import { fillJar, ironLoose, ironShare, stepJar, takePoured, turnLid } from '../../src/sim/craft'
import { BARE, type Gear } from '../../src/sim/gear'
import type { Brew, CauldronState } from '../../src/sim/types'

const STEP = 1 / 30

export interface Way {
  fineness: number
  bottles: number
  /** The heat he holds while it draws, in °C. */
  low: number
  high: number
  /** Balm: how much wood stays under it while it cools, at which heat he begins to stir, and how steadily. */
  embers?: number
  stirFrom?: number
  stirs?: number
  /** Cordial: whether the lid is on, how long it settles, and how he pours: up to which share, and how near to what is still clear. */
  lid?: boolean
  settles?: number
  poursTo?: number
  steady?: number
  /** Ink: seconds between two pinches, the share of iron at which he stops, and how strong the galls are. */
  between?: number
  stopsAt?: number
  rich?: number
  gear?: Gear
  /** The weather: how hard the wind pulls at the fire at each second, how damp the wood is, and whether he has half-closed the damper. */
  gust?: (t: number) => number
  damp?: number
  damper?: boolean
}

const potWith = (id: PotionId, w: Way): CauldronState => {
  const { ingredient, measures, water } = BALANCE.potions[id]
  let s = cauldron.emptyCauldron()
  if (w.damper) s = cauldron.turnDamper(s)
  for (let i = 0; i < water * w.bottles; i++) s = cauldron.addWater(s)
  return cauldron.addCharge(s, { ingredient, measures: measures * w.bottles, fineness: w.fineness, ...(w.rich ? { rich: w.rich } : {}) })
}
const extra = (s: CauldronState, id: PotionId, what: ExtraId, w: Way): CauldronState => cauldron.addExtra(s, what, BALANCE.potions[id].extras![what]! * w.bottles)

/** A big fire until it is nearly warm, and then as much wood as holds it there. */
const tends = (s: CauldronState, low: number, high: number, w: Way): CauldronState => {
  const { ambient, heatPower, firePerLog, maxLogs } = BALANCE.cauldron
  const middle = (low + high) / 2
  const holding = ((middle - ambient) * (1 + BALANCE.batch.loss * (w.bottles - 1)) * (s.lid ? BALANCE.cordial.lidKeeps : 1)) / heatPower / firePerLog
  const nearly = s.temp + (s.ironTemp - s.temp) * 0.2
  const wanted = nearly < low - 6 ? maxLogs : nearly > high ? Math.max(0, holding - 1) : holding
  if (s.fuel < wanted - 0.55) return cauldron.addLog(s, w.damp ?? 0)
  if (s.fuel > wanted + 0.55) return cauldron.removeLog(s)
  return s
}
const burnTo = (s: CauldronState, logs: number): CauldronState => {
  while (s.fuel > logs + 0.02) s = cauldron.removeLog(s)
  return s.fuel < logs - 0.02 ? { ...cauldron.addLog(s), fuel: logs } : s
}

export function makeBalm(w: Way): { brew: Brew; seconds: number } {
  const gear = w.gear ?? BARE
  let s = potWith('comfreyBalm', w)
  let t = 0
  const { potStrength } = BALANCE.scoring
  let waxed = false
  for (; t < 300 && (s.extracted < potStrength[1] || (s.craft?.melted ?? 0) < 0.995); t += STEP) {
    if (!waxed && s.temp > 60) {
      s = extra(s, 'comfreyBalm', 'beeswax', w)
      waxed = true
    }
    s = cauldron.stepCauldron(tends(s, w.low, w.high, w), STEP, w.gust?.(t) ?? 0, gear)
  }
  s = burnTo(s, w.embers ?? 0)
  for (let i = 0; i < 200 / STEP && (s.craft?.set ?? 0) < 0.99; i++, t += STEP) s = cauldron.stepCauldron(s, STEP, w.gust?.(t) ?? 0, gear, s.temp < (w.stirFrom ?? 61) ? (w.stirs ?? 1) : 0)
  return { brew: cauldron.takeBrew(s).brew!, seconds: t }
}

export function makeCordial(w: Way): { brew: Brew; seconds: number; cloudy: Brew } {
  const gear = w.gear ?? BARE
  let s = potWith('sleepCordial', w)
  if (w.lid ?? true) s = turnLid(s)
  s = extra(extra(s, 'sleepCordial', 'valerian', w), 'sleepCordial', 'honey', w)
  let t = 0
  for (; t < 300 && s.extracted * (1 - (s.craft?.lost ?? 0)) < BALANCE.scoring.potStrength[1] + 0.005 && s.extracted < 0.97; t += STEP) s = cauldron.stepCauldron(tends(s, w.low, w.high, w), STEP, w.gust?.(t) ?? 0, gear)
  const cloudy = cauldron.takeBrew(s).brew!
  let j = fillJar(cloudy)
  for (let i = 0; i < (w.settles ?? 25) / STEP; i++, t += STEP) j = stepJar(j, false, STEP, w.bottles)
  const { clear, nearly, runs } = BALANCE.jar
  for (let i = 0; i < 90 / STEP && j.poured < (w.poursTo ?? 0.87); i++, t += STEP) {
    const near = Math.min(1, Math.max(0, (j.poured - nearly[0]) / (nearly[1] - nearly[0])))
    const flow = (clear[0] + (clear[1] - clear[0]) * near) * (w.steady ?? 0.9)
    j = stepJar(j, runs * j.tilt ** 1.6 < flow, STEP, w.bottles)
  }
  return { brew: takePoured(j) ?? cloudy, seconds: t, cloudy }
}

export function makeInk(w: Way): { brew: Brew; seconds: number; pinches: number } {
  const gear = w.gear ?? BARE
  let s = potWith('ironGallInk', w)
  let [t, pinches, last] = [0, 0, -99]
  for (; t < 300 && s.extracted < BALANCE.scoring.potStrength[1] + 0.004; t += STEP) s = cauldron.stepCauldron(tends(s, w.low, w.high, w), STEP, w.gust?.(t) ?? 0, gear)
  s = extra(burnTo(s, 0), 'ironGallInk', 'gum', w)
  for (let i = 0; i < 120 / STEP; i++, t += STEP) {
    const bitten = ironLoose(s.craft) < 0.12 * w.bottles
    if (ironShare(s) >= (w.stopsAt ?? 0.93) && bitten) break
    if (ironShare(s) < (w.stopsAt ?? 0.93) && t - last > (w.between ?? 6)) {
      s = cauldron.addExtra(s, 'ironVitriol', w.bottles)
      pinches++
      last = t
    }
    s = cauldron.stepCauldron(s, STEP, w.gust?.(t) ?? 0, gear)
  }
  return { brew: cauldron.takeBrew(s).brew!, seconds: t, pinches }
}

export const CARE: Readonly<Record<'comfreyBalm' | 'sleepCordial' | 'ironGallInk', Way>> = {
  comfreyBalm: { fineness: 0.45, bottles: 1, low: 72, high: 79, embers: 1, stirFrom: 61 },
  sleepCordial: { fineness: 0, bottles: 1, low: 66, high: 71 },
  ironGallInk: { fineness: 0.66, bottles: 1, low: 86, high: 93 },
}
export const makeWith = (id: keyof typeof CARE, change: Partial<Way> = {}) => ({ comfreyBalm: makeBalm, sleepCordial: makeCordial, ironGallInk: makeInk })[id]({ ...CARE[id], ...change })
export type { IngredientId }
