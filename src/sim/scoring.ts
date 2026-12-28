import { BALANCE, type ExtraId, type Grade, type IngredientId, type PotionId } from '../data/balance'
import { inkOf, lumpsOf } from './craft'
import { clamp, ramp } from './maths'
import type { Brew } from './types'

const S = BALANCE.scoring

export type Topic = 'strength' | 'purity' | 'proportions'
export type StrengthReason = 'right' | 'short' | 'cool' | 'coarse' | 'vessel' | 'solid' | 'scent' | 'left' | 'pale'
export type PurityReason = 'right' | 'hot' | 'cloudy' | 'long' | 'slow' | 'rushed' | 'dregs' | 'vessel' | 'lumpy' | 'runny' | 'froth' | 'unsettled' | 'stirredUp' | 'harsh' | 'clots'
export type ProportionReason = 'right' | 'thin' | 'thick' | 'little' | 'much'

/** `nearly` is there when a part is good, but not yet perfect: it says what the last points are missing. */
export type BrewNote =
  | { about: 'strength'; good: boolean; reason: StrengthReason; nearly?: StrengthReason }
  | { about: 'purity'; good: boolean; reason: PurityReason; nearly?: PurityReason }
  /** `of` is what there was too little or too much of, when it was not the water. */
  | { about: 'proportions'; good: boolean; reason: ProportionReason; nearly?: ProportionReason; of?: ExtraId }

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

/** The one thing besides water that is furthest from the recipe, as a natural log of the ratio. Nothing at all counts as a tenth of it. */
function extraError(b: Brew): { of: ExtraId; error: number } | null {
  const { extras } = BALANCE.potions[BALANCE.ingredients[b.ingredient].potion]
  if (!extras) return null
  const bottles = b.water / BALANCE.potions[BALANCE.ingredients[b.ingredient].potion].water
  return (Object.entries(extras) as [ExtraId, number][])
    .map(([of, one]) => ({ of, error: Math.log(Math.max(0.1, (b.craft?.added[of] ?? 0) / (one * Math.max(bottles, 0.25)))) }))
    .reduce((worst, e) => (Math.abs(e.error) > Math.abs(worst.error) ? e : worst))
}

/** How much of what the pot has drawn out reaches whoever drinks it, rubs it on or writes with it. Each share with the reason when it is small. */
function shares(b: Brew): [StrengthReason, number][] {
  const c = b.craft
  if (!c) return []
  const { potion } = BALANCE.ingredients[b.ingredient]
  if (potion === 'comfreyBalm') return [['solid', 0.25 + 0.75 * c.melted]]
  if (potion === 'sleepCordial') return [['scent', 1 - c.lost], ['left', b.poured === undefined ? 1 : Math.min(1, b.poured / BALANCE.jar.enough)]]
  return [['pale', inkOf(b).black]]
}
const reaches = (b: Brew): number => b.extracted * shares(b).reduce((all, [, share]) => all * share, 1)

function strengthReason(b: Brew): StrengthReason {
  const { idealGrind, potion } = BALANCE.ingredients[b.ingredient]
  const recipe = BALANCE.potions[potion]
  if (b.vessel !== recipe.vessel) return 'vessel'
  // What was drawn out and then lost is named first, when that was more than what stayed in the pot.
  const worst = shares(b).reduce<[StrengthReason, number]>((w, x) => (x[1] < w[1] ? x : w), ['right', 1])
  if (worst[1] < 0.985 && worst[1] < b.extracted / S.potStrength[1]) return worst[0]
  if (b.vessel === 'cauldron' && b.fineness < idealGrind[0] - 0.08) return 'coarse'
  // A pot that never came near its working heat is too cool. One that did just needed longer.
  if (b.record.peak < recipe.idealTemp[0] - 3) return 'cool'
  return 'short'
}

/** Why it is not clear. What floats in it always would have sunk in the settling jar. */
function cloudCauses(b: Brew): [PurityReason, number][] {
  const { floats } = BALANCE.ingredients[b.ingredient].cauldron
  if (floats === undefined) return [['cloudy', b.cloud]]
  if (b.poured === undefined) return b.cloud > floats * 1.2 ? [['cloudy', b.cloud]] : [['unsettled', b.cloud]]
  return [[(b.poured > BALANCE.jar.nearly[1] ? 'dregs' : 'stirredUp') as PurityReason, b.cloud]]
}

const craftCauses = (b: Brew): [PurityReason, number][] => {
  const c = b.craft
  if (!c) return []
  const { potion } = BALANCE.ingredients[b.ingredient]
  if (potion === 'comfreyBalm') {
    const later = lumpsOf(c) - c.lumps
    return [[later > c.lumps ? 'runny' : 'lumpy', lumpsOf(c)], ['froth', c.froth]]
  }
  return potion === 'ironGallInk' ? [['harsh', inkOf(b).harsh], ['clots', c.clots]] : []
}
/** Everything that Elsa's recipes can spoil besides heat and time, as a share that is still clean. */
const cleanCraft = (b: Brew): number => (b.craft ? craftCauses(b).reduce((clean, [, spoiled]) => clean * (1 - spoiled), 1) : 1)

function purityReason(b: Brew): PurityReason {
  if (b.vessel === 'alembic') return b.collected > BALANCE.alembic.tailsAfter + 0.06 && b.carried < 0.35 ? 'dregs' : 'rushed'
  const { residue } = BALANCE.ingredients[b.ingredient].cauldron
  const causes: [PurityReason, number][] = [
    ['hot', b.scorched],
    ...cloudCauses(b),
    ...craftCauses(b),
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
  const strength = strictly(ramp(reaches(b), window[0], window[1]), S.strict)

  const residue = b.vessel === 'cauldron' ? cauldron.residue : 0
  const clean = (1 - b.bitter) * (1 - b.scorched) * (1 - b.cloud) * (1 - b.carried) * (1 - residue) * cleanCraft(b)
  // A small fault costs little and a larger one more, but only what is really spoiled is of no use to anybody.
  const line = 1 - S.spoiledFrom
  const purity = clean > line ? S.usable + (1 - S.usable) * strictly(ramp(clean, line, cleanest), strict) : S.usable * (clean / line) ** 3

  const error = ratioError(b)
  const extra = extraError(b)
  // Of water and of everything else, what is furthest off counts.
  const further = extra !== null && Math.abs(extra.error) > Math.abs(error)
  const beyond = Math.max(0, Math.abs(further ? extra.error : error) - S.ratioFree)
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
      { about: 'proportions', ...verdict(proportions, (): ProportionReason => (further ? (extra.error > 0 ? 'much' : 'little') : error > 0 ? 'thick' : 'thin')), ...(further && proportions < 1 ? { of: extra.of } : {}) },
    ],
  }
}
