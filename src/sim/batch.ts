/** One brew for several bottles: how many it fills, and how many hours it takes. */
import { BALANCE, type IngredientId, type PotionId } from '../data/balance'
import type { Brew, Portion } from './types'

const { most, enough, moreHours } = BALANCE.batch
const recipeOf = (ingredient: IngredientId) => BALANCE.potions[BALANCE.ingredients[ingredient].potion]
/** A bottle counts when nearly all of it is there. Something always fills one. */
const whole = (share: number): number => Math.max(1, Math.min(most, Math.floor(share + enough)))

/** For how many bottles somebody has measured this out. */
export const batchOf = ({ ingredient, measures }: Pick<Portion, 'ingredient' | 'measures'>): number => whole(measures / recipeOf(ingredient).measures)

/** What a brew fills. In the pot that is the water in it, and from the still what was poured into it. */
export const bottlesOf = ({ vessel, ingredient, measures, water }: Pick<Brew, 'vessel' | 'ingredient' | 'measures' | 'water'>): number =>
  whole(vessel === 'cauldron' ? water / recipeOf(ingredient).water : measures / recipeOf(ingredient).measures)

/** Hours on the clock from the first grain to the cork, to the half hour. A larger batch takes longer, but not as long as one after the other. */
export const hoursFor = (potion: PotionId, bottles: number): number => Math.round(BALANCE.potions[potion].hours * (1 + moreHours * (bottles - 1)) * 2) / 2
