import { BALANCE } from '../data/balance'
import { clamp } from './maths'
import type { Portion } from './types'

/** Works the pestle. `work` is how hard, 0 to 1. */
export function grind(p: Portion, work: number, dt: number): Portion {
  const rate = BALANCE.ingredients[p.ingredient].grindRate
  if (rate === 0 || work <= 0) return p
  const gain = rate * clamp(work) * (1 - BALANCE.mortar.slowdown * p.fineness) * dt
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
