import { beforeEach, describe, expect, it } from 'vitest'
import { CLOTHES, CLOTHES_IDS, SLOTS, USES } from '../../src/data/clothes'
import { TRADE } from '../../src/data/trade'
import { en } from '../../src/i18n/en'
import { parseSave, SAVE_VERSION, strangers } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld } from '../../src/sim/weather'
import { dampOf, gearNow, tryOn, useGame, wearNow, wornOn } from '../../src/state/game'
import { newProgress } from '../../src/state/progress'
import { pointsFor } from '../../src/trade/levels'
import { dressedFor, giftsWait, hasCloth, mayWear, ofSlot, pegsFor, putOn, wornNow } from '../../src/trade/clothes'
import { buyCloth, newTrade, type Trade } from '../../src/trade/trade'

const rich = (more: Partial<Trade> = {}): Trade => ({ ...newTrade(3), day: 4, coins: 1000, points: pointsFor(3), ...more })
const start = { hat: 'cap', robe: 'robe', apron: 'leather', gloves: 'gloves', cloak: null }
const get = useGame.getState

describe('what Rowan sells', () => {
  const sold = (slot: (typeof SLOTS)[number]) => ofSlot(slot).filter((id) => CLOTHES[id].price !== undefined)
  it('is enough to choose from', () => {
    expect(sold('hat').length).toBeGreaterThanOrEqual(4)
    expect(sold('robe').length).toBeGreaterThanOrEqual(4)
    expect(sold('apron').length).toBeGreaterThanOrEqual(3)
    expect(sold('gloves').length).toBeGreaterThanOrEqual(3)
    expect(sold('cloak')).toEqual(['cloak'])
  })
  it('has a name and two answers for each, and says of three pieces what they do', () => {
    const helpful = CLOTHES_IDS.filter((id) => 'use' in en.clothes.things[id])
    expect(helpful.sort()).toEqual(Object.keys(USES).sort())
    for (const id of CLOTHES_IDS) for (const text of [en.clothes.things[id].about, en.clothes.things[id].sold]) expect(text.length, id).toBeLessThanOrEqual(150)
  })
  it('is worn as soon as it is paid for, once, and only with enough silver', () => {
    const t = buyCloth(rich({ coins: 50 }), 'red')
    expect(t.coins).toBe(50 - CLOTHES.red.price!)
    expect(wornNow(t)).toEqual({ ...start, robe: 'red' })
    expect(buyCloth(t, 'red')).toBe(t)
    expect(mayWear(t, 'blue')).toBe(false)
    expect(t.book[0]).toEqual({ day: 4, what: 'red', pennies: -CLOTHES.red.price! })
  })
  it('never sells what comes with a rank', () => {
    for (const id of ['adept', 'adepts', 'master', 'journeyman', 'robe'] as const) expect(mayWear(rich({ made: 0 }), id), id).toBe(false)
  })
})

describe('what comes with a rank', () => {
  it('is the hat, then apron and gloves, then the robe', () => {
    expect(wornNow({ made: 0 })).toEqual(start)
    expect(wornNow({ made: 1 })).toEqual({ ...start, hat: 'journeyman' })
    expect(wornNow({ made: 2 })).toEqual({ ...start, hat: 'journeyman', apron: 'adept', gloves: 'adepts' })
    expect(wornNow({ made: 3 })).toEqual({ ...start, hat: 'journeyman', apron: 'adept', gloves: 'adepts', robe: 'master' })
    expect(TRADE.levels.ranks[2]).toEqual({ id: 'adept', from: 8 })
    expect(TRADE.levels.ranks[3]).toEqual({ id: 'master', from: 13 })
  })
  it('is put on at once, whatever he wore before, and may be taken off again', () => {
    const before = putOn(buyCloth(rich({ made: 1 }), 'linen'), 'hat', null)
    const after = dressedFor({ ...before, made: 2 })
    expect(wornNow(after)).toMatchObject({ apron: 'adept', gloves: 'adepts', hat: null })
    expect(wornNow(putOn(after, 'apron', 'linen')).apron).toBe('linen')
    expect(giftsWait(after)).toBe(false)
  })
  it('hangs on the pegs of somebody who had the rank before', () => {
    expect(giftsWait(rich({ made: 1 }))).toBe(false)
    expect(giftsWait(rich({ made: 2 }))).toBe(true)
    expect(giftsWait(rich({ made: 3, gifts: 2 }))).toBe(true)
    expect(giftsWait(rich({ made: 3, gifts: 3 }))).toBe(false)
  })
})

