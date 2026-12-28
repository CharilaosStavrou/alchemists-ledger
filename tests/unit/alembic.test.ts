import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { addCharge, pourCold, setFlame, stepAlembic, takeBrew } from '../../src/sim/alembic'
import { portion, runStill, STEP, stillWith, tendStill } from './helpers'

const vinegar = portion('vinegar', 4)

describe('alembic', () => {
  it('collects nothing while cold', () => {
    expect(runStill(stillWith(vinegar, 1), 60).collected).toBe(0)
  })

  it('warms with a delay', () => {
    const s = stillWith(vinegar, 1, 1)
    expect(runStill(s, 1.5).temp).toBeLessThan(BALANCE.alembic.ambient + 5)
    expect(runStill(s, 40).temp).toBeGreaterThan(95)
  })

  it('gives a clean product when the heat is slow and steady', () => {
    const s = runStill(stillWith(vinegar, 1), 55, tendStill)
    expect(s.collected).toBeGreaterThan(0.5)
    expect(s.impurity / s.collected).toBeLessThan(0.05)
  })

  it('carries impurities over when rushed', () => {
    let s = stillWith(vinegar, 1, 1)
    while (s.collected < 0.65) s = stepAlembic(s, STEP)
    expect(s.impurity / s.collected).toBeGreaterThan(0.4)
  })

  it('is faster when rushed, so patience has a price', () => {
    const time = (each: (s: ReturnType<typeof stillWith>, t: number) => ReturnType<typeof stillWith>) => {
      let s = stillWith(vinegar, 1, 1)
      let t = 0
      while (s.collected < 0.65 && t < 300) {
        s = stepAlembic(each(s, t), STEP)
        t += STEP
      }
      return t
    }
    expect(time(tendStill)).toBeGreaterThan(time((s) => s) * 1.5)
  })

  it('brings over the dregs when run to the end', () => {
    const until = (share: number) => {
      let s = stillWith(vinegar, 1)
      for (let t = 0; t < 400 && s.collected < share; t += STEP) s = stepAlembic(tendStill(s, t), STEP)
      return s.impurity / s.collected
    }
    expect(until(0.97)).toBeGreaterThan(until(0.7) + 0.05)
  })

  it('never collects more than was put in', () => {
    const s = runStill(stillWith(vinegar, 1, 1), 300)
    expect(s.collected).toBeLessThanOrEqual(1)
    expect(s.impurity).toBeLessThanOrEqual(s.collected)
  })

  it('drifts hotter at a fixed flame as it empties', () => {
    let s = runStill(stillWith(vinegar, 1, 1), 18)
    s = runStill(setFlame(s, 0.5), 12)
    const early = s.vapour
    expect(runStill(s, 14).vapour).toBeGreaterThan(early)
  })

  it('keeps the flame between off and full', () => {
    expect(setFlame(stillWith(vinegar, 1), 7).flame).toBe(1)
    expect(setFlame(stillWith(vinegar, 1), -2).flame).toBe(0)
  })

  it('holds one charge and hands over the result', () => {
    const s = runStill(stillWith(vinegar, 1), 80, tendStill)
    expect(addCharge(s, vinegar)).toBe(s)
    const { brew, state } = takeBrew(s)
    expect(brew).toMatchObject({ vessel: 'alembic', ingredient: 'vinegar', measures: 4, water: 1 })
    expect(state.charge).toBeNull()
    expect(state.flame).toBe(0)
  })

  it('has nothing to hand over before the first drops', () => {
    expect(takeBrew(stillWith(vinegar, 1)).brew).toBeNull()
  })

  it('is deterministic', () => {
    const run = () => runStill(stillWith(vinegar, 1), 50, tendStill)
    expect(run()).toEqual(run())
  })

  describe('cold water over the copper head', () => {
    const slow = (pours: boolean) => {
      let s = stillWith(vinegar, 1)
      let t = 0
      for (; t < 300 && s.collected < 0.7; t += STEP) {
        if (pours && s.vapour > 0.3 && (s.cold ?? 0) < 0.3) s = pourCold(s)
        s = stepAlembic(tendStill(s, t), STEP)
      }
      return { seconds: t, dirt: s.impurity / s.collected }
    }
    it('brings the drops much sooner, and just as clean', () => {
      const [without, with_] = [slow(false), slow(true)]
      expect(with_.seconds).toBeLessThan(without.seconds - 7)
      expect(with_.dirt).toBeLessThan(without.dirt + 0.004)
    })
    it('wears off, and leaves nothing behind', () => {
      let s = pourCold({ ...stillWith(vinegar, 1, 0.5), temp: 96 })
      expect(s.cold).toBe(1)
      s = runStill(s, 40)
      expect(s).not.toHaveProperty('cold')
    })
    it('does no good when it is poured again and again', () => {
      const once = pourCold({ ...stillWith(vinegar, 1, 0.5), temp: 96 })
      let often = once
      for (let i = 0; i < 5; i++) often = pourCold(often)
      expect(often.cold).toBe(1)
      expect(often.temp).toBeLessThan(once.temp - 10)
    })
  })
})
