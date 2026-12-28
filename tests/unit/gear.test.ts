import { describe, expect, it } from 'vitest'
import { BALANCE, POTION_IDS, type PotionId } from '../../src/data/balance'
import { THINGS, type ThingId } from '../../src/data/trade'
import { addLog, pumpBellows, removeLog, stepCauldron } from '../../src/sim/cauldron'
import { gearOf, type Gear } from '../../src/sim/gear'
import { grind } from '../../src/sim/mortar'
import { headedPot } from '../../src/sim/readings'
import type { CauldronState } from '../../src/sim/types'
import { brewOne, dice, SKILLS, type Weather } from '../play/hands'
import { portion, potWith, STEP } from './helpers'

const run = (s: CauldronState, seconds: number, gear: Gear, each: (s: CauldronState) => CauldronState = (x) => x) => {
  for (let t = 0; t < seconds; t += STEP) s = stepCauldron(each(s), STEP, 0, gear)
  return s
}
const own = (...ids: ThingId[]) => gearOf(ids)

/** Many brews by somebody with average hands. */
function many(potion: PotionId, gear: Gear, weather?: Weather) {
  const d = dice(4)
  const all = Array.from({ length: 240 }, () => brewOne(potion, SKILLS.average, d, gear, weather))
  const mean = (f: (b: (typeof all)[number]) => number) => all.reduce((n, b) => n + f(b), 0) / all.length
  return { quality: mean((b) => b.quality), seconds: mean((b) => b.seconds) }
}

describe('what Bram makes', () => {
  it('is not needed: a hundred is possible with bare hands, for every potion', () => {
    for (const potion of POTION_IDS) {
      const d = dice(2)
      expect(Math.max(...Array.from({ length: 60 }, () => brewOne(potion, SKILLS.good, d).quality)), potion).toBe(100)
    }
  })
  it('heavy mortar: the bark is fine in little more than half the time, and has longer until it is dust', () => {
    const until = (from: number, to: number, gear: Gear) => {
      let p = portion('willowBark', 3, from)
      let t = 0
      for (; p.fineness < to; t += STEP) p = grind(p, 1, STEP, gear)
      return t
    }
    const { idealGrind: [low], cloudAbove } = BALANCE.ingredients.willowBark
    expect(until(0, low, own('mortar')) / until(0, low, {})).toBeLessThan(0.6)
    expect(until(low, cloudAbove, own('mortar')) / until(low, cloudAbove, {})).toBeGreaterThan(1.8)
  })
  it('drying rack: the fire follows him sooner, both ways', () => {
    const [plain, dry] = [{}, own('rack')].map((gear) => run(potWith(null, 4, 4), 1.5, gear).fire)
    expect(dry! / plain!).toBeGreaterThan(1.5)
    const lit = run(potWith(null, 4, 4), 20, {})
    const out = [{}, own('rack')].map((gear) => run(removeLog(removeLog(removeLog(removeLog(lit)))), 2, gear).fire)
    expect(out[1]! / out[0]!).toBeLessThan(0.55)
  })
  it('second hand: shows where the heat will be, better than the glass does', () => {
    const now = run(potWith(portion('willowBark', 3, 0.8), 4, 5), 15, {})
    const later = run(now, 5, {}).temp
    expect(later - now.temp).toBeGreaterThan(5)
    expect(Math.abs(headedPot(now, own('marks')) - later)).toBeLessThan(1)
  })
  it('great bellows: one push does the work of three, and the pot is hot sooner', () => {
    expect(pumpBellows(potWith(null, 4), own('bellows')).air).toBe(1)
    const hot = (gear: Gear) => {
      let s = potWith(portion('willowBark', 3, 0.8), 4, 4)
      let t = 0
      for (; s.temp < 74; t += STEP) s = stepCauldron(t % 3 < STEP ? pumpBellows(s, gear) : s, STEP, 0, gear)
      return t
    }
    expect(hot(own('bellows')) / hot({})).toBeLessThan(0.82)
  })
  it('thick cauldron: good heat stays when the wood is taken away', () => {
    const at80 = { ...potWith(portion('willowBark', 3, 0.8), 4), temp: 84, ironTemp: 90 }
    const lost = [{}, own('cauldron')].map((gear) => 84 - run(at80, 10, gear).temp)
    expect(lost[1]! / lost[0]!).toBeLessThan(0.5)
  })
  it('thick cauldron: what would spoil the brew it lets go as before', () => {
    const over = { ...potWith(portion('willowBark', 3, 0.8), 4), temp: 97, ironTemp: 97 }
    const [plain, thick] = [{}, own('cauldron')].map((gear) => run(over, 1, gear).temp)
    expect(thick).toBeCloseTo(plain!, 6)
  })

  // The proof of it all: somebody with average hands does better, or is done sooner.
  const RAIN: Weather = { damp: 1, wind: 0.3 }
  for (const [id, potion, better, quicker, weather] of [
    ['mortar', 'feverDraught', 0, 0.5],
    ['rack', 'feverDraught', 2, 0],
    ['rack', 'feverDraught', 0, 12, RAIN],
    ['marks', 'feverDraught', 4, 0],
    ['marks', 'rustRemover', 4, 0],
    ['bellows', 'fieldTonic', 0, 4],
    ['coil', 'rustRemover', 4, 7],
    ['cauldron', 'feverDraught', 2, 0],
  ] as [ThingId, PotionId, number, number, Weather?][])
    it(`${id} helps average hands with ${potion}${weather ? ' in the rain' : ''}`, () => {
      const [before, after] = [many(potion, {}, weather), many(potion, own(id), weather)]
      if (better) expect(after.quality - before.quality).toBeGreaterThan(better)
      if (quicker) expect(before.seconds - after.seconds).toBeGreaterThan(quicker)
      // Whatever helps with one thing must not spoil another.
      if (!better) expect(after.quality).toBeGreaterThan(before.quality - 5)
    })
  it('all six together never make it harder', () => {
    for (const potion of POTION_IDS) expect(many(potion, own(...THINGS)).quality, potion).toBeGreaterThan(many(potion, {}).quality - 1)
  })
  it('leaves the brewing alone as long as nothing was bought', () => {
    const plain = run(addLog(potWith(portion('woodAsh', 4, 0.3), 3, 3)), 30, {})
    expect(run(addLog(potWith(portion('woodAsh', 4, 0.3), 3, 3)), 30, gearOf([]))).toEqual(plain)
  })
})
