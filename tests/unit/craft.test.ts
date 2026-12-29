/** The three recipes of Elsa: each has a trick of its own, and nobody gets through two of them without thinking. */
import { describe, expect, it } from 'vitest'
import { BALANCE, EXTRA_IDS, type IngredientId, isTaught, TAUGHT, type TaughtId } from '../../src/data/balance'
import * as cauldron from '../../src/sim/cauldron'
import { addExtra, fillJar, inkOf, ironLoose, ironShare, lumpsOf, mustSettle, newCraft, stepJar, takePoured, takes, turnLid } from '../../src/sim/craft'
import { potLook } from '../../src/sim/readings'
import { scoreBrew } from '../../src/sim/scoring'
import type { Brew, CauldronState } from '../../src/sim/types'
import { gustAt } from '../../src/sim/weather'
import { CARE, makeBalm, makeCordial, makeInk, makeWith, type Way } from '../play/elsas'
import { portion, potWith, STEP } from './helpers'

const quality = (id: TaughtId, change: Partial<Way> = {}): number => scoreBrew(makeWith(id, change).brew).quality
/** The best way that a search has found for each: a low fire, no hurry, and stopping in time. */
const PERFECT: Readonly<Record<TaughtId, Partial<Way>>> = {
  comfreyBalm: { low: 66, high: 70, stirFrom: 62, embers: 0.6, fineness: 0.5 },
  sleepCordial: { low: 58, high: 61, settles: 40, poursTo: 0.86, steady: 0.8 },
  ironGallInk: { low: 84, high: 88, fineness: 0.66, stopsAt: 0.91, between: 6 },
}
const why = (brew: Brew, about: 'strength' | 'purity' | 'proportions') => scoreBrew(brew).notes.find((n) => n.about === about)!
const full = (s: CauldronState): CauldronState => {
  const { ingredient, measures } = s.charge!
  const { extras, measures: one } = BALANCE.potions[BALANCE.ingredients[ingredient].potion]
  return EXTRA_IDS.reduce((pot, id) => (extras?.[id] ? cauldron.addExtra(pot, id, (extras[id] * measures) / one) : pot), s)
}
const on = (s: CauldronState, seconds: number, stir = 0): CauldronState => {
  for (let t = 0; t < seconds; t += STEP) s = cauldron.stepCauldron(s, STEP, 0, {}, stir)
  return s
}

describe('all three', () => {
  it.each(TAUGHT)('%s can be perfect, or nearly, with care and bare hands', (id) => {
    expect(quality(id)).toBeGreaterThanOrEqual(95)
  })
  it('give a hundred to somebody, without anything from Bram', () => {
    for (const id of TAUGHT) expect(quality(id, PERFECT[id]), id).toBe(100)
  })
  it.each([['strong wind', 0.85], ['a storm', 1]] as const)('give a hundred in %s as well, with the damper half closed and dry logs', (_, wind) => {
    for (const id of TAUGHT) expect(Math.max(...[0, 2, 4].map((from) => quality(id, { ...PERFECT[id], damper: true, gust: (t) => gustAt(t + from, wind) }))), id).toBe(100)
  })
  it('are a little harder in a larger batch, and only a little', () => {
    for (const id of TAUGHT) {
      const [one, two, three] = [1, 2, 3].map((bottles) => quality(id, { bottles }))
      expect(two!, id).toBeLessThanOrEqual(one!)
      expect(three!, id).toBeLessThan(one!)
      expect(three!, id).toBeGreaterThan(one! - 16)
    }
  })
  it('take only what belongs in them', () => {
    const s = potWith(portion('comfreyRoot', 3), 4)
    expect(EXTRA_IDS.filter((id) => takes(s, id))).toEqual(['beeswax'])
    expect(addExtra(s, 'gum', 1, () => 1)).toBe(s)
    expect(EXTRA_IDS.filter((id) => takes(potWith(portion('oakGalls', 3), 3), id))).toEqual(['ironVitriol', 'gum'])
    expect(EXTRA_IDS.filter((id) => takes(potWith(portion('willowBark', 3), 4), id))).toEqual([])
  })
  it('notice when something was forgotten, and say what', () => {
    for (const id of ['comfreyBalm', 'sleepCordial'] as const) {
      const { ingredient, measures, water, extras } = BALANCE.potions[id]
      const brew: Brew = { vessel: 'cauldron', ingredient, measures, water, fineness: 0.4, extracted: 0.93, bitter: 0, scorched: 0, cloud: 0, carried: 0, collected: 1, record: { seconds: 60, hotSeconds: 0, peak: 70, heatSum: 4000 }, craft: { ...newCraft(), melted: 1, set: 1 }, poured: 0.87 }
      const { quality: q } = scoreBrew(brew)
      expect(q, id).toBeLessThan(70)
      expect(why(brew, 'proportions'), id).toMatchObject({ good: false, reason: 'little', of: Object.keys(extras!)[0] })
    }
  })
  it('change nothing for the three old ones', () => {
    for (const ingredient of ['willowBark', 'woodAsh'] as IngredientId[]) {
      const s = potWith(portion(ingredient, 3, 0.5), 4, 3)
      expect(on(s, 20, 1).extracted).toBe(on(s, 20).extracted)
      expect(on(s, 20).craft).toBeUndefined()
    }
  })
})

