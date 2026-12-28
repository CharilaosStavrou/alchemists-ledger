import { create } from 'zustand'
import type { IngredientId } from '../data/balance'
import { type LetterId, THINGS, type ThingId } from '../data/trade'
import { BALANCE } from '../data/balance'
import * as alembic from '../sim/alembic'
import { batchOf, bottlesOf, hoursFor } from '../sim/batch'
import { gearOf, type Gear } from '../sim/gear'
import { feedFire, newBrewery, setToDry, stepBrewery, type Brewery } from '../sim/brewery'
import * as cauldron from '../sim/cauldron'
import { hourOf, hoursIn, nextTime, partOf } from '../sim/day'
import { smooth } from '../sim/maths'
import { scoreBrew, type BrewReport } from '../sim/scoring'
import type { Outside } from '../sim/types'
import { airOf, gustAt, letWeatherIn, newWorld, passTime, type Weather, type World } from '../sim/weather'
import { newMorning } from '../trade/mornings'
import { mailDay } from '../trade/today'
import { type Answer, type Bottle, buy, chapelTakes, choose, decline, firstDelivery, giveAway, levelNow, mayBuy, newTrade, type Now, ordersFor, type Risen, sendTo, sendWork, type Sent, type Trade, wishOf, workNeeds } from '../trade/trade'
import { browserStorage, clearSave, loadSave, olderTrade, olderWorld, storeSave, strangers, type Folk, type SaveData } from '../save/save'
import { DOOR, isStation, type Nearby, type Place, SPAWN, type StationId } from '../world/layout'
import { placePlayer, player, pulse } from '../world/runtime'
import { dutyAt } from '../world/square/bram/mind'
import { conversation, type LineId, type Moment, REMEMBERED } from '../world/square/bram/words'
import type { Hand } from './hand'
import { allFulfilled, deliver, newProgress, noteBrew, readRequests, received, type Progress, type Reply } from './progress'

export type Phase = 'title' | 'intro' | 'play'
export type LedgerPage = 'recipes' | 'requests' | 'notes' | 'purse' | 'rank'
/** A line that stands on the screen for a few seconds, and then goes by itself. */
export type Notice = 'brewLeft' | 'brewBack' | 'doorStuck' | 'oneMore' | 'twoMore' | 'bramMore' | 'chapel' | 'workWaits' | 'ready'

export interface GameState {
  phase: Phase
  /** True when there is a save to continue from. */
  canContinue: boolean
  /** False once the browser has refused to store the game. */
  saving: boolean

  /** Where he is, and where he is going through the door. */
  place: Place
  passing: Place | null
  /** The square has been fetched and can be shown. */
  squareReady: boolean

  /** The station, door or person within reach, and the station in use. */
  near: Nearby | null
  station: StationId | null

  ledger: LedgerPage | null
  settingsOpen: boolean

  progress: Progress
  hand: Hand
  brewery: Brewery
  /** The clock and the weather. */
  world: World
  /** Orders, silver, what he owns and what he has learned. */
  trade: Trade
  /** Sitting by the fire while the hours go by. `spent` counts real seconds. */
  rest: { from: number; until: number; spent: number } | null
  /** A bottle is filled, and the hours that the brewing took go by all at once. `letters` is true when a morning came in between. */
  lapse: { from: number; until: number; spent: number; letters: boolean; hurry?: boolean } | null

  /** What Bram is saying: three lines, and which of them is on the screen. At his counter, also what was bought last. */
  talk: { lines: readonly LineId[]; at: number; counter?: { sold: ThingId | null } } | null
  folk: Folk
  notice: Notice | null

  /** Cards that wait for the player: the bottled result, the letter back, the closing. */
  result: { report: BrewReport; best: boolean } | null
  reply: Reply | null
  /** What an order brought, or what the judges say. */
  answer: { answer: Extract<Answer, { kind: 'done' | 'judged' }>; inPerson: boolean } | null
  closing: 'no' | 'due' | 'showing'
  /** A step up. It waits until the letters are put away. A new rank gets a moment of its own, a new level only a light. */
  rising: { risen: Risen | null; ready: boolean } | null
  risen: Risen | null
}

const store = browserStorage()

