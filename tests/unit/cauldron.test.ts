import { describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { addCharge, addLog, addWater, emptyPot, pumpBellows, removeLog, takeBrew } from '../../src/sim/cauldron'
import { portion, potWith, runPot, tendPot } from './helpers'

const bark = (f = 0.8) => portion('willowBark', 3, f)

describe('cauldron heat', () => {
  it('stays at room temperature without a fire', () => {
    expect(runPot(potWith(null, 4), 60).temp).toBeCloseTo(BALANCE.cauldron.ambient, 1)
  })

  it('heats with a delay: almost nothing after 2 s, hot after 60 s', () => {
    const cold = potWith(null, 4, 3)
    expect(runPot(cold, 2).temp).toBeLessThan(BALANCE.cauldron.ambient + 3)
    expect(runPot(cold, 60).temp).toBeGreaterThan(80)
  })

  it('keeps climbing for a moment after the wood is taken out, then cools', () => {
    let hot = runPot(potWith(null, 4, 4), 15)
    while (hot.fuel > 0) hot = removeLog(hot)
    expect(runPot(hot, 2).temp).toBeGreaterThan(hot.temp)
    expect(runPot(hot, 60).temp).toBeLessThan(hot.temp)
  })

  it('gets hotter when the bellows are pumped, and the effect fades', () => {
    const base = runPot(potWith(null, 4, 2), 10)
    const pumped = runPot(pumpBellows(pumpBellows(base)), 4)
    const plain = runPot(base, 4)
    expect(pumped.fire).toBeGreaterThan(plain.fire * 1.2)
    expect(runPot(pumped, 40).air).toBeLessThan(0.02)
  })

  it('bellows do nothing useful on a dead hearth', () => {
    expect(runPot(pumpBellows(potWith(null, 4)), 10).temp).toBeCloseTo(BALANCE.cauldron.ambient, 1)
  })

  it('cools when cold water is added', () => {
    const hot = runPot(potWith(null, 3, 3), 60)
    expect(addWater(hot).temp).toBeLessThan(hot.temp - 5)
  })

  it('levels off near boiling even with a full fire', () => {
    const s = runPot(potWith(null, 4, 5), 90)
    expect(s.temp).toBeGreaterThan(97)
    expect(s.temp).toBeLessThan(110)
  })

  it('burns the wood down over time', () => {
    const s = potWith(null, 4, 3)
    expect(runPot(s, 60).fuel).toBeLessThan(2.6)
  })
})

describe('cauldron brew', () => {
  it('extracts nothing without water or without an ingredient', () => {
    expect(runPot(potWith(bark(), 0, 3), 40).extracted).toBe(0)
    expect(runPot(potWith(null, 4, 3), 40).extracted).toBe(0)
  })

  it('extracts faster when finer', () => {
    const run = (f: number) => runPot(potWith(bark(f), 4, 3), 30).extracted
    expect(run(0.8)).toBeGreaterThan(run(0.3) * 1.5)
  })

  it('extracts faster when hotter', () => {
    const hold = (low: number, high: number) => runPot(potWith(bark(), 4), 60, tendPot(low, high)).extracted
    expect(hold(78, 86)).toBeGreaterThan(hold(45, 52) * 1.5)
  })

  it('spoils above the limit and not below it', () => {
    const gentle = runPot(potWith(bark(), 4), 60, tendPot(78, 86))
    expect(gentle.scorched).toBe(0)
    const boiled = runPot(potWith(bark(), 4, 5), 60)
    expect(boiled.scorched).toBeGreaterThan(0.2)
    expect(boiled.record.hotSeconds).toBeGreaterThan(5)
  })

  it('turns cloudy when the grind is dust', () => {
    const run = (f: number) => runPot(potWith(bark(f), 4), 50, tendPot(78, 86)).cloud
    expect(run(0.8)).toBe(0)
    expect(run(1)).toBeGreaterThan(0.25)
  })

  it('grows bitter when left far too long', () => {
    const at = (t: number) => runPot(potWith(bark(), 4), t, tendPot(78, 86)).bitter
    expect(at(55)).toBeLessThan(0.08)
    expect(at(200)).toBeGreaterThan(0.25)
  })

  it('gives the same result for the same actions, every time', () => {
    const run = () => runPot(potWith(bark(), 4), 45, tendPot(78, 86))
    expect(run()).toEqual(run())
  })

  it('holds one charge at a time', () => {
    const s = potWith(bark(), 4)
    expect(addCharge(s, portion('woodAsh', 2))).toBe(s)
  })

  it('does not overflow or take more wood than fits', () => {
    let s = potWith(null, 0)
    for (let i = 0; i < 20; i++) s = addLog(addWater(s))
    expect(s.water).toBe(BALANCE.limits.water)
    expect(s.fuel).toBeLessThanOrEqual(BALANCE.cauldron.maxLogs)
  })

  it('hands over the brew and keeps the fire', () => {
    const s = runPot(potWith(bark(), 4, 3), 30)
    const { brew, state } = takeBrew(s)
    expect(brew).toMatchObject({ vessel: 'cauldron', ingredient: 'willowBark', measures: 3, water: 4, fineness: 0.8 })
    expect(brew!.extracted).toBe(s.extracted)
    expect(state.water).toBe(0)
    expect(state.charge).toBeNull()
    expect(state.extracted).toBe(0)
    expect(state.fuel).toBe(s.fuel)
  })

  it('has nothing to hand over when there is only water', () => {
    expect(takeBrew(potWith(null, 3)).brew).toBeNull()
  })

  it('can be emptied out', () => {
    const s = emptyPot(runPot(potWith(bark(), 4, 3), 20))
    expect(s.water).toBe(0)
    expect(s.charge).toBeNull()
  })
})
