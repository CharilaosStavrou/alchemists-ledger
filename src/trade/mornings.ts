/**
 * The letters of a morning: who writes, and what. Everything follows from the seed and the day, so a saved game
 * gets the letters it would have got. Each person tells one story after the other, and never two at once.
 */
import { LETTER_IDS, PEOPLE, TRADE, type LetterId, type PersonId } from '../data/trade'
import { dueOf, levelOf } from './levels'
import { laid, newWork, type Order, type Trade } from './trade'

const M = TRADE.mornings
const letter = (id: LetterId) => TRADE.letters[id]

const STORIES = Object.fromEntries(PEOPLE.map((who) => [who, LETTER_IDS.filter((id) => letter(id).who === who && !letter(id).usual)])) as Record<PersonId, LetterId[]>
const USUAL = Object.fromEntries(PEOPLE.map((who) => [who, LETTER_IDS.filter((id) => letter(id).who === who && letter(id).usual)])) as Record<PersonId, LetterId[]>

/** Marta, Elsa and Bram write from the beginning. The others need to have heard of him. */
export function writers(level: number): PersonId[] {
  const known = new Set<PersonId>(['marta', 'elsa', 'bram'])
  for (const [from, reward] of Object.entries(TRADE.levels.rewards)) if (level >= Number(from) && (PEOPLE as readonly string[]).includes(reward)) known.add(reward as PersonId)
  return PEOPLE.filter((p) => known.has(p))
}

/** A number from 0 to 1 that is always the same for the same morning and person. */
function drawn(seed: number, day: number, salt: number): number {
  let a = (Math.imul(seed, 0x9e3779b1) + Math.imul(day + 1, 0x85ebca6b) + Math.imul(salt + 1, 0xc2b2ae35)) | 0
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d)
  a = Math.imul(a ^ (a >>> 12), 0x297a2d39)
  return ((a ^ (a >>> 15)) >>> 0) / 4294967296
}

/** What somebody would write next: the next part of the story, or, when it is told, a short note that has not come for the longest time. */
function nextOf(t: Trade, who: PersonId): LetterId | null {
  const story = STORIES[who].find((id) => !t.past.includes(id) && !t.open.some((o) => o.id === id))
  if (story) return story
  const age = (id: LetterId) => t.past.lastIndexOf(id)
  return USUAL[who].reduce<LetterId | null>((best, id) => (best === null || age(id) < age(best) ? id : best), null)
}

/** Days that an order is late today. 0 while there is still time. */
export const lateDays = (o: Pick<Order, 'id' | 'day'>, today: number): number => Math.max(0, today - (o.day + letter(o.id).days) + 1)

const isEasy = (id: LetterId): boolean => letter(id).least <= M.easy

/** A new morning: what nobody has begun and is long overdue goes back, and the free places on the desk are filled. */
export function newMorning(t: Trade, day: number): Trade {
  const gone = t.open.filter((o) => o.sent.length === 0 && lateDays(o, day) > M.patience)
  const open = t.open.filter((o) => !gone.includes(o))
  const past = laid(t.past, ...gone.map((o) => o.id))
  const wrote = { ...t.wrote }
  const level = levelOf(t.points, t.made)
  const larger = Object.entries(TRADE.levels.rewards).some(([from, reward]) => reward === 'larger' && level >= Number(from))
  const wanted = level < M.openFrom ? M.first : M.open

  while (open.length < wanted) {
    const now: Trade = { ...t, open, past }
    const last = past.length > 0 ? letter(past.at(-1)!).potion : null
    const free = writers(level).filter((who) => !open.some((o) => letter(o.id).who === who) && !(who === 'lord' && day - (wrote.lord ?? -99) < M.peace))
    const easyLeft = open.some((o) => isEasy(o.id)) || open.length + 1 < wanted
    let best: { id: LetterId; score: number } | null = null
    for (const who of free) {
      const id = nextOf(now, who)
      if (!id) continue
      const { potion } = letter(id)
      const since = wrote[who] === undefined ? 30 : day - wrote[who]
      // Whoever was quiet for longest writes first, somebody new before everybody, and seldom two for the same potion.
      const score = Math.min(since, 9) + (wrote[who] === undefined ? 20 : 0) + drawn(t.seed, day, PEOPLE.indexOf(who)) * 2.5 - open.filter((o) => letter(o.id).potion === potion).length * 4 - (last === potion ? 1 : 0) + (!easyLeft && isEasy(id) ? 100 : 0)
      if (!best || score > best.score) best = { id, score }
    }
    if (!best) break
    const { bottles, who } = letter(best.id)
    open.push({ id: best.id, day, wants: larger ? bottles : Math.min(2, bottles), sent: [] })
    wrote[who] = day
  }
  const added = open.length > t.open.length - gone.length
  // Whoever knows enough for the next rank is asked for a masterpiece.
  const work = t.work ?? (dueOf(t.points, t.made) ? newWork() : null)
  // The nobleman sleeps badly, and in the morning he wants it at another hour.
  const moody = open.map((o) => (letter(o.id).who === 'lord' && o.day < day ? { ...o, whims: (o.whims ?? 0) + 1 } : o))
  return { ...t, open: moody, past, wrote, day, work, gone: gone.map((o) => o.id), unread: added || work !== t.work || t.unread, chosen: moody.some((o) => o.id === t.chosen) ? t.chosen : null }
}
