import type { GlassId } from '../data/trade'
import type { BrewReport } from '../sim/scoring'
import type { Brew, Portion } from '../sim/types'

/** What the alchemist is carrying. One thing at a time. */
export type Hand = { kind: 'ingredient'; portion: Portion } | { kind: 'brew'; brew: Brew } | { kind: 'bottle'; brew: Brew; report: BrewReport; /** How many of this brew. One, when nothing is said. */ count?: number; /** A finer bottle from Tobias. Plain, when nothing is said. */ glass?: GlassId } | null
