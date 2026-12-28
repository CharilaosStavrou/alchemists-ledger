/** What an order pays. */
import { TRADE, type Letter } from '../data/trade'
import { ramp } from '../sim/maths'

const P = TRADE.pay

export interface Bill {
  /** For bottles that are just good enough, and what the better ones earn on top. */
  bottles: number
  better: number
  wish: number
  late: number
  total: number
}

/** Whole pennies in every line, so that they always add up to what is written below them. */
export function billFor({ price, least }: Pick<Letter, 'price' | 'least'>, qualities: readonly number[], kept: boolean, lateDays: number): Bill {
  const bottles = price * qualities.length
  const better = Math.round(qualities.reduce((sum, q) => sum + price * P.better * ramp(q, least, 100), 0))
  const wish = kept ? Math.max(1, Math.round((bottles + better) * P.wish)) : 0
  const late = -Math.round((bottles + better) * Math.min(1 - P.floor, P.late * lateDays))
  return { bottles, better, wish, late, total: Math.max(1, bottles + better + wish + late) }
}
