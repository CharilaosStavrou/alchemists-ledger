/**
 * The trade of the alchemist: open orders, his purse, what he has bought, and what he has learned.
 * Plain data and pure functions. What the letters say is in src/i18n, and every number in src/data/trade.ts.
 */
import { BALANCE, FIRST_POTIONS, type FirstPotionId, isTaught, type PotionId, type TaughtId } from '../data/balance'
import { CLOTHES, type ClothesId, type Slot } from '../data/clothes'
import { type Lesson, type GlassId, needsOf, TRADE, type LetterId, type Masterpiece, type PersonId, type RankId, type RewardId, type SellerId, type ThingId, WARES, type WareId } from '../data/trade'
import type { DayPart } from '../sim/day'
import { dueOf, levelOf, pointsOf, rankOf } from './levels'
import { dressedFor, mayWear } from './clothes'
import { lateDays } from './mornings'
import { type Bill, billFor } from './pay'
import { servedTo } from './tale'

export interface Order {
  id: LetterId
  /** The morning it came. */
  day: number
  /** How many bottles are asked for, and the qualities of those that are already in the strongbox. */
  wants: number
  sent: readonly number[]
  /** The glass that those are in, in the same order. Not there as long as all are plain. */
  glass?: readonly (GlassId | null)[]
  /** How often the nobleman has changed his mind about the hour. */
  whims?: number
}

/** One line in the purse book. */
export interface Entry {
  day: number
  what: LetterId | ThingId | PotionId | WareId | ClothesId | GlassId
  pennies: number
}

export interface Work {
  good: readonly FirstPotionId[]
  waits: Readonly<Partial<Record<FirstPotionId, number>>>
  tries: number
}
export const newWork = (): Work => ({ good: [], waits: {}, tries: 0 })

export interface Trade {
  /** Which count of points this is. Games from before Elsa taught anything have none, see `movedUp`. */
  count: 2
  seed: number
  /** The last morning on which the letters were brought. Null until the first three deliveries are done. */
  day: number | null
  points: number
  /** Masterpieces that were accepted. */
  made: number
  coins: number
  owned: readonly ThingId[]
  open: readonly Order[]
  /** The order he has put on his bench. The game helps with this one. */
  chosen: LetterId | null
  /** Letters that are done with, oldest first. */
  past: readonly LetterId[]
  /** Taken back this morning, because nobody had begun. */
  gone: readonly LetterId[]
  /** The day somebody last wrote. */
  wrote: Readonly<Partial<Record<PersonId, number>>>
  /** New letters lie on the desk. */
  unread: boolean
  /** The masterpiece he was asked for: which bottles the judges have accepted, and which wait for them. Null while nobody has asked. */
  work: Work | null
  /** The latest lines of the purse book, newest first. */
  book: readonly Entry[]
  /** The recipes that Elsa has taught him. Not there in older saves, and before the first lesson. */
  knows?: readonly TaughtId[]
  /** What he has bought by the handful and not used yet, in measures. */
  stock?: Readonly<Partial<Record<WareId, number>>>
  /** How many letters of each person he has answered with a bottle. Not there in older saves. */
  served?: Readonly<Partial<Record<PersonId, number>>>
  /** What Marta has told him: who will write next. It will be so. */
  rumour?: LetterId
  /** Clothes from Rowan. What he came with, and what his rank brought, is not in here, see clothes.ts. */
  clothes?: readonly ClothesId[]
  /** What he has put on himself. Where he has not chosen he wears the best of what was given to him. Null is nothing. */
  wears?: Readonly<Partial<Record<Slot, ClothesId | null>>>
  /** Finer bottles from Tobias that are still empty. */
  glass?: Readonly<Partial<Record<GlassId, number>>>
  /** Up to which rank he knows of the clothes that came with it. */
  gifts?: number
}

export const newTrade = (seed = 1): Trade => ({
  count: 2,
  seed,
  day: null,
  points: 0,
  made: 0,
  coins: 0,
  owned: [],
  open: [],
  chosen: null,
  past: [],
  gone: [],
  wrote: {},
  unread: false,
  work: null,
  book: [],
})

