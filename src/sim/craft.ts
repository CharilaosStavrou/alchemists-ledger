/**
 * What the three recipes of Elsa ask for besides heat and time: wax that has to set evenly, a scent that must not get away,
 * and iron that turns galls black. Pure, like everything in here.
 */
import { BALANCE, type ExtraId } from '../data/balance'
import { USES } from '../data/clothes'
import { TRADE } from '../data/trade'
import { BARE, type Gear } from './gear'
import { clamp, lerp, ramp, relax } from './maths'
import type { CauldronState, Craft, JarState, Brew } from './types'

const { balm, cordial, ink, stick, jar: J } = BALANCE

export const newCraft = (): Craft => ({ added: {}, melted: 0, set: 0, lumps: 0, lost: 0, bitten: 0, froth: 0, clots: 0 })
export const hasCraft = (s: Pick<CauldronState, 'charge'>): boolean => s.charge !== null && BALANCE.potions[BALANCE.ingredients[s.charge.ingredient].potion].extras !== undefined

const amount = (c: Craft | undefined, id: ExtraId): number => c?.added[id] ?? 0

/** What this brew still takes besides its first ingredient. Iron only goes to galls. */
export const takes = (s: Pick<CauldronState, 'charge'>, id: ExtraId): boolean => {
  if (!s.charge) return false
  const { potion } = BALANCE.ingredients[s.charge.ingredient]
  return id === 'ironVitriol' ? potion === 'ironGallInk' : BALANCE.potions[potion].extras?.[id] !== undefined
}

/** Tips something in. Wax is cold, and takes heat with it. */
export function addExtra(s: CauldronState, id: ExtraId, measures: number, heatOf: (s: CauldronState) => number): CauldronState {
  if (!takes(s, id) || measures <= 0) return s
  const craft = s.craft ?? newCraft()
  const next: CauldronState = { ...s, craft: { ...craft, added: { ...craft.added, [id]: amount(craft, id) + measures } } }
  if (id !== 'beeswax') return next
  const cold = balm.heatPerCake * measures
  const held = heatOf(s)
  // What has melted already is a smaller share of the whole now.
  const before = amount(craft, 'beeswax')
  return { ...next, temp: (held * s.temp + cold * BALANCE.cauldron.ambient) / (held + cold), craft: { ...next.craft!, melted: (craft.melted * before) / (before + measures) } }
}

export const turnLid = (s: CauldronState): CauldronState => {
  const { lid, ...open } = s
  return lid ? open : { ...open, lid: true }
}

/** Heat that the wax in the pot holds, besides what the water does. */
export const waxHeat = (s: Pick<CauldronState, 'craft'>): number => balm.heatPerCake * amount(s.craft, 'beeswax')

/** The stick: `work` is how hard somebody stirs at this moment, 0 to 1. */
export function stepStir(s: CauldronState, work: number, dt: number): CauldronState {
  const now = s.stir ?? 0
  if (work <= 0 && now === 0) return s
  const stir = relax(now, work, work > now ? stick.catches : stick.fades, dt)
  if (stir > 0.004) return { ...s, stir }
  const { stir: _, ...calm } = s
  return calm
}

/** Pinches that the galls could bind by now. */
export const ironWanted = (s: Pick<CauldronState, 'charge' | 'extracted'> | Pick<Brew, 'measures' | 'extracted' | 'rich'>): number => {
  const [measures, rich] = 'charge' in s ? [s.charge?.measures ?? 0, s.charge?.rich ?? 1] : [s.measures, s.rich ?? 1]
  return measures * ink.binds * rich * clamp(s.extracted / BALANCE.scoring.potStrength[1])
}
export const ironLoose = (c: Craft | undefined): number => Math.max(0, amount(c, 'ironVitriol') - (c?.bitten ?? 0))
/** How much of the iron that it can bind it has: below 0.9 it is pale, above 1.14 it turns brown. */
export const ironShare = (s: Pick<CauldronState, 'charge' | 'extracted' | 'craft'>): number => (s.craft?.bitten ?? 0) / Math.max(0.5, ironWanted(s))

