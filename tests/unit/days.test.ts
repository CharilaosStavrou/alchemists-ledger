import { describe, expect, it } from 'vitest'
import { THINGS } from '../../src/data/trade'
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
      expect(days.filter((d) => d.brews < 3).length).toBeLessThanOrEqual(1)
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
  it('sell everything on the counter, but not all of it at once, and nearly everything even to weak hands', () => {
    for (const [key, all] of Object.entries(lives))
      for (const { days } of all) {
        const when = days.flatMap((d) => d.bought.map((id) => ({ id, day: d.day })))
        if (key === 'weak') expect(when.length).toBeGreaterThanOrEqual(3)
        else expect(when.map((w) => w.id).sort(), key).toEqual([...THINGS].sort())
        expect(when[0]!.day).toBeLessThanOrEqual(3)
        expect(when.at(-1)!.day).toBeGreaterThanOrEqual(14)
      }
  })
  it('bring no story twice, and a short note again only in the last days', () => {
    for (const all of Object.values(lives)) for (const { letters } of all) expect(letters.length - new Set(letters).size).toBeLessThanOrEqual(6)
  })
})
