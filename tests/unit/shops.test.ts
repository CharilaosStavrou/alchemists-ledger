import { beforeEach, describe, expect, it } from 'vitest'
import { BALANCE, FIRST_POTIONS, INGREDIENT_IDS, isTaught, type PotionId, TAUGHT } from '../../src/data/balance'
import { LETTER_IDS, type LetterId, PEOPLE, TRADE, WARES } from '../../src/data/trade'
import { loadSave, parseSave, SAVE_KEY, SAVE_VERSION, strangers } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { hourOf } from '../../src/sim/day'
import { scoreBrew } from '../../src/sim/scoring'
import { newWorld, passTime, skyOf, airOf, tomorrow } from '../../src/sim/weather'
import { advanceRest, buyGoods, canWalk, counterOpen, enterStation, extraNow, type GameState, goodsOf, gossipNow, greet, handOver, jarFill, jarTake, jarWaits, leaveStation, lookAtCounter, mayHave, nextLine, onShelf, plentyOf, potAddCharge, potAddExtra, potAddWater, potTurnLid, putBack, restUntil, takeIngredient, useGame } from '../../src/state/game'
import { newProgress } from '../../src/state/progress'
import { pointsFor } from '../../src/trade/levels'
import { newMorning } from '../../src/trade/mornings'
import { enoughFor, levelNow, lessonsFor, newTrade, stockOf, type Trade } from '../../src/trade/trade'
import { carefulFever } from './helpers'

const { getState: get, setState: set } = useGame
const done = (sent = 88) => ({ ...newProgress(), requests: Object.fromEntries(FIRST_POTIONS.map((id) => [id, { read: true, fulfilled: true, sent }])) as GameState['progress']['requests'] })
const bottle = (potion: PotionId, quality: number): GameState['hand'] => {
  const brew = carefulFever()
  return { kind: 'bottle', brew, report: { ...scoreBrew(brew), potion, quality } }
}
const quiet = { phase: 'play', place: 'square', passing: null, squareReady: true, near: null, station: null, ledger: null, settingsOpen: false, hand: null, brewery: newBrewery(), rest: null, lapse: null, talk: null, folk: strangers(), notice: null, result: null, reply: null, answer: null, closing: 'no', rising: null, risen: null } as const
const at = (hour: number, trade: Partial<Trade> = {}, more: Partial<GameState> = {}): void =>
  set({ ...quiet, progress: done(), world: { ...newWorld(24 + hour, 7), begun: true, until: 1e6, since: 0 }, trade: { ...newTrade(4), day: 1, points: 300, coins: 60, ...trade }, ...more })
const order = (id: LetterId, sent: number[] = []) => ({ id, day: 1, wants: TRADE.letters[id].bottles, sent })
const buy = (who: 'elsa' | 'marta', ...goods: Parameters<typeof buyGoods>[0][]) => {
  greet(who)
  lookAtCounter(true)
  for (const id of goods) buyGoods(id)
  lookAtCounter(false)
  while (get().talk) nextLine()
}

