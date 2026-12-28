import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { CALM, feedFire, newBrewery, setToDry, stepBrewery, type Brewery } from '../../src/sim/brewery'
import * as cauldron from '../../src/sim/cauldron'
import { hourOf, partOf } from '../../src/sim/day'
import { scoreBrew } from '../../src/sim/scoring'
import type { Outside } from '../../src/sim/types'
import { airOf, gustAt, letWeatherIn, newWorld, passTime, WEATHERS, type Weather, type World } from '../../src/sim/weather'
import { portion, potWith, runPot, STEP, tendPot } from './helpers'
import { playToday } from './today'
import today from './today.json'

describe('still, dry air', () => {
  it('gives exactly the results from before there was weather', () => {
    expect(JSON.parse(JSON.stringify(playToday()))).toEqual(today)
  })
})

/** Every spell of many days, for one seed. */
function spells(seed: number, days: number): World[] {
  let w = letWeatherIn(newWorld(8, seed))
  const seen = [w]
  while (w.time < days * 24) {
    w = passTime(w, 0.1)
    if (w.spell !== seen[seen.length - 1]!.spell) seen.push(w)
  }
  return seen
}

describe('the weather', () => {
  it('stays clear until the first potion is on its way, however long that takes', () => {
    const w = passTime(newWorld(8, 5), 24 * 9)
    expect(w.weather).toBe('clear')
    expect(w.damp).toBe(0)
    expect(airOf(w)).toEqual(BALANCE.weather.air.clear)
  })

  it('does not turn at once when the potion goes out', () => {
    const w = letWeatherIn(passTime(newWorld(8, 5), 3))
    expect(passTime(w, BALANCE.weather.firstChange - 0.1).weather).toBe('clear')
    expect(passTime(w, BALANCE.weather.firstChange + 0.1).spell).toBe(1)
  })

  it('is the same again for the same seed, and different for another', () => {
    const line = (seed: number) => spells(seed, 12).map((w) => `${w.weather} ${w.since.toFixed(3)}`)
    expect(line(3)).toEqual(line(3))
    expect(line(3)).not.toEqual(line(4))
  })

  it('goes the same way in small steps and in one leap', () => {
    const start = letWeatherIn(newWorld(8, 11))
    let small = start
    for (let i = 0; i < 4000; i++) small = passTime(small, 0.012)
    const leap = passTime(start, 48)
    expect(small.time).toBeCloseTo(leap.time, 6)
    expect({ ...small, time: 0, damp: 0 }).toEqual({ ...leap, time: 0, damp: 0 })
    expect(small.damp).toBeCloseTo(leap.damp, 1)
  })

  it('brings every kind, and storms rarely, but not never', () => {
    const hours = Object.fromEntries(WEATHERS.map((k) => [k, 0])) as Record<Weather, number>
    let storms = 0
    const [seeds, days] = [30, 40]
    for (let seed = 1; seed <= seeds; seed++) for (const w of spells(seed, days)) {
      hours[w.weather] += w.until - w.since
      if (w.weather === 'storm') storms++
    }
    const all = Object.values(hours).reduce((a, b) => a + b, 0)
    for (const k of WEATHERS) expect(hours[k], k).toBeGreaterThan(0)
    expect(hours.storm / all).toBeLessThan(0.05)
    // One in every two to five days: about an hour of play.
    expect((seeds * days) / storms).toBeGreaterThan(2)
    expect((seeds * days) / storms).toBeLessThan(5)
    expect(hours.clear / all).toBeGreaterThan(0.3)
    expect((hours.rain + hours.storm) / all).toBeLessThan(0.3)
  })

  it('has mist only in the morning, and storms only after wind or rain', () => {
    for (let seed = 1; seed <= 20; seed++) for (const w of spells(seed, 30)) {
      if (w.weather === 'mist') expect(partOf(w.since + 1.2)).toBe('dawn')
      if (w.weather === 'storm') expect(['wind', 'rain']).toContain(w.before)
    }
  })

  it('never jumps', () => {
    let w = letWeatherIn(newWorld(8, 9))
    let air = airOf(w)
    for (let i = 0; i < 24 * 20 * 40; i++) {
      w = passTime(w, 1 / 40)
      const now = airOf(w)
      for (const k of ['cloud', 'rain', 'wind', 'mist', 'thunder'] as const) expect(Math.abs(now[k] - air[k])).toBeLessThan(0.05)
      air = now
    }
  })

  it('soaks the wood in rain and lets it dry afterwards', () => {
    const rain: World = { ...newWorld(10), begun: true, weather: 'rain', since: 5, until: 1e6 }
    const wet = passTime(rain, 3)
    expect(wet.damp).toBeGreaterThan(0.9)
    expect(passTime({ ...wet, weather: 'clear', before: 'rain', since: wet.time }, 14).damp).toBe(0)
    expect(hourOf(wet.time)).toBeCloseTo(13)
  })
})

