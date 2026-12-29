/**
 * The letters of a morning: who writes, and what. Everything follows from the seed and the day, so a saved game
 * gets the letters it would have got. Each person tells one story after the other, and never two at once. What needs a recipe
 * of Elsa is a thread of its own, and goes on only once he can make it.
 */
import { isTaught } from '../data/balance'
import { LETTER_IDS, PEOPLE, TRADE, type LetterId, type PersonId } from '../data/trade'
import { dueOf, levelOf } from './levels'
import { mayCome, TALE } from './tale'
import { knows, laid, newWork, type Order, type Trade } from './trade'

const M = TRADE.mornings
const letter = (id: LetterId) => TRADE.letters[id]
const tells = new Set(TALE)

const pick = (usual: boolean, taught: boolean) =>
  Object.fromEntries(PEOPLE.map((who) => [who, LETTER_IDS.filter((id) => letter(id).who === who && !tells.has(id) && (letter(id).usual ?? false) === usual && isTaught(letter(id).potion) === taught)])) as Record<PersonId, LetterId[]>
/** Two threads of a story for everybody: with the three old potions, and with those that he learns from Elsa. And one that only Tobias and Rowan have, see tale.ts. */
const THREADS = [Object.fromEntries(PEOPLE.map((who) => [who, TALE.filter((id) => letter(id).who === who)])) as Record<PersonId, LetterId[]>, pick(false, false), pick(false, true)] as const
const USUAL = PEOPLE.reduce((all, who) => ({ ...all, [who]: [...pick(true, false)[who], ...pick(true, true)[who]] }), {} as Record<PersonId, LetterId[]>)
/** Somebody may ask for what he cannot make yet, if the letter itself leads him to it. */
const LEADS = new Set<LetterId>(TRADE.lessons.flatMap((l) => l.after ?? []))
const leadsFrom = (id: LetterId): number => TRADE.lessons.find((l) => l.after === id)?.level ?? 0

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

/** What somebody would write next: the next part of each thread, or, when both are told, a short note that has not come for the longest time. */
function nextOf(t: Trade, who: PersonId, level: number): LetterId[] {
  const may = (id: LetterId) => knows(t, letter(id).potion) || (LEADS.has(id) && level >= leadsFrom(id))
  const stories = THREADS.flatMap((thread) => thread[who].find((id) => !t.past.includes(id) && !t.open.some((o) => o.id === id) && mayCome(t, id)) ?? []).filter(may)
  if (stories.length > 0) return stories
  const age = (id: LetterId) => t.past.lastIndexOf(id)
  const oldest = USUAL[who].filter(may).reduce<LetterId | null>((best, id) => (best === null || age(id) < age(best) ? id : best), null)
  return oldest ? [oldest] : []
}

/** Days that an order is late today. 0 while there is still time. */
export const lateDays = (o: Pick<Order, 'id' | 'day'>, today: number): number => Math.max(0, today - (o.day + letter(o.id).days) + 1)

const isEasy = (id: LetterId): boolean => letter(id).least <= M.easy
/** So many of the last letters are remembered when somebody new writes. */
const FRESH = 4

/** A new morning: what nobody has begun and is long overdue goes back, and the free places on the desk are filled. */
export function newMorning(t: Trade, day: number): Trade {
  const gone = t.open.filter((o) => o.sent.length === 0 && lateDays(o, day) > M.patience)
  const open = t.open.filter((o) => !gone.includes(o))
  const past = laid(t.past, ...gone.map((o) => o.id))
  const wrote = { ...t.wrote }
  const level = levelOf(t.points, t.made)
  const larger = Object.entries(TRADE.levels.rewards).some(([from, reward]) => reward === 'larger' && level >= Number(from))

  while (open.length < M.open) {
    const now: Trade = { ...t, open, past }
    const free = writers(level).filter((who) => !open.some((o) => letter(o.id).who === who) && !(who === 'lord' && day - (wrote.lord ?? -99) < M.peace))
    const easyLeft = open.some((o) => isEasy(o.id)) || open.length + 1 < M.open
    // And one that costs him nothing but wood and water, so that nobody ever sits there without silver and without work.
    const freeLeft = open.some((o) => !isTaught(letter(o.id).potion)) || open.length + 1 < M.open
    let best: { id: LetterId; score: number } | null = null
    for (const who of free)
      for (const id of nextOf(now, who, level)) {
        const { potion } = letter(id)
        const since = wrote[who] === undefined ? 30 : day - wrote[who]
        // Whoever was quiet for longest writes first, and somebody new before everybody. No two should ask for the same potion,
        // and what he has just made for others can wait: so each morning is a little different from the one before.
        const fresh = Math.max(0, FRESH - past.slice(-FRESH).reverse().findIndex((p) => letter(p).potion === potion)) * (past.slice(-FRESH).some((p) => letter(p).potion === potion) ? 1 : 0)
        const score =
          Math.min(since, 9) + (wrote[who] === undefined ? 20 : 0) + drawn(t.seed, day, PEOPLE.indexOf(who)) * 2.5 - open.filter((o) => letter(o.id).potion === potion).length * 6 - fresh * 0.7 +
          (!easyLeft && isEasy(id) ? 100 : 0) + (!freeLeft && !isTaught(potion) ? 150 : 0) + (LEADS.has(id) ? 12 : 0) + (tells.has(id) ? TRADE.tale.sooner : 0) + (t.rumour === id ? 200 : 0)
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
  const { rumour, ...rest } = t
  // What Marta said has come true, or it comes true another day.
  const said = rumour && !moody.some((o) => o.id === rumour) && !past.includes(rumour) ? { rumour } : {}
  return { ...rest, ...said, open: moody, past, wrote, day, work, gone: gone.map((o) => o.id), unread: added || work !== t.work || t.unread, chosen: moody.some((o) => o.id === t.chosen) ? t.chosen : null }
}

/** Who will write next, as soon as there is room on the desk, and what for. Marta knows such things. */
export function nextWriter(t: Trade): LetterId | null {
  if (t.day === null) return null
  if (t.rumour) return t.rumour
  // Letters that lie there now would be done by then. What they asked for is still remembered.
  const done: Trade = { ...t, open: [], past: laid(t.past, ...t.open.map((o) => o.id)) }
  return newMorning(done, t.day + 1).open[0]?.id ?? null
}
