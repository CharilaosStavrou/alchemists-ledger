/** Whole brews by human hands, see tests/play/hands.ts: careless ones, average ones and very good ones, with everything Bram sells and without. */
import { describe, expect, it } from 'vitest'
import { BALANCE, isTaught, POTION_IDS } from '../../src/data/balance'
import { THINGS, type ThingId } from '../../src/data/trade'
import { gearOf } from '../../src/sim/gear'
import { scoreBrew } from '../../src/sim/scoring'
import { brewOne, dice, SKILLS } from '../play/hands'

const PLAYERS = Object.values(SKILLS)
const BREWS = 170
/** The same dice for everybody, so that luck cannot decide between two ways. */
const brews = (potion: (typeof POTION_IDS)[number], skill: (typeof PLAYERS)[number], owned: readonly ThingId[], bottles: number) =>
  Array.from({ length: BREWS }, (_, i) => brewOne(potion, skill, dice(i * 7 + 3), gearOf(owned), undefined, bottles))
const mean = (list: readonly { quality: number }[]) => list.reduce((n, b) => n + b.quality, 0) / list.length

const WAYS: [string, readonly ThingId[]][] = [['bare hands', []], ['the long coil', ['coil']], ['everything from the counter', THINGS]]

describe.each(PLAYERS.map((p) => [p.name, p] as const))('a %s player', (name, skill) => {
  for (const potion of POTION_IDS)
    for (const [what, owned] of WAYS) {
      if (what === 'the long coil' && potion !== 'rustRemover') continue
      it(`finds every larger batch of ${potion} a little harder, with ${what}`, () => {
        const [one, two, three] = [1, 2, 3].map((n) => brews(potion, skill, owned, n))
        // For a very good player with all that money can buy, hardly anything is left that could go wrong. There a tenth of a point is chance.
        const chance = mean(two!) > 97 ? 0.15 : 0
        expect(mean(two!)).toBeLessThan(mean(one!) + chance)
        expect(mean(three!)).toBeLessThan(mean(two!) + chance)
        // A little: nobody is punished for daring.
        expect(mean(one!) - mean(three!)).toBeLessThan(name === 'very good' ? 9 : 16)
        // Below what anybody could use is only what is really lost, and that is rare. The label says so.
        const lost = [...one!, ...two!, ...three!].filter((b) => b.quality < BALANCE.acceptFrom)
        expect(lost.length / (3 * BREWS)).toBeLessThan(0.06)
        for (const { brew } of lost) {
          // With the recipes of Elsa there is more that can go wrong. Whatever it was stands on the label.
          if (isTaught(potion)) {
            expect(scoreBrew(brew).notes.some((n) => !n.good)).toBe(true)
            continue
          }
          const spoiled = 1 - (1 - brew.bitter) * (1 - brew.scorched) * (1 - brew.cloud) * (1 - brew.carried)
          expect(spoiled).toBeGreaterThan(BALANCE.scoring.spoiledFrom - 0.02)
          expect(scoreBrew(brew).notes.find((n) => n.about === 'purity')).toMatchObject({ good: false, reason: brew.vessel === 'alembic' ? 'rushed' : 'hot' })
        }
      }, 30_000)
    }
})

describe('a hundred', () => {
  it('is rare, even for very good hands', () => {
    const all = POTION_IDS.flatMap((p) => brews(p, SKILLS.good, [], 1))
    expect(all.filter((b) => b.quality === 100).length / all.length).toBeLessThan(0.04)
  })
})
