import { describe, expect, it } from 'vitest'
import { CLOTHES, CLOTHES_IDS } from '../../src/data/clothes'
import { THINGS, TRADE } from '../../src/data/trade'
import { live } from '../play/days'
import { SKILLS } from '../play/hands'

const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]!

/** Thirty days each, for several players with the same hands. `npm run days` prints one of them day by day. */
describe('thirty days', () => {
  const lives = Object.fromEntries(Object.entries(SKILLS).map(([key, skill]) => [key, [1, 2, 3, 4, 5].map((seed) => live(skill, seed))])) as Record<keyof typeof SKILLS, ReturnType<typeof live>[]>

  it('make a Journeyman in about an hour of normal play', () => {
    const minutes = middle(lives.average.map((l) => l.reached[4]!))
    expect(minutes).toBeGreaterThan(48)
    expect(minutes).toBeLessThan(75)
    // Weak hands need longer, and get there as well.
    for (const l of lives.weak) expect(l.reached[4]).toBeLessThan(150)
  })
  it('are full: three or four brews, and the evening has come when they are done', () => {
    for (const l of [...lives.average, ...lives.good]) {
      const days = l.days.slice(1)
      const mean = (f: (d: (typeof days)[number]) => number) => days.reduce((n, d) => n + f(d), 0) / days.length
      expect(mean((d) => d.brews)).toBeGreaterThan(2.8)
      expect(mean((d) => d.brews)).toBeLessThan(4.5)
      expect(mean((d) => d.until)).toBeGreaterThan(17)
      // Never a day with nothing to do after noon.
      expect(days.filter((d) => d.brews < 3).length).toBeLessThanOrEqual(9)
      expect(days.filter((d) => d.brews < 2).length).toBeLessThanOrEqual(1)
    }
  })
  it('have no dead end: everybody learns something in a few days, and earns something in a week', () => {
    for (const all of Object.values(lives))
      for (const { days } of all)
        for (let i = 7; i < days.length; i++) {
          const [then, now] = [days[i - 4]!, days[i]!]
          expect(now.points).toBeGreaterThan(then.points)
          expect(days.slice(i - 6, i + 1).some((d) => d.orders > 0), `day ${i + 1}`).toBe(true)
        }
  })
  it('sell nearly everything on the counter, and it takes most of the month', () => {
    for (const [key, all] of Object.entries(lives))
      for (const { days } of all) {
        const when = days.flatMap((d) => d.bought.map((id) => ({ id, day: d.day })))
        if (key === 'weak') expect(when.length).toBeGreaterThanOrEqual(3)
        else expect(when.length, key).toBeGreaterThanOrEqual(THINGS.length - 2)
        expect(when[0]!.day).toBeLessThanOrEqual(3)
        // Whoever has everything got the last of it late. Whoever has not is still saving for it on the last day.
        if (when.length === THINGS.length) expect(when.at(-1)!.day).toBeGreaterThanOrEqual(20)
        else expect(days.at(-1)!.coins).toBeLessThan(TRADE.things.cauldron.price)
      }
  })
  it('leave something to buy until the last day, and time for clothes and better bottles as well', () => {
    for (const l of [...lives.average, ...lives.good]) {
      const spent = l.days.reduce((n, d) => n + d.bought.length + d.clothes.length, 0)
      const left = THINGS.length + CLOTHES_IDS.filter((id) => CLOTHES[id].price !== undefined).length - spent
      const last = l.days.at(-1)!
      expect(left > 0 || last.coins < 300, `${last.coins} coins`).toBe(true)
      expect(l.days.reduce((n, d) => n + d.clothes.length, 0)).toBeGreaterThanOrEqual(4)
      expect(l.days.reduce((n, d) => n + d.glass, 0)).toBeGreaterThanOrEqual(12)
    }
  })
  it('bring the two together in the second half of the month, by letters alone', () => {
    for (const l of [...lives.average, ...lives.good]) {
      expect(l.together).not.toBeNull()
      expect(l.together!).toBeGreaterThanOrEqual(12)
    }
  })
  it('teach the three recipes one after the other: the first soon, the ink once Brother Aldous has written', () => {
    for (const l of [...lives.average, ...lives.good]) {
      const on = Object.fromEntries(l.days.flatMap((d) => d.learned.map((id) => [id, d]))) as Record<string, (typeof l.days)[number]>
      expect(on.comfreyBalm!.day).toBeLessThanOrEqual(3)
      expect(on.sleepCordial!.day).toBeGreaterThan(on.comfreyBalm!.day)
      expect(on.ironGallInk!.day).toBeGreaterThanOrEqual(on.sleepCordial!.day)
      expect(on.ironGallInk!.day).toBeLessThanOrEqual(12)
      expect(on.ironGallInk!.level).toBeGreaterThanOrEqual(5)
    }
    for (const { days } of lives.weak) expect(days.flatMap((d) => d.learned).length).toBeGreaterThanOrEqual(2)
  })
  it('need silver every week, for herbs and honey as well', () => {
    for (const l of [...lives.average, ...lives.good]) for (const from of [7, 14, 21]) expect(l.days.slice(from, from + 7).reduce((n, d) => n + d.herbs, 0)).toBeGreaterThan(8)
  })
  it('bring no story twice, and a short note again only in the last days', () => {
    for (const all of Object.values(lives)) for (const { letters } of all) expect(letters.length - new Set(letters).size).toBeLessThanOrEqual(6)
  })
})
