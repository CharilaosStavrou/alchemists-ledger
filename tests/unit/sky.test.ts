import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { daylight, hoursIn, nextTime, partOf, strokes } from '../../src/sim/day'
import { newWorld, passTime, WEATHERS } from '../../src/sim/weather'
import { easeLight, emptyLight, lightAt } from '../../src/world/sky/hours'
import { glowOf, REST_SECONDS } from '../../src/world/sky/flash'
import { breath } from '../../src/world/sky/wind'

const { air } = BALANCE.weather

describe('the clock', () => {
  it('takes fifteen minutes of walking for one day', () => {
    expect(hoursIn(15 * 60)).toBeCloseTo(24)
  })

  it('goes through every part of the day, in order', () => {
    const seen: string[] = []
    for (let h = 5; h < 29; h += 0.1) if (seen[seen.length - 1] !== partOf(h)) seen.push(partOf(h))
    expect(seen).toEqual(['dawn', 'day', 'evening', 'dusk', 'night'])
    expect(partOf(BALANCE.day.start)).toBe('day')
    expect(partOf(BALANCE.day.morning)).toBe('dawn')
    expect(partOf(BALANCE.day.dayEnd)).toBe('evening')
  })

  it('finds the next morning, also when it is morning now', () => {
    expect(nextTime(24 + 22, 7)).toBe(48 + 7)
    expect(nextTime(24 + 3, 7)).toBe(24 + 7)
    expect(nextTime(24 + 7, 7)).toBe(48 + 7)
  })

  it('strikes once on the hour, and nine times at six, noon and six', () => {
    expect(strokes(9.98, 10.01)).toBe(1)
    expect(strokes(10.01, 10.04)).toBe(0)
    for (const h of [6, 12, 18]) expect(strokes(h - 0.01, h + 0.01)).toBe(9)
    // Not for every hour that is slept through.
    expect(strokes(3, 9)).toBe(0)
  })
})

describe('the light', () => {
  it('finds its way to the sun from wherever it was', () => {
    // At first the light knows no direction at all. It once stayed like that, and the sun stood still.
    for (const h of [7, 10, 12.5, 16, 19, 23, 3]) {
      const [now, goal] = [emptyLight(), emptyLight()]
      lightAt(h, air.clear, goal)
      easeLight(now, goal, 1)
      expect(now.from.angleTo(goal.from), String(h)).toBeLessThan(1e-3)
      lightAt(h + 5, air.clear, goal)
      for (let i = 0; i < 200; i++) easeLight(now, goal, 0.05)
      expect(now.from.angleTo(goal.from), `${h} + 5`).toBeLessThan(0.02)
    }
  })

  it('never jumps, at any hour, in any weather', () => {
    const [a, b] = [emptyLight(), emptyLight()]
    for (const w of WEATHERS)
      for (let h = 0; h < 48; h += 0.02) {
        lightAt(h, air[w], a)
        lightAt(h + 0.02, air[w], b)
        const [x, y] = [a.room, b.room]
        const step = Math.max(Math.abs(x.r - y.r), Math.abs(x.g - y.g), Math.abs(x.b - y.b)) / Math.max(x.r, x.g, x.b)
        if (step > 0.06) throw new Error(`${w} at ${(h % 24).toFixed(2)}: ${step.toFixed(3)}`)
        expect(Math.abs(a.numbers.eye - b.numbers.eye)).toBeLessThan(0.03)
      }
  })

  it('is always enough to see by, and always a real number', () => {
    const l = emptyLight()
    for (const w of WEATHERS)
      for (let h = 0; h < 24; h += 0.05) {
        lightAt(h, air[w], l)
        for (const c of [l.room, l.high, l.low, l.glow, l.bright, l.dull, l.haze, l.land, l.beam]) for (const v of c.toArray()) expect(v >= 0 && Number.isFinite(v)).toBe(true)
        expect(l.room.g * l.numbers.eye, `${w} at ${h}`).toBeGreaterThan(0.5)
      }
  })

  it('is the dusk it was painted for, on the title and in old saves', () => {
    const l = lightAt(BALANCE.day.title, { cloud: 0, rain: 0, wind: 0, mist: 0, thunder: 0 }, emptyLight())
    expect(l.room.toArray().map((v) => Number(v.toFixed(2)))).toEqual([1.36, 1.97, 3.4])
    expect(l.numbers.eye).toBeCloseTo(1.7)
  })

  it('shines straight in at the big window in the evening, and at no other time of the day', () => {
    const l = emptyLight()
    const west = (h: number) => (lightAt(h, air.clear, l), l.from.x < -0.5 ? l.beam.r : 0)
    expect(west(18)).toBeGreaterThan(20)
    expect(west(9)).toBe(0)
    lightAt(18, air.storm, l)
    expect(l.beam.r).toBe(0)
  })

  it('knows day from night', () => {
    expect(daylight(24)).toBe(0)
    expect(daylight(12)).toBe(1)
  })
})

describe('lightning', () => {
  it('is one soft swell of light, never a flicker', () => {
    // Safe is three flashes a second at most. This rises once and falls once, and then it rests for seconds.
    let [turns, before, slope, steepest] = [0, 0, 1, 0]
    for (let t = 0; t < REST_SECONDS; t += 1 / 60) {
      const now = glowOf(t)
      steepest = Math.max(steepest, Math.abs(now - before))
      const s = Math.sign(now - before)
      if (s !== 0 && s !== slope) {
        turns++
        slope = s
      }
      before = now
    }
    expect(turns).toBeLessThanOrEqual(3)
    expect(steepest).toBeLessThan(0.2)
    expect(glowOf(REST_SECONDS)).toBeLessThan(0.001)
    expect(REST_SECONDS).toBeGreaterThanOrEqual(5)
  })
})

describe('a candle', () => {
  const swing = (draught: number, k = 1) => {
    const all = Array.from({ length: 6000 }, (_, i) => breath(i / 60, 2, draught, k))
    const mean = all.reduce((a, b) => a + b, 0) / all.length
    return { mean, spread: Math.sqrt(all.reduce((s, v) => s + (v - mean) ** 2, 0) / all.length), low: Math.min(...all), high: Math.max(...all) }
  }
  it('flickers so that one can see it, more in a storm, and never goes out', () => {
    const [calm, storm] = [swing(0), swing(1)]
    expect(calm.spread).toBeGreaterThan(0.04)
    expect(storm.spread).toBeGreaterThan(calm.spread * 1.8)
    for (const s of [calm, storm]) {
      expect(s.mean).toBeGreaterThan(0.85)
      expect(s.mean).toBeLessThan(1.1)
      expect(s.low).toBeGreaterThan(0.2)
      expect(s.high).toBeLessThan(1.7)
    }
  })
  it('is nearly still for whoever wants less motion', () => {
    expect(swing(1, 0.12).spread).toBeLessThan(0.03)
  })
})

describe('saving the time', () => {
  it('goes on where it stopped: the same hour, the same weather to come', () => {
    const w = passTime({ ...newWorld(8, 77), begun: true }, 31.7)
    const again = JSON.parse(JSON.stringify(w)) as typeof w
    expect(passTime(again, 40)).toEqual(passTime(w, 40))
  })
})
