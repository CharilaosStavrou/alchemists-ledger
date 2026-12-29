import { TALE } from '../../src/trade/tale'
import { describe, expect, it } from 'vitest'
import { FIRST_POTIONS, isTaught, TAUGHT } from '../../src/data/balance'
import { LETTER_IDS, thingsOf, TRADE, type LetterId } from '../../src/data/trade'
import { lateDays, newMorning, writers } from '../../src/trade/mornings'
import { pointsFor } from '../../src/trade/levels'
import { billFor } from '../../src/trade/pay'
import { mailDay } from '../../src/trade/today'
import { buy, choose, decline, firstDelivery, giveAway, levelNow, mayBuy, newTrade, ordersFor, rankNow, rewardsBetween, sendTo, sendWork, tooGoodFor, tradeOf, wishOf, workNow, type Now, type Trade } from '../../src/trade/trade'

const noon: Now = { part: 'day', storm: false }
const with_ = (...ids: LetterId[]): Trade => ({ ...newTrade(3), day: 5, open: ids.map((id) => ({ id, day: 5, wants: TRADE.letters[id].bottles, sent: [] })) })
const learned = (level: number, made: number): Trade => ({ ...newTrade(11), points: pointsFor(level), made })

describe('pay', () => {
  it('is the price for work that is just good enough, and half as much again for perfect work', () => {
    expect(billFor({ price: 10, least: 60 }, [60], false, 0).total).toBe(10)
    expect(billFor({ price: 10, least: 60 }, [100], false, 0).total).toBe(15)
    expect(billFor({ price: 10, least: 60 }, [60, 80, 100], false, 0)).toMatchObject({ bottles: 30, better: 8, total: 38 })
  })
  it('is a little more at the hour they wished for, and less when it is late, but never less than half', () => {
    const inTime = billFor({ price: 20, least: 50 }, [50], false, 0).total
    expect(billFor({ price: 20, least: 50 }, [50], true, 0).total).toBeGreaterThan(inTime)
    const late = [1, 2, 3, 9].map((days) => billFor({ price: 20, least: 50 }, [50], false, days).total)
    expect(late[0]).toBeLessThan(inTime)
    expect(Math.min(...late)).toBe(inTime / 2)
  })
  it('adds up, line by line', () => {
    for (const id of LETTER_IDS) for (const q of [TRADE.letters[id].least, 91, 100]) for (const days of [0, 1, 4]) {
      const b = billFor(TRADE.letters[id], [q, q], days === 1, days)
      expect(b.bottles + b.better + b.wish + b.late).toBe(b.total)
      expect(b.total).toBeGreaterThan(0)
    }
  })
})

