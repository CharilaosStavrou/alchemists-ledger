import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { BALANCE, FIRST_POTIONS, type FirstPotionId, type PotionId } from '../../src/data/balance'
import { TRADE, type LetterId } from '../../src/data/trade'
import { olderTrade, parseSave, SAVE_VERSION, strangers } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { scoreBrew } from '../../src/sim/scoring'
import { newWorld } from '../../src/sim/weather'
import { advanceWorld, buyGoods, closeAnswer, closeReply, counterOpen, dampOf, finishClosing, finishRising, goalsFor, greet, handOver, isPaused, lateWishes, lookAtCounter, nextLine, openLedger, sendBottle, sendOff, turnTo, useGame, type GameState } from '../../src/state/game'
import { nextHint } from '../../src/state/guide'
import { newProgress } from '../../src/state/progress'
import { pointsFor } from '../../src/trade/levels'
import { newMorning } from '../../src/trade/mornings'
import { levelNow, newTrade, type Trade } from '../../src/trade/trade'
import { carefulFever } from './helpers'

const { getState: get, setState: set } = useGame
const done = (sent = 88) => ({ ...newProgress(), requests: Object.fromEntries(FIRST_POTIONS.map((id) => [id, { read: true, fulfilled: true, sent }])) as GameState['progress']['requests'] })
const bottle = (potion: PotionId, quality: number): GameState['hand'] => {
  const brew = carefulFever()
  return { kind: 'bottle', brew, report: { ...scoreBrew(brew), potion, quality } }
}
const quiet = { phase: 'play', place: 'workshop', passing: null, squareReady: true, near: null, station: null, ledger: null, settingsOpen: false, hand: null, brewery: newBrewery(), rest: null, talk: null, folk: strangers(), notice: null, result: null, reply: null, answer: null, closing: 'no', rising: null, risen: null } as const
const at = (hour: number, more: Partial<GameState> = {}): void => set({ ...quiet, progress: done(), world: { ...newWorld(24 + hour, 7), begun: true, until: 1e6, since: 0 }, trade: { ...newTrade(4), day: 1 }, ...more })
const order = (id: LetterId, sent: number[] = []) => ({ id, day: 1, wants: TRADE.letters[id].bottles, sent })
/** Walks about until the clock has moved on by so many hours. */
const pass = (hours: number) => {
  for (let h = 0; h < hours; h += 0.1) advanceWorld((0.1 * BALANCE.day.seconds) / 24)
}

describe('a day with orders', () => {
  beforeEach(() => at(9))

  it('begins with letters, once the first three are done, and not before', () => {
    at(5, { trade: newTrade(4), progress: newProgress() })
    pass(3)
    expect(get().trade.open).toHaveLength(0)
    at(5, { trade: newTrade(4) })
    pass(1)
    expect(get().trade.open).toHaveLength(0)
    pass(1)
    expect(get().trade.open).toHaveLength(3)
    expect(nextHint(get())).toMatchObject({ id: 'readOrders', station: 'desk' })
    openLedger('requests')
    expect(get().trade.unread).toBe(false)
    expect(nextHint({ ...get() })).toBeNull()
  })

  it('lets him wait by the fire for dusk or night, but only when somebody wishes for it', () => {
    expect(lateWishes(get())).toEqual([])
    set({ trade: { ...newTrade(4), day: 1, open: [order('marta5'), order('elsa6'), order('marta3')] } })
    expect(lateWishes(get())).toEqual(['dusk', 'night'])
    set({ world: { ...get().world, time: 24 + 22 } })
    expect(lateWishes(get())).toEqual(['dusk'])
  })

  it('says so when everything is answered, but never while he is busy', () => {
    expect(nextHint(get())).toMatchObject({ id: 'restForLetters', station: 'fireside' })
    set({ hand: bottle('fieldTonic', 80) })
    expect(nextHint(get())).toBeNull()
  })

  it('offers a bottle to whoever would take it, to the judges, and to the chapel', () => {
    const trade: Trade = { ...newTrade(4), day: 1, points: pointsFor(4), open: [order('marta3'), order('elsa9')], work: { good: [], waits: {}, tries: 0 } }
    set({ trade, hand: bottle('feverDraught', TRADE.letters.elsa9.least - 5) })
    expect(goalsFor(get())).toEqual([{ to: 'order', id: 'marta3' }, { to: 'work' }, { to: 'chapel' }])
    set({ hand: bottle('feverDraught', 30) })
    expect(goalsFor(get())).toEqual([{ to: 'work' }])
    set({ hand: bottle('rustRemover', 30), trade: { ...trade, work: null } })
    expect(goalsFor(get())).toEqual([])
  })

  it('pays with the letter of thanks, and shows what he has learned after it is put away', () => {
    set({ trade: { ...newTrade(4), day: 1, points: 90, open: [order('marta3')] }, hand: bottle('feverDraught', 90), station: 'delivery' })
    sendOff({ to: 'order', id: 'marta3' })
    expect(get()).toMatchObject({ hand: null, risen: null, answer: { inPerson: false, answer: { kind: 'done', id: 'marta3' } } })
    expect(get().trade.coins).toBeGreaterThan(0)
    expect(isPaused(get())).toBe(true)
    closeAnswer()
    expect(get()).toMatchObject({ answer: null, station: null, risen: { from: 1, to: 2 } })
    // A new level does not stop him.
    expect(isPaused(get())).toBe(false)
    finishRising()
    expect(get()).toMatchObject({ risen: null, rising: null })
  })

  it('keeps part of an order in the box without a word on paper', () => {
    set({ trade: { ...newTrade(4), day: 1, open: [order('marta6')] }, hand: bottle('rustRemover', 80), station: 'delivery' })
    sendOff({ to: 'order', id: 'marta6' })
    expect(get()).toMatchObject({ hand: null, station: null, answer: null, notice: 'oneMore' })
    expect(isPaused(get())).toBe(false)
  })

  it('tells him that he may try for the next rank, and the letter comes in the morning', () => {
    set({ trade: { ...newTrade(4), day: 1, points: pointsFor(4) - 50, open: [order('marta3')] }, hand: bottle('feverDraught', 80) })
    sendOff({ to: 'order', id: 'marta3' })
    closeAnswer()
    expect(get().notice).toBe('ready')
    expect(get().trade.work).toBeNull()
    pass(22)
    expect(get().trade.work).not.toBeNull()
    expect(levelNow(get().trade)).toBe(3)
  })

  it('gives a new rank a moment of its own, in which nothing else happens', () => {
    const work = { good: ['feverDraught', 'fieldTonic'] as FirstPotionId[], waits: {}, tries: 1 }
    set({ trade: { ...newTrade(4), day: 1, points: pointsFor(4), work }, hand: bottle('rustRemover', 85) })
    sendOff({ to: 'work' })
    expect(get().answer?.answer).toMatchObject({ kind: 'judged', accepted: true })
    closeAnswer()
    expect(get().risen).toMatchObject({ rank: 'journeyman' })
    expect(isPaused(get())).toBe(true)
    openLedger()
    expect(get().ledger).toBeNull()
    finishRising()
    expect(isPaused(get())).toBe(false)
  })
})

