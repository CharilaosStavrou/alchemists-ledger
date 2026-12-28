import { BALANCE, type ExtraId } from '../data/balance'
import { TRADE } from '../data/trade'
import { addExtra as tipExtra, hasCraft, newCraft, stepCraft, stepStir, waxHeat } from './craft'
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

const heatCapacity = (s: Pick<CauldronState, 'water' | 'craft'>): number => B.baseHeat + B.heatPerLadle * s.water + waxHeat(s)

export function addWater(s: CauldronState): CauldronState {
  if (s.water >= BALANCE.limits.water) return s
  const held = heatCapacity(s)
  const temp = (held * s.temp + B.heatPerLadle * B.ambient) / (held + B.heatPerLadle)
  return { ...s, water: s.water + 1, temp }
}

export function addCharge(s: CauldronState, charge: Portion): CauldronState {
  if (s.charge) return s
  return hasCraft({ charge }) ? { ...s, charge, craft: newCraft() } : { ...s, charge }
}

/** Wax, honey, iron and the rest, for the recipes of Elsa. */
export const addExtra = (s: CauldronState, id: ExtraId, measures: number): CauldronState => tipExtra(s, id, measures, heatCapacity)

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

const contentsGone = ({ craft: _, stir: __, ...s }: CauldronState): CauldronState => ({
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

/** How many bottles this pot holds beyond the first, 0 to 2. A ladle too many does not make a batch: that begins where the second bottle is nearly there. */
const beyondOne = ({ water, charge }: Pick<CauldronState, 'water' | 'charge'>): number => {
  const more = water / (charge ? Math.max(3, BALANCE.potions[BALANCE.ingredients[charge.ingredient].potion].water) : 4) - 1
  return more >= 1 ? more : Math.max(0, more * 2 - 1)
}
/** How much hotter the bottom is than the glass shows. A single bottle can be stirred, a large batch cannot, and a big fire makes it worse. */
export const bottomHeat = (s: Pick<CauldronState, 'water' | 'charge' | 'ironTemp' | 'temp'>): number =>
  s.charge ? BALANCE.ingredients[s.charge.ingredient].cauldron.settles * beyondOne(s) ** 0.8 * Math.max(0, s.ironTemp - s.temp) : 0

/** `gust` is what the wind does to the fire at this moment, -1 to 1, and `stirred` how hard somebody works the stick, 0 to 1. */
export function stepCauldron(from: CauldronState, dt: number, gust = 0, gear: Gear = BARE, stirred = 0): CauldronState {
  const s = stepStir(from, stirred, dt)
  const { rack, bellows, cauldron } = TRADE.things
  const fuel = Math.max(0, s.fuel - (s.fuel / B.burnSeconds) * (1 + B.airBurnsFaster * s.air) * dt)
  const air = relax(s.air, 0, B.airFadeSeconds, dt)
  const damp = Math.min(fuel, s.damp ?? 0)
  const draught = 1 + B.gustPower * gust * (s.damper ? B.damperLeaves : 1) * (gear.rack ? rack.gusts : 1)
  const wanted = (fuel - B.dampLoss * damp) * B.firePerLog * (1 + B.airBoost * air) * draught
  const catches = B.fireRiseSeconds * (1 + B.dampSlows * dampShare(s))
  const fire = relax(s.fire, wanted, (wanted > s.fire ? catches : B.fireFallSeconds) * (gear.rack ? rack.answers : 1), dt)

  const beyond = beyondOne(s)
  const toLiquid = (B.ironContact / (1 + BALANCE.batch.lag * beyond)) * (gear.bellows ? 1 + bellows.through * air : 1) * (s.ironTemp - s.temp)
  const ironTemp = s.ironTemp + ((fire * B.heatPower - toLiquid) / B.ironHeat) * dt
  // The lid keeps the heat in, also when it boils.
  const kept = s.lid ? BALANCE.cordial.lidKeeps : 1
  const boilLoss = s.temp > B.boilFrom ? kept * B.boilLoss * (s.temp - B.boilFrom) ** B.boilPower : 0
  // A fuller pot loses more, at its sides and at its larger surface. So it needs more wood to stay as hot.
  const larger = 1 + BALANCE.batch.loss * beyond
  const gains = toLiquid - (s.temp - B.ambient) * larger * kept - boilLoss
  // The thick one keeps good heat as it is. Heat that would spoil the brew it lets go as before.
  const good = s.charge ? BALANCE.ingredients[s.charge.ingredient].cauldron.spoilAbove : B.boilFrom
  const keeps = gear.cauldron && s.temp < good && (gains < 0 || s.temp > good - cauldron.near) ? cauldron.changes : 1
  const temp = s.temp + ((gains * keeps) / heatCapacity(s)) * dt

  let next: CauldronState = { ...s, fuel, air, fire, ironTemp, temp }
  // The fire dries its own wood, and the bellows help.
  if (damp > 0) next = withDamp(next, relax(damp, 0, B.dampSeconds / (0.3 + fire + 0.5 * air), dt))
  if (!s.charge || s.water === 0) return next

  const { cauldron: c, cloudAbove, cloudMax } = BALANCE.ingredients[s.charge.ingredient]
  const surface = lerp(c.wholeShare, 1, s.charge.fineness ** c.finenessPower)
  const k = c.rate * surface * arrhenius(temp, c.refTemp, c.activation)
  // In a large batch the bottom is where it turns bitter, and where it spoils first.
  const bottom = temp + bottomHeat(next)
  const kBitter = c.bitterRate * s.extracted ** 2 * arrhenius(bottom, c.refTemp, c.bitterActivation)
  const over = Math.max(0, lerp(temp, bottom, BALANCE.batch.burns) - c.spoilAbove)
  const ground = cloudMax * ramp(s.charge.fineness, cloudAbove, 1)
  // Petals float in it as well, until they have settled in the jar.
  const dust = c.floats ? 1 - (1 - ground) * (1 - c.floats) : ground

  next.extracted = 1 - (1 - s.extracted) * Math.exp(-k * dt)
  next.bitter = 1 - (1 - s.bitter) * Math.exp(-kBitter * dt)
  next.scorched = 1 - (1 - s.scorched) * Math.exp(-((c.spoilRate * over) / 10) * dt)
  next.cloud = relax(s.cloud, dust, B.cloudSeconds, dt)
  next.record = addToRecord(s.record, temp, over > 0, dt)
  return next.craft ? stepCraft(next, s.temp, beyond, dt) : next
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
    ...(s.craft ? { craft: s.craft } : {}),
    ...(s.charge.rich === undefined ? {} : { rich: s.charge.rich }),
  }
  return { brew, state: contentsGone(s) }
}
