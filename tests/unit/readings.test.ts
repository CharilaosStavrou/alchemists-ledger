import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { brewRgb } from '../../src/data/look'
import { bubbling, heatZone, potLook, steaming } from '../../src/sim/readings'
import { portion, potWith, runPot, tendPot } from './helpers'

describe('what the player can read', () => {
  it('names the heat, and "boil" starts where bark begins to spoil', () => {
    const { zones } = BALANCE.cauldron
    expect([20, 60, 82, 98, 106].map((t) => heatZone(t, zones))).toEqual(['cold', 'warm', 'simmer', 'boil', 'fierce'])
    expect(zones[2]).toBe(BALANCE.ingredients.willowBark.cauldron.spoilAbove)
    expect(zones[3]).toBe(BALANCE.ingredients.woodAsh.cauldron.spoilAbove)
  })

  it('shows more bubbles and steam as it heats', () => {
    expect(bubbling(30)).toBe(0)
    expect(bubbling(80)).toBeLessThan(bubbling(95))
    expect(steaming(90)).toBeGreaterThan(steaming(60))
  })

  it('reaches the full recipe colour exactly when it is strong enough', () => {
    const early = potLook(runPot(potWith(portion('willowBark', 3, 0.8), 4), 25, tendPot(78, 86)))
    const ready = potLook(runPot(potWith(portion('willowBark', 3, 0.8), 4), 60, tendPot(78, 86)))
    expect(early.tint).toBeLessThan(0.7)
    expect(ready.tint).toBe(1)
  })

  it('turns dark when spoiled, so the mistake can be seen', () => {
    const boiled = potLook(runPot(potWith(portion('willowBark', 3, 0.8), 4, 5), 80))
    const brightness = (c: readonly number[]) => c.reduce((a, b) => a + b, 0)
    expect(boiled.murk).toBeGreaterThan(0.6)
    expect(brightness(brewRgb('willowBark', boiled))).toBeLessThan(brightness(brewRgb('willowBark', { tint: 1, murk: 0, cloud: 0 })) * 0.7)
  })
})