describe('the first three', () => {
  it('bring points and a little silver, and the closing comes before the new level', () => {
    const progress = done()
    progress.requests.rustRemover = { read: true, fulfilled: false }
    at(12, { progress, trade: { ...newTrade(4), points: 170 }, hand: bottle('rustRemover', 90) })
    sendBottle()
    expect(get().reply).toMatchObject({ accepted: true, points: 90 })
    expect(get().reply!.pennies).toBe(get().trade.coins)
    closeReply()
    expect(get()).toMatchObject({ closing: 'showing', risen: null })
    finishClosing()
    expect(get().risen).toEqual({ from: 2, to: 3 })
  })
})

describe('Bram', () => {
  beforeEach(() => at(10, { place: 'square', trade: { ...newTrade(4), day: 1, points: 300, coins: 30, open: [order('bram5')] } }))
  it('takes his bottle from hand to hand', () => {
    set({ hand: bottle('rustRemover', 95) })
    greet('bram')
    expect(get().talk!.lines).toContain('rustCarried')
    handOver()
    expect(get()).toMatchObject({ hand: null, answer: { inPerson: true, answer: { id: 'bram5', kept: true } } })
    closeAnswer()
    expect(get()).toMatchObject({ talk: null, folk: { bram: { talks: 1 } } })
  })
  it('does not ask for a bottle that he did not order, or that is not good enough', () => {
    for (const hand of [bottle('feverDraught', 95), bottle('rustRemover', TRADE.letters.bram5.least - 1)]) {
      set({ hand, talk: null })
      greet('bram')
      expect(get().talk!.lines).not.toContain('rustCarried')
      handOver()
      expect(get().hand).toBe(hand)
    }
  })
  it('sells by day, while he works, and only from the talk', () => {
    expect(counterOpen(get(), 'bram')).toBe(true)
    buyGoods('mortar')
    expect(get().trade.owned).toEqual([])
    greet('bram')
    lookAtCounter(true)
    buyGoods('mortar')
    expect(get()).toMatchObject({ trade: { owned: ['mortar'], coins: 30 - TRADE.things.mortar.price }, talk: { counter: { sold: 'mortar' } } })
    buyGoods('rack')
    expect(get().trade.owned).toEqual(['mortar'])
    lookAtCounter(false)
    for (let i = 0; i < 3; i++) nextLine()
    expect(get().talk).toBeNull()
  })
  it('sends the rack, and the logs that lay in its place are on it', () => {
    set({ trade: { ...get().trade, coins: 90 }, brewery: { ...newBrewery(), drying: { logs: 2, damp: 0.5 } } })
    greet('bram')
    lookAtCounter(true)
    buyGoods('rack')
    expect(get().brewery).toEqual(newBrewery())
    expect(dampOf({ ...get(), world: { ...get().world, damp: 1 } })).toBe(0)
  })
  it('has his counter closed in the evening, for a beggar, and when it is empty', () => {
    const { trade, world } = get()
    expect(counterOpen({ ...get(), world: { ...world, time: 24 + 19 } }, 'bram')).toBe(false)
    expect(counterOpen({ ...get(), trade: { ...trade, points: 0 } }, 'bram')).toBe(false)
    expect(counterOpen({ ...get(), trade: { ...trade, owned: ['mortar', 'rack', 'marks', 'bellows', 'coil', 'cauldron'] } }, 'bram')).toBe(false)
    expect(counterOpen({ ...get(), place: 'workshop' }, 'bram')).toBe(false)
  })
})

