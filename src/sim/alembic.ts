import { BALANCE } from '../data/balance'
import { USES } from '../data/clothes'
import { TRADE } from '../data/trade'
import { BARE, type Gear } from './gear'
import { clamp, relax } from './maths'
import { addToRecord, emptyRecord } from './record'
import type { AlembicState, Brew, Portion } from './types'

const B = BALANCE.alembic

export const emptyAlembic = (): AlembicState => ({
  water: 0,
  charge: null,
  flame: 0,
  heat: 0,
  temp: B.ambient,
  vapour: 0,
  collected: 0,
  impurity: 0,
  record: emptyRecord(),
})

export const contents = (s: AlembicState): number => s.water + (s.charge?.measures ?? 0)

export function addWater(s: AlembicState): AlembicState {
  if (s.water >= BALANCE.limits.water || s.collected > 0) return s
  return { ...s, water: s.water + 1 }
}

export function addCharge(s: AlembicState, charge: Portion): AlembicState {
  return s.charge ? s : { ...s, charge }
}

export function setFlame(s: AlembicState, flame: number): AlembicState {
  const stepped = Math.round(clamp(flame) * B.flameSteps) / B.flameSteps
  return stepped === s.flame ? s : { ...s, flame: stepped }
}

/** A ladle of cold water over the copper head. While it is still cold from the last one, it only cools the still. */
export function pourCold(s: AlembicState): AlembicState {
  return { ...s, cold: 1, temp: Math.max(B.ambient, s.temp - B.coldChills * (1 + 2 * (s.cold ?? 0))) }
}

export function emptyStill(s: AlembicState): AlembicState {
  return { ...emptyAlembic(), temp: s.temp, heat: s.heat }
}

/** The fastest drip that is still clean. The long coil cools more vapour, and a full still has less room for it. `volume` is what is in it, jugs and ladles together. */
export const cleanRate = (gear: Gear, volume = 0): number => (gear.coil ? TRADE.things.coil.clean : 1) * Math.max(1, volume / BALANCE.batch.from) ** -BALANCE.batch.froth
/** From here on it runs too fast. */
export const RUSHED = 1.35

export function stepAlembic(s: AlembicState, dt: number, gear: Gear = BARE): AlembicState {
  const heat = relax(s.heat, s.flame, B.flameLagSeconds, dt)
  const level = 1 - s.collected
  const volume = contents(s)
  const loss = 1 - B.lossWithLevel * (1 - level)
  const boiling = s.charge ? Math.min(B.vapourMax, Math.exp((s.temp - B.cleanTemp) / B.vapourScale)) : 0
  // Below a trickle the vapour falls back into the pot and nothing comes over.
  const vapour = boiling < 0.12 || level <= 0 ? 0 : boiling
  const over = Math.max(1, volume / BALANCE.batch.from)
  const capacity = B.baseHeat + (B.heatPerMeasure * volume * level) / over ** (1 - BALANCE.batch.mass)
  const flow = (heat * B.heatPower - (s.temp - B.ambient) * loss - B.latent * vapour) / capacity
  const next: AlembicState = { ...s, heat, vapour, temp: Math.min(130, s.temp + flow * dt) }
  if (!s.charge) return next

  // Three times as much does not take three times as long, but nearly twice.
  const rate = volume <= BALANCE.batch.from ? 5 / volume : (5 / BALANCE.batch.from) * (BALANCE.batch.from / volume) ** BALANCE.batch.still
  const cold = s.cold ?? 0
  const gained = Math.min(level, B.distilRate * rate * vapour * (1 + B.coldGain * cold) * dt)
  const spits = over ** BALANCE.batch.spits
  const carried = spits * B.carryOver * (gear.coil ? TRADE.things.coil.dirt * over ** TRADE.things.coil.full : 1) * (gear.head ? TRADE.things.head.dirt : 1) * Math.max(0, vapour - cleanRate(gear, volume)) ** B.carryPower
  const tails = B.tailsStrength * over ** BALANCE.batch.dregs * Math.max(0, s.collected - B.tailsAfter - (gear.head ? TRADE.things.head.tails : 0))
  if (cold > 0.02) next.cold = relax(cold, 0, B.coldSeconds * (gear.thick ? USES.thick.cold : 1), dt)
  else delete next.cold
  next.collected = s.collected + gained
  next.impurity = s.impurity + gained * clamp(0.01 + carried + tails, 0, 0.95)
  next.record = addToRecord(s.record, next.temp, vapour > RUSHED * cleanRate(gear, volume), dt)
  return next
}

export function takeBrew(s: AlembicState): { brew: Brew | null; state: AlembicState } {
  if (!s.charge || s.collected <= 0) return { brew: null, state: s }
  const { carries } = BALANCE.ingredients[s.charge.ingredient].alembic
  const brew: Brew = {
    vessel: 'alembic',
    ingredient: s.charge.ingredient,
    measures: s.charge.measures,
    water: s.water,
    fineness: s.charge.fineness,
    extracted: s.collected * carries,
    bitter: 0,
    scorched: 0,
    cloud: 0,
    carried: s.impurity / s.collected,
    collected: s.collected,
    record: s.record,
  }
  return { brew, state: emptyStill(s) }
}
