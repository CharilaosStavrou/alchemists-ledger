import { BALANCE } from '../data/balance'
import { arrhenius, clamp, lerp, ramp, relax } from './maths'
import { addToRecord, emptyRecord } from './record'
import type { Brew, CauldronState, Portion } from './types'

const B = BALANCE.cauldron

export const emptyCauldron = (): CauldronState => ({
  water: 0,
  charge: null,
  fuel: 0,
  air: 0,
  fire: 0,
  ironTemp: B.ambient,
  temp: B.ambient,
  extracted: 0,
  bitter: 0,
  scorched: 0,
  cloud: 0,
  record: emptyRecord(),
})

const heatCapacity = (water: number): number => B.baseHeat + B.heatPerLadle * water

export function addWater(s: CauldronState): CauldronState {
  if (s.water >= BALANCE.limits.water) return s
  const held = heatCapacity(s.water)
  const temp = (held * s.temp + B.heatPerLadle * B.ambient) / (held + B.heatPerLadle)
  return { ...s, water: s.water + 1, temp }
}

export function addCharge(s: CauldronState, charge: Portion): CauldronState {
  return s.charge ? s : { ...s, charge }
}

export function addLog(s: CauldronState): CauldronState {
  return s.fuel >= B.maxLogs ? s : { ...s, fuel: Math.min(B.maxLogs, s.fuel + 1) }
}

export function removeLog(s: CauldronState): CauldronState {
  return s.fuel <= 0 ? s : { ...s, fuel: Math.max(0, s.fuel - 1) }
}

export function pumpBellows(s: CauldronState): CauldronState {
  return { ...s, air: clamp(s.air + B.airPerPump) }
}

const contentsGone = (s: CauldronState): CauldronState => ({
  ...s,
  water: 0,
  charge: null,
  extracted: 0,
  bitter: 0,
  scorched: 0,
  cloud: 0,
  record: emptyRecord(),
})

export const emptyPot = contentsGone

export function stepCauldron(s: CauldronState, dt: number): CauldronState {
  const fuel = Math.max(0, s.fuel - (s.fuel / B.burnSeconds) * (1 + B.airBurnsFaster * s.air) * dt)
  const air = relax(s.air, 0, B.airFadeSeconds, dt)
  const wanted = fuel * B.firePerLog * (1 + B.airBoost * air)
  const fire = relax(s.fire, wanted, wanted > s.fire ? B.fireRiseSeconds : B.fireFallSeconds, dt)

  const toLiquid = B.ironContact * (s.ironTemp - s.temp)
  const ironTemp = s.ironTemp + ((fire * B.heatPower - toLiquid) / B.ironHeat) * dt
  const boilLoss = s.temp > B.boilFrom ? B.boilLoss * (s.temp - B.boilFrom) ** B.boilPower : 0
  const temp = s.temp + ((toLiquid - (s.temp - B.ambient) - boilLoss) / heatCapacity(s.water)) * dt

  const next: CauldronState = { ...s, fuel, air, fire, ironTemp, temp }
  if (!s.charge || s.water === 0) return next

  const { cauldron: c, cloudAbove, cloudMax } = BALANCE.ingredients[s.charge.ingredient]
  const surface = lerp(c.wholeShare, 1, s.charge.fineness ** c.finenessPower)
  const k = c.rate * surface * arrhenius(temp, c.refTemp, c.activation)
  const kBitter = c.bitterRate * s.extracted ** 2 * arrhenius(temp, c.refTemp, c.bitterActivation)
  const over = Math.max(0, temp - c.spoilAbove)
  const dust = cloudMax * ramp(s.charge.fineness, cloudAbove, 1)

  next.extracted = 1 - (1 - s.extracted) * Math.exp(-k * dt)
  next.bitter = 1 - (1 - s.bitter) * Math.exp(-kBitter * dt)
  next.scorched = 1 - (1 - s.scorched) * Math.exp(-((c.spoilRate * over) / 10) * dt)
  next.cloud = relax(s.cloud, dust, B.cloudSeconds, dt)
  next.record = addToRecord(s.record, temp, over > 0, dt)
  return next
}

export function takeBrew(s: CauldronState): { brew: Brew | null; state: CauldronState } {
  if (!s.charge || s.water === 0) return { brew: null, state: s }
  const brew: Brew = {
    vessel: 'cauldron',
    ingredient: s.charge.ingredient,
    measures: s.charge.measures,
    water: s.water,
    fineness: s.charge.fineness,
    extracted: s.extracted,
    bitter: s.bitter,
    scorched: s.scorched,
    cloud: s.cloud,
    carried: 0,
    collected: 1,
    record: s.record,
  }
  return { brew, state: contentsGone(s) }
}
