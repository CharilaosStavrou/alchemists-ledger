import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { t } from '../../src/i18n'
import { hoursFor } from '../../src/sim/batch'
import { hourOf } from '../../src/sim/day'
import { newWorld } from '../../src/sim/weather'
import { parseSave, SAVE_KEY, SAVE_VERSION } from '../../src/save/save'
import { advanceLapse, advanceWorld, bottlesNow, canWalk, chooseOrder, closeAnswer, closeResult, corkBottle, goalsFor, hurryLapse, isPaused, ladlesFor, mostBottles, potAddWater, roomNow, sendOff, startNewGame, takeIngredient, useGame } from '../../src/state/game'
import { newMorning } from '../../src/trade/mornings'
import { newTrade } from '../../src/trade/trade'
import { carefulFever, portion, potWith } from './helpers'

/** A browser that remembers, before the game asks for one. */
const kept = vi.hoisted(() => {
  const kept = new Map<string, string>()
  const localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
  Object.assign(globalThis, { window: { localStorage } })
  return kept
})
const saved = (): string => kept.get(SAVE_KEY)!

const { getState: get, setState: set } = useGame
const { lapseSeconds } = BALANCE.day

/** A game after the first three deliveries, at this hour, with letters on the desk. */
function begin(hour: number, first = false): void {
  startNewGame()
  const progress = structuredClone(get().progress)
  if (!first) for (const r of Object.values(progress.requests)) Object.assign(r, { read: true, fulfilled: true })
  set({ phase: 'play', progress, world: { ...newWorld(24 * 5 + hour, 7), begun: true, until: 24 * 6 + hour }, trade: first ? newTrade(1) : { ...newMorning({ ...newTrade(1), points: 300 }, 5), open: [{ id: 'marta6', day: 5, wants: 2, sent: [] }] } })
}
const fill = (bottles: number): void => {
  set({ station: 'bottling', hand: { kind: 'brew', brew: carefulFever(0.86, bottles) } })
  corkBottle()
}
const wait = (seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.05) advanceLapse(0.05)
}

describe('the hours that a brew takes', () => {
  beforeEach(() => begin(9))

  it('go by when the bottle is filled, and not before', () => {
    const { time } = get().world
    fill(1)
    expect(get().world.time).toBe(time)
    closeResult(true)
    expect(isPaused(get())).toBe(true)
    wait(lapseSeconds + 0.1)
    expect(get().lapse).toBeNull()
    expect(get().world.time).toBeCloseTo(time + 2, 6)
    expect(canWalk(get())).toBe(true)
    expect(get().hand?.kind).toBe('bottle')
  })
  it('are told in plain words, and never half an hour wrong', () => {
    // As it happened in play: half past seven and a bit, and two hours later.
    const from = 31.533333333333342
    expect(from + 2 - from).not.toBe(2)
    expect(t.time.gone(from + 2 - from)).toBe('Two hours have gone by.')
    expect([1.5, 2.5, 3, 5].map((n) => t.time.takes(n))).toEqual(['Takes about an hour and a half.', 'Takes about two and a half hours.', 'Takes about three hours.', 'Takes about five hours.'])
    expect([0.1, 6.74, 9.5, 12.2, 13, 17.6, 21.4, 23.8].map((h) => t.time.now(h))).toEqual(['midnight', 'half past six in the morning', 'half past nine in the morning', 'noon', 'one in the afternoon', 'half past five in the evening', 'half past nine at night', 'midnight'].map((w) => `It is about ${w}.`))
  })
  it('go by for a brew that is poured away as well', () => {
    fill(1)
    closeResult(false)
    wait(lapseSeconds + 0.1)
    expect(hourOf(get().world.time)).toBeCloseTo(11, 6)
    expect(get().hand).toBeNull()
  })
  it('are more for a batch, and fewer than one after the other', () => {
    fill(3)
    expect(bottlesNow(get())).toBe(3)
    closeResult(true)
    wait(lapseSeconds + 0.1)
    expect(hourOf(get().world.time)).toBeCloseTo(9 + hoursFor('feverDraught', 3), 6)
  })
  it('can be hurried along, and still all of them go by', () => {
    fill(1)
    closeResult(true)
    wait(0.5)
    hurryLapse()
    wait(0.6)
    expect(get().lapse).toBeNull()
    expect(hourOf(get().world.time)).toBeCloseTo(11, 6)
  })
  it('are gone after a reload in the middle of them, or with the label still on the table', () => {
    fill(1)
    const later = () => hourOf(parseSave(saved())!.world!.time)
    expect(later()).toBeCloseTo(11, 4)
    closeResult(true)
    expect(later()).toBeCloseTo(11, 4)
  })
  it('let another brew wait, exactly as it is', () => {
    const cauldron = { ...potWith(portion('willowBark', 3, 0.8), 4, 3), temp: 80, extracted: 0.5 }
    set({ brewery: { ...get().brewery, cauldron } })
    fill(1)
    closeResult(true)
    wait(lapseSeconds + 0.1)
    expect(get().brewery.cauldron).toEqual(cauldron)
  })
  it('let an empty hearth burn down', () => {
    set({ brewery: { ...get().brewery, cauldron: { ...potWith(null, 0, 3), fire: 0.8 } } })
    fill(1)
    closeResult(true)
    wait(lapseSeconds + 0.1)
    expect(get().brewery.cauldron.fuel).toBeGreaterThan(2)
    expect(get().brewery.cauldron.fuel).toBeLessThan(3)
  })
  it('bring the letters of the morning, when somebody has brewed through the night', () => {
    begin(29)
    const { day } = get().trade
    fill(1)
    closeResult(true)
    expect(get().lapse?.letters).toBe(true)
    wait(lapseSeconds + 0.1)
    expect(get().trade.day).toBe(day! + 1)
    expect(get().trade.unread).toBe(true)
  })
  it('stand still while he is brewing', () => {
    const { time } = get().world
    set({ station: 'cauldron' })
    advanceWorld(60)
    expect(get().world.time).toBe(time)
  })
})