const RAIN: Outside = { damp: 1, gust: 0 }

/** Plays a brew the careful way, in any weather. */
function brewIn(kind: 'fever' | 'tonic', outside: (t: number) => Outside, more: { dried?: boolean; damper?: boolean; hold?: readonly [number, number]; grain?: number } = {}) {
  const fever = kind === 'fever'
  let b: Brewery = { ...newBrewery(), cauldron: fever ? potWith(portion('willowBark', 3, more.grain ?? 0.82), 4) : potWith(portion('woodAsh', 4, more.grain ?? 0.45), 3) }
  if (more.damper) b = { ...b, cauldron: cauldron.turnDamper(b.cauldron) }
  if (more.dried) b = { ...b, drying: { logs: 3, damp: 0 } }
  const tend = tendPot(...(more.hold ?? (fever ? [78, 86] : [100, 102])))
  let seconds = 0
  /** The best that anybody could have had by taking it off at the right moment. */
  let finest = 0
  for (; seconds < 400 && b.cauldron.extracted < 0.87; seconds += STEP) {
    const now = outside(seconds)
    // The bellows until it is hot, because in lukewarm water it only gets bitter.
    if (more.grain && b.cauldron.temp < more.hold![0] - 18 && b.cauldron.air < 0.35) b = { ...b, cauldron: cauldron.pumpBellows(b.cauldron) }
    const wanted = tend(b.cauldron)
    if (wanted.fuel > b.cauldron.fuel) b = feedFire(b, now)
    else b = { ...b, cauldron: wanted }
    b = stepBrewery(b, 0, STEP, now)
    if (b.cauldron.extracted > 0.8) finest = Math.max(finest, scoreBrew(cauldron.takeBrew(b.cauldron).brew!).quality)
  }
  return { seconds, finest, report: scoreBrew(cauldron.takeBrew(b.cauldron).brew!), brewery: b }
}

const inWind = (strength: number, damp = 0) => (t: number): Outside => ({ damp, gust: gustAt(t + 3, strength) })

describe('brewing in the rain', () => {
  it('warms up slower, and gives less heat at first', () => {
    const damp = cauldron.addLog(cauldron.addLog(potWith(null, 4), 1), 1)
    const dry = potWith(null, 4, 2)
    expect(runPot(damp, 10).fire).toBeLessThan(runPot(dry, 10).fire * 0.6)
    expect(runPot(damp, 30).temp).toBeLessThan(runPot(dry, 30).temp - 5)
    expect(cauldron.dampShare(damp)).toBe(1)
  })

  it('dries on the fire, and then burns like any other wood', () => {
    const later = runPot(cauldron.addLog(cauldron.addLog(potWith(null, 4), 1), 1), 150)
    const dry = runPot(potWith(null, 4, 2), 150)
    expect(later.damp).toBeUndefined()
    expect(later.fire).toBeCloseTo(dry.fire, 2)
  })

  it('takes the water out with the log', () => {
    const s = cauldron.addLog(cauldron.addLog(potWith(null, 4), 1), 1)
    expect(cauldron.removeLog(s).damp).toBeCloseTo(1)
    expect(cauldron.removeLog(cauldron.removeLog(s)).damp).toBeUndefined()
  })

  it('lets logs dry beside the hearth, quicker next to a strong fire', () => {
    const after = (logs: number, seconds: number) => {
      let b = setToDry({ ...newBrewery(), cauldron: potWith(null, 4, logs) }, RAIN)
      expect(b.drying).toEqual({ logs: 3, damp: 1 })
      for (let t = 0; t < seconds; t += STEP) b = stepBrewery(b, 0, STEP, RAIN)
      return b.drying!.damp
    }
    expect(after(4, 75)).toBe(0)
    expect(after(4, 30)).toBeLessThan(after(0, 30))
    expect(after(0, 260)).toBe(0)
  })

  it('burns the dried logs first, exactly like dry ones', () => {
    let b: Brewery = { ...newBrewery(), drying: { logs: 1, damp: 0 } }
    b = feedFire(b, RAIN)
    expect(b.drying).toBeUndefined()
    expect(b.cauldron).toEqual(cauldron.addLog(cauldron.emptyCauldron()))
    expect(feedFire(b, RAIN).cauldron.damp).toBe(1)
  })

  it('keeps a log when the fire is full', () => {
    const b: Brewery = { ...newBrewery(), cauldron: potWith(null, 4, 5), drying: { logs: 2, damp: 0 } }
    expect(feedFire(b, RAIN).drying).toEqual({ logs: 2, damp: 0 })
  })
})