const fresh = (): Pick<GameState, 'progress' | 'hand' | 'brewery' | 'world' | 'trade' | 'rest' | 'lapse' | 'result' | 'reply' | 'answer' | 'closing' | 'rising' | 'risen' | 'near' | 'station' | 'ledger' | 'place' | 'passing' | 'talk' | 'folk' | 'notice'> => ({
  place: 'workshop',
  passing: null,
  talk: null,
  folk: strangers(),
  notice: null,
  progress: newProgress(),
  hand: null,
  brewery: newBrewery(),
  world: newWorld(BALANCE.day.start, Math.floor(Math.random() * 1e9)),
  trade: newTrade(Math.floor(Math.random() * 1e9)),
  rest: null,
  lapse: null,
  result: null,
  reply: null,
  answer: null,
  closing: 'no',
  rising: null,
  risen: null,
  near: null,
  station: null,
  ledger: null,
})

export const useGame = create<GameState>()(() => ({
  phase: 'title',
  canContinue: loadSave(store) !== null,
  saving: true,
  squareReady: false,
  settingsOpen: false,
  ...fresh(),
}))

const { getState: get, setState: set } = useGame

/** Time stands still while the player is reading. */
export const isPaused = (s: GameState): boolean =>
  s.phase !== 'play' || s.ledger !== null || s.settingsOpen || s.result !== null || s.reply !== null || s.answer !== null || s.lapse !== null || s.closing === 'showing' || s.talk !== null || s.passing !== null || s.risen?.rank !== undefined || (s.place === 'square' && !s.squareReady)

/** True when walking and looking around are allowed. */
export const canWalk = (s: GameState): boolean => !isPaused(s) && s.station === null

/**
 * Which words fill the whole screen, if any. The intro and the closing are drawn
 * by one component from this one answer, so they can never appear together.
 */
export function wordsShowing(s: GameState): 'intro' | 'closing' | null {
  if (s.phase === 'intro') return 'intro'
  return s.phase === 'play' && s.closing === 'showing' ? 'closing' : null
}

/* Saving */

const snapshot = (s: GameState): SaveData => ({
  progress: s.progress,
  hand: s.hand,
  // Whoever closes the page while the label is on the table, or the light is moving, finds the hours gone all the same.
  ...hoursGone(s, s.lapse ? s.lapse.until : s.result ? s.world.time + hoursOf(s.hand) : s.world.time),
  player: { x: player.x, z: player.z, yaw: player.yaw, ...(s.place === 'square' ? { place: s.place } : {}) },
  ...(s.folk.bram.talks > 0 ? { folk: s.folk } : {}),
})

export function saveNow(): void {
  const s = get()
  if (s.phase !== 'play') return
  const saving = storeSave(store, snapshot(s))
  if (saving !== s.saving || !s.canContinue) set({ saving, canContinue: saving })
}

/* Beginning and ending a session */

export function startNewGame(): void {
  clearSave(store)
  placePlayer(SPAWN)
  set({ ...fresh(), phase: 'intro', canContinue: false })
}

export function finishIntro(): void {
  if (get().phase !== 'intro') return
  set({ phase: 'play' })
  saveNow()
}

export function continueGame(): void {
  const save = loadSave(store)
  if (!save) return set({ canContinue: false })
  placePlayer(save.player)
  const world = save.world ?? olderWorld(save.progress)
  set({ ...fresh(), progress: save.progress, hand: save.hand, brewery: save.brewery, world, trade: save.trade ?? olderTrade(save.progress, mailDay(world.time)), place: save.player.place ?? 'workshop', folk: save.folk ?? strangers(), phase: 'play' })
}

export function returnToTitle(): void {
  saveNow()
  set({ phase: 'title', station: null, rest: null, lapse: null, near: null, ledger: null, settingsOpen: false, result: null, reply: null, answer: null, closing: 'no', rising: null, risen: null, talk: null, passing: null, notice: null, place: 'workshop' })
}

/* Moving between stations, the Ledger and the settings */

export function enterStation(id: StationId): void {
  if (!canWalk(get())) return
  pulse('reach')
  if (id === 'desk') return openLedger('requests')
  set({ station: id })
}