describe('orders', () => {
  it('take only the right potion, and only when it is good enough', () => {
    const t = with_('marta3')
    expect(sendTo(t, 'marta3', { potion: 'fieldTonic', quality: 90 }, noon)).toBeNull()
    expect(sendTo(t, 'marta3', { potion: 'feverDraught', quality: TRADE.letters.marta3.least - 1 }, noon)).toBeNull()
    expect(tooGoodFor(t, { potion: 'feverDraught', quality: TRADE.letters.marta3.least - 1 }).map((o) => o.id)).toEqual(['marta3'])
    expect(sendTo(t, 'marta3', { potion: 'feverDraught', quality: TRADE.letters.marta3.least }, noon)?.answer.kind).toBe('done')
  })
  it('wait in the strongbox until the last bottle is there, and then pay for all of them', () => {
    const one = sendTo(with_('marta6'), 'marta6', { potion: 'rustRemover', quality: 70 }, noon)!
    expect(one.answer).toMatchObject({ kind: 'more', left: 1, points: 70 })
    expect(one.trade.coins).toBe(0)
    const two = sendTo(one.trade, 'marta6', { potion: 'rustRemover', quality: 90 }, noon)!
    expect(two.answer).toMatchObject({ kind: 'done', sent: [70, 90] })
    expect(two.trade).toMatchObject({ points: 160, open: [], past: ['marta6'] })
    expect(two.trade.coins).toBeGreaterThan(TRADE.letters.marta6.price * 2)
    expect(two.trade.book[0]).toMatchObject({ what: 'marta6', pennies: two.trade.coins })
  })
  it('take a whole batch at once, but never more than they asked for', () => {
    const batch = { potion: 'rustRemover', quality: 82, count: 3 } as const
    const all = sendTo(with_('marta6'), 'marta6', batch, noon)!
    expect(all.used).toBe(2)
    expect(all.answer).toMatchObject({ kind: 'done', sent: [82, 82], points: 164 })
    // It pays exactly what the same two bottles would have brought one after the other.
    const one = sendTo(with_('marta6'), 'marta6', { potion: 'rustRemover', quality: 82 }, noon)!
    expect(sendTo(one.trade, 'marta6', { potion: 'rustRemover', quality: 82 }, noon)!.trade).toMatchObject({ coins: all.trade.coins, points: all.trade.points })
    expect(giveAway(with_(), batch, noon)).toMatchObject({ used: 3, trade: { points: 246 } })
  })
  it('pay more at the hour that was wished for', () => {
    const paid = (part: Now['part']) => sendTo(with_('marta3'), 'marta3', { potion: 'feverDraught', quality: 80 }, { part, storm: false })!.trade.coins
    expect(paid('evening')).toBeGreaterThan(paid('day'))
  })
  it('that are late pay less and still teach everything', () => {
    const t = with_('marta3')
    const late = sendTo({ ...t, day: 5 + TRADE.letters.marta3.days }, 'marta3', { potion: 'feverDraught', quality: 80 }, noon)!
    const inTime = sendTo(t, 'marta3', { potion: 'feverDraught', quality: 80 }, noon)!
    expect(late.answer).toMatchObject({ kind: 'done', lateDays: 1 })
    expect(late.trade.coins).toBeLessThan(inTime.trade.coins)
    expect(late.trade.points).toBe(inTime.trade.points)
  })
  it('help him to find the one he has chosen first, and then the one that is due first', () => {
    const t = with_('marta5', 'elsa5', 'bram2')
    const bottle = { potion: 'feverDraught', quality: 95 } as const
    expect(ordersFor(t, bottle).map((o) => o.id)).toEqual(['elsa5', 'bram2', 'marta5'])
    expect(ordersFor(choose(t, 'marta5'), bottle)[0]!.id).toBe('marta5')
    expect(ordersFor(t, bottle, 'bram').map((o) => o.id)).toEqual(['bram2'])
    expect(choose(choose(t, 'marta5'), 'marta5').chosen).toBeNull()
  })
  it('can be turned down until the first bottle is in the box', () => {
    const t = with_('marta6', 'bram4')
    expect(decline(t, 'marta6')).toMatchObject({ past: ['marta6'], coins: 0, points: 0 })
    const begun = sendTo(t, 'marta6', { potion: 'rustRemover', quality: 70 }, noon)!.trade
    expect(decline(begun, 'marta6')).toBe(begun)
  })
  it('leave no bottle without a home: the chapel takes what nobody ordered, for points and no silver', () => {
    const { trade, answer } = giveAway(with_(), { potion: 'fieldTonic', quality: 55 }, noon)
    expect([trade.points, trade.coins, answer.kind]).toEqual([55, 0, 'chapel'])
  })
})