describe('Comfrey Balm', () => {
  it('turns grainy when it is left alone', () => {
    const { brew } = makeBalm({ ...CARE.comfreyBalm, stirs: 0 })
    expect(scoreBrew(brew).quality).toBeLessThan(60)
    expect(why(brew, 'purity')).toMatchObject({ good: false, reason: 'lumpy' })
  })
  it('turns grainy when it cools too fast, even if one stirs', () => {
    const cold = (embers: number) => {
      let s = { ...full(potWith(portion('comfreyRoot', 3, 0.35), 4)), temp: 64, ironTemp: 64 }
      s = { ...s, craft: { ...s.craft!, melted: 1 }, fuel: embers }
      while (s.temp > 52 && s.craft!.set < 0.99) s = cauldron.stepCauldron(s, STEP, 0, {}, 1)
      return lumpsOf(s.craft!)
    }
    expect(cold(0)).toBeGreaterThan(cold(1) + 0.05)
  })
  it('froths when one stirs it hot', () => {
    expect(quality('comfreyBalm', { stirFrom: 99 })).toBeLessThan(quality('comfreyBalm') - 15)
    const hot = on({ ...full(potWith(portion('comfreyRoot', 3, 0.35), 4, 3)), temp: 74, ironTemp: 90 }, 15, 1)
    expect(hot.craft!.froth).toBeGreaterThan(0.1)
  })
  it('can be saved: warmed up again, the lumps melt', () => {
    const lumpy = { ...full(potWith(portion('comfreyRoot', 3, 0.35), 4)), temp: 55, ironTemp: 55 }
    const s: CauldronState = { ...lumpy, craft: { ...lumpy.craft!, melted: 1, set: 0.8, lumps: 0.5 } }
    expect(on(s, 1).craft!.lumps).toBeGreaterThan(0.45)
    expect(on({ ...s, fuel: 4, fire: 0.8 }, 30).craft!.lumps).toBeLessThan(0.1)
  })
  it('is set by the time it is cool, not sooner', () => {
    const s = full(potWith(portion('comfreyRoot', 3, 0.35), 4))
    const at = (temp: number) => on({ ...s, temp, ironTemp: temp, craft: { ...s.craft!, melted: 1 } }, 0.2).craft!.set
    expect(at(66)).toBe(0)
    expect(at(57)).toBeGreaterThan(0.2)
    expect(at(52)).toBeGreaterThan(0.95)
  })
})