/** Whatever is within reach: a station, the door, or Bram. */
export function use(near: Nearby): void {
  if (isStation(near)) return enterStation(near)
  if (!canWalk(get())) return
  if (near === 'bram') return greetBram()
  goThrough(near === 'door' ? 'square' : 'workshop')
}

export const leaveStation = (): void => set({ station: null, rest: null })

export function openLedger(page?: LedgerPage): void {
  const s = get()
  if (s.phase !== 'play' || s.settingsOpen || s.result || s.reply || s.answer || s.lapse || s.closing === 'showing' || s.talk || s.passing || s.risen?.rank) return
  // With new letters on the desk, the book falls open where they are written down.
  const wanted = page ?? (s.trade.unread ? 'requests' : 'recipes')
  set({ ledger: wanted })
  if (wanted === 'requests') turnTo('requests')
}

export function turnTo(page: LedgerPage): void {
  set((s) => ({ ledger: page, progress: page === 'requests' ? readRequests(s.progress) : s.progress, trade: page === 'requests' && s.trade.unread ? { ...s.trade, unread: false } : s.trade }))
}

export function closeLedger(): void {
  set({ ledger: null })
  saveNow()
}

export const setSettingsOpen = (open: boolean): void => set({ settingsOpen: open })

/* The door */

/** Something is on the fire or in the still. */
export const brewing = (s: Pick<GameState, 'brewery'>): boolean => s.brewery.cauldron.charge !== null || s.brewery.alembic.charge !== null

/**
 * Nobody can watch a pot from across the square. So whoever goes out lifts it off the fire first, and turns the flame of the still down:
 * until he is back, everything stays exactly as he left it. A cold hearth with nothing in it just burns down, as fires do.
 */
export const brewWaits = (s: Pick<GameState, 'brewery' | 'place'>): boolean => s.place === 'square' && brewing(s)

/** Begins the way through the door. The camera and the fade are up to the 3D side, which calls `arrive` in the dark. */
export function goThrough(to: Place): void {
  const s = get()
  if (!canWalk(s) || s.place === to) return
  if (to === 'square' && !s.squareReady) return set({ notice: 'doorStuck' })
  set({ passing: to, near: null, notice: null })
}

export function arrive(): void {
  const { passing, brewery } = get()
  if (!passing) return
  placePlayer(passing === 'square' ? DOOR.outside : DOOR.back)
  set({ place: passing, notice: brewing({ brewery }) ? (passing === 'square' ? 'brewLeft' : 'brewBack') : null })
}

export function finishPassing(): void {
  set({ passing: null })
  saveNow()
}

/** The square could not be fetched, and he was last seen in it. He waits by his own fire instead of in the dark. */
export function stayInside(): void {
  const s = get()
  if (s.phase !== 'play' || s.place !== 'square' || s.squareReady) return
  placePlayer(DOOR.back)
  set({ place: 'workshop', notice: 'doorStuck' })
}

export const clearNotice = (): void => set({ notice: null })

/* Bram */

/** What the sky looks like to somebody who stands under it. */
export function skyNow(world: World): Weather {
  const air = airOf(world)
  if (air.thunder > 0.4) return 'storm'
  if (air.rain > 0.3) return 'rain'
  if (air.wind > 0.5) return 'wind'
  if (air.mist > 0.5) return 'mist'
  return air.cloud > 0.5 ? 'cloudy' : 'clear'
}

/** A bottle in his hand that Bram has asked for. */
export function forBram({ hand, progress, trade }: Pick<GameState, 'hand' | 'progress' | 'trade'>): LetterId | 'first' | null {
  if (hand?.kind !== 'bottle') return null
  if (!allFulfilled(progress)) return hand.report.potion === 'rustRemover' && !progress.requests.rustRemover.fulfilled ? 'first' : null
  return ordersFor(trade, bottleOf(hand), 'bram')[0]?.id ?? null
}

/** His counter is open while he works, for whoever has earned something, and as long as there is anything on it. */
export const counterOpen = ({ world, trade, place }: Pick<GameState, 'world' | 'trade' | 'place'>): boolean =>
  place === 'square' && trade.points > 0 && trade.owned.length < THINGS.length && dutyAt(hourOf(world.time), airOf(world)) === 'work'

