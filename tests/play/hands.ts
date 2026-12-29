/**
 * Somebody who plays: he looks at the thermometer now and then, reacts a little late, and is not always right.
 * He uses the real brewing simulation, step by step, so whatever helps him would help a person as well.
 */
import { BALANCE, type ExtraId, isTaught, type PotionId, type TaughtId } from '../../src/data/balance'
import * as alembic from '../../src/sim/alembic'
import * as cauldron from '../../src/sim/cauldron'
import { fillJar, ironLoose, ironShare, stepJar, takePoured, turnLid } from '../../src/sim/craft'
import { BARE, type Gear } from '../../src/sim/gear'
import { clamp } from '../../src/sim/maths'
import { grind } from '../../src/sim/mortar'
import { headedPot } from '../../src/sim/readings'
import { scoreBrew } from '../../src/sim/scoring'
import type { Brew, CauldronState, Portion } from '../../src/sim/types'
import { gustAt } from '../../src/sim/weather'

export interface Skill {
  name: string
  /** Seconds between one look at the thermometer and the next. */
  looks: number
  /** How many degrees before the right heat he begins to take wood away. */
  foresees: number
  /** How far off his idea is of how much wood holds the heat, in logs, and of the flame, in steps. */
  misjudges: number
  /** Seconds that he lets pass after it is ready, on purpose or not, and how much that varies. The best moment is about two seconds later. */
  dawdles: number
  wavers: number
  /** Seconds until he does something about it when the game warns him that it spoils. */
  startles: number
  /** How often he thinks of the cold water for the still: when it has worn off to this. */
  cools: number
  /** How often in ten seconds his eyes are somewhere else, for five of them. */
  drifts: number
  /** How far off the grain is, and how often he counts wrong. */
  grain: number
  miscounts: number
  /** He uses the bellows to get the pot hot. */
  pumps: boolean
  /** How often he makes several bottles in one batch, and the hour after which he starts nothing more. */
  dares: number
  stays: number
  /** Whatever is not brewing takes him this much longer than somebody who knows the way. */
  strolls: number
}

export const SKILLS = {
  weak: { name: 'weak', looks: 2.4, foresees: -3, misjudges: 1.3, dawdles: 7, wavers: 4, startles: 2.4, cools: 0.1, drifts: 0.3, grain: 0.18, miscounts: 0.2, pumps: false, dares: 0.5, stays: 21, strolls: 1.8 },
  average: { name: 'average', looks: 1.9, foresees: -1, misjudges: 1.05, dawdles: 5, wavers: 3, startles: 1.7, cools: 0.25, drifts: 0.22, grain: 0.14, miscounts: 0.08, pumps: false, dares: 0.9, stays: 22, strolls: 1.4 },
  good: { name: 'very good', looks: 0.7, foresees: 9, misjudges: 0.3, dawdles: 1.9, wavers: 1.2, startles: 0.6, cools: 0.4, drifts: 0.02, grain: 0.04, miscounts: 0, pumps: true, dares: 1, stays: 23.5, strolls: 1 },
} as const satisfies Record<string, Skill>

/** Random numbers that are the same every time. */
export function dice(seed: number) {
  let a = seed >>> 0
  const roll = (): number => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** Around 0, mostly within 1. */
  const about = (): number => (roll() + roll() + roll() + roll() - 2) * 1.2
  return { roll, about }
}
export type Dice = ReturnType<typeof dice>

export interface Weather {
  damp: number
  wind: number
}
export const FAIR: Weather = { damp: 0, wind: 0 }

const DT = 1 / 15
/** How long until he looks again. */
const nextLook = ({ looks, drifts }: Skill, d: Dice): number => looks * (0.7 + d.roll() * 0.6) + (d.roll() < (drifts * looks) / 10 ? 5 : 0)

function ground(potion: PotionId, skill: Skill, gear: Gear, d: Dice, bottles: number): { portion: Portion; seconds: number } {
  const { ingredient, measures } = BALANCE.potions[potion]
  const { idealGrind, liquid } = BALANCE.ingredients[ingredient]
  const wrong = d.roll() < skill.miscounts ? (d.roll() < 0.5 ? -1 : 1) : 0
  let portion: Portion = { ingredient, measures: (measures + wrong) * bottles, fineness: 0 }
  if (liquid) return { portion, seconds: 0 }
  // What he aims at, and the moment his finger needs to leave the key. Through the lens he sees where he is, and not only guesses.
  const aim = clamp((idealGrind[0] + idealGrind[1]) / 2 + d.about() * skill.grain * (gear.lens ? 0.4 : 1), 0.05, 0.99)
  let seconds = 0
  for (; portion.fineness < aim && seconds < 60; seconds += DT) portion = grind(portion, 1, DT, gear)
  for (let t = 0; t < 0.12 + skill.looks * 0.12; t += DT) portion = grind(portion, 1, DT, gear)
  return { portion, seconds: seconds + 4 }
}