/** Lays a letter on the pile of those that are done with. A short note that came again lies there only once. */
export const laid = (past: readonly LetterId[], ...ids: LetterId[]): LetterId[] => [...past.filter((id) => !ids.includes(id)), ...ids]

const LINES = 9
/** What is bought by the handful gets one line for the same ware on the same day. */
const again = (t: Trade, what: WareId | GlassId, price: number): readonly Entry[] => {
  const [last, ...older] = t.book
  return last && last.what === what && last.day === (t.day ?? 0) ? [{ ...last, pennies: last.pennies - price }, ...older] : note(t, what, -price)
}
const note = (t: Trade, what: Entry['what'], pennies: number): readonly Entry[] => [{ day: t.day ?? 0, what, pennies }, ...t.book].slice(0, LINES)

export const levelNow = (t: Trade): number => levelOf(t.points, t.made)
export const rankNow = (t: Trade): RankId => rankOf(levelNow(t))
/** The masterpiece he has learned enough for, whether or not somebody has asked for it yet. */
export const dueNow = (t: Trade): Masterpiece | null => dueOf(t.points, t.made)
/** The masterpiece that he works on. */
export const workNow = (t: Trade): Masterpiece | null => (t.work ? dueNow(t) : null)

/** What a step from one level to another brings. */
export const rewardsBetween = (from: number, to: number): RewardId[] =>
  Object.entries(TRADE.levels.rewards).flatMap(([level, reward]) => (Number(level) > from && Number(level) <= to ? [reward] : []))

/** He has learned something. `rank` is there when it was a masterpiece. */
export interface Risen {
  from: number
  to: number
  rank?: RankId
}
const rise = (before: Trade, after: Trade): Risen | null => {
  const [from, to] = [levelNow(before), levelNow(after)]
  return to > from ? { from, to, ...(rankNow(before) !== rankNow(after) ? { rank: rankNow(after) } : {}) } : null
}
/** From this moment on he knows enough for the next rank. In the morning the village will ask for the masterpiece. */
const ready = (before: Trade, after: Trade): boolean => dueNow(after) !== null && dueNow(before)?.rank !== dueNow(after)!.rank

/* The hours they wish for */

/** The nobleman goes through these, one each morning, and always says why. */
export const WHIMS: readonly DayPart[] = ['dusk', 'dawn', 'day', 'night', 'evening']
export const whimOf = (o: Pick<Order, 'whims'>): number | null => (o.whims ? (o.whims - 1) % WHIMS.length : null)
export function wishOf(o: Pick<Order, 'id' | 'whims'>): DayPart | null {
  const whim = whimOf(o)
  return whim === null ? (TRADE.letters[o.id].wish ?? null) : WHIMS[whim]!
}

/* Sending a bottle */

/** Bottles of one brew. They are all equally good. */
export interface Bottle {
  potion: PotionId
  quality: number
  /** How many. One, when nothing is said. */
  count?: number
  /** What they are filled into. Plain, when nothing is said. */
  glass?: GlassId
}
export interface Now {
  part: DayPart
  storm: boolean
}

export interface Verdict {
  who: PersonId
  potion: FirstPotionId
  quality: number
  good: boolean
}

/** What comes back when a bottle is on its way. */
export type Answer = { points: number } & (
  | { kind: 'more'; id: LetterId; left: number }
  | { kind: 'done'; id: LetterId; sent: readonly number[]; bill: Bill; lateDays: number; kept: boolean }
  | { kind: 'chapel'; bottle: Bottle }
  | { kind: 'waits'; bottle: Bottle; left: readonly FirstPotionId[] }
  | { kind: 'judged'; rank: RankId; verdicts: readonly Verdict[]; accepted: boolean }
)
export interface Sent {
  trade: Trade
  /** How many bottles went. The others stay in his hands. */
  used: number
  answer: Answer
  risen: Risen | null
  /** He has just learned enough for the next rank. */
  ready: boolean
}

