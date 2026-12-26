import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { createClock } from '../../src/sim/clock'

const { step } = BALANCE.clock

describe('fixed clock', () => {
  it('runs the same number of steps however the frames are cut', () => {
    const count = (frame: number, total: number) => {
      const clock = createClock()
      let n = 0
      for (let i = 0; i < Math.round(total / frame); i++) n += clock.steps(frame)
      return n
    }
    const at60 = count(1 / 60, 10)
    expect(at60).toBe(300)
    expect(Math.abs(count(1 / 144, 10) - at60)).toBeLessThanOrEqual(1)
    expect(Math.abs(count(1 / 12, 10) - at60)).toBeLessThanOrEqual(1)
  })

  it('does not try to catch up a long pause', () => {
    expect(createClock().steps(3600)).toBeLessThanOrEqual(Math.ceil(BALANCE.clock.maxCatchUp / step))
  })

  it('ignores a clock that runs backwards', () => {
    expect(createClock().steps(-5)).toBe(0)
  })
})
