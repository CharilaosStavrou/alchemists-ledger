/**
 * The story of the spectacles, the swan and the blue. It is told in the letters of Tobias and Rowan, and it ends in the square: once he
 * has delivered enough to both of them, and each has written the letter that leads there, Rowan wears the spectacles.
 */
import { LETTER_IDS, type LetterId, type PersonId, TRADE } from '../data/trade'
import type { Trade } from './trade'

const T = TRADE.tale
/** How many letters of somebody were answered with a bottle. In older saves nobody counted: there it is the pile of letters that are done with. */
export const servedTo = (t: Pick<Trade, 'past' | 'served'>, who: PersonId): number => t.served?.[who] ?? t.past.filter((id) => TRADE.letters[id].who === who).length

export const together = (t: Pick<Trade, 'past' | 'served'>): boolean => T.last.every((id) => t.past.includes(id)) && T.who.every((who) => servedTo(t, who) >= T.enough)

/** A letter may wait for another one, and a few only make sense before or after that day. */
export function mayCome(t: Pick<Trade, 'past' | 'served'>, id: LetterId): boolean {
  const { after, when } = TRADE.letters[id]
  if (after && !t.past.includes(after as LetterId)) return false
  return !when || (when === 'after') === together(t)
}
/** Letters that tell the story, in their order. They come before what else the two have to say. */
export const TALE: readonly LetterId[] = (() => {
  const out: LetterId[] = []
  // Some of them were written long before others that now come first.
  for (let left = LETTER_IDS.filter((id) => TRADE.letters[id].tale); left.length; ) {
    const next = left.find((id) => !left.includes(TRADE.letters[id].after as LetterId))!
    out.push(next)
    left = left.filter((id) => id !== next)
  }
  return out
})()
