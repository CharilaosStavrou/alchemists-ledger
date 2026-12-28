import { describe, expect, it } from 'vitest'
import { BALANCE, FIRST_POTIONS, isTaught, type PotionId, TAUGHT } from '../../src/data/balance'
import { LETTER_IDS, PEOPLE, TRADE } from '../../src/data/trade'
import { letters, manners, masterpieces, whims } from '../../src/i18n/letters'
import { WHIMS } from '../../src/trade/trade'

const stories = LETTER_IDS.filter((id) => !TRADE.letters[id].usual)
const words = (s: string) => s.toLowerCase().match(/[a-z']+/g) ?? []
/** Every run of so many words. */
const runs = (s: string, n: number) => words(s).flatMap((_, i, all) => (i + n <= all.length ? [all.slice(i, i + n).join(' ')] : []))

describe('the letters', () => {
  it('are more than forty stories, from seven people', () => {
    expect(stories.length).toBeGreaterThanOrEqual(80)
    for (const who of PEOPLE) expect(stories.filter((id) => TRADE.letters[id].who === who).length, who).toBeGreaterThanOrEqual(6)
  })
  it('do not repeat one another', () => {
    const seen = new Map<string, string>()
    for (const id of LETTER_IDS)
      for (const text of Object.values(letters[id])) {
        for (const run of new Set(runs(text, 7))) {
          expect(seen.get(run) ?? id, `"${run}"`).toBe(id)
          seen.set(run, id)
        }
      }
    // Nor do two of them begin the same way.
    const first = LETTER_IDS.map((id) => words(letters[id].letter).slice(0, 4).join(' '))
    expect(new Set(first).size).toBe(first.length)
  })
  it('fit on their page, and are written with letters that the typeface has', () => {
    const all = [...LETTER_IDS.flatMap((id) => Object.values(letters[id])), ...whims, ...PEOPLE.flatMap((p) => [...manners[p].late, manners[p].kept, manners[p].gone]), ...Object.values(masterpieces).flatMap((m) => Object.values(m))]
    for (const text of all) {
      expect(text).toMatch(/^[\x20-\x7e]+$/)
      expect(text).not.toMatch(/[_*#]| {2}/)
      expect(text.length, text).toBeLessThanOrEqual(330)
    }
    for (const id of LETTER_IDS) expect(Math.max(letters[id].thanks.length, letters[id].best.length), id).toBeLessThanOrEqual(240)
  })
  it('say nothing about a number of bottles that may be another one', () => {
    for (const id of LETTER_IDS) if (TRADE.letters[id].bottles > 1) expect(letters[id].letter, id).not.toMatch(/\b(one|two|three|a) (more )?bottles?\b/i)
  })
  it('ask for each of the three old potions about equally, for each new one often enough, and for different things', () => {
    const asks = (potion: PotionId) => stories.filter((id) => TRADE.letters[id].potion === potion).length
    for (const potion of FIRST_POTIONS) expect(asks(potion), potion).toBeGreaterThan(stories.length / 6)
    for (const potion of TAUGHT) expect(asks(potion), potion).toBeGreaterThanOrEqual(12)
    // Everybody who writes also writes for something new.
    for (const who of PEOPLE) expect(stories.some((id) => TRADE.letters[id].who === who && isTaught(TRADE.letters[id].potion)), who).toBe(true)
    expect(new Set(stories.map((id) => TRADE.letters[id].bottles)).size).toBe(3)
    expect(new Set(stories.flatMap((id) => TRADE.letters[id].wish ?? [])).size).toBe(5)
    expect(new Set(stories.map((id) => TRADE.letters[id].least)).size).toBeGreaterThan(5)
    for (const id of LETTER_IDS) expect(TRADE.letters[id].least).toBeGreaterThanOrEqual(BALANCE.acceptFrom)
  })
  it('begin gently: the first letter of each of the first three can be done by anybody', () => {
    for (const id of ['marta1', 'elsa1', 'bram1', 'tobias1', 'rowan1', 'aldous1'] as const) expect(TRADE.letters[id]).toMatchObject({ bottles: 1 })
    // Soon after that somebody asks for two, and so he learns what a larger batch is good for.
    expect(['marta2', 'bram2', 'tobias2'].map((id) => TRADE.letters[id as 'marta2'].bottles)).toEqual([2, 2, 2])
    for (const id of stories) if (/^(marta|elsa|bram|tobias|rowan|aldous)[1-3]$/.test(id)) expect(TRADE.letters[id].least).toBeLessThanOrEqual(TRADE.mornings.easy)
  })
  it('have a reason ready for every hour the nobleman thinks of', () => {
    expect(whims).toHaveLength(WHIMS.length)
  })
})