export const momentOf = ({ world, progress, hand, folk, trade }: Pick<GameState, 'world' | 'progress' | 'hand' | 'folk' | 'trade'>): Moment => ({
  part: partOf(world.time),
  weather: skyNow(world),
  wet: world.damp > 0.3,
  rust: received(progress, 'rustRemover'),
  carried: forBram({ hand, progress, trade }) !== null,
  counter: counterOpen({ world, trade, place: 'square' }) && THINGS.some((id) => mayBuy(trade, id)),
  hat: levelNow(trade) >= 4,
  fever: progress.requests.feverDraught.fulfilled,
  tonic: progress.requests.fieldTonic.fulfilled,
  talks: folk.bram.talks,
})

export function greetBram(): void {
  const s = get()
  if (!canWalk(s) || s.place !== 'square') return
  set({ talk: { lines: conversation(momentOf(s), s.folk.bram.heard), at: 0 }, notice: null })
}

/** The next thing he says, or the end of it. */
export function nextLine(): void {
  const { talk, folk } = get()
  if (!talk) return
  if (talk.at + 1 < talk.lines.length) return set({ talk: { ...talk, at: talk.at + 1 } })
  set({ talk: null, folk: { bram: { talks: folk.bram.talks + 1, heard: [...folk.bram.heard, ...talk.lines].slice(-REMEMBERED) } } })
  saveNow()
}

/** Over to the counter, and back to the talk. */
export function lookAtCounter(open: boolean): void {
  const s = get()
  if (!s.talk || (open && !counterOpen(s))) return
  const { lines, at } = s.talk
  pulse('reach')
  set({ talk: { lines, at, ...(open ? { counter: { sold: null } } : {}) } })
}

export function buyThing(id: ThingId): void {
  const { talk, trade, brewery } = get()
  if (!talk?.counter || !mayBuy(trade, id)) return
  pulse('coins')
  // The rack stands where his logs lay to dry. The boy has put them on it.
  const { drying: _, ...tidy } = brewery
  set({ trade: buy(trade, id), talk: { ...talk, counter: { sold: id } }, ...(id === 'rack' ? { brewery: tidy } : {}) })
  saveNow()
}

/** Walks away in the middle of it. It still counts: he has been heard. */
export function endTalk(): void {
  const { talk, folk } = get()
  if (!talk) return
  set({ talk: null, folk: { bram: { talks: folk.bram.talks + 1, heard: [...folk.bram.heard, ...talk.lines.slice(0, talk.at + 1)].slice(-REMEMBERED) } } })
  saveNow()
}

/* Batches */

/** How many bottles he may make at once. With the first three he learns to brew, and one at a time is enough for that. */
export const mostBottles = (s: Pick<GameState, 'progress' | 'trade'>): number => (firstDays(s) ? 1 : BALANCE.batch.most)
/** How many measures he can carry, and how many ladles go into a vessel. */
export const roomNow = (s: Pick<GameState, 'progress' | 'trade'>): number => (firstDays(s) ? BALANCE.batch.from : BALANCE.limits.measures)
/** How many bottles the brew in his hands fills. */
export const bottlesNow = (s: Pick<GameState, 'progress' | 'trade' | 'hand'>): number => (s.hand?.kind === 'brew' ? Math.min(mostBottles(s), bottlesOf(s.hand.brew)) : s.hand?.kind === 'bottle' ? (s.hand.count ?? 1) : 1)
/** How many ladles go in at once: one for each bottle that he has measured out. */
export const ladlesFor = (s: Pick<GameState, 'progress' | 'trade' | 'hand' | 'brewery'>, vessel: 'cauldron' | 'alembic'): number => {
  const portion = s.brewery[vessel].charge ?? (s.hand?.kind === 'ingredient' ? s.hand.portion : null)
  return portion ? Math.max(1, Math.min(batchOf(portion), mostBottles(s), roomNow(s) - s.brewery[vessel].water)) : 1
}

/* Ingredients */

export function takeIngredient(ingredient: IngredientId, measures: number): void {
  if (get().hand) return
  pulse('scoop')
  set({ hand: { kind: 'ingredient', portion: { ingredient, measures, fineness: 0 } } })
}

export function emptyHands(): void {
  pulse('tip')
  set({ hand: null })
}

/* Mortar */

