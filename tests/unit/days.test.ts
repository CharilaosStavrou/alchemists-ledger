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
    expect(minutes).toBeGreaterThan(40)
    expect(minutes).toBeLessThan(70)
    // Weak hands need longer, and get there as well.
    for (const l of lives.weak) expect(l.reached[4]).toBeLessThan(120)
  })
  it('have no dead end: everybody learns something and earns something every few days', () => {
    for (const all of Object.values(lives))
      for (const { days } of all)
        for (let i = 4; i < days.length; i++) {
          const [then, now] = [days[i - 4]!, days[i]!]
          expect(now.points).toBeGreaterThan(then.points)
          expect(days.slice(i - 3, i + 1).some((d) => d.orders > 0), `day ${i + 1}`).toBe(true)
        }
  })
  it('sell everything on the counter to everybody, and not all of it at once', () => {
    for (const [key, all] of Object.entries(lives))
      for (const { days } of all) {
        const when = days.flatMap((d) => d.bought.map((id) => ({ id, day: d.day })))
        expect(when.map((w) => w.id).sort(), key).toEqual([...THINGS].sort())
        expect(when[0]!.day).toBeLessThanOrEqual(3)
        expect(when.at(-1)!.day).toBeGreaterThanOrEqual(14)
      }
  })
  it('bring no story twice, and hardly a short note', () => {
    for (const all of Object.values(lives)) for (const { letters } of all) expect(letters.length - new Set(letters).size).toBeLessThanOrEqual(3)
  })
})
