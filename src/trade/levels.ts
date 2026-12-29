/** Points, levels and ranks. Pure: numbers in, numbers out. */
import { TRADE, type Masterpiece, type RankId } from '../data/trade'

const L = TRADE.levels

/** What a level needed before there was anything to learn from Elsa. */
const once = (level: number): number => {
  const steps = Math.max(0, level - 1)
  return steps * L.first + (L.more * steps * (steps - 1)) / 2
}
/** Points in all that a level needs. Level 1 needs none, level 20 needs 10,900. */
export const pointsFor = (level: number): number => once(level) + (L.besides[Math.min(level, 8)] ?? 0)

/** Points from a game that was saved before that: as many as keep him on the same level, and as far on the way to the next. */
export function movedUp(points: number): number {
  let level = 1
  while (level < L.last && points >= once(level + 1)) level++
  const on = (points - once(level)) / (once(level + 1) - once(level))
  return Math.ceil(pointsFor(level) + on * (pointsFor(level + 1) - pointsFor(level)))
}

/** The level that so many points are worth, before anybody asks for a masterpiece. */
export function worth(points: number): number {
  let level = 1
  while (level < L.last && points >= pointsFor(level + 1)) level++
  return level
}

/** `made` counts the masterpieces. Without the next one nobody gets past the end of his rank. The points are kept. */
export const levelOf = (points: number, made: number): number => Math.min(worth(points), (L.ranks[made + 1]?.from ?? L.last + 1) - 1)

export const rankOf = (level: number): RankId => L.ranks.findLast((r) => level >= r.from)!.id

/** The masterpiece that stands between him and the next rank, once his points are enough for it. */
export const dueOf = (points: number, made: number): Masterpiece | null => (worth(points) > levelOf(points, made) ? (L.masterpieces[made] ?? null) : null)

/** What one delivered bottle teaches. */
export const pointsOf = (quality: number, storm: boolean): number => quality + (quality >= 100 ? L.perfect : 0) + (storm ? L.storm : 0)