describe('several bottles at once', () => {
  it('are not offered with the first three letters', () => {
    begin(9, true)
    expect([mostBottles(get()), roomNow(get())]).toEqual([1, 6])
    set({ station: 'bottling', hand: { kind: 'brew', brew: { ...carefulFever(), water: 9, measures: 9 } } })
    corkBottle()
    expect(bottlesNow(get())).toBe(1)
  })
  it('take their water by as many ladles', () => {
    begin(9)
    takeIngredient('willowBark', 9)
    expect(ladlesFor(get(), 'cauldron')).toBe(3)
    for (let i = 0; i < 4; i++) potAddWater()
    expect(get().brewery.cauldron.water).toBe(12)
    potAddWater()
    expect(get().brewery.cauldron.water).toBe(12)
  })
  it('go to whoever asked for them, and what is left stays in his hands', () => {
    begin(9)
    fill(3)
    closeResult(true)
    wait(lapseSeconds + 0.1)
    set({ station: 'delivery', trade: { ...get().trade, open: [{ id: 'marta5', day: 5, wants: 2, sent: [] }] } })
    chooseOrder('marta5')
    const { points } = get().trade
    sendOff(goalsFor(get())[0]!)
    const quality = get().hand?.kind === 'bottle' ? (get().hand as { report: { quality: number } }).report.quality : 0
    expect(get().answer?.answer).toMatchObject({ kind: 'done', sent: [quality, quality] })
    expect(get().trade.points).toBe(points + 2 * quality)
    expect(bottlesNow(get())).toBe(1)
    // He is still at the strongbox with it, and the chapel would take it.
    closeAnswer()
    expect(get().station).toBe('delivery')
    expect(goalsFor(get())).toEqual([{ to: 'chapel' }])
    sendOff({ to: 'chapel' })
    expect(get().hand).toBeNull()
    expect(get().trade.points).toBe(points + 3 * quality)
  })
  it('are still there after a reload, and never more than fit into the pot', () => {
    begin(9)
    fill(3)
    closeResult(true)
    const raw = JSON.parse(saved()) as { version: number; hand: { count: number } }
    expect(raw.version).toBe(SAVE_VERSION)
    expect(parseSave(JSON.stringify(raw))!.hand).toMatchObject({ kind: 'bottle', count: 3 })
    raw.hand.count = 40
    expect(parseSave(JSON.stringify(raw))!.hand).not.toHaveProperty('count')
  })
})