export const fits = (o: Order, { potion, quality }: Bottle): boolean => TRADE.letters[o.id].potion === potion && quality >= TRADE.letters[o.id].least
/** Orders that this bottle is good enough for: the one on his bench first, then the one that is due first. */
export const ordersFor = (t: Trade, bottle: Bottle, who?: PersonId): Order[] =>
  t.open
    .filter((o) => fits(o, bottle) && (!who || TRADE.letters[o.id].who === who))
    .sort((a, b) => Number(b.id === t.chosen) - Number(a.id === t.chosen) || a.day + TRADE.letters[a.id].days - b.day - TRADE.letters[b.id].days)
/** Orders for the same potion that ask for better work than this. */
export const tooGoodFor = (t: Trade, { potion, quality }: Bottle): Order[] => t.open.filter((o) => TRADE.letters[o.id].potion === potion && quality < TRADE.letters[o.id].least)

const learned = (before: Trade, after: Trade, answer: Answer, used = 1): Sent => ({ trade: after, answer, used, risen: rise(before, after), ready: ready(before, after) })

/** Puts bottles into the strongbox for one order, as many as it still needs. The last one sends it off, and the money comes with the thanks. */
export function sendTo(t: Trade, id: LetterId, bottle: Bottle, now: Now): Sent | null {
  const order = t.open.find((o) => o.id === id)
  if (!order || !fits(order, bottle)) return null
  const used = Math.min(bottle.count ?? 1, order.wants - order.sent.length)
  const points = used * pointsOf(bottle.quality, now.storm)
  const sent = [...order.sent, ...Array.from({ length: used }, () => bottle.quality)]
  const before = order.glass ?? order.sent.map(() => null)
  const glass = bottle.glass || order.glass ? [...before, ...Array.from({ length: used }, () => bottle.glass ?? null)] : null
  const after: Trade = { ...t, points: t.points + points }
  if (sent.length < order.wants) {
    const open = t.open.map((o) => (o === order ? { ...o, sent, ...(glass ? { glass } : {}) } : o))
    return learned(t, { ...after, open }, { kind: 'more', id, left: order.wants - sent.length, points }, used)
  }
  const late = lateDays(order, t.day ?? 0)
  const kept = wishOf(order) === now.part
  const bill = billFor(TRADE.letters[id], sent, kept, late, (glass ?? []).map((g) => g ?? undefined))
  return learned(
    t,
    { ...after, open: t.open.filter((o) => o !== order), served: { ...t.served, [TRADE.letters[id].who]: servedTo(t, TRADE.letters[id].who) + 1 }, past: laid(t.past, id), chosen: t.chosen === id ? null : t.chosen, coins: t.coins + bill.total, book: note(t, id, bill.total) },
    { kind: 'done', id, sent, bill, lateDays: late, kept, points },
    used,
  )
}

/** The chapel keeps a shelf for those who cannot pay. It takes every bottle that does any good, and pays with a prayer. */
export const chapelTakes = (t: Trade, { quality }: Bottle, least: number): boolean => t.day !== null && quality >= least
export function giveAway(t: Trade, bottle: Bottle, now: Now): Sent {
  const used = bottle.count ?? 1
  const points = used * pointsOf(bottle.quality, now.storm)
  return learned(t, { ...t, points: t.points + points }, { kind: 'chapel', bottle, points }, used)
}

/** The masterpiece still needs this potion. */
export const workNeeds = (t: Trade, potion: PotionId): potion is FirstPotionId => !isTaught(potion) && workNow(t) !== null && !t.work!.good.includes(potion) && t.work!.waits[potion] === undefined