export function tipIntoMortar(): void {
  const { hand, brewery } = get()
  if (hand?.kind !== 'ingredient' || brewery.mortar || BALANCE.ingredients[hand.portion.ingredient].liquid) return
  pulse('tip')
  set({ hand: null, brewery: { ...brewery, mortar: hand.portion } })
}

export function scoopFromMortar(): void {
  const { hand, brewery } = get()
  if (hand || !brewery.mortar) return
  pulse('scoop')
  set({ hand: { kind: 'ingredient', portion: brewery.mortar }, brewery: { ...brewery, mortar: null } })
}

/* Cauldron */

const pot = (change: (c: Brewery['cauldron']) => Brewery['cauldron']): void =>
  set((s) => ({ brewery: { ...s.brewery, cauldron: change(s.brewery.cauldron) } }))

export function potAddWater(): void {
  const ladles = ladlesFor(get(), 'cauldron')
  pulse('splash')
  for (let i = 0; i < ladles; i++) pot(cauldron.addWater)
}

export function potAddCharge(): void {
  const { hand, brewery } = get()
  if (hand?.kind !== 'ingredient' || brewery.cauldron.charge) return
  pulse('tip')
  set({ hand: null })
  pot((c) => cauldron.addCharge(c, hand.portion))
}

export const gearNow = ({ trade }: Pick<GameState, 'trade'>): Gear => gearOf(trade.owned)
/** How damp the wood is that he puts on the fire. From the rack it is always dry. */
export const dampOf = ({ world, trade }: Pick<GameState, 'world' | 'trade'>): number => (gearOf(trade.owned).rack ? 0 : world.damp)

/** What the weather does to the hearth at this moment. */
export const outsideNow = ({ world, trade }: GameState): Outside => ({ damp: dampOf({ world, trade }), gust: gustAt(world.brewed, airOf(world).wind) })

export function potAddLog(): void {
  pulse('log')
  set((s) => ({ brewery: feedFire(s.brewery, outsideNow(s)) }))
}

export function dryLogs(): void {
  pulse('stack')
  set((s) => ({ brewery: setToDry(s.brewery, outsideNow(s)) }))
}

export function potTurnDamper(): void {
  pulse('damper')
  pot(cauldron.turnDamper)
  // Whoever has pulled it once knows where it is.
  set((s) => ({ world: { ...s.world, chain: BALANCE.weather.chainSeconds } }))
}

/** The wind is at a burning fire for the first time, and nobody has pulled the chain yet: then it is pointed out. */
export const pointsToChain = ({ world, brewery, station, phase, place }: GameState): boolean =>
  phase === 'play' && place === 'workshop' && (station === null || station === 'cauldron') && (world.chain ?? 0) < BALANCE.weather.chainSeconds && !brewery.cauldron.damper && brewery.cauldron.fire > 0.12 && airOf(world).wind > BALANCE.weather.windy

export function potRemoveLog(): void {
  pulse('unlog')
  pot(cauldron.removeLog)
}

export function potPump(): void {
  pulse('pump')
  const gear = gearNow(get())
  pot((c) => cauldron.pumpBellows(c, gear))
}

export function potTake(): void {
  const { hand, brewery } = get()
  if (hand) return
  const { brew, state } = cauldron.takeBrew(brewery.cauldron)
  if (!brew) return
  pulse('ladle')
  set({ hand: { kind: 'brew', brew }, brewery: { ...brewery, cauldron: state } })
}

export function potEmpty(): void {
  pulse('tip')
  pot(cauldron.emptyPot)
}

/* Alembic */

const still = (change: (a: Brewery['alembic']) => Brewery['alembic']): void =>
  set((s) => ({ brewery: { ...s.brewery, alembic: change(s.brewery.alembic) } }))

export function stillAddWater(): void {
  const ladles = ladlesFor(get(), 'alembic')
  pulse('splash')
  for (let i = 0; i < ladles; i++) still(alembic.addWater)
}

/** It drips. From now on water is of no use inside, but a ladle of it over the copper head is. */
export const drips = ({ brewery: { alembic: s } }: Pick<GameState, 'brewery'>): boolean => s.charge !== null && (s.collected > 0.004 || s.vapour > 0.3)

export function stillPourCold(): void {
  if (!drips(get())) return
  pulse('cool')
  still(alembic.pourCold)
}

