import { describe, expect, it } from 'vitest'
import { grind, grindWord } from '../../src/sim/mortar'
import { portion, STEP } from './helpers'

const work = (seconds: number, amount = 1, start = portion('willowBark', 3)) => {
  let p = start
  for (let i = 0; i < Math.round(seconds / STEP); i++) p = grind(p, amount, STEP)
  return p
}

describe('mortar', () => {
  it('makes the bark finer the longer you work', () => {
    const a = work(2).fineness
    const b = work(4).fineness
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
  })

  it('does nothing while the pestle rests', () => {
    expect(work(5, 0).fineness).toBe(0)
  })

  it('stops at dust and never goes past it', () => {
    expect(work(120).fineness).toBe(1)
  })

  it('reaches a fine bark powder in six to twelve seconds of steady work', () => {
    let p = portion('willowBark', 3)
    let t = 0
    while (p.fineness < 0.75) {
      p = grind(p, 1, STEP)
      t += STEP
    }
    expect(t).toBeGreaterThan(6)
    expect(t).toBeLessThan(12)
  })

  it('cannot grind a liquid', () => {
    expect(work(10, 1, portion('vinegar', 4)).fineness).toBe(0)
  })

  it('names the grind in words, from whole pieces to dust', () => {
    expect([0, 0.3, 0.55, 0.8, 0.97].map(grindWord)).toEqual(['whole', 'coarse', 'medium', 'fine', 'dust'])
  })
})
