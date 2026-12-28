import { BALANCE, type Grade, type IngredientId, type PotionId } from '../data/balance'
import { clamp, ramp } from './maths'
import type { Brew } from './types'

const S = BALANCE.scoring

export type Topic = 'strength' | 'purity' | 'proportions'
export type StrengthReason = 'right' | 'short' | 'cool' | 'coarse' | 'vessel'
export type PurityReason = 'right' | 'hot' | 'cloudy' | 'long' | 'slow' | 'rushed' | 'dregs' | 'vessel'
export type ProportionReason = 'right' | 'thin' | 'thick'

/** `nearly` is there when a part is good, but not yet perfect: it says what the last points are missing. */
export type BrewNote =
  | { about: 'strength'; good: boolean; reason: StrengthReason; nearly?: StrengthReason }
  | { about: 'purity'; good: boolean; reason: PurityReason; nearly?: PurityReason }
  | { about: 'proportions'; good: boolean; reason: ProportionReason; nearly?: ProportionReason }

export interface BrewReport {
  potion: PotionId
  ingredient: IngredientId
  quality: number
  strength: number
  purity: number
  proportions: number
  /** One remark for each of the three parts, in a fixed order. */
  notes: BrewNote[]
}

export function gradeOf(quality: number): Grade {
  const { fair, good, fine, masterful } = BALANCE.grades
  if (quality >= masterful) return 'masterful'
  if (quality >= fine) return 'fine'
  if (quality >= good) return 'good'
  if (quality >= fair) return 'fair'
  return 'poor'
}

/** Natural log of how far the mix is from the recipe. Positive means too thick. */
function ratioError(b: Brew): number {
  const recipe = BALANCE.potions[BALANCE.ingredients[b.ingredient].potion]
  const mixed = b.measures / Math.max(b.water, S.minWater)
  return Math.log(mixed / (recipe.measures / recipe.water))
}

function strengthReason(b: Brew): StrengthReason {
  const { idealGrind, potion } = BALANCE.ingredients[b.ingredient]
  const recipe = BALANCE.potions[potion]
  if (b.vessel !== recipe.vessel) return 'vessel'
  if (b.vessel === 'cauldron' && b.fineness < idealGrind[0] - 0.08) return 'coarse'
  // A pot that never came near its working heat is too cool. One that did just needed longer.
  if (b.record.peak < recipe.idealTemp[0] - 3) return 'cool'
  return 'short'
}

function purityReason(b: Brew): PurityReason {
  if (b.vessel === 'alembic') return b.collected > BALANCE.alembic.tailsAfter + 0.06 && b.carried < 0.35 ? 'dregs' : 'rushed'
  const { residue } = BALANCE.ingredients[b.ingredient].cauldron
  const causes: [PurityReason, number][] = [
    ['hot', b.scorched],
    ['cloudy', b.cloud],
    // Whoever took it off in time and finds it bitter all the same was too slow in getting it strong.
    [b.extracted > S.potStrength[1] + 0.02 ? 'long' : 'slow', b.bitter],
    ['vessel', residue],
  ]
  return causes.reduce((worst, c) => (c[1] > worst[1] ? c : worst))[0]
}

/**
 * From what share of the possible was reached to a score. The last points are the hardest: the nearer to perfect, the more every step
 * of the way counts. How much more is what `strict` says.
 */
const strictly = (share: number, strict: number): number => share / (1 + (1 - share) / strict)

export function scoreBrew(b: Brew): BrewReport {
  const { cauldron, potion, cleanest, strict } = BALANCE.ingredients[b.ingredient]
  const window = b.vessel === 'cauldron' ? S.potStrength : S.stillStrength
  const strength = strictly(ramp(b.extracted, window[0], window[1]), S.strict)

  const residue = b.vessel === 'cauldron' ? cauldron.residue : 0
  const clean = (1 - b.bitter) * (1 - b.scorched) * (1 - b.cloud) * (1 - b.carried) * (1 - residue)
  // A small fault costs little and a larger one more, but only what is really spoiled is of no use to anybody.
  const line = 1 - S.spoiledFrom
  const purity = clean > line ? S.usable + (1 - S.usable) * strictly(ramp(clean, line, cleanest), strict) : S.usable * (clean / line) ** 3

  const error = ratioError(b)
  const beyond = Math.max(0, Math.abs(error) - S.ratioFree)
  const proportions = Math.max(S.ratioFloor, Math.exp(-((beyond / S.ratioWidth) ** 2)))

  // A weighted geometric mean: one part that failed cannot be hidden by the other two.
  const { weights: w } = S
  const quality = strength ** w.strength * purity ** w.purity * proportions ** w.proportions

  // Not rounded up: a hundred is only for what has nothing missing.
  const whole = (x: number): number => Math.floor(clamp(x) * 100 + 0.3)
  const praised = (x: number): boolean => whole(x) >= S.praiseFrom
  /** What is good is praised, and what is wrong is named. What is good but not perfect is praised, and still says what it is missing. */
  const verdict = <R extends string>(x: number, wrong: () => R): { good: boolean; reason: R | 'right'; nearly?: R } =>
    praised(x) ? { good: true, reason: 'right', ...(whole(x) < 100 ? { nearly: wrong() } : {}) } : { good: false, reason: wrong() }
  return {
    potion,
    ingredient: b.ingredient,
    quality: whole(quality),
    strength: whole(strength),
    purity: whole(purity),
    proportions: whole(proportions),
    notes: [
      { about: 'strength', ...verdict(strength, () => strengthReason(b)) },
      { about: 'purity', ...verdict(purity, () => purityReason(b)) },
      { about: 'proportions', ...verdict(proportions, (): ProportionReason => (error > 0 ? 'thick' : 'thin')) },
    ],
  }
}