export function stillAddCharge(): void {
  const { hand, brewery } = get()
  if (hand?.kind !== 'ingredient' || brewery.alembic.charge) return
  pulse('tip')
  set({ hand: null })
  still((a) => alembic.addCharge(a, hand.portion))
}

export function stillTurnFlame(steps: number): void {
  still((a) => alembic.setFlame(a, a.flame + steps / BALANCE.alembic.flameSteps))
}

export function stillTake(): void {
  const { hand, brewery } = get()
  if (hand) return
  const { brew, state } = alembic.takeBrew(brewery.alembic)
  if (!brew) return
  pulse('ladle')
  set({ hand: { kind: 'brew', brew }, brewery: { ...brewery, alembic: state } })
}

export function stillEmpty(): void {
  pulse('tip')
  still(alembic.emptyStill)
}

/* Bottling, delivery, and the letters back */

export function corkBottle(): void {
  const s = get()
  const { hand, progress } = s
  if (hand?.kind !== 'brew') return
  const count = bottlesNow(s)
  const report = scoreBrew(hand.brew)
  const best = report.quality > progress.notes[report.potion].best && progress.notes[report.potion].brewed > 0
  pulse('cork')
  set({ hand: { kind: 'bottle', brew: hand.brew, report, ...(count > 1 ? { count } : {}) }, progress: noteBrew(progress, report), result: { report, best } })
  saveNow()
}

/** The hours that the brew in his hands has taken. */
const hoursOf = (hand: Hand): number => (hand?.kind === 'bottle' ? hoursFor(hand.report.potion, hand.count ?? 1) : 0)

/** The label is written, or the brew is poured away. Either way it is later now. */
export function closeResult(keep: boolean): void {
  const s = get()
  if (!s.result) return
  const { time } = s.world
  const until = time + hoursOf(s.hand)
  set({ result: null, hand: keep ? s.hand : null, station: null, near: null, lapse: { from: time, until, spent: 0, letters: mail(s, s.world, { ...s.world, time: until }) !== s.trade } })
  saveNow()
}

type InHand = Extract<Hand, { kind: 'bottle' }>
const bottleOf = ({ report: { potion, quality }, count }: InHand): Bottle => ({ potion, quality, ...(count ? { count } : {}) })
/** What is left in his hands when some of them are gone. */
const without = (hand: InHand, used: number): Hand => {
  const { count = 1, ...one } = hand
  const left = count - used
  return left < 1 ? null : left === 1 ? one : { ...one, count: left }
}
const nowOf = ({ world }: GameState): Now => ({ part: partOf(world.time), storm: skyNow(world) === 'storm' })

/** Until the first three are done, and the letters come every morning, a bottle goes to whoever asked for its potion. */
export const firstDays = ({ progress, trade }: Pick<GameState, 'progress' | 'trade'>): boolean => trade.day === null || !allFulfilled(progress)

export function sendBottle(inPerson = false): void {
  const s = get()
  const { hand, progress, world, trade } = s
  if (hand?.kind !== 'bottle' || !firstDays(s)) return
  const sent = deliver(progress, hand.report)
  const { trade: after, pennies, points, risen, ready } = firstDelivery(trade, bottleOf(hand), nowOf(s), sent.reply.accepted && !sent.reply.extra)
  pulse(inPerson ? 'reach' : 'post')
  set({ hand: null, progress: sent.progress, world: letWeatherIn(world), trade: after, reply: { ...sent.reply, pennies, points, inPerson }, rising: { risen, ready }, ...(sent.closing ? { closing: 'due' } : {}) })
  saveNow()
}

/** Where a bottle can go once the letters come every morning: to somebody who asked, to the judges, or to the chapel. */
export type Goal = { to: 'order'; id: LetterId } | { to: 'work' } | { to: 'chapel' }
export function goalsFor({ hand, trade }: Pick<GameState, 'hand' | 'trade'>): Goal[] {
  if (hand?.kind !== 'bottle') return []
  const bottle = bottleOf(hand)
  const orders = ordersFor(trade, bottle).map((o): Goal => ({ to: 'order', id: o.id }))
  return [...orders, ...(workNeeds(trade, bottle.potion) ? [{ to: 'work' } as const] : []), ...(chapelTakes(trade, bottle, BALANCE.acceptFrom) ? [{ to: 'chapel' } as const] : [])]
}