describe('the table of Elsa', () => {
  beforeEach(() => at(11))
  it('has the first lesson soon, and never one that he could not follow yet', () => {
    expect(TRADE.lessons.map((l) => l.recipe)).toEqual([...TAUGHT])
    expect(goodsOf({ trade: { ...newTrade(4), points: 300 } }, 'elsa')).toEqual([])
    expect(goodsOf({ trade: { ...newTrade(4), day: 1, points: 0 } }, 'elsa')).toEqual([])
    expect(goodsOf({ trade: { ...newTrade(4), day: 1, points: pointsFor(2) } }, 'elsa')).toEqual(['comfreyBalm'])
    // The ink waits for Brother Aldous, however much one has learned.
    const later = { ...newTrade(4), day: 20, points: pointsFor(6), made: 1 }
    expect(lessonsFor(later).map((l) => l.recipe)).toEqual(['comfreyBalm', 'sleepCordial'])
    expect(lessonsFor({ ...later, open: [order('aldous21')] }).map((l) => l.recipe)).toEqual([...TAUGHT])
  })
  it('sells herbs only for recipes that he knows', () => {
    expect(goodsOf(get(), 'elsa')).toEqual(['comfreyBalm'])
    buy('elsa', 'comfreyBalm')
    expect(goodsOf(get(), 'elsa')).toEqual(['comfreyRoot'])
    expect(goodsOf(get(), 'marta')).toEqual(['beeswax'])
  })
  it('teaches for silver: a page in the Ledger, enough of everything for one bottle, and 150 points', () => {
    const { coins, points } = get().trade
    buy('elsa', 'comfreyBalm')
    const { trade } = get()
    expect(trade).toMatchObject({ knows: ['comfreyBalm'], coins: coins - TRADE.lessons[0]!.price, points: points + 150 })
    expect(TRADE.lesson).toBe(150)
    expect(enoughFor(trade, 'comfreyBalm')).toBe(1)
    expect(trade.book[0]).toMatchObject({ what: 'comfreyBalm', pennies: -TRADE.lessons[0]!.price })
    buy('elsa', 'comfreyBalm')
    expect(get().trade).toMatchObject({ coins: trade.coins, points: trade.points })
  })
  it('gives nothing without silver, and nothing before he has asked to see it', () => {
    greet('elsa')
    buyGoods('comfreyBalm')
    expect(get().trade.knows ?? []).toEqual([])
    set({ trade: { ...get().trade, coins: 2 } })
    lookAtCounter(true)
    buyGoods('comfreyBalm')
    expect(get().trade).toMatchObject({ coins: 2 })
    expect(mayHave(get().trade, 'comfreyBalm')).toBe(false)
  })
  it('fills the shelf by the portion, up to what fits on it', () => {
    at(11, { knows: ['comfreyBalm'], coins: 500 })
    const { price, portion } = TRADE.wares.comfreyRoot
    buy('elsa', 'comfreyRoot')
    expect(get().trade).toMatchObject({ coins: 500 - price, stock: { comfreyRoot: portion } })
    buy('elsa', ...Array.from({ length: 20 }, () => 'comfreyRoot' as const))
    expect(stockOf(get().trade, 'comfreyRoot')).toBeLessThanOrEqual(TRADE.shelf)
    expect(mayHave(get().trade, 'comfreyRoot')).toBe(false)
    // One line in the book of the purse for the same ware on the same day.
    expect(get().trade.book.filter((e) => e.what === 'comfreyRoot')).toHaveLength(1)
  })
  it('is empty at night, and open in the rain', () => {
    at(23)
    expect(counterOpen(get(), 'elsa')).toBe(false)
    at(11, {}, { world: { ...newWorld(24 + 11, 7), begun: true, until: 1e6, since: 9, weather: 'rain', before: 'rain' } })
    expect(counterOpen(get(), 'elsa')).toBe(true)
  })
  it('never keeps him from brewing: the three old ingredients are always free', () => {
    at(11, { coins: 0, points: 0 })
    expect(onShelf(get())).toEqual(['willowBark', 'woodAsh', 'vinegar'])
    for (const id of onShelf(get())) expect(plentyOf(get(), id)).toBeGreaterThanOrEqual(BALANCE.batch.from)
  })
})

