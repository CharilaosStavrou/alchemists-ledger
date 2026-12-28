/**
 * Somebody who plays: he looks at the thermometer now and then, reacts a little late, and is not always right.
 * He uses the real brewing simulation, step by step, so whatever helps him would help a person as well.
 */
import { BALANCE, type PotionId } from '../../src/data/balance'
import { TRADE } from '../../src/data/trade'
import * as alembic from '../../src/sim/alembic'
import * as cauldron from '../../src/sim/cauldron'
import { BARE, type Gear } from '../../src/sim/gear'
import { clamp } from '../../src/sim/maths'
import { grind } from '../../src/sim/mortar'
import { scoreBrew } from '../../src/sim/scoring'
import type { CauldronState, Portion } from '../../src/sim/types'
import { gustAt } from '../../src/sim/weather'

export interface Skill {
  name: string
  /** Seconds between one look at the thermometer and the next. */
  looks: number
  /** How many degrees before the right heat he begins to take wood away. */
  foresees: number
  /** How far off his idea is of how much wood holds the heat, in logs, and of the flame, in steps. */
  misjudges: number
  /** Seconds until he notices that it is ready. */
  dawdles: number
  /** How often in ten seconds his eyes are somewhere else, for five of them. */
  drifts: number
  /** How far off the grain is, and how often he counts wrong. */
  grain: number
  miscounts: number
  /** He uses the bellows to get the pot hot. */
  pumps: boolean
  /** Whatever is not brewing takes him this much longer than somebody who knows the way. */
  strolls: number
}

export const SKILLS = {
  weak: { name: 'weak', looks: 2.6, foresees: -4, misjudges: 1.5, dawdles: 9, drifts: 0.35, grain: 0.22, miscounts: 0.2, pumps: false, strolls: 1.8 },
  average: { name: 'average', looks: 1.9, foresees: -1, misjudges: 1.05, dawdles: 6, drifts: 0.22, grain: 0.14, miscounts: 0.08, pumps: false, strolls: 1.4 },
  good: { name: 'very good', looks: 0.7, foresees: 9, misjudges: 0.3, dawdles: 1.2, drifts: 0.02, grain: 0.04, miscounts: 0, pumps: true, strolls: 1 },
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

function ground(potion: PotionId, skill: Skill, gear: Gear, d: Dice): { portion: Portion; seconds: number } {
  const { ingredient, measures } = BALANCE.potions[potion]
  const { idealGrind, liquid } = BALANCE.ingredients[ingredient]
  const wrong = d.roll() < skill.miscounts ? (d.roll() < 0.5 ? -1 : 1) : 0
  let portion: Portion = { ingredient, measures: measures + wrong, fineness: 0 }
  if (liquid) return { portion, seconds: 0 }
  // What he aims at, and the moment his finger needs to leave the key.
  const aim = clamp((idealGrind[0] + idealGrind[1]) / 2 + d.about() * skill.grain, 0.05, 0.99)
  let seconds = 0
  for (; portion.fineness < aim && seconds < 40; seconds += DT) portion = grind(portion, 1, DT, gear)
  for (let t = 0; t < 0.12 + skill.looks * 0.12; t += DT) portion = grind(portion, 1, DT, gear)
  return { portion, seconds: seconds + 4 }
}

/** Where the heat will be if nothing is touched: that is what the second hand on the thermometer shows. */
export function headed(s: CauldronState, gear: Gear, seconds: number = TRADE.things.marks.ahead): number {
  let next = s
  for (let t = 0; t < seconds; t += 0.1) next = cauldron.stepCauldron(next, 0.1, 0, gear)
  return next.temp
}

function boiled(potion: PotionId, portion: Portion, skill: Skill, gear: Gear, weather: Weather, d: Dice) {
  const { idealTemp: [low, high], water } = BALANCE.potions[potion]
  const { ambient, boilFrom, boilLoss, boilPower, heatPower, firePerLog, maxLogs } = BALANCE.cauldron
  const middle = (low + high) / 2
  const loss = middle - ambient + (middle > boilFrom ? boilLoss * (middle - boilFrom) ** boilPower : 0)
  const holding = clamp(loss / heatPower / firePerLog + d.about() * skill.misjudges, 0.6, maxLogs)
  const damp = gear.rack ? 0 : weather.damp
  let s = cauldron.addCharge(cauldron.emptyCauldron(), portion)
  for (let i = 0; i < water; i++) s = cauldron.addWater(s)
  if (weather.wind > BALANCE.weather.windy && skill.name !== 'weak') s = cauldron.turnDamper(s)
  let [seconds, look, warm, ready] = [0, 0, false, -1]
  for (; seconds < 300; seconds += DT) {
    if (ready < 0 && s.extracted >= BALANCE.scoring.potStrength[1]) ready = seconds
    if (ready >= 0 && seconds >= ready + skill.dawdles) break
    if ((look -= DT) <= 0) {
      look = nextLook(skill, d)
      // With the second hand he sees where it is going. Without it he guesses, or does not.
      const at = gear.marks ? headed(s, gear) : s.temp + (s.ironTemp - s.temp) * (skill.foresees > 5 ? 0.2 : 0)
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

function distilled(portion: Portion, skill: Skill, gear: Gear, d: Dice) {
  let s = alembic.setFlame(alembic.addWater(alembic.addCharge(alembic.emptyAlembic(), portion)), 1)
  const clean = alembic.cleanRate(gear)
  // Drop by drop, or what he takes for it.
  const fastest = clean * 0.95 + Math.max(0, d.about() * skill.misjudges * 0.7 + skill.misjudges * 0.35)
  let [seconds, look, ready] = [0, 0, -1]
  for (; seconds < 400; seconds += DT) {
    if (ready < 0 && s.collected >= BALANCE.scoring.stillStrength[1]) ready = seconds
    if (ready >= 0 && seconds >= ready + skill.dawdles) break
    if ((look -= DT) <= 0) {
      look = nextLook(skill, d)
      const early = gear.marks ? 8 : Math.max(0, skill.foresees)
      const top = BALANCE.alembic.cleanTemp + BALANCE.alembic.vapourScale * Math.log(fastest)
      const flame = s.temp < top - 4 - early ? 1 : s.vapour > fastest ? 0.3 : s.vapour > fastest * 0.75 ? 0.5 + (clean - 1) * 0.1 : 0.6 + (clean - 1) * 0.15
      s = alembic.setFlame(s, flame)
    }
    s = alembic.stepAlembic(s, DT, gear)
  }
  return { brew: alembic.takeBrew(s).brew!, seconds: seconds + 6 }
}

/** One bottle from the shelf to the cork: how good it is, and how many seconds he stood at mortar and fire. */
export function brewOne(potion: PotionId, skill: Skill, d: Dice, gear: Gear = BARE, weather: Weather = FAIR): { quality: number; seconds: number } {
  const { portion, seconds } = ground(potion, skill, gear, d)
  const { brew, seconds: more } = BALANCE.potions[potion].vessel === 'cauldron' ? boiled(potion, portion, skill, gear, weather, d) : distilled(portion, skill, gear, d)
  return { quality: scoreBrew(brew).quality, seconds: seconds + more }
}