describe('the pegs', () => {
  it('hold what is his, and an empty one everywhere but for the robe', () => {
    const t = buyCloth(buyCloth(rich({ made: 1 }), 'straw'), 'cloak')
    expect(pegsFor(t, 'hat')).toEqual(['cap', 'journeyman', 'straw', null])
    expect(pegsFor(t, 'robe')).toEqual(['robe'])
    expect(pegsFor(t, 'cloak')).toEqual(['cloak', null])
    expect(putOn(t, 'robe', null)).toBe(t)
    expect(putOn(t, 'hat', 'cloak')).toBe(t)
    expect(putOn(t, 'hat', 'acorn')).toBe(t)
    expect(hasCloth(t, 'cloak')).toBe(true)
  })
})

describe('trying on', () => {
  beforeEach(() => useGame.setState({ phase: 'play', place: 'square', trade: rich(), talk: { who: 'rowan', lines: ['first'], at: 0, counter: { sold: null } }, fitting: { slot: 'robe', held: 'yellow', turns: 0 } }))
  it('shows it on him and changes nothing', () => {
    tryOn('blue')
    expect(wornOn(get()).robe).toBe('blue')
    expect(wornNow(get().trade).robe).toBe('robe')
    expect(get().fitting!.turns).toBe(1)
    useGame.setState({ fitting: null })
    expect(wornOn(get()).robe).toBe('robe')
  })
  it('puts it on for good at home, where it is his', () => {
    useGame.setState({ talk: null, station: 'pegs', trade: rich({ clothes: ['red'] }) })
    tryOn('red')
    expect(wornNow(get().trade).robe).toBe('red')
    // What is not his cannot hang there.
    tryOn('blue')
    expect(wornNow(get().trade).robe).toBe('red')
  })
  it('lets him keep on what he has bought', () => {
    useGame.setState({ trade: rich({ clothes: ['red'] }) })
    wearNow('red')
    expect(wornNow(get().trade).robe).toBe('red')
  })
})

describe('the small uses', () => {
  it('come from what he has on, and not from what hangs at home', () => {
    const world = { ...newWorld(10, 1), damp: 1 }
    const t = rich({ clothes: ['cloak', 'thick', 'fine'], wears: { cloak: 'cloak', gloves: 'thick' } })
    expect(dampOf({ world, trade: t })).toBe(USES.cloak.damp)
    expect(dampOf({ world, trade: { ...t, wears: { cloak: null } } })).toBe(1)
    expect(dampOf({ world, trade: { ...t, owned: ['rack'] } })).toBe(0)
    expect(gearNow({ trade: t })).toEqual({ thick: true })
    expect(gearNow({ trade: { ...t, wears: { gloves: 'fine' } } })).toEqual({ fine: true })
    expect(gearNow({ trade: { ...t, wears: { gloves: 'gloves' } } })).toEqual({})
  })
})

describe('saves', () => {
  const read = (trade: object) => parseSave(JSON.stringify({ version: SAVE_VERSION, progress: newProgress(), hand: null, brewery: newBrewery(), player: { x: 0, z: 0, yaw: 0 }, world: newWorld(10, 1), trade, folk: strangers() }))!.trade!
  it('keep what he has, what he wears and that he has been told', () => {
    const t = putOn(buyCloth(buyCloth(rich({ made: 2, gifts: 2 }), 'brown'), 'chaperon'), 'gloves', null)
    expect(read(t)).toEqual(t)
  })
  it('leave out what nobody sells, or what belongs somewhere else', () => {
    const t = read({ ...rich(), clothes: ['red', 'master', 'crown', 'red'], wears: { hat: 'red', robe: 'red', apron: 7, cloak: null } })
    expect(t.clothes).toEqual(['red'])
    expect(t.wears).toEqual({ robe: 'red', cloak: null })
  })
  it('open from before there were clothes, with everything that belongs to the rank', () => {
    const old = read({ ...rich({ made: 3 }) })
    expect(old).not.toHaveProperty('clothes')
    expect(wornNow(old)).toEqual({ hat: 'journeyman', robe: 'master', apron: 'adept', gloves: 'adepts', cloak: null })
  })
})