describe('the inn of Marta', () => {
  beforeEach(() => at(12, { knows: ['comfreyBalm', 'sleepCordial'], coins: 40 }))
  it('sells honey and beeswax, late into the evening', () => {
    expect(goodsOf(get(), 'marta').sort()).toEqual(['beeswax', 'honey'])
    buy('marta', 'honey', 'beeswax')
    expect(stockOf(get().trade, 'honey')).toBe(TRADE.wares.honey.portion)
    expect(stockOf(get().trade, 'beeswax')).toBe(TRADE.wares.beeswax.portion)
    at(22.5, { knows: ['comfreyBalm'] })
    expect([counterOpen(get(), 'marta'), counterOpen(get(), 'elsa')]).toEqual([true, false])
  })
  it('knows how tomorrow will be, and she is right', () => {
    for (let seed = 1; seed < 40; seed++) {
      const world = { ...newWorld(24 * 3 + 12, seed), begun: true }
      const { weather, early, late } = tomorrow(world)
      const midnight = 24 * 4
      const seen = [7, 9.5, 12, 14.5, 17, 19.5].map((hour) => {
        const then = passTime(world, midnight + hour - world.time)
        expect(hourOf(then.time)).toBeCloseTo(hour)
        return skyOf(airOf(then))
      })
      expect(seen).toContain(weather)
      expect([early, late]).toEqual([seen.slice(0, 3).includes(weather), seen.slice(3).includes(weather)])
      // Nothing rougher comes than what she has said.
      const rough = ['storm', 'rain', 'wind', 'mist', 'cloudy', 'clear']
      for (const sky of seen) expect(rough.indexOf(sky)).toBeGreaterThanOrEqual(rough.indexOf(weather))
    }
  })
  it('knows who will write next, and it comes true', () => {
    for (let seed = 1; seed < 40; seed++) {
      at(12, newMorning({ ...newTrade(seed), points: pointsFor(5), made: 1, knows: ['comfreyBalm'] }, 1))
      const { next } = gossipNow(get())
      expect(next).not.toBeNull()
      greet('marta')
      expect(get().talk!.gossip!.next).toBe(next)
      while (get().talk) nextLine()
      expect(get().trade.rumour).toBe(next)
      // His desk is empty, whatever he does until then: another recipe, another level.
      const { trade } = get()
      const after = newMorning({ ...trade, open: [], past: [...trade.past, ...trade.open.map((o) => o.id)], points: trade.points + 400, knows: [...TAUGHT] }, 2)
      expect(after.open.map((o) => o.id)).toContain(next)
      expect(after.rumour).toBeUndefined()
    }
  })
  it('has a table where one may sit until evening', () => {
    enterStation('table')
    expect(get().station).toBe('table')
    restUntil(BALANCE.marta.evening)
    expect(get().rest).not.toBeNull()
    for (let i = 0; i < 400 && get().rest; i++) advanceRest(0.25)
    expect(get().rest).toBeNull()
    expect(hourOf(get().world.time)).toBeCloseTo(BALANCE.marta.evening, 1)
    leaveStation()
    expect(canWalk(get())).toBe(true)
  })
})

describe('Elsa and Marta', () => {
  it.each([['elsa', 'elsa1'], ['marta', 'marta1']] as const)('%s takes her bottle from hand to hand', (who, id) => {
    at(12, { open: [order(id)] })
    const { potion } = TRADE.letters[id]
    set({ hand: bottle(potion, 95) })
    greet(who)
    expect(get().talk!.lines.join()).toContain('Carried')
    handOver()
    expect(get()).toMatchObject({ hand: null, answer: { inPerson: true, answer: { id } } })
  })
  it('do not take what somebody else has asked for', () => {
    at(12, { open: [order('elsa1')] })
    const hand = bottle(TRADE.letters.elsa1.potion, 95)
    set({ hand })
    greet('marta')
    expect(get().talk!.lines.join()).not.toContain('Carried')
    handOver()
    expect(get().hand).toBe(hand)
  })
})