describe('Sleep Cordial', () => {
  it('loses its scent without a lid', () => {
    const { brew } = makeCordial({ ...CARE.sleepCordial, lid: false })
    expect(scoreBrew(brew).quality).toBeLessThan(60)
    expect(why(brew, 'strength')).toMatchObject({ good: false, reason: 'scent' })
  })
  it('is ruined by boiling', () => {
    const { brew } = makeCordial({ ...CARE.sleepCordial, low: 97, high: 101 })
    expect(scoreBrew(brew).quality).toBeLessThan(BALANCE.acceptFrom)
    expect(why(brew, 'purity')).toMatchObject({ good: false, reason: 'hot' })
  })
  it('stays warm under its lid with less wood', () => {
    const s = potWith(portion('chamomile', 3), 4, 1.5)
    expect(on(turnLid({ ...s, fire: 0.4, temp: 60, ironTemp: 70 }), 20).temp).toBeGreaterThan(on({ ...s, fire: 0.4, temp: 60, ironTemp: 70 }, 20).temp + 4)
    expect(turnLid(turnLid(s))).toEqual(s)
  })
  it('has to settle, and says so on the label when it did not', () => {
    const { cloudy } = makeCordial(CARE.sleepCordial)
    expect(mustSettle(cloudy)).toBe(true)
    expect(scoreBrew(cloudy).quality).toBeLessThan(70)
    expect(why(cloudy, 'purity')).toMatchObject({ good: false, reason: 'unsettled' })
    expect(quality('sleepCordial', { settles: 3 })).toBeLessThan(70)
  })
  it('is stirred up by whoever pours too fast', () => {
    const { brew } = makeCordial({ ...CARE.sleepCordial, steady: 2.6 })
    expect(scoreBrew(brew).quality).toBeLessThan(65)
    expect(why(brew, 'purity')).toMatchObject({ good: false, reason: 'stirredUp' })
  })
})

describe('the settling jar', () => {
  const { cloudy } = makeCordial(CARE.sleepCordial)
  it('clears by itself, and more slowly the fuller it is', () => {
    let [one, three] = [fillJar(cloudy), fillJar(cloudy)]
    for (let t = 0; t < 10; t += STEP) [one, three] = [stepJar(one, false, STEP), stepJar(three, false, STEP, 3)]
    expect(one.settled).toBeGreaterThan(0.7)
    expect(three.settled).toBeLessThan(one.settled)
    expect(one.poured).toBe(0)
  })
  it('gives nothing before anything has run out, and a whole bottle before the sediment comes', () => {
    let j = { ...fillJar(cloudy), settled: 1 }
    expect(takePoured(j)).toBeNull()
    while (j.poured < 0.6) j = stepJar(j, j.tilt < 0.55, STEP)
    expect(j.drawn).toBeLessThan(0.02)
    while (j.poured < 0.99) j = stepJar(j, true, STEP)
    expect(j.drawn).toBeGreaterThan(0.1)
    expect(takePoured(j)!.cloud).toBeGreaterThan(cloudy.cloud * 0.3)
  })
  it('comes upright again when he lets go', () => {
    let j = { ...fillJar(cloudy), settled: 1, tilt: 0.6 }
    for (let t = 0; t < 1; t += STEP) j = stepJar(j, false, STEP)
    expect(j.tilt).toBe(0)
  })
})

describe('Iron Gall Ink', () => {
  const galls = (rich = 1): CauldronState => ({ ...potWith({ ...portion('oakGalls', 3, 0.66), rich }, 3), temp: 88, ironTemp: 88, extracted: 0.95 })
  it('gets blacker with every pinch, and brown and harsh with too much', () => {
    const with_ = (pinches: number) => {
      let s = galls()
      for (let i = 0; i < pinches; i++) s = on(cauldron.addExtra(s, 'ironVitriol', 1), 6)
      return { ...inkOf(cauldron.takeBrew(s).brew!), look: potLook(s) }
    }
    const [none, few, right, much] = [0, 3, 6, 10].map(with_)
    expect(none!.black).toBe(0)
    expect(few!.black).toBeGreaterThan(0.3)
    expect(right!.black).toBeGreaterThan(0.95)
    expect(right!.harsh).toBe(0)
    expect(much!.harsh).toBeGreaterThan(0.3)
    expect(few!.look.black!).toBeLessThan(right!.look.black!)
  })
  it('needs another number of pinches for every basket of galls, and only the eye can tell', () => {
    const pinches = [0.84, 1, 1.16].map((rich) => makeInk({ ...CARE.ironGallInk, rich }))
    expect(new Set(pinches.map((p) => p.pinches)).size).toBeGreaterThan(1)
    for (const { brew } of pinches) expect(scoreBrew(brew).quality).toBeGreaterThanOrEqual(95)
  })
  it('clots when all the iron goes in at once', () => {
    // The right amount, but without waiting for any of it.
    const brew = cauldron.takeBrew(on(cauldron.addExtra(full(galls()), 'ironVitriol', 6), 25)).brew!
    expect(why(brew, 'purity')).toMatchObject({ good: false, reason: 'clots' })
    expect(scoreBrew(brew).quality).toBeLessThan(65)
  })
  it('is pale with too little and harsh with too much, and the label says which', () => {
    expect(why(makeInk({ ...CARE.ironGallInk, stopsAt: 0.5 }).brew, 'strength')).toMatchObject({ good: false, reason: 'pale' })
    expect(why(makeInk({ ...CARE.ironGallInk, stopsAt: 1.6 }).brew, 'purity')).toMatchObject({ good: false, reason: 'harsh' })
  })
  it('lets iron bite in its own time', () => {
    const s = cauldron.addExtra(galls(), 'ironVitriol', 2)
    expect(ironLoose(s.craft)).toBe(2)
    expect(ironShare(s)).toBe(0)
    const later = on(s, 8)
    expect(ironLoose(later.craft)).toBeLessThan(0.3)
    expect(ironShare(later)).toBeGreaterThan(0.25)
  })
})

