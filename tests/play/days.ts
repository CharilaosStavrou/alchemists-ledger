/**
 * Thirty days in the life of a player, with the real rules and the real brewing. Only his hands and his feet are made up.
 * Nothing here is part of the game: it tells whether the numbers in src/data/trade.ts are fair.
 */
import { BALANCE, POTION_IDS, type PotionId } from '../../src/data/balance'
import { THINGS, TRADE, type PersonId, type ThingId } from '../../src/data/trade'
import { hourOf, hoursIn, nextTime, partOf } from '../../src/sim/day'
import { gearOf } from '../../src/sim/gear'
import { airOf, letWeatherIn, newWorld, passTime, type World } from '../../src/sim/weather'
import { newMorning } from '../../src/trade/mornings'
import { mailDay } from '../../src/trade/today'
import { buy, chapelTakes, firstDelivery, giveAway, levelNow, mayBuy, newTrade, ordersFor, sendTo, sendWork, wishOf, workNeeds, workNow, type Now, type Order, type Trade } from '../../src/trade/trade'
import { brewOne, dice, type Skill } from './hands'

export interface Day {
  day: number
  /** Minutes at the screen so far. */
  minutes: number
  level: number
  points: number
  coins: number
  bought: ThingId[]
  bottles: number
  best: number
  worst: number
  orders: number
  late: number
  chapel: number
  open: number
  tries: number
  from: PersonId[]
}
export interface Life {
  days: Day[]
  /** Minutes at the screen when he reached each level. */
  reached: Record<number, number>
  /** Everything that was asked, for whoever wants to know if it repeats itself. */
  letters: string[]
}

/** Real seconds that things take which are not brewing. These are estimates: how long one reads a letter, crosses the room, or watches the cat. */
const TAKES = { walk: 26, shelf: 8, bottle: 9, label: 8, box: 7, reply: 11, letter: 15, choose: 8, bram: 95, rest: 13, intro: 70, explores: 180, looks: 40 } as const
/** Of these he walks about, and only then the clock runs. */
const WALKS = 26