function boiled(potion: PotionId, portion: Portion, skill: Skill, gear: Gear, weather: Weather, d: Dice, bottles: number) {
  const { idealTemp: [low, high], water } = BALANCE.potions[potion]
  const { ambient, boilFrom, boilLoss, boilPower, heatPower, firePerLog, maxLogs } = BALANCE.cauldron
  // Whoever knows the recipe simmers in the lower half of the mark, and boils in the upper.
  const middle = (low + high) / 2 + (high > 95 ? 1.9 : -1.5) * (skill.foresees > 5 ? 1 : 0)
  const ladles = water * bottles
  const larger = 1 + BALANCE.batch.loss * (bottles - 1)
  const loss = (middle - ambient) * larger + (middle > boilFrom ? boilLoss * (middle - boilFrom) ** boilPower : 0)
  const holding = clamp(loss / heatPower / firePerLog + d.about() * skill.misjudges, 0.6, maxLogs)
  const damp = gear.rack ? 0 : weather.damp
  let s = cauldron.addCharge(cauldron.emptyCauldron(), portion)
  for (let i = 0; i < ladles; i++) s = cauldron.addWater(s)
  if (weather.wind > BALANCE.weather.windy && skill.name !== 'weak') s = cauldron.turnDamper(s)
  const waits = Math.max(0.3, skill.dawdles + d.about() * skill.wavers)
  let [seconds, look, warm, ready, warned] = [0, 0, false, -1, 0]
  const { spoilAbove } = BALANCE.ingredients[portion.ingredient].cauldron
  for (; seconds < 300; seconds += DT) {
    if (ready < 0 && s.extracted >= BALANCE.scoring.potReady) ready = seconds
    if (ready >= 0 && seconds >= ready + waits) break
    // The warning is red. Nobody overlooks it for long.
    warned = s.temp > spoilAbove ? warned + DT : 0
    if (warned > skill.startles) look = 0
    if ((look -= DT) <= 0) {
      look = nextLook(skill, d)
      warned = 0
      // With the second hand he sees where it is going. Without it he guesses, or does not.
      const at = gear.marks ? headedPot(s, gear) : s.temp + (s.ironTemp - s.temp) * (skill.foresees > 5 ? 0.2 : 0)
      const margin = gear.marks ? 0 : Math.max(0, skill.foresees)
      if (at > low - margin + Math.max(0, -skill.foresees)) warm = true
      const wanted = !warm ? maxLogs : at > high ? holding - 1 : at < low ? holding + 1.2 : holding
      if (s.fuel < wanted - 0.6) s = cauldron.addLog(s, damp)
      else if (s.fuel > wanted + 0.6) s = cauldron.removeLog(s)
      // Hands are quick when the thing to do is clear: to build the fire, or to take it apart.
      if (Math.abs(s.fuel - wanted) > 0.6) look = Math.min(look, 0.35)
      if (!warm && at < (skill.pumps ? low - 18 : 30) && s.air < 0.35 && (skill.pumps || gear.bellows)) s = cauldron.pumpBellows(s, gear)
    }
    s = cauldron.stepCauldron(s, DT, gustAt(seconds, weather.wind), gear)
  }
  return { brew: cauldron.takeBrew(s).brew!, seconds: seconds + 6 }
}

function distilled(portion: Portion, skill: Skill, gear: Gear, d: Dice, bottles: number) {
  let s = alembic.addCharge(alembic.emptyAlembic(), portion)
  for (let i = 0; i < bottles; i++) s = alembic.addWater(s)
  s = alembic.setFlame(s, 1)
  const clean = alembic.cleanRate(gear, alembic.contents(s))
  // Drop by drop, or what he takes for it.
  const fastest = clean * 0.95 + Math.max(0, d.about() * skill.misjudges * 0.4 + skill.misjudges * 0.2)
  const waits = Math.max(0.3, skill.dawdles + d.about() * skill.wavers)
  let [seconds, look, ready, warned] = [0, 0, -1, 0]
  for (; seconds < 400; seconds += DT) {
    if (ready < 0 && s.collected >= BALANCE.scoring.stillReady) ready = seconds
    if (ready >= 0 && seconds >= ready + waits) break
    warned = s.vapour > alembic.RUSHED * clean ? warned + DT : 0
    if (warned > skill.startles) look = 0
    if ((look -= DT) <= 0) {
      look = nextLook(skill, d)
      warned = 0
      const early = gear.marks ? 8 : Math.max(0, skill.foresees)
      const top = BALANCE.alembic.cleanTemp + BALANCE.alembic.vapourScale * Math.log(fastest)
      const flame = s.temp < top - 4 - early ? 1 : s.vapour > fastest ? 0.3 : s.vapour > fastest * 0.75 ? 0.5 + (clean - 1) * 0.1 : 0.6 + (clean - 1) * 0.15
      s = alembic.setFlame(s, flame)
      // Cold water while it drips, but not any more when it is nearly done.
      if (s.vapour > 0.3 && s.collected < 0.68 && (s.cold ?? 0) < skill.cools) s = alembic.pourCold(s)
    }
    s = alembic.stepAlembic(s, DT, gear)
  }
  return { brew: alembic.takeBrew(s).brew!, seconds: seconds + 6 }
}