describe('brewing in the wind', () => {
  it('has no gusts in a light breeze, and never more than full ones', () => {
    for (let t = 0; t < 600; t += 0.5) {
      expect(gustAt(t, BALANCE.weather.gustFrom)).toBe(0)
      expect(Math.abs(gustAt(t, 1))).toBeLessThanOrEqual(1)
    }
  })

  it('makes the heat go up and down, and a half-closed damper steadies it', () => {
    const swing = (damper: boolean) => {
      let s = runPot(potWith(null, 4, 3), 90)
      if (damper) s = cauldron.turnDamper(s)
      let [low, high] = [200, 0]
      // With the wood kept as it is, only the wind is left to move the heat.
      for (let t = 0; t < 260; t += STEP) {
        s = { ...cauldron.stepCauldron(s, STEP, gustAt(t, 1)), fuel: 2.4 }
        if (t < 140) continue
        low = Math.min(low, s.temp)
        high = Math.max(high, s.temp)
      }
      return high - low
    }
    expect(swing(false)).toBeGreaterThan(5)
    expect(swing(true)).toBeLessThan(swing(false) * 0.35)
  })

  it('does nothing through the damper when the air is still', () => {
    const open = potWith(portion('woodAsh', 4, 0.3), 3, 4)
    const { damper, ...rest } = runPot(cauldron.turnDamper(open), 40)
    expect(damper).toBe(true)
    expect(rest).toEqual(runPot(open, 40))
  })
})

/** The best of a few ways to grind and to keep the heat, taken off at the best moment. A hundred is rare. */
function best(kind: 'fever' | 'tonic', outside: (t: number) => Outside, more: { dried?: boolean; damper?: boolean } = {}): number {
  const holds = kind === 'fever' ? ([[70, 76], [74, 80]] as const) : ([[99.5, 101.5], [100, 102], [101, 102.4], [101.6, 102.6]] as const)
  const grains = kind === 'fever' ? [0.88, 0.9] : [0.45, 0.49]
  return Math.max(...holds.flatMap((hold) => grains.map((grain) => brewIn(kind, outside, { ...more, hold, grain }).finest)))
}

describe('a careful alchemist', () => {
  it.each(['fever', 'tonic'] as const)('can be perfect under a clear sky, masterful in rain or wind, and still good in a storm: %s', (kind) => {
    const { masterful } = BALANCE.grades
    expect(best(kind, () => CALM), 'clear').toBe(100)
    expect(best(kind, () => RAIN), 'rain').toBeGreaterThanOrEqual(masterful)
    expect(best(kind, inWind(0.85)), 'wind').toBeGreaterThanOrEqual(masterful)
    expect(best(kind, inWind(0.85), { damper: true }), 'wind, damper').toBeGreaterThanOrEqual(masterful)
    expect(best(kind, inWind(1, 1)), 'storm').toBeGreaterThanOrEqual(BALANCE.grades.fine)
    expect(best(kind, inWind(1, 1), { damper: true, dried: true }), 'storm, damper, dry logs').toBeGreaterThanOrEqual(90)
  })

  it('is rewarded for dry logs with time', () => {
    const slow = brewIn('fever', () => RAIN).seconds
    const quick = brewIn('fever', () => RAIN, { dried: true }).seconds
    expect(slow).toBeGreaterThan(brewIn('fever', () => CALM).seconds + 8)
    expect(quick).toBeLessThan(slow - 5)
  })
})