export function live(skill: Skill, seed: number, days = 30): Life {
  const d = dice(seed)
  let world: World = newWorld(BALANCE.day.start, seed)
  let t: Trade = newTrade(seed)
  let [seconds, brewed] = [0, 0]
  const reached: Record<number, number> = { 1: 0 }
  const letters: string[] = []
  const out: Day[] = []
  let today: Day

  const spend = (s: number, walking = 0) => {
    seconds += s * skill.strolls
    // Whoever strolls does it with the clock running.
    world = passTime(world, hoursIn(walking * skill.strolls))
  }
  const now = (): Now => ({ part: partOf(world.time), storm: airOf(world).thunder > 0.4 })
  const note = (next: Trade) => {
    t = next
    for (let l = 1; l <= levelNow(t); l++) reached[l] ??= seconds / 60
  }
  const make = (potion: PotionId): number => {
    const air = airOf(world)
    // In the beginning nobody knows how long the heat takes to arrive.
    const fresh = 1 + 0.6 * Math.exp(-brewed / 5)
    const learner: Skill = { ...skill, misjudges: skill.misjudges * fresh, grain: skill.grain * fresh, looks: skill.looks * (0.6 + 0.4 * fresh), dawdles: skill.dawdles * fresh }
    const { quality, seconds: s } = brewOne(potion, learner, d, gearOf(t.owned), { damp: world.damp, wind: air.wind })
    brewed++
    seconds += s
    spend(TAKES.shelf + TAKES.bottle + TAKES.label + TAKES.box + TAKES.walk, WALKS)
    today.bottles++
    today.best = Math.max(today.best, quality)
    today.worst = Math.min(today.worst, quality)
    return quality
  }

  for (let n = 0; n < days; n++) {
    today = { day: n + 1, minutes: 0, level: 0, points: 0, coins: 0, bought: [], bottles: 0, best: 0, worst: 100, orders: 0, late: 0, chapel: 0, open: 0, tries: 0, from: [] }
    if (n === 0) {
      // The first three letters, which are the same for everybody.
      seconds += TAKES.intro + 3 * TAKES.letter * skill.strolls
      for (const potion of POTION_IDS)
        for (let good = false; !good; ) {
          const quality = make(potion)
          good = quality >= BALANCE.acceptFrom
          // The first time he reads the recipe, and looks for everything.
          seconds += 55 * skill.strolls
          note(firstDelivery(t, { potion, quality }, now(), good).trade)
          world = letWeatherIn(world)
          spend(TAKES.reply)
        }
    } else {
      const before = t.open.length
      t = newMorning(t, mailDay(world.time))
      const fresh = t.open.filter((o) => o.day === t.day)
      if (t.open.length === 0 && before === 0) throw new Error(`no letter on day ${n + 1}`)
      letters.push(...fresh.map((o) => o.id))
      today.from = fresh.map((o) => TRADE.letters[o.id].who)
      spend(fresh.length * TAKES.letter + TAKES.choose, 6)

      const serve = (): boolean => {
        const potions = (o: Order) => TRADE.letters[o.id].potion
        // What is due first comes first. Whoever is less sure of himself begins with what asks for less.
        const list = [...t.open].sort((a, b) => a.day + TRADE.letters[a.id].days - b.day - TRADE.letters[b.id].days || TRADE.letters[a.id].least - TRADE.letters[b.id].least)
        // He knows what he can do, and leaves alone what is far beyond it, as long as there is anything else.
        const hope = skill.name === 'weak' ? 72 : skill.name === 'average' ? 88 : 100
        const order = list.find((o) => TRADE.letters[o.id].least <= hope + t.owned.length * 2) ?? list[0]
        const due = workNow(t)
        const work = due ? POTION_IDS.find((p) => workNeeds(t, p)) : undefined
        const potion = work ?? (order && potions(order))
        if (!potion) return false
        const quality = make(potion)
        const bottle = { potion, quality }
        const fit = ordersFor(t, bottle)[0]
        const sent = work && quality >= (due!.least) ? sendWork(t, bottle, now()) : fit ? sendTo(t, fit.id, bottle, now()) : chapelTakes(t, bottle, BALANCE.acceptFrom) ? giveAway(t, bottle, now()) : null
        if (!sent) return true
        note(sent.trade)
        if (sent.answer.kind === 'done') {
          today.orders++
          if (sent.answer.lateDays > 0) today.late++
          spend(TAKES.reply)
        } else if (sent.answer.kind === 'chapel') today.chapel++
        else if (sent.answer.kind === 'judged') {
          today.tries++
          spend(TAKES.reply * 2)
        }
        return true
      }
      const most = skill.name === 'weak' ? 4 : skill.name === 'average' ? 5 : 9
      while (today.bottles < most && hourOf(world.time) < 20 && hourOf(world.time) >= 6 && serve()) {
        // Something that is wished for in the evening waits until the evening, for whoever cares about a penny.
        const waits = t.open.length === 1 && wishOf(t.open[0]!) === 'evening' && t.open[0]!.sent.length + 1 === t.open[0]!.wants
        if (waits && skill.name === 'very good' && hourOf(world.time) < 18) world = passTime(world, 18 - hourOf(world.time))
      }
      // Across the square, when there is silver enough for something.
      const next = THINGS.find((id) => mayBuy(t, id))
      if (next && hourOf(world.time) < 18) {
        spend(TAKES.bram, 45)
        for (let id = THINGS.find((i) => mayBuy(t, i)); id; id = THINGS.find((i) => mayBuy(t, i))) {
          t = buy(t, id)
          today.bought.push(id)
        }
      }
    }
    // Nobody only works. In the first days there is a square to discover, and later still a cat, a window and a valley.
    const idle = n < 3 ? TAKES.explores : TAKES.looks
    spend(TAKES.rest + idle, idle)
    world = passTime(world, nextTime(world.time, BALANCE.day.morning) - world.time)
    out.push({ ...today, minutes: seconds / 60, level: levelNow(t), points: t.points, coins: t.coins, open: t.open.length })
  }
  return { days: out, reached, letters }
}