describe('at the shelf and the pot', () => {
  beforeEach(() => at(11, { knows: [...TAUGHT], stock: { comfreyRoot: 6, beeswax: 2, chamomile: 6, valerian: 2, honey: 2, oakGalls: 3, ironVitriol: 6, gum: 2 } }, { place: 'workshop' }))
  it('gives only what lies in his house, and takes it back as it was', () => {
    expect(onShelf(get())).toHaveLength(INGREDIENT_IDS.length)
    takeIngredient('comfreyRoot', 4)
    expect(stockOf(get().trade, 'comfreyRoot')).toBe(2)
    putBack()
    expect(get()).toMatchObject({ hand: null, trade: { stock: { comfreyRoot: 6 } } })
    set({ trade: { ...get().trade, stock: { oakGalls: 1 } } })
    takeIngredient('oakGalls', 3)
    expect(get().hand === null || stockOf(get().trade, 'oakGalls') === 0).toBe(true)
  })
  it('puts wax to the roots, and nothing that does not belong there', () => {
    takeIngredient('comfreyRoot', 3)
    for (let i = 0; i < 4; i++) potAddWater()
    potAddCharge()
    expect(extraNow(get(), 'beeswax')).toBeGreaterThan(0)
    expect([extraNow(get(), 'honey'), extraNow(get(), 'ironVitriol')]).toEqual([0, 0])
    potAddExtra('honey')
    expect(stockOf(get().trade, 'honey')).toBe(2)
    potAddExtra('beeswax')
    expect(stockOf(get().trade, 'beeswax')).toBeLessThan(2)
    expect(get().brewery.cauldron.craft!.added.beeswax).toBeGreaterThan(0)
  })
  it('has a lid that goes on and comes off again', () => {
    takeIngredient('chamomile', 3)
    for (let i = 0; i < 4; i++) potAddWater()
    potAddCharge()
    potTurnLid()
    expect(get().brewery.cauldron.lid).toBe(true)
    potTurnLid()
    expect(get().brewery.cauldron.lid ?? false).toBe(false)
  })
  it('lets the cordial settle in the jar, and nothing else', () => {
    set({ hand: { kind: 'brew', brew: carefulFever() } })
    expect(jarWaits(get())).toBe(false)
    const cordial = { ...carefulFever(), ingredient: 'chamomile' } as ReturnType<typeof carefulFever>
    set({ hand: { kind: 'brew', brew: cordial } })
    expect(jarWaits(get())).toBe(true)
    jarFill()
    expect(get()).toMatchObject({ hand: null, brewery: { jar: { settled: 0, poured: 0 } } })
    // There is nothing to take before it was poured.
    jarTake()
    expect(get().hand).toBeNull()
  })
})

describe('letters', () => {
  const taught = LETTER_IDS.filter((id) => isTaught(TRADE.letters[id].potion))
  it('ask for the new potions at least forty times, and all six villagers do', () => {
    expect(taught.length).toBeGreaterThanOrEqual(40)
    const who = new Set(taught.map((id) => TRADE.letters[id].who))
    for (const person of PEOPLE.filter((p) => p !== 'lord')) expect(who, person).toContain(person)
    for (const potion of TAUGHT) expect(taught.filter((id) => TRADE.letters[id].potion === potion).length, potion).toBeGreaterThanOrEqual(8)
  })
  it('ask for a new potion only when he has learned it', () => {
    let t: Trade = { ...newTrade(9), points: pointsFor(8), made: 1 }
    for (let day = 1; day < 25; day++) {
      t = newMorning({ ...t, open: [], past: [...t.past, ...t.open.map((o) => o.id)] }, day)
      for (const o of t.open) expect(isTaught(TRADE.letters[o.id].potion) && o.id !== 'aldous21', o.id).toBe(false)
    }
  })
  it('make every day different from the day before', () => {
    let [same, days] = [0, 0]
    for (let seed = 1; seed <= 12; seed++) {
      let t: Trade = { ...newTrade(seed), points: pointsFor(6), made: 1, knows: [...TAUGHT] }
      let before = ''
      for (let day = 1; day <= 20; day++) {
        t = newMorning({ ...t, open: [], past: [...t.past, ...t.open.map((o) => o.id)] }, day)
        const potions = t.open.map((o) => TRADE.letters[o.id].potion)
        // Three letters, at least two different potions, and always one that costs him nothing.
        expect(new Set(potions).size).toBeGreaterThanOrEqual(2)
        expect(potions.some((p) => !isTaught(p))).toBe(true)
        const now = [...potions].sort().join()
        days++
        if (now === before) same++
        before = now
      }
    }
    expect(same / days).toBeLessThan(0.05)
  })
})

