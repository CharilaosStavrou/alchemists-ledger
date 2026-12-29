/** What an order pays. */
import { type GlassId, TRADE, type Letter } from '../data/trade'
import { ramp } from '../sim/maths'

const P = TRADE.pay

export interface Bill {
  /** For bottles that are just good enough, and what the better ones earn on top. */
  bottles: number
  better: number
  wish: number
  /** For a finer bottle. */
  glass: number
  late: number
  total: number
}

/** Whole pennies in every line, so that they always add up to what is written below them. */
/** What people add for the glass itself: clear glass pleases everybody, dark glass those whose bottle stands in the light. Never less than a penny each. */
export const glassPays = ({ price, dark }: Pick<Letter, 'price' | 'dark'>, glass: GlassId | undefined): number => {
  const share = glass === 'darkGlass' ? (dark ? P.dark : 0) : glass === 'clearGlass' ? P.clear : 0
  return share > 0 ? Math.max(1, Math.round(price * share)) : 0
}

export function billFor({ price, least, dark }: Pick<Letter, 'price' | 'least' | 'dark'>, qualities: readonly number[], kept: boolean, lateDays: number, glasses: readonly (GlassId | undefined)[] = []): Bill {
  const bottles = price * qualities.length
  const better = Math.round(qualities.reduce((sum, q) => sum + price * P.better * ramp(q, least, 100), 0))
  const wish = kept ? Math.max(1, Math.round((bottles + better) * P.wish)) : 0
  const glass = glasses.reduce((sum, g) => sum + glassPays({ price, ...(dark ? { dark } : {}) }, g), 0)
  const late = -Math.round((bottles + better) * Math.min(1 - P.floor, P.late * lateDays))
  return { bottles, better, wish, glass, late, total: Math.max(1, bottles + better + wish + glass + late) }
}