/** A bottle for the masterpiece. With the last one the judges sit down. What they accept stays accepted, so failing costs nothing. */
export function sendWork(t: Trade, bottle: Bottle, now: Now): Sent | null {
  const due = workNow(t)
  const { potion: made } = bottle
  if (!t.work || !due || !workNeeds(t, made)) return null
  const { good, tries } = t.work
  const points = pointsOf(bottle.quality, now.storm)
  const waits: Work['waits'] = { ...t.work.waits, [made]: bottle.quality }
  const left = FIRST_POTIONS.filter((id) => !good.includes(id) && waits[id] === undefined)
  const after: Trade = { ...t, points: t.points + points }
  if (left.length > 0) return learned(t, { ...after, work: { ...t.work, waits } }, { kind: 'waits', bottle, left, points })
  const verdicts = FIRST_POTIONS.flatMap((potion): Verdict[] => (waits[potion] === undefined ? [] : [{ who: due.judges[potion], potion, quality: waits[potion], good: waits[potion] >= due.least }]))
  const accepted = verdicts.every((v) => v.good)
  const work = accepted ? null : { good: [...good, ...verdicts.filter((v) => v.good).map((v) => v.potion)], waits: {}, tries: tries + 1 }
  const risen = accepted ? dressedFor({ ...after, made: t.made + 1, work }) : { ...after, work }
  return learned(t, risen, { kind: 'judged', rank: due.rank, verdicts, accepted, points })
}

/** The first three deliveries, from before there were orders. They teach as much as any other, and a little silver comes with the thanks. */
export function firstDelivery(t: Trade, { potion, quality, count = 1 }: Bottle, now: Now, paid: boolean): { trade: Trade; pennies: number; points: number; risen: Risen | null; ready: boolean } {
  const points = count * pointsOf(quality, now.storm)
  const pennies = paid ? thanksFor(quality) : 0
  const trade: Trade = { ...t, points: t.points + points, coins: t.coins + pennies, book: paid ? note(t, potion, pennies) : t.book }
  return { trade, pennies, points, risen: rise(t, trade), ready: ready(t, trade) }
}
const thanksFor = (quality: number): number => billFor({ price: TRADE.pay.thanks, least: BALANCE.acceptFrom }, [quality], false, 0).total

/** Somebody who had finished the first three before there were orders gets what they would have brought him, by the best bottle that each of them had. */
export function tradeOf(sent: readonly Bottle[], seed: number): Trade {
  return sent.reduce((t, bottle) => firstDelivery(t, bottle, { part: 'day', storm: false }, bottle.quality >= BALANCE.acceptFrom).trade, newTrade(seed))
}

/* Letters, and the counter */

/** He puts one order on his bench, or takes it off again. */
export const choose = (t: Trade, id: LetterId): Trade => ({ ...t, chosen: t.chosen === id || !t.open.some((o) => o.id === id) ? null : id })
/** He writes that he cannot. Nobody minds. What is in the strongbox already stays an order. */
export const mayDecline = (o: Order): boolean => o.sent.length === 0
export function decline(t: Trade, id: LetterId): Trade {
  const order = t.open.find((o) => o.id === id)
  if (!order || !mayDecline(order)) return t
  return { ...t, open: t.open.filter((o) => o !== order), past: laid(t.past, id), chosen: t.chosen === id ? null : t.chosen }
}

export const mayBuy = (t: Trade, id: ThingId): boolean => !t.owned.includes(id) && t.coins >= TRADE.things[id].price
export const buy = (t: Trade, id: ThingId): Trade => (mayBuy(t, id) ? { ...t, coins: t.coins - TRADE.things[id].price, owned: [...t.owned, id], book: note(t, id, -TRADE.things[id].price) } : t)

/* Bottles from Tobias */