describe('mornings', () => {
  it('begin when the letters come, not at midnight', () => {
    expect([mailDay(8), mailDay(24 + 6.4), mailDay(24 + 6.6), mailDay(31)]).toEqual([0, 0, 1, 1])
  })
  it('bring three orders, always from different people', () => {
    for (let seed = 0; seed < 40; seed++) {
      expect(newMorning(newTrade(seed), 1).open).toHaveLength(3)
      const { open } = newMorning({ ...learned(6, 1), seed }, 1)
      expect(open).toHaveLength(3)
      expect(new Set(open.map((o) => TRADE.letters[o.id].who)).size).toBe(3)
    }
  })
  it('bring the same letters to the same saved game', () => {
    expect(newMorning(newTrade(5), 1)).toEqual(newMorning(newTrade(5), 1))
  })
  it('always leave something that is easy, whatever else is open', () => {
    for (let seed = 0; seed < 60; seed++) {
      let t: Trade = { ...learned(12, 2), seed }
      for (let day = 1; day < 40; day++) {
        t = newMorning(t, day)
        expect(Math.min(...t.open.map((o) => TRADE.letters[o.id].least)), `seed ${seed}, day ${day}`).toBeLessThanOrEqual(TRADE.mornings.easy)
        // He never does the easy one, and always the others.
        for (const o of t.open) if (TRADE.letters[o.id].least > TRADE.mornings.easy) for (let i = 0; i < o.wants; i++) t = sendTo(t, o.id, { potion: TRADE.letters[o.id].potion, quality: 95 }, noon)!.trade
      }
    }
  })
  it('let people write only once they have heard of him', () => {
    expect(writers(1)).toEqual(['marta', 'elsa', 'bram'])
    expect(writers(2)).toContain('tobias')
    expect(writers(3)).toContain('rowan')
    expect(writers(4)).not.toContain('aldous')
    expect(writers(5)).toContain('aldous')
    expect(writers(6)).not.toContain('lord')
    expect(writers(20)).toHaveLength(7)
  })
  it('bring a letter from somebody new on the very next morning', () => {
    for (const [level, made, who] of [[2, 0, 'tobias'], [3, 0, 'rowan'], [5, 1, 'aldous'], [7, 1, 'lord']] as const)
      for (let seed = 0; seed < 20; seed++) {
        const wrote = Object.fromEntries(writers(level - 1).map((p) => [p, 1]))
        expect(newMorning({ ...learned(level, made), seed, day: 1, wrote }, 2).open.map((o) => TRADE.letters[o.id].who)).toContain(who)
      }
  })
  it.each([[[]], [TAUGHT]] as const)('tell each story in its order, and none of them twice, for whoever knows %j', (knows) => {
    let t: Trade = { ...learned(9, 2), knows }
    const read: LetterId[] = []
    for (let day = 1; day < 30; day++) {
      t = newMorning(t, day)
      read.push(...t.open.filter((o) => o.day === day).map((o) => o.id))
      for (const o of t.open) for (let i = 0; i < o.wants; i++) t = sendTo(t, o.id, { potion: TRADE.letters[o.id].potion, quality: 95 }, noon)!.trade
    }
    // Tobias and Rowan have a third thread, which they tell first: the one about the two of them.
    const stories = read.filter((id) => !TRADE.letters[id].usual)
    expect(new Set(stories).size).toBe(stories.length)
    for (const who of writers(9)) {
      // Everybody has two threads: one for the old potions, and one for those that Elsa teaches.
      for (const taught of [false, true, 'tale'] as const) {
        const parts = stories.filter((id) => TRADE.letters[id].who === who && (taught === 'tale' ? TRADE.letters[id].tale === true : !TRADE.letters[id].tale && isTaught(TRADE.letters[id].potion) === taught)).map((id) => (taught === 'tale' ? TALE : LETTER_IDS).indexOf(id))
        expect(parts).toEqual([...parts].sort((a, b) => a - b))
      }
    }
  })
  it('go on for years', () => {
    let t: Trade = learned(20, 4)
    for (let day = 1; day < 400; day++) {
      t = newMorning(t, day)
      expect(t.open.length, `day ${day}`).toBe(3)
      for (const o of t.open) for (let i = 0; i < o.wants; i++) t = sendTo(t, o.id, { potion: TRADE.letters[o.id].potion, quality: 95 }, noon)!.trade
    }
  })
  it('take an order back that nobody has begun, but never one that is in the box', () => {
    const { days } = TRADE.letters.marta6
    const last = 5 + days + TRADE.mornings.patience
    const t = with_('marta6', 'bram4', 'elsa1')
    expect(lateDays(t.open[0]!, 5)).toBe(0)
    expect(newMorning(t, last - 1).gone).not.toContain('marta6')
    const after = newMorning(t, last)
    expect(after.gone).toContain('marta6')
    expect(after.open.map((o) => o.id)).not.toContain('marta6')
    expect(after).toMatchObject({ coins: t.coins, points: t.points })
    const begun = sendTo(t, 'marta6', { potion: 'rustRemover', quality: 70 }, noon)!.trade
    expect(newMorning(begun, last + 20).open.map((o) => o.id)).toContain('marta6')
  })
  it('ask for two bottles instead of three until larger orders come', () => {
    const three = LETTER_IDS.filter((id) => TRADE.letters[id].bottles === 3)
    expect(three.length).toBeGreaterThan(8)
    const past = LETTER_IDS.filter((id) => TRADE.letters[id].who !== 'marta' || Number(id.slice(5)) < 10)
    for (const [level, made, wants] of [[5, 1, 2], [6, 1, 3]] as const) expect(newMorning({ ...learned(level, made), past }, 1).open.find((o) => o.id === 'marta10')?.wants).toBe(wants)
  })
  it('let the nobleman change his mind, and nobody else', () => {
    const t = with_('lord1', 'marta3')
    expect(t.open.map(wishOf)).toEqual(['dawn', 'evening'])
    const next = newMorning(t, 6)
    expect(wishOf(next.open.find((o) => o.id === 'lord1')!)).not.toBe('dawn')
    expect(wishOf(next.open.find((o) => o.id === 'marta3')!)).toBe('evening')
  })
})

