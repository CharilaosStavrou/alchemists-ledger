/** What the people outside say. What each of them talks about is in a file of its own. Here is what they have in common. */
import type { Grade, TaughtId } from '../../data/balance'
import type { LetterId } from '../../data/trade'
import type { DayPart } from '../../sim/day'
import type { Weather } from '../../sim/weather'
import { bramSays, LINES as BRAM } from './bram/words'
import { elsaSays, LINES as ELSA } from './elsa/words'
import { LINES as MARTA, martaSays } from './marta/words'
import { LINES as ROWAN, rowanSays } from './rowan/words'
import { LINES as TOBIAS, tobiasSays } from './tobias/words'

export const VILLAGERS = ['bram', 'elsa', 'marta', 'tobias', 'rowan'] as const
export type VillagerId = (typeof VILLAGERS)[number]
export const LINES = { bram: BRAM, elsa: ELSA, marta: MARTA, tobias: TOBIAS, rowan: ROWAN } as const
export type LinesOf<W extends VillagerId> = (typeof LINES)[W][number]
export type LineId = LinesOf<VillagerId>

/** What Marta has heard: how tomorrow will be, and who will write next. */
export interface Gossip {
  weather: Weather
  early: boolean
  late: boolean
  next: LetterId | null
}

export interface Moment {
  who: VillagerId
  part: DayPart
  weather: Weather
  /** The stones are still wet from rain that has stopped. */
  wet: boolean
  /** How good the bottle was that they asked for in their first letter, or null when none has come. Below fair they still wait for a better one. */
  got: Grade | null
  /** The alchemist holds a bottle right now that they have asked for. */
  carried: boolean
  /** Which of the first three requests are done. */
  fever: boolean
  tonic: boolean
  rust: boolean
  /** How often the two have talked. */
  talks: number
  /** Something lies on the counter that the alchemist can use, and has the silver for. */
  counter?: boolean
  /** The alchemist wears the hat of a Journeyman. */
  hat?: boolean
  /** Letters of this person that were answered. */
  letters?: readonly LetterId[]
  /** Recipes that he has learned. */
  knows?: readonly TaughtId[]
  gossip?: Gossip
  /** What he wears that Rowan has made, and that he did not have in the beginning. */
  dressed?: readonly ('hat' | 'robe' | 'apron' | 'gloves' | 'cloak')[]
  /** Rowan wears the spectacles. */
  together?: boolean
}

/** What they say now. `heard` is what this person said before, oldest first. */
export function conversation(m: Moment, heard: readonly LineId[]): LineId[] {
  if (m.who === 'elsa') return elsaSays(m, heard as readonly LinesOf<'elsa'>[])
  if (m.who === 'marta') return martaSays(m, heard as readonly LinesOf<'marta'>[])
  if (m.who === 'tobias') return tobiasSays(m, heard as readonly LinesOf<'tobias'>[])
  if (m.who === 'rowan') return rowanSays(m, heard as readonly LinesOf<'rowan'>[])
  return bramSays(m, heard as readonly LinesOf<'bram'>[])
}

/** How much of what was said is remembered. */
export const REMEMBERED = 40
