import { BALANCE } from '../data/balance'
import { TRADE } from '../data/trade'
import { BARE, type Gear } from './gear'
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

const withDamp = (s: CauldronState, damp: number): CauldronState => {
  const { damp: _, ...dry } = s
  return damp > 0.02 ? { ...dry, damp } : dry
}

/** `damp` is how wet the log is, 0 to 1. */
export function addLog(s: CauldronState, damp = 0): CauldronState {
  if (s.fuel >= B.maxLogs) return s
  const fuel = Math.min(B.maxLogs, s.fuel + 1)
  return withDamp({ ...s, fuel }, (s.damp ?? 0) + (fuel - s.fuel) * damp)
}

export function removeLog(s: CauldronState): CauldronState {
  if (s.fuel <= 0) return s
  const fuel = Math.max(0, s.fuel - 1)
  return withDamp({ ...s, fuel }, ((s.damp ?? 0) * fuel) / s.fuel)
}

export const turnDamper = (s: CauldronState): CauldronState => {
  const { damper, ...open } = s
  return damper ? open : { ...open, damper: true }
}

/** Share of the wood on the fire that is still wet. It smokes. */
export const dampShare = (s: CauldronState): number => (s.fuel > 0 ? clamp((s.damp ?? 0) / s.fuel) : 0)

export function pumpBellows(s: CauldronState, gear: Gear = BARE): CauldronState {
  return { ...s, air: clamp(s.air + (gear.bellows ? TRADE.things.bellows.push : B.airPerPump)) }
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

/** `gust` is what the wind does to the fire at this moment, -1 to 1. */
export function stepCauldron(s: CauldronState, dt: number, gust = 0, gear: Gear = BARE): CauldronState {
  const { rack, bellows, cauldron } = TRADE.things
  const fuel = Math.max(0, s.fuel - (s.fuel / B.burnSeconds) * (1 + B.airBurnsFaster * s.air) * dt)
  const air = relax(s.air, 0, B.airFadeSeconds, dt)
  const damp = Math.min(fuel, s.damp ?? 0)
  const draught = 1 + B.gustPower * gust * (s.damper ? B.damperLeaves : 1)
  const wanted = (fuel - B.dampLoss * damp) * B.firePerLog * (1 + B.airBoost * air) * draught
  const catches = B.fireRiseSeconds * (1 + B.dampSlows * dampShare(s))
  const fire = relax(s.fire, wanted, (wanted > s.fire ? catches : B.fireFallSeconds) * (gear.rack ? rack.answers : 1), dt)

  const toLiquid = B.ironContact * (gear.bellows ? 1 + bellows.through * air : 1) * (s.ironTemp - s.temp)
  const ironTemp = s.ironTemp + ((fire * B.heatPower - toLiquid) / B.ironHeat) * dt
  const boilLoss = s.temp > B.boilFrom ? B.boilLoss * (s.temp - B.boilFrom) ** B.boilPower : 0
  const gains = toLiquid - (s.temp - B.ambient) - boilLoss
  // The thick one keeps good heat as it is. Heat that would spoil the brew it lets go as before.
  const good = s.charge ? BALANCE.ingredients[s.charge.ingredient].cauldron.spoilAbove : B.boilFrom
  const keeps = gear.cauldron && s.temp < good && (gains < 0 || s.temp > good - cauldron.near) ? cauldron.changes : 1
  const temp = s.temp + ((gains * keeps) / heatCapacity(s.water)) * dt

  let next: CauldronState = { ...s, fuel, air, fire, ironTemp, temp }
  // The fire dries its own wood, and the bellows help.
  if (damp > 0) next = withDamp(next, relax(damp, 0, B.dampSeconds / (0.3 + fire + 0.5 * air), dt))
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