/** One moment in the pot. `before` is how hot it was, `bottles` how many this pot holds beyond the first. */
export function stepCraft(s: CauldronState, before: number, beyond: number, dt: number): CauldronState {
  if (!s.charge || !hasCraft(s)) return s
  const c: Craft = { ...(s.craft ?? newCraft()) }
  const { potion } = BALANCE.ingredients[s.charge.ingredient]
  if (potion === 'comfreyBalm') {
    const stir = (s.stir ?? 0) / (1 + stick.larger * beyond)
    if (amount(c, 'beeswax') > 0) {
      const melting = ramp(s.temp, ...balm.melts)
      c.melted = clamp(c.melted + balm.meltRate * melting * (1 + balm.meltStirred * stir) * dt)
      const firm = ramp(s.temp, ...balm.sets) * c.melted
      if (firm > c.set) {
        // Wax that sets in peace, or too quickly, sets in lumps.
        const cooling = (before - s.temp) / dt
        const uneven = clamp(balm.lumps * (1 - stir) ** 2 + balm.fast * Math.max(0, cooling - balm.gently))
        c.lumps = clamp(c.lumps + (firm - c.set) * uneven)
        c.set = firm
      } else if (s.temp > before && firm < c.set) {
        // Warmed up again it melts, and the lumps with it.
        c.set = relax(c.set, firm, 1.5, dt)
      }
      if (s.temp > balm.sets[0]) c.lumps = relax(c.lumps, 0, balm.forgives, dt)
    }
    if (s.temp > balm.frothFrom) c.froth = clamp(c.froth + balm.froth * (s.stir ?? 0) * dt)
  }
  if (potion === 'sleepCordial') {
    const goes = cordial.scent * ramp(s.temp, ...cordial.scentFrom) * (s.lid ? cordial.lidScent : 1)
    c.lost = 1 - (1 - c.lost) * Math.exp(-goes * dt)
  }
  if (potion === 'ironGallInk') {
    const loose = ironLoose(c)
    if (loose > 0) {
      // In a full pot the iron finds its way more slowly.
      const bottles = 1 + beyond
      const over = Math.max(0, loose - ink.loose * bottles ** ink.fuller) / bottles
      if (over > 0) c.clots = clamp(c.clots + ink.clots * over * dt)
      const bite = loose * (1 - Math.exp(-dt / (ink.bites * bottles ** ink.slower)))
      c.bitten += bite
      // And however careful he is, a little of each pinch clots at the edge, where no stick stirs it in.
      c.clots = clamp(c.clots + (ink.edges * beyond * bite) / Math.max(0.5, ironWanted(s)))
    }
  }
  return { ...s, craft: c }
}

/** How black the ink is, 0 to 1, and how harsh with too much iron. What was still loose when it was ladled out bites in the bottle. */
export function inkOf(b: Pick<Brew, 'measures' | 'extracted' | 'rich' | 'craft'>): { black: number; harsh: number } {
  const share = amount(b.craft, 'ironVitriol') / Math.max(0.5, ironWanted(b))
  return { black: clamp(share / ink.black) ** ink.pale, harsh: clamp((share - ink.harsh) * ink.burns) }
}

/** Lumps in the finished balm. What had not set yet sets in the bottle, where nobody stirs. */
export const lumpsOf = (c: Craft): number => clamp(c.lumps + Math.max(0, c.melted - c.set) * balm.inBottle)

/* The settling jar */

/** This brew is cloudy with what floats in it, and gets clear when it stands. */
export const mustSettle = (b: Pick<Brew, 'ingredient' | 'poured'>): boolean => BALANCE.ingredients[b.ingredient].cauldron.floats !== undefined && b.poured === undefined

export const fillJar = (brew: Brew): JarState => ({ brew, settled: 0, tilt: 0, poured: 0, drawn: 0 })

/** How fast it may run before the sediment comes along. In the tall jar that lies deeper. */
export const clearFlow = (poured: number, gear: Gear = BARE): number => lerp(J.clear[0], J.clear[1], ramp(poured, ...J.nearly)) * (gear.tall ? TRADE.things.tall.clear : 1)
export const flowOf = (tilt: number): number => J.runs * tilt ** 1.6

/** `held` is true while somebody tilts it. */
export function stepJar(j: JarState, held: boolean, dt: number, bottles = 1, gear: Gear = BARE): JarState {
  const tilt = clamp(j.tilt + (held ? J.tilts : -J.rights) * dt)
  const flow = j.poured < 1 ? flowOf(tilt) : 0
  if (flow < 1e-4) {
    // As long as nobody touches it, everything sinks.
    const settled = tilt > 0.02 ? j.settled : relax(j.settled, 1, J.sinks * bottles ** J.fuller, dt)
    return settled === j.settled && tilt === j.tilt ? j : { ...j, tilt, settled }
  }
  const gone = Math.min(1 - j.poured, flow * dt)
  const draws = (J.draws * Math.max(0, flow / clearFlow(j.poured, gear) - 1) + J.bottom * ramp(j.poured, 0.86, 1) * J.deep * (gear.tall ? TRADE.things.tall.bottom : 1)) * (gear.fine ? USES.fine.stirred : 1)
  return { ...j, tilt, poured: j.poured + gone, drawn: j.drawn + gone * Math.min(2.5, draws) }
}

/** What is in the clean flask, or null as long as that is next to nothing. */
export function takePoured(j: JarState): Brew | null {
  if (j.poured < 0.2) return null
  const { brew, settled, poured, drawn } = j
  // What had not sunk yet floats in the clear part as well, and what was drawn comes on top.
  // Whoever has ground it has dust in it that never sinks.
  const { cloudAbove, cloudMax } = BALANCE.ingredients[brew.ingredient]
  const stays = J.stays * cloudMax * ramp(brew.fineness, cloudAbove, 1)
  const cloud = clamp(stays + brew.cloud * (1 - settled) + (brew.cloud * settled * drawn) / poured)
  return { ...brew, cloud, poured }
}