describe('saves', () => {
  const save = (more: object) => parseSave(JSON.stringify({ version: SAVE_VERSION, progress: done(), hand: null, brewery: newBrewery(), player: { x: 0, z: 1, yaw: 0 }, ...more }))!
  it('keep recipes, the shelf, what Marta has said, and everybody he has met', () => {
    const trade: Trade = { ...newMorning({ ...newTrade(7), points: pointsFor(5), made: 1, coins: 20, knows: ['comfreyBalm', 'sleepCordial'], stock: { comfreyRoot: 3, honey: 2 } }, 3), rumour: 'marta9' }
    expect(save({ trade }).trade).toEqual(trade)
    const folk = { bram: { talks: 3, heard: ['first'] }, elsa: { talks: 2, heard: ['first', 'firstMore', 'thyme'] }, marta: { talks: 1, heard: ['first', 'gossip'] } } as const
    // Whoever is not in an older save has not met him yet.
    expect(save({ folk: { ...strangers(), ...folk } }).folk).toEqual({ ...strangers(), ...folk })
  })
  it('keep what is in the pot, under the lid and in the jar', () => {
    at(11, { knows: [...TAUGHT], stock: { chamomile: 6, valerian: 2, honey: 2 } }, { place: 'workshop' })
    takeIngredient('chamomile', 3)
    for (let i = 0; i < 4; i++) potAddWater()
    potAddCharge()
    potAddExtra('honey')
    potTurnLid()
    const jar = { brew: { ...carefulFever(), ingredient: 'chamomile' as const }, settled: 0.4, tilt: 0.2, poured: 0.3, drawn: 0.1 }
    const brewery = { ...get().brewery, jar }
    expect(save({ brewery }).brewery).toEqual(brewery)
  })
  it('from before Elsa and Marta open, with the level and the silver they had', () => {
    // A game of the last version: it knew only Bram, three potions, and fewer points for each level.
    const old = save({ trade: { ...newMorning({ ...newTrade(5), points: 900, made: 1, coins: 77, owned: ['mortar'] }, 6), count: undefined, knows: undefined, stock: undefined }, folk: { bram: { talks: 4, heard: ['first'] } } })
    expect(old.trade).toMatchObject({ coins: 77, owned: ['mortar'] })
    expect(levelNow(old.trade!)).toBeGreaterThanOrEqual(4)
    expect(old.folk).toMatchObject({ bram: { talks: 4 }, elsa: { talks: 0, heard: [] }, marta: { talks: 0, heard: [] } })
    // And Elsa teaches at once whatever is right for that level.
    expect(lessonsFor(old.trade!).map((l) => l.recipe)).toContain('comfreyBalm')
  })
  it('survive nonsense in the new parts', () => {
    const trade = { ...newMorning({ ...newTrade(7), points: 400, coins: 20 }, 3) }
    const read = (more: object) => save({ trade: { ...trade, ...more } }).trade!
    expect(read({ knows: ['frogs', 'comfreyBalm', 'comfreyBalm'] }).knows).toEqual(['comfreyBalm'])
    expect(read({ stock: { comfreyRoot: 1e9, frogs: 2, honey: -4 } }).stock ?? {}).not.toHaveProperty('frogs')
    for (const id of WARES) expect(stockOf(read({ stock: { [id]: 1e9 } }), id)).toBeLessThanOrEqual(TRADE.shelf)
    expect(read({ rumour: 'nobody' }).rumour).toBeUndefined()
    expect(save({ brewery: { ...newBrewery(), jar: { brew: null, settled: 'much' } } }).brewery.jar).toBeUndefined()
    expect([SAVE_KEY, typeof loadSave]).toEqual([SAVE_KEY, 'function'])
  })
})