/**
 * Somebody who has one habit for everything: puts all of it in at once, lights the same fire, stirs or does not, leaves the lid on
 * or off, and takes it off after the same time. He may even let it settle. What he never does is look.
 */
interface Habit {
  logs: number
  feeds: boolean
  lid: boolean
  stirs: boolean
  grind: number
  iron: number
  settles: number
}
function* habits(): Generator<Habit> {
  for (const logs of [1, 2, 3, 4]) for (const feeds of [false, true]) for (const lid of [false, true]) for (const stirs of [false, true]) for (const grind of [0, 0.35, 0.66]) for (const iron of [4, 6, 8]) for (const settles of [0, 20]) yield { logs, feeds, lid, stirs, grind, iron, settles }
}
const CHECK = 12
function results(id: TaughtId, h: Habit): number[] {
  const { ingredient, measures, water } = BALANCE.potions[id]
  let s = full(potWith(portion(ingredient, measures, h.grind), water, h.logs))
  if (id === 'ironGallInk') s = cauldron.addExtra(s, 'ironVitriol', h.iron)
  if (h.lid) s = turnLid(s)
  const out: number[] = []
  let next = CHECK
  for (let t = 0; t < 180; t += STEP * 2) {
    if (h.feeds && s.fuel < h.logs - 0.5) s = cauldron.addLog(s)
    s = cauldron.stepCauldron(s, STEP * 2, 0, {}, h.stirs ? 1 : 0)
    if (t < next) continue
    next += CHECK
    let brew = cauldron.takeBrew(s).brew!
    if (h.settles && mustSettle(brew)) {
      let j = fillJar(brew)
      for (let k = 0; k < h.settles; k += STEP * 4) j = stepJar(j, false, STEP * 4)
      // He holds it tilted until the bottle is full.
      for (let k = 0; k < 40 && j.poured < 0.95; k += STEP * 2) j = stepJar(j, true, STEP * 2)
      brew = takePoured(j) ?? brew
    }
    out.push(scoreBrew(brew).quality)
  }
  return out
}

describe('no lazy routine', () => {
  it('scores above 70 on two of the three', () => {
    let best = { score: 0, what: '' }
    for (const h of habits()) {
      if (h.iron !== 6 && h.settles) continue
      const runs = TAUGHT.map((id) => results(id, h))
      for (let i = 0; i < runs[0]!.length; i++) {
        const second = runs.map((r) => r[i]!).sort((a, b) => b - a)[1]!
        if (second > best.score) best = { score: second, what: `${JSON.stringify(h)} for ${(i + 1) * CHECK} s: ${runs.map((r) => r[i]).join(' / ')}` }
      }
    }
    console.info(`best habit on two of the new ones: ${best.score}\n  ${best.what}`)
    expect(best.score, best.what).toBeLessThanOrEqual(70)
  }, 60_000)
  it('is a matter of the new potions only', () => {
    expect(TAUGHT.every(isTaught)).toBe(true)
  })
})