describe('saves', () => {
  const save = (more: object) => parseSave(JSON.stringify({ version: SAVE_VERSION, progress: done(), hand: null, brewery: newBrewery(), player: { x: 0, z: 1, yaw: 0 }, ...more }))!
  it('keep the whole trade', () => {
    let trade: Trade = newMorning({ ...newTrade(77), points: pointsFor(6), made: 1, coins: 41, owned: ['mortar', 'rack'] }, 3)
    trade = { ...trade, chosen: trade.open[0]!.id, book: [{ day: 3, what: 'mortar', pennies: -18 }, { day: 2, what: 'elsa1', pennies: 6 }] }
    expect(save({ trade }).trade).toEqual(trade)
    const work: Trade = { ...trade, made: 1, work: { good: ['fieldTonic'], waits: { feverDraught: 91 }, tries: 2 } }
    expect(save({ trade: work }).trade).toEqual(work)
  })
  it('from before there were orders open, and give fair points and silver for what was delivered', () => {
    const old = parseSave(readFileSync(new URL('../saves/phase2-three-delivered.json', import.meta.url), 'utf8'))!
    expect(old.trade).toBeUndefined()
    const trade = olderTrade(old.progress, 5)
    expect(trade.points).toBe(88 + 79 + 93)
    expect(levelNow(trade)).toBe(3)
    expect(trade.coins).toBeGreaterThanOrEqual(3 * TRADE.pay.thanks)
    // Three deliveries are behind him, so his letters are there at once.
    expect(trade).toMatchObject({ day: 5, unread: true })
    expect(trade.open).toHaveLength(3)
  })
  it('from the very first version, which did not yet know how good each bottle was, are not treated worse', () => {
    const progress = done()
    for (const id of FIRST_POTIONS) progress.requests[id] = { read: true, fulfilled: true }
    progress.notes.feverDraught = { best: 90, brewed: 2 }
    expect(olderTrade(progress, 2).points).toBe(90 + 2 * BALANCE.acceptFrom)
  })
  it('with one delivery go on where they were', () => {
    const progress = { ...newProgress() }
    progress.requests.feverDraught = { read: true, fulfilled: true, sent: 85 }
    expect(olderTrade(progress, 2)).toMatchObject({ points: 85, day: null, open: [] })
  })
  it('survive a damaged trade, part by part', () => {
    const trade = newMorning({ ...newTrade(5), points: 300, coins: 12 }, 2)
    const read = (more: object) => save({ trade: { ...trade, ...more } }).trade
    expect(read({ coins: 'many' })).toBeUndefined()
    expect(read({ points: -5 })).toBeUndefined()
    expect(read({ made: 9 })).toBeUndefined()
    expect(read({ open: [{ id: 'nobody1', day: 1, wants: 1, sent: [] }, ...trade.open, ...trade.open] })!.open).toEqual(trade.open)
    expect(read({ open: 'frogs', chosen: 'marta1', unread: true })).toMatchObject({ open: [], chosen: null, unread: false })
    expect(read({ owned: ['mortar', 'mortar', 'sword'] })!.owned).toEqual(['mortar'])
    expect(read({ work: { good: ['feverDraught', 'fieldTonic'], waits: { rustRemover: 90 } } })!.work).toEqual({ good: [], waits: {}, tries: 0 })
    expect(read({ book: [{ day: 1, what: 'gold', pennies: 1e9 }] })!.book).toEqual([])
  })
  it('never crash on random damage', () => {
    const text = JSON.stringify({ version: SAVE_VERSION, progress: done(), hand: null, brewery: newBrewery(), player: {}, trade: newMorning({ ...newTrade(5), points: 900, made: 1 }, 2) })
    for (let i = 0; i < text.length; i += 5) expect(() => parseSave(text.slice(0, i) + 'null' + text.slice(i + 2))).not.toThrow()
  })
})

describe('the Ledger', () => {
  it('turns every page without touching anything', () => {
    at(9)
    openLedger()
    for (const page of ['purse', 'rank', 'notes', 'recipes'] as const) {
      const { trade } = get()
      turnTo(page)
      expect(get().trade).toBe(trade)
    }
  })
})
