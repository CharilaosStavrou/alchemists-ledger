import { BALANCE } from '../data/balance'
import { TRADE } from '../data/trade'
import { BARE, type Gear } from './gear'
import { clamp } from './maths'
import type { Portion } from './types'

/** Works the pestle. `work` is how hard, 0 to 1. */
export function grind(p: Portion, work: number, dt: number, gear: Gear = BARE): Portion {
  const { grindRate: rate, idealGrind } = BALANCE.ingredients[p.ingredient]
  if (rate === 0 || work <= 0) return p
  // The heavy one falls by its own weight. Once the grain is right there is little left for it to break.
  const weight = !gear.mortar ? 1 : p.fineness < idealGrind[0] ? TRADE.things.mortar.before : TRADE.things.mortar.within
  // More than a few handfuls lie on top of each other, and the pestle reaches only some of them.
  const heap = Math.max(1, p.measures / BALANCE.batch.from) ** -BALANCE.batch.grind
  const gain = rate * weight * heap * clamp(work) * (1 - BALANCE.mortar.slowdown * p.fineness) * dt
  return { ...p, fineness: clamp(p.fineness + gain) }
}

export type GrindWord = 'whole' | 'coarse' | 'medium' | 'fine' | 'dust'
export const GRIND_WORDS: readonly GrindWord[] = ['whole', 'coarse', 'medium', 'fine', 'dust']

export function grindWord(fineness: number): GrindWord {
  if (fineness < 0.12) return 'whole'
  if (fineness < 0.47) return 'coarse'
  if (fineness < 0.67) return 'medium'
  if (fineness < 0.9) return 'fine'
  return 'dust'
}