describe('masterpieces', () => {
  const asked = (): Trade => newMorning(learned(4, 0), 1)
  const fine = (quality: number) => FIRST_POTIONS.map((potion) => ({ potion, quality }))
  it('are asked for in the morning, once he knows enough', () => {
    expect(newMorning(learned(3, 0), 1).work).toBeNull()
    expect(levelNow(asked())).toBe(3)
    expect(workNow(asked())?.rank).toBe('journeyman')
  })
  it('bring the new rank, and everything he has learned meanwhile', () => {
    let t = asked()
    const kinds: string[] = []
    let risen = null
    for (const bottle of fine(85)) {
      const sent = sendWork(t, bottle, noon)!
      kinds.push(sent.answer.kind)
      ;({ trade: t, risen } = sent)
    }
    expect(kinds).toEqual(['waits', 'waits', 'judged'])
    expect(risen).toEqual({ from: 3, to: 4, rank: 'journeyman' })
    expect([rankNow(t), t.made, t.work]).toEqual(['journeyman', 1, null])
    expect(rewardsBetween(3, 5)).toEqual(['hat', 'aldous'])
  })
  it('cost nothing when they fail: what was good stays, and what he learned as well', () => {
    let t = asked()
    const before = t.points
    for (const bottle of [{ potion: 'feverDraught', quality: 90 }, { potion: 'fieldTonic', quality: 55 }, { potion: 'rustRemover', quality: 95 }] as const) t = sendWork(t, bottle, noon)!.trade
    expect(t.work).toEqual({ good: ['feverDraught', 'rustRemover'], waits: {}, tries: 1 })
    expect([levelNow(t), t.coins, t.points]).toEqual([3, 0, before + 240])
    expect(sendWork(t, { potion: 'feverDraught', quality: 99 }, noon)).toBeNull()
    const again = sendWork(t, { potion: 'fieldTonic', quality: 80 }, noon)!
    expect(again.answer).toMatchObject({ kind: 'judged', accepted: true, verdicts: [{ who: 'elsa', good: true }] })
  })
  it('grow harder, and stay below 100', () => {
    const least = TRADE.levels.masterpieces.map((m) => m.least)
    expect(least).toEqual([...least].sort((a, b) => a - b))
    expect(Math.max(...least)).toBeLessThan(100)
    expect(TRADE.levels.masterpieces.map((m) => m.rank)).toEqual(TRADE.levels.ranks.slice(1).map((r) => r.id))
  })
})

describe('the counters of Bram and Tobias', () => {
  it('sells each thing once, and only for silver that is there', () => {
    const poor = { ...newTrade(), coins: TRADE.things.mortar.price - 1 }
    expect(buy(poor, 'mortar')).toBe(poor)
    const once = buy({ ...poor, coins: 100 }, 'mortar')
    expect(once).toMatchObject({ owned: ['mortar'], coins: 100 - TRADE.things.mortar.price })
    expect(mayBuy(once, 'mortar')).toBe(false)
    expect(buy(once, 'mortar')).toBe(once)
  })
  it('have six things and three, each dearer than the one before', () => {
    for (const [who, n] of [['bram', 6], ['tobias', 3]] as const) {
      const prices = thingsOf(who).map((id) => TRADE.things[id].price)
      expect(prices).toHaveLength(n)
      expect(prices).toEqual([...prices].sort((a, b) => a - b))
    }
  })
})

describe('the first three', () => {
  it('teach as much as any bottle, and bring a little silver once', () => {
    const { trade, pennies } = firstDelivery(newTrade(), { potion: 'feverDraught', quality: 80 }, noon, true)
    expect([trade.points, trade.coins]).toEqual([80, pennies])
    expect(pennies).toBeGreaterThanOrEqual(TRADE.pay.thanks)
    expect(firstDelivery(trade, { potion: 'feverDraught', quality: 90 }, noon, false).trade).toMatchObject({ points: 170, coins: pennies })
  })
  it('are worth the same to somebody who did them before there were orders', () => {
    const sent = FIRST_POTIONS.map((potion) => ({ potion, quality: 88 }))
    let t = newTrade(9)
    for (const bottle of sent) t = firstDelivery(t, bottle, noon, true).trade
    expect(tradeOf(sent, 9)).toEqual(t)
    expect(levelNow(t)).toBe(3)
  })
})