/** What makes the recipes of Elsa hard for whom: how soon he stirs, how long he waits, how gently he pours, and how well he sees black. */
const TOUCH: Record<Skill['name'], { stirs: number; late: number; settles: number; pours: number; between: number; sees: number; forgets: number }> = {
  weak: { stirs: 0.72, late: 3.5, settles: 11, pours: 1.22, between: 2.6, sees: 0.12, forgets: 0.12 },
  average: { stirs: 0.86, late: 1.6, settles: 17, pours: 1.06, between: 4, sees: 0.07, forgets: 0.04 },
  'very good': { stirs: 0.97, late: 0.4, settles: 25, pours: 0.92, between: 6, sees: 0.02, forgets: 0 },
}

/** The recipes of Elsa: the same fire, and after it something that only this one asks for. */
function crafted(potion: TaughtId, portion: Portion, skill: Skill, gear: Gear, weather: Weather, d: Dice, bottles: number) {
  const { idealTemp: [low, high], water } = BALANCE.potions[potion]
  const { ambient, heatPower, firePerLog, maxLogs } = BALANCE.cauldron
  const touch = TOUCH[skill.name]!
  const middle = (low + high) / 2
  const damp = gear.rack ? 0 : weather.damp
  const count = (id: ExtraId) => Math.max(1, BALANCE.potions[potion].extras![id]! + (d.roll() < skill.miscounts ? (d.roll() < 0.5 ? -1 : 1) : 0)) * bottles
  let s: CauldronState = cauldron.addCharge(cauldron.emptyCauldron(), potion === 'ironGallInk' ? { ...portion, rich: 1 + BALANCE.ink.strongest * (2 * d.roll() - 1) } : portion)
  for (let i = 0; i < water * bottles; i++) s = cauldron.addWater(s)
  if (weather.wind > BALANCE.weather.windy && skill.name !== 'weak') s = cauldron.turnDamper(s)
  if (potion === 'sleepCordial') {
    s = cauldron.addExtra(cauldron.addExtra(s, 'valerian', count('valerian')), 'honey', count('honey'))
    if (d.roll() >= touch.forgets) s = turnLid(s)
  }
  const holding = clamp(((middle - ambient) * (1 + BALANCE.batch.loss * (bottles - 1)) * (s.lid ? BALANCE.cordial.lidKeeps : 1)) / heatPower / firePerLog + d.about() * skill.misjudges * 0.7, 0.4, maxLogs)
  const waits = Math.max(0.3, skill.dawdles + d.about() * skill.wavers)
  let [seconds, look, warm, ready] = [0, 0, false, -1]
  const step = (stir = 0) => {
    s = cauldron.stepCauldron(s, DT, gustAt(seconds, weather.wind), gear, stir)
    seconds += DT
  }
  while (seconds < 300) {
    if (ready < 0 && s.extracted >= BALANCE.scoring.potReady && (potion !== 'comfreyBalm' || (s.craft?.melted ?? 0) > 0.97)) ready = seconds
    if (ready >= 0 && seconds >= ready + waits) break
    if ((look -= DT) <= 0) {
      look = nextLook(skill, d)
      if (potion === 'comfreyBalm' && s.temp > 58 && !s.craft?.added.beeswax) s = cauldron.addExtra(s, 'beeswax', count('beeswax'))
      const at = gear.marks ? headedPot(s, gear) : s.temp + (s.ironTemp - s.temp) * (skill.foresees > 5 ? 0.2 : 0)
      if (at > low - (gear.marks ? 0 : Math.max(0, skill.foresees)) + Math.max(0, -skill.foresees)) warm = true
      // The recipe asks for a small fire, and the smaller the pot, the smaller.
      const wanted = !warm ? Math.min(maxLogs, potion === 'ironGallInk' ? 5 : holding + 0.6 + 0.6 * bottles) : at > high ? holding - 1.4 : at < low ? holding + 1 : holding
      if (s.fuel < wanted - 0.6) s = cauldron.addLog(s, damp)
      else if (s.fuel > wanted + 0.6) s = cauldron.removeLog(s)
      if (Math.abs(s.fuel - wanted) > 0.6) look = Math.min(look, 0.35)
    }
    step()
  }
  const burnDown = (logs: number) => {
    while (s.fuel > logs + 0.5) s = cauldron.removeLog(s)
  }
  if (potion === 'comfreyBalm') {
    // All the wood out, and a last small log under it when it is about to set. Whoever is less sure leaves one in from the beginning.
    burnDown(d.roll() < skill.misjudges * 0.6 ? 1 : 0)
    let [before, looked] = [s.temp, 0]
    const from = BALANCE.balm.sets[0] + 1
    let [late, off] = [Math.max(0, touch.late + d.about() * touch.late * 0.7), 0]
    for (let k = 0; k < 160 / DT && (s.craft?.set ?? 0) < 0.985; k++) {
      if (s.temp < from) late -= DT
      // His arm gets tired, or the cat wants something.
      if (off <= 0 && d.roll() < (skill.drifts * DT) / 4) off = 2
      off -= DT
      if ((looked -= DT) <= 0) {
        looked = nextLook(skill, d)
        const falls = (before - s.temp) / looked
        if (s.temp < from + 4 && k > 0) {
          if (falls > BALANCE.balm.gently * (1 + d.about() * skill.misjudges * 0.3) && s.fuel < 0.5) s = cauldron.addLog(s, damp)
          // It hardly cools at all: too much wood.
          else if (falls < 0.22 && s.fuel > 0.05) s = cauldron.removeLog(s)
        }
        before = s.temp
      }
      step(late <= 0 && off <= 0 ? clamp(touch.stirs + d.about() * (1 - touch.stirs)) : 0)
    }
  }
  if (potion === 'ironGallInk') {
    s = cauldron.addExtra(s, 'gum', count('gum'))
    burnDown(0)
    const stopsAt = 0.95 + d.about() * touch.sees
    let last = -99
    const from = seconds
    while (seconds < from + 120) {
      const share = ironShare(s)
      if (share >= stopsAt && ironLoose(s.craft) < 0.15 * bottles) break
      if (share < stopsAt && seconds - last > touch.between * (0.8 + d.roll() * 0.4)) {
        s = cauldron.addExtra(s, 'ironVitriol', bottles)
        last = seconds
      }
      step()
    }
  }
  const brew = cauldron.takeBrew(s).brew!
  if (potion !== 'sleepCordial') return { brew, seconds: seconds + 8 }
  let j = fillJar(brew)
  const settles = Math.max(3, touch.settles + d.about() * touch.settles * 0.25)
  for (let k = 0; k < settles / DT; k++, seconds += DT) j = stepJar(j, false, DT, bottles)
  const { clear, nearly, runs } = BALANCE.jar
  const [steady, until] = [touch.pours + d.about() * (touch.pours > 1 ? 0.1 : 0.03), 0.87 + d.about() * (skill.misjudges * 0.035)]
  for (let k = 0; k < 90 / DT && j.poured < Math.min(0.97, until); k++, seconds += DT) {
    const near = clamp((j.poured - nearly[0]) / (nearly[1] - nearly[0]))
    j = stepJar(j, runs * j.tilt ** 1.6 < (clear[0] + (clear[1] - clear[0]) * near) * steady, DT, bottles)
  }
  return { brew: takePoured(j) ?? brew, seconds: seconds + 14 }
}

/** One brew from the shelf to the cork, for one bottle or for several: how good it is, and how many seconds he stood at mortar and fire. */
export function brewOne(potion: PotionId, skill: Skill, d: Dice, gear: Gear = BARE, weather: Weather = FAIR, bottles = 1): { quality: number; seconds: number; brew: Brew } {
  const { portion, seconds } = ground(potion, skill, gear, d, bottles)
  const { brew, seconds: more } = isTaught(potion) ? crafted(potion, portion, skill, gear, weather, d, bottles) : BALANCE.potions[potion].vessel === 'cauldron' ? boiled(potion, portion, skill, gear, weather, d, bottles) : distilled(portion, skill, gear, d, bottles)
  return { quality: scoreBrew(brew).quality, seconds: seconds + more, brew }
}