export function sendOff(goal: Goal, inPerson = false): void {
  const s = get()
  if (s.hand?.kind !== 'bottle' || firstDays(s)) return
  const bottle = bottleOf(s.hand)
  const sent: Sent | null = goal.to === 'order' ? sendTo(s.trade, goal.id, bottle, nowOf(s)) : goal.to === 'work' ? sendWork(s.trade, bottle, nowOf(s)) : giveAway(s.trade, bottle, nowOf(s))
  if (!sent) return
  const { answer, risen, ready } = sent
  pulse(inPerson ? 'reach' : 'post')
  const hand = without(s.hand, sent.used)
  const rest = { hand, trade: sent.trade, rising: { risen, ready } }
  if (answer.kind === 'done' || answer.kind === 'judged') set({ ...rest, answer: { answer, inPerson } })
  else {
    // Nothing comes back yet, so nothing has to be put away.
    set({ ...rest, station: hand && !inPerson ? s.station : null, notice: answer.kind === 'chapel' ? 'chapel' : answer.kind === 'waits' ? 'workWaits' : inPerson ? 'bramMore' : answer.left === 1 ? 'oneMore' : 'twoMore' })
    rise()
  }
  saveNow()
}

/** Bram holds out his hand, and gets what he asked for. */
export function handOver(): void {
  const s = get()
  const order = s.talk && forBram(s)
  if (!order) return
  if (order === 'first') sendBottle(true)
  else sendOff({ to: 'order', id: order }, true)
}

/** The letters are put away. Now there is time for what he has learned. */
function rise(): void {
  const { rising, closing, reply, answer } = get()
  if (!rising || closing !== 'no' || reply || answer) return
  if (rising.risen) set({ risen: rising.risen, rising: { risen: null, ready: rising.ready } })
  else set((s) => ({ rising: null, notice: rising.ready ? 'ready' : s.notice }))
}

/** The light has gone out again, or he did not want to wait for that. */
export function finishRising(): void {
  if (!get().risen) return
  set({ risen: null })
  rise()
  saveNow()
}

/** Whoever has handed something over in person is done with the talk as well. */
const parted = ({ talk, folk }: GameState): Partial<GameState> =>
  talk ? { talk: null, folk: { bram: { talks: folk.bram.talks + 1, heard: [...folk.bram.heard, ...talk.lines.slice(0, talk.at + 1)].slice(-REMEMBERED) } } } : {}

export function closeReply(): void {
  set((s) => ({ reply: null, station: null, ...parted(s), closing: s.closing === 'due' ? 'showing' : s.closing }))
  rise()
}

export function closeAnswer(): void {
  // Whoever has another one of them in his hands is not done at the strongbox yet.
  set((s) => ({ answer: null, station: s.hand && !s.talk ? s.station : null, ...parted(s) }))
  rise()
  saveNow()
}

export function finishClosing(): void {
  set({ closing: 'no' })
  rise()
  saveNow()
}

/* The letters of the day */

export function chooseOrder(id: LetterId): void {
  set((s) => ({ trade: choose(s.trade, id) }))
}

export function declineOrder(id: LetterId): void {
  set((s) => ({ trade: decline(s.trade, id) }))
}

/** Has a morning come between these two hours? Then there are letters, for whoever has done the first three. */
const mail = ({ progress, trade }: GameState, before: World, after: World): Trade => {
  const today = mailDay(after.time)
  return today > mailDay(before.time) && allFulfilled(progress) ? newMorning(trade, today) : trade
}

/* The clock */

/** Works the brews on by whole steps. Gusts are counted in the same steps, so the same play always ends the same. */
function brewed(s: GameState, steps: number, pestle: number): Pick<GameState, 'brewery' | 'world'> {
  let { brewery } = s
  const gear = gearNow(s)
  const { step } = BALANCE.clock
  const damp = dampOf(s)
  const { brewed: before } = s.world
  const { wind } = airOf(s.world)
  for (let i = 0; i < steps; i++) brewery = stepBrewery(brewery, pestle, step, { damp, gust: gustAt(before + i * step, wind) }, gear)
  // Only time spent in front of it counts as having seen it.
  const seen = s.station === 'cauldron' && pointsToChain(s) ? { chain: (s.world.chain ?? 0) + steps * step } : {}
  return { brewery, world: { ...s.world, brewed: before + steps * step, ...seen } }
}