export const bottlesLeft = (t: Trade, id: GlassId): number => t.glass?.[id] ?? 0
export const mayBottle = (t: Trade, id: GlassId): boolean => t.coins >= TRADE.glass[id].price && bottlesLeft(t, id) + TRADE.glass[id].count <= TRADE.bottles
/** Takes empty bottles from the shelf, or sets some on it with a negative number. */
export function useGlass(t: Trade, id: GlassId, n: number): Trade {
  const { [id]: _, ...rest } = t.glass ?? {}
  const left = Math.max(0, bottlesLeft(t, id) - n)
  return { ...t, glass: left > 0 ? { ...rest, [id]: left } : rest }
}
export function buyGlass(t: Trade, id: GlassId): Trade {
  if (!mayBottle(t, id)) return t
  const { price, count } = TRADE.glass[id]
  return { ...useGlass(t, id, -count), coins: t.coins - price, book: again(t, id, price) }
}
export const isGlass = (id: string): id is GlassId => id in TRADE.glass

/** Paid for, and he keeps it on. */
export const buyCloth = (t: Trade, id: ClothesId): Trade => {
  if (!mayWear(t, id)) return t
  const { slot, price } = CLOTHES[id]
  return { ...t, coins: t.coins - price!, clothes: [...(t.clothes ?? []), id], wears: { ...t.wears, [slot]: id }, book: note(t, id, -price!) }
}

/* Elsa's lessons, and what is bought by the handful */

export const knows = (t: Trade, id: PotionId): boolean => !isTaught(id) || (t.knows ?? []).includes(id)
/** Recipes that Elsa would teach him now, whether or not he has the silver. */
export const lessonsFor = (t: Trade): Lesson[] =>
  t.day === null ? [] : TRADE.lessons.filter((l) => !knows(t, l.recipe) && levelNow(t) >= l.level && (!l.after || t.past.includes(l.after) || t.open.some((o) => o.id === l.after)))
export const stockOf = (t: Trade, id: WareId): number => t.stock?.[id] ?? 0
const shelved = (t: Trade, id: WareId, by: number): Trade['stock'] => {
  const { [id]: _, ...rest } = t.stock ?? {}
  const left = Math.max(0, Math.min(TRADE.shelf, stockOf(t, id) + by))
  return left > 0 ? { ...rest, [id]: left } : rest
}

/** She shows him how. He gets enough of everything for one bottle, and has learned as much as from a very good brew. */
export function learn(t: Trade, id: TaughtId): { trade: Trade; risen: Risen | null; ready: boolean } | null {
  const lesson = lessonsFor(t).find((l) => l.recipe === id)
  if (!lesson || t.coins < lesson.price) return null
  const trade: Trade = { ...t, coins: t.coins - lesson.price, points: t.points + TRADE.lesson, knows: [...(t.knows ?? []), id], book: note(t, id, -lesson.price) }
  const packed = needsOf(id).reduce<Trade>((now, ware) => ({ ...now, stock: shelved(now, ware, TRADE.wares[ware].portion) }), trade)
  return { trade: packed, risen: rise(t, packed), ready: ready(t, packed) }
}

/** What somebody sells to him: only what one of his recipes needs. */
export const waresOf = (t: Trade, from: SellerId): WareId[] => WARES.filter((id) => TRADE.wares[id].from === from && knows(t, TRADE.wares[id].recipe))
export const mayStock = (t: Trade, id: WareId): boolean => {
  const { recipe, price, portion } = TRADE.wares[id]
  return knows(t, recipe) && t.coins >= price && stockOf(t, id) + portion <= TRADE.shelf
}
/** Buys enough of it for one bottle. */
export function stockUp(t: Trade, id: WareId): Trade {
  if (!mayStock(t, id)) return t
  const { price, portion } = TRADE.wares[id]
  return { ...t, coins: t.coins - price, stock: shelved(t, id, portion), book: again(t, id, price) }
}
/** Takes something from the shelf, or puts it back with a negative number. */
export const useUp = (t: Trade, id: WareId, measures: number): Trade => ({ ...t, stock: shelved(t, id, -measures) })
export const isWare = (id: string): id is WareId => id in TRADE.wares
/** For how many bottles there is enough of everything in the house. */
export const enoughFor = (t: Trade, id: TaughtId): number => Math.min(...needsOf(id).map((ware) => Math.floor(stockOf(t, ware) / TRADE.wares[ware].portion)))