export function advanceBrewery(steps: number, pestle: number): void {
  if (steps > 0) set((s) => (brewWaits(s) ? s : brewed(s, steps, pestle)))
}

/** A damper that nobody needs any more is opened again. */
const eased = (brewery: Brewery, world: World): Brewery =>
  brewery.cauldron.damper && airOf(world).wind < BALANCE.weather.gustFrom ? { ...brewery, cauldron: cauldron.turnDamper(brewery.cauldron) } : brewery

/** The clock goes on only while the player walks about. */
export function advanceWorld(seconds: number): void {
  const s = get()
  if (!canWalk(s)) return
  const world = passTime(s.world, hoursIn(seconds))
  const brewery = eased(s.brewery, world)
  const trade = mail(s, s.world, world)
  set({ world, ...(brewery === s.brewery ? {} : { brewery }), ...(trade === s.trade ? {} : { trade }) })
}

/**
 * The clock moves on to `time`, and with it the light, the weather, the letters, the fire that burns down and the logs that dry beside it.
 * If something else is on the fire or in the still, he has kept it as it was: nobody loses a brew because he was filling a bottle.
 */
function hoursGone(s: GameState, time: number): Pick<GameState, 'world' | 'brewery' | 'trade'> {
  const hours = time - s.world.time
  if (hours <= 0) return { world: s.world, brewery: s.brewery, trade: s.trade }
  const later = passTime(s.world, hours)
  const { world, brewery } = brewing(s) ? { world: later, brewery: s.brewery } : brewed({ ...s, world: later }, Math.round(hours / hoursIn(BALANCE.clock.step)), 0)
  return { world, brewery: eased(brewery, later), trade: mail(s, s.world, later) }
}

/** Nobody falls asleep next to a brew that still needs them. */
export const mayRest = (s: GameState): boolean => s.brewery.cauldron.charge === null && s.brewery.alembic.charge === null

/** Dusk and night, if somebody has asked for a bottle at that hour and it is not there yet. Otherwise nobody needs to wait for them. */
export const lateWishes = ({ trade, world }: Pick<GameState, 'trade' | 'world'>): ('dusk' | 'night')[] =>
  (['dusk', 'night'] as const).filter((part) => partOf(world.time) !== part && trade.open.some((o) => wishOf(o) === part))

/** Sits by the fire until the clock shows this hour. */
export function restUntil(hour: number): void {
  const s = get()
  if (s.station !== 'fireside' || s.rest || !mayRest(s)) return
  set({ rest: { from: s.world.time, until: nextTime(s.world.time, hour), spent: 0 } })
}

/** The hours go by: light, weather, the fire burning down, and the logs that dry beside it. */
export function advanceRest(seconds: number): void {
  const s = get()
  if (!s.rest) return
  const { from, until } = s.rest
  const spent = s.rest.spent + seconds
  const time = from + (until - from) * smooth(spent, 0, BALANCE.day.restSeconds)
  set({ ...hoursGone(s, time), rest: spent < BALANCE.day.restSeconds ? { from, until, spent } : null })
  if (spent >= BALANCE.day.restSeconds) saveNow()
}

/** The hours that a brew took go by in front of the window. */
export function advanceLapse(seconds: number): void {
  const s = get()
  if (!s.lapse) return
  const { from, until, hurry } = s.lapse
  const { lapseSeconds } = BALANCE.day
  const spent = s.lapse.spent + seconds * (hurry ? 9 : 1)
  const time = from + (until - from) * smooth(spent, 0.1 * lapseSeconds, 0.9 * lapseSeconds)
  const done = spent >= lapseSeconds
  set({ ...hoursGone(s, done ? until : time), lapse: done ? null : { ...s.lapse, spent } })
  if (done) saveNow()
}

/** Whoever has seen it often enough does not have to wait for it. */
export const hurryLapse = (): void => set((s) => (s.lapse && !s.lapse.hurry ? { lapse: { ...s.lapse, hurry: true } } : s))
