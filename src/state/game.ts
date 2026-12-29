import { create } from 'zustand'
import { BALANCE, type ExtraId, type FirstPotionId, INGREDIENT_IDS, type IngredientId, isTaught, type TaughtId } from '../data/balance'
import { CLOTHES, type ClothesId, CLOTHES_IDS, isCloth, type Slot, USES } from '../data/clothes'
import { GLASS, type GlassId, type LetterId, THINGS, type ThingId, thingsOf, TRADE, type WareId } from '../data/trade'
import * as alembic from '../sim/alembic'
import { batchOf, bottlesOf, hoursFor } from '../sim/batch'
import { gearOf, type Gear } from '../sim/gear'
import { feedFire, type Hands, newBrewery, setToDry, stepBrewery, type Brewery } from '../sim/brewery'
import * as cauldron from '../sim/cauldron'
import { fillJar, mustSettle, takePoured, takes, turnLid } from '../sim/craft'
import { hourOf, hoursIn, nextTime, partOf } from '../sim/day'
import { smooth } from '../sim/maths'
import { scoreBrew, type BrewReport } from '../sim/scoring'
import type { Outside } from '../sim/types'
import { airOf, gustAt, letWeatherIn, newWorld, passTime, skyOf, tomorrow, type Weather, type World } from '../sim/weather'
import { newMorning, nextWriter } from '../trade/mornings'
import { together } from '../trade/tale'
import { mailDay } from '../trade/today'
import { giftsWait, hasCloth, mayWear, ofSlot, pegsFor, putOn, wornNow, type Worn } from '../trade/clothes'
import { type Answer, type Bottle, bottlesLeft, buy, buyCloth, buyGlass, chapelTakes, choose, decline, firstDelivery, giveAway, isGlass, isWare, learn, lessonsFor, levelNow, mayBottle, mayBuy, mayStock, newTrade, type Now, ordersFor, type Risen, sendTo, sendWork, type Sent, stockOf, stockUp, type Trade, useGlass, useUp, waresOf, wishOf, workNeeds } from '../trade/trade'
import { browserStorage, clearSave, loadSave, olderTrade, olderWorld, storeSave, strangers, type Folk, type SaveData } from '../save/save'
import { DOOR, isStation, type Nearby, type Place, SPAWN, type StationId } from '../world/layout'
import { placePlayer, player, pulse } from '../world/runtime'
import { dutyAt } from '../world/square/bram/mind'
import { conversation, type Gossip, type LineId, type Moment, REMEMBERED, type VillagerId, VILLAGERS } from '../world/square/words'
import { elsaAt } from '../world/square/elsa/mind'
import { martaAt } from '../world/square/marta/mind'
import { rowanAt } from '../world/square/rowan/mind'
import { tobiasAt } from '../world/square/tobias/mind'
import type { Hand } from './hand'
import { allFulfilled, deliver, newProgress, noteBrew, readRequests, received, type Progress, type Reply } from './progress'

export type Phase = 'title' | 'intro' | 'play'
export type LedgerPage = 'recipes' | 'requests' | 'notes' | 'purse' | 'rank'
/** A line that stands on the screen for a few seconds, and then goes by itself. */
export type Notice = 'brewLeft' | 'brewBack' | 'doorStuck' | 'oneMore' | 'twoMore' | 'bramMore' | 'elsaMore' | 'martaMore' | 'tobiasMore' | 'rowanMore' | 'chapel' | 'workWaits' | 'ready' | 'gifts' | 'clothesStuck'

/** What lies on somebody's counter: things from Bram, a lesson from Elsa, and what is sold by the handful. */
export type GoodsId = ThingId | TaughtId | WareId | ClothesId | GlassId
/** Before Rowan's counter, or at the pegs by his own door: the part of him that is being dressed, and what he holds up to it. Null is nothing. */
export interface Fitting {
  slot: Slot
  held: ClothesId | null
  /** Counts up whenever he should turn round once. */
  turns: number
}
export interface Talk {
  who: VillagerId
  lines: readonly LineId[]
  at: number
  counter?: { sold: GoodsId | null }
  /** What Marta has heard, for the line that tells of it. */
  gossip?: Gossip
}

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

  /** Who is talking to him: three lines, and which of them is on the screen. At the counter, also what was bought last. */
  talk: Talk | null
  folk: Folk
  notice: Notice | null
  fitting: Fitting | null
  /** Which finer bottle he will fill next, if there are any. */
  glass: GlassId | null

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

const fresh = (): Pick<GameState, 'progress' | 'hand' | 'brewery' | 'world' | 'trade' | 'rest' | 'lapse' | 'result' | 'reply' | 'answer' | 'closing' | 'rising' | 'risen' | 'near' | 'station' | 'ledger' | 'place' | 'passing' | 'talk' | 'folk' | 'notice' | 'fitting' | 'glass'> => ({
  place: 'workshop',
  passing: null,
  talk: null,
  folk: strangers(),
  notice: null,
  fitting: null,
  glass: null,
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
  ...(VILLAGERS.some((who) => s.folk[who].talks > 0) ? { folk: s.folk } : {}),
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
  const trade = save.trade ?? olderTrade(save.progress, mailDay(world.time))
  // Whoever had his rank before there were clothes to go with it finds them on his pegs, and is told so once.
  const gifts = giftsWait(trade)
  set({ ...fresh(), progress: save.progress, hand: save.hand, brewery: save.brewery, world, trade: gifts ? { ...trade, gifts: trade.made } : trade, place: save.player.place ?? 'workshop', folk: save.folk ?? strangers(), phase: 'play', ...(gifts ? { notice: 'gifts' } : {}) })
}

export function returnToTitle(): void {
  saveNow()
  set({ phase: 'title', station: null, rest: null, lapse: null, near: null, ledger: null, settingsOpen: false, result: null, reply: null, answer: null, closing: 'no', rising: null, risen: null, talk: null, passing: null, notice: null, fitting: null, place: 'workshop' })
}

/* Moving between stations, the Ledger and the settings */

export function enterStation(id: StationId): void {
  if (!canWalk(get())) return
  pulse('reach')
  if (id === 'desk') return openLedger('requests')
  set({ station: id, ...(id === 'pegs' ? { fitting: fittingFor('hat', get().trade) } : {}) })
}

/** Whatever is within reach: a station, the door, or somebody. */
export function use(near: Nearby): void {
  if (isStation(near)) return enterStation(near)
  if (!canWalk(get())) return
  if (near !== 'door' && near !== 'home') return greet(near)
  goThrough(near === 'door' ? 'square' : 'workshop')
}

export function leaveStation(): void {
  const changed = get().station === 'pegs'
  set({ station: null, rest: null, fitting: null })
  if (changed) saveNow()
}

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

/** Something is on the fire or in the still. What stands in the settling jar needs nobody. */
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

/* The people outside */

/** What the sky looks like to somebody who stands under it. */
export const skyNow = (world: World): Weather => skyOf(airOf(world))

/** A bottle in his hand that this person has asked for. */
export function forPerson({ hand, progress, trade }: Pick<GameState, 'hand' | 'progress' | 'trade'>, who: VillagerId): LetterId | 'first' | null {
  if (hand?.kind !== 'bottle') return null
  const { potion } = hand.report
  if (!allFulfilled(progress)) return !isTaught(potion) && potion === ASKED[who] && !progress.requests[potion].fulfilled ? 'first' : null
  return ordersFor(trade, bottleOf(hand), who)[0]?.id ?? null
}
/** What each of them asked for in the very first letter. Tobias and Rowan heard of him later. */
const ASKED: Readonly<Partial<Record<VillagerId, FirstPotionId>>> = { bram: 'rustRemover', elsa: 'fieldTonic', marta: 'feverDraught' }

/** He is there, and sells: Bram while he works, Elsa while she is at her table or in the garden, Marta as long as the inn is open. */
const atWork = (who: VillagerId, world: World): boolean => {
  const hour = hourOf(world.time)
  const air = airOf(world)
  return who === 'bram' ? dutyAt(hour, air) === 'work' : { elsa: elsaAt, marta: martaAt, tobias: tobiasAt, rowan: rowanAt }[who](hour, air) === 'open'
}
/** What lies on the counter. Nobody shows him anything that he could not use. */
export function goodsOf({ trade }: Pick<GameState, 'trade'>, who: VillagerId): GoodsId[] {
  if (who === 'bram') return trade.points > 0 && thingsOf('bram').some((id) => !trade.owned.includes(id)) ? thingsOf('bram') : []
  if (who === 'marta') return waresOf(trade, 'marta')
  // The two on the east side heard of him later. They sell to whoever gets letters.
  if (who === 'tobias') return trade.day === null ? [] : [...GLASS, ...thingsOf('tobias')]
  if (who === 'rowan') return trade.day === null ? [] : CLOTHES_IDS.filter((id) => CLOTHES[id].price !== undefined)
  return [...lessonsFor(trade).map((l) => l.recipe), ...waresOf(trade, 'elsa')]
}
/** A counter is open for whoever has earned something, and as long as there is anything on it. */
export const counterOpen = (s: Pick<GameState, 'world' | 'trade' | 'place'>, who: VillagerId): boolean => s.place === 'square' && goodsOf(s, who).length > 0 && atWork(who, s.world)

/** What Marta knows today: tomorrow's sky, and who will write next. */
export const gossipNow = ({ world, trade }: Pick<GameState, 'world' | 'trade'>): Gossip => ({ ...tomorrow(world), next: nextWriter(trade) })

export function momentOf(s: Pick<GameState, 'world' | 'progress' | 'hand' | 'folk' | 'trade'>, who: VillagerId): Moment {
  const { world, progress, folk, trade } = s
  const goods = counterOpen({ world, trade, place: 'square' }, who) ? goodsOf(s, who) : []
  return {
    who,
    part: partOf(world.time),
    weather: skyNow(world),
    wet: world.damp > 0.3,
    got: ASKED[who] ? received(progress, ASKED[who]) : null,
    carried: forPerson(s, who) !== null,
    counter: who === 'bram' ? THINGS.some((id) => goods.includes(id) && mayBuy(trade, id)) : who === 'elsa' ? lessonsFor(trade).some((l) => l.price <= trade.coins) && goods.length > 0 : goods.length > 0,
    hat: levelNow(trade) >= 4,
    fever: progress.requests.feverDraught.fulfilled,
    tonic: progress.requests.fieldTonic.fulfilled,
    rust: progress.requests.rustRemover.fulfilled,
    letters: trade.past.filter((id) => TRADE.letters[id].who === who),
    knows: trade.knows ?? [],
    together: together(trade),
    talks: folk[who].talks,
    ...(who === 'marta' && trade.day !== null ? { gossip: gossipNow(s) } : {}),
  }
}

export function greet(who: VillagerId): void {
  const s = get()
  if (!canWalk(s) || s.place !== 'square') return
  const moment = momentOf(s, who)
  set({ talk: { who, lines: conversation(moment, s.folk[who].heard), at: 0, ...(moment.gossip ? { gossip: moment.gossip } : {}) }, notice: null })
}

/** What was heard is remembered. What Marta said about the next letter will come true. */
function heard({ talk, folk, trade }: GameState): Partial<GameState> {
  if (!talk) return {}
  const { talks, heard: before } = folk[talk.who]
  const said = talk.lines.slice(0, talk.at + 1)
  const next = said.includes('gossip') && talk.gossip?.next
  return { talk: null, fitting: null, folk: { ...folk, [talk.who]: { talks: talks + 1, heard: [...before, ...said].slice(-REMEMBERED) } }, ...(next ? { trade: { ...trade, rumour: next } } : {}) }
}

/** The next thing they say, or the end of it. */
export function nextLine(): void {
  const s = get()
  if (!s.talk) return
  if (s.talk.at + 1 < s.talk.lines.length) return set({ talk: { ...s.talk, at: s.talk.at + 1 } })
  set(heard(s))
  rise()
  saveNow()
}

/** Over to the counter, and back to the talk. */
export function lookAtCounter(open: boolean): void {
  const s = get()
  if (!s.talk || (open && !counterOpen(s, s.talk.who))) return
  const { counter: _, ...talk } = s.talk
  pulse('reach')
  set({ talk: open ? { ...talk, counter: { sold: null } } : talk, fitting: open && s.talk.who === 'rowan' ? fittingFor('robe', s.trade, true) : null })
}

const isThing = (id: GoodsId): id is ThingId => (THINGS as readonly GoodsId[]).includes(id)
/** He has the silver for it, and room. */
export const mayHave = (trade: Trade, id: GoodsId): boolean => (isThing(id) ? mayBuy(trade, id) : isCloth(id) ? mayWear(trade, id) : isGlass(id) ? mayBottle(trade, id) : isWare(id) ? mayStock(trade, id) : lessonsFor(trade).some((l) => l.recipe === id && l.price <= trade.coins))

export function buyGoods(id: GoodsId): void {
  const { talk, trade, brewery } = get()
  if (!talk?.counter || !mayHave(trade, id)) return
  pulse('coins')
  const sold = { talk: { ...talk, counter: { sold: id } } }
  if (isCloth(id)) set({ trade: buyCloth(trade, id), ...sold })
  else if (isGlass(id)) set({ trade: buyGlass(trade, id), ...sold })
  else if (isWare(id)) set({ trade: stockUp(trade, id), ...sold })
  else if (isThing(id)) {
    // The rack stands where his logs lay to dry. The boy has put them on it.
    const { drying: _, ...tidy } = brewery
    set({ trade: buy(trade, id), ...sold, ...(id === 'rack' ? { brewery: tidy } : {}) })
  } else {
    const learned = learn(trade, id)!
    // The light of a new level waits until he has said goodbye.
    set({ trade: learned.trade, ...sold, rising: { risen: learned.risen, ready: learned.ready } })
  }
  saveNow()
}

/* Clothes: before Rowan's counter, and at the pegs by the door */

/** What lies ready for this part of him: in her shop what she sells, at home what is his. */
export const choicesFor = ({ talk, trade }: Pick<GameState, 'talk' | 'trade'>, slot: Slot): (ClothesId | null)[] => (talk ? ofSlot(slot).filter((id) => CLOTHES[id].price !== undefined) : pegsFor(trade, slot))
/** In the shop he begins with the first piece that is not his yet, at home with what he has on. */
const fittingFor = (slot: Slot, trade: Trade, shop = false): Fitting => {
  const worn = wornNow(trade)[slot]
  const sold = shop ? ofSlot(slot).filter((id) => CLOTHES[id].price !== undefined) : []
  return { slot, held: shop ? (sold.find((id) => !hasCloth(trade, id)) ?? sold[0]!) : worn, turns: 0 }
}
export function lookAt(slot: Slot): void {
  const { fitting, trade, talk } = get()
  if (fitting) set({ fitting: { ...fittingFor(slot, trade, talk !== null), turns: fitting.turns + 1 } })
}
/** Holds something up to him. At home that is all it takes: it is his. */
export function tryOn(held: ClothesId | null): void {
  const { fitting, talk, trade } = get()
  if (!fitting || (held !== null && CLOTHES[held].slot !== fitting.slot)) return
  pulse('reach')
  set({ fitting: { ...fitting, held, turns: fitting.turns + 1 }, ...(talk ? {} : { trade: putOn(trade, fitting.slot, held) }) })
}
/** Something from Rowan that is his already, and that he wants to keep on. */
export function wearNow(id: ClothesId): void {
  set((s) => ({ trade: putOn(s.trade, CLOTHES[id].slot, id) }))
  saveNow()
}
export const turnRound = (): void => set((s) => (s.fitting ? { fitting: { ...s.fitting, turns: s.fitting.turns + 1 } } : {}))
/** What is to be seen on him at this moment: what he has on, and what he is trying. */
export const wornOn = ({ trade, fitting }: Pick<GameState, 'trade' | 'fitting'>): Worn => (fitting ? { ...wornNow(trade), [fitting.slot]: fitting.held } : wornNow(trade))

/** Walks away in the middle of it. It still counts: they have been heard. */
export function endTalk(): void {
  const s = get()
  if (!s.talk) return
  set(heard(s))
  rise()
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

/** Jars on the shelf: the three old ones, and what he has bought for the recipes that he knows. */
export const onShelf = ({ trade }: Pick<GameState, 'trade'>): IngredientId[] => INGREDIENT_IDS.filter((id) => !isWare(id) || stockOf(trade, id) > 0)
/** How much of it there is: of the old ones as much as he likes. */
export const plentyOf = ({ trade }: Pick<GameState, 'trade'>, id: IngredientId): number => (isWare(id) ? stockOf(trade, id) : BALANCE.limits.measures)
/** No two baskets of galls are equally strong, but the same one always is. */
const strength = ({ trade, progress }: GameState): number => {
  const n = Math.sin((trade.seed % 9973) * 12.9898 + (progress.notes.ironGallInk.brewed + 1) * 78.233) * 43758.5453
  return Math.round((1 + BALANCE.ink.strongest * (2 * (n - Math.floor(n)) - 1)) * 100) / 100
}

export function takeIngredient(ingredient: IngredientId, measures: number): void {
  const s = get()
  if (s.hand || measures > plentyOf(s, ingredient)) return
  pulse('scoop')
  set({
    hand: { kind: 'ingredient', portion: { ingredient, measures, fineness: 0, ...(ingredient === 'oakGalls' ? { rich: strength(s) } : {}) } },
    ...(isWare(ingredient) ? { trade: useUp(s.trade, ingredient, measures) } : {}),
  })
}

/** Back into its jar, as long as nobody has ground it. */
export function putBack(): void {
  const { hand, trade } = get()
  if (hand?.kind !== 'ingredient') return
  const { ingredient, measures, fineness } = hand.portion
  pulse('tip')
  set({ hand: null, ...(isWare(ingredient) && fineness < 0.05 ? { trade: useUp(trade, ingredient, -measures) } : {}) })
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

/** Wax, honey, iron and the rest: a measure for each bottle that he has measured out, from what he has in the house. */
export const extraNow = (s: Pick<GameState, 'progress' | 'trade' | 'hand' | 'brewery'>, id: ExtraId): number => (takes(s.brewery.cauldron, id) ? Math.min(ladlesFor({ ...s, brewery: { ...s.brewery, cauldron: { ...s.brewery.cauldron, water: 0 } } }, 'cauldron'), stockOf(s.trade, id)) : 0)
export function potAddExtra(id: ExtraId): void {
  const s = get()
  const n = extraNow(s, id)
  if (n < 1) return
  pulse(id === 'ironVitriol' ? 'pinch' : 'tip')
  set({ trade: useUp(s.trade, id, n) })
  pot((c) => cauldron.addExtra(c, id, n))
}

export function potTurnLid(): void {
  pulse('lid')
  pot(turnLid)
}

export const gearNow = ({ trade }: Pick<GameState, 'trade'>): Gear => gearOf(trade.owned, wornNow(trade).gloves)
/** How damp the wood is that he puts on the fire. From the rack it is always dry, and under a cloak it gets only half as wet. */
export const dampOf = ({ world, trade }: Pick<GameState, 'world' | 'trade'>): number => (gearOf(trade.owned).rack ? 0 : world.damp * (wornNow(trade).cloak === 'cloak' ? USES.cloak.damp : 1))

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

/* The settling jar */

/** This brew would get clear in the jar, and the jar is free. */
export const jarWaits = ({ hand, brewery }: Pick<GameState, 'hand' | 'brewery'>): boolean => hand?.kind === 'brew' && mustSettle(hand.brew) && !brewery.jar
export function jarFill(): void {
  const { hand, brewery } = get()
  if (hand?.kind !== 'brew' || !jarWaits({ hand, brewery })) return
  pulse('ladle')
  set({ hand: null, brewery: { ...brewery, jar: fillJar(hand.brew) } })
}
export function jarTake(): void {
  const { hand, brewery: { jar, ...rest } } = get()
  const brew = jar && takePoured(jar)
  if (hand || !brew) return
  pulse('ladle')
  set({ hand: { kind: 'brew', brew }, brewery: rest })
}
export function jarEmpty(): void {
  const { jar: _, ...brewery } = get().brewery
  pulse('tip')
  set({ brewery })
}

/* Bottling, delivery, and the letters back */

export function corkBottle(): void {
  const s = get()
  const { hand, progress } = s
  if (hand?.kind !== 'brew') return
  const count = bottlesNow(s)
  const report = scoreBrew(hand.brew)
  // A finer bottle for each of them, or a plain one for all.
  const glass = glassNow(s, count)
  const best = report.quality > progress.notes[report.potion].best && progress.notes[report.potion].brewed > 0
  pulse('cork')
  set({ hand: { kind: 'bottle', brew: hand.brew, report, ...(count > 1 ? { count } : {}), ...(glass ? { glass } : {}) }, ...(glass ? { trade: useGlass(s.trade, glass, count) } : {}), progress: noteBrew(progress, report), result: { report, best } })
  saveNow()
}

/** The glass that he has picked, if there is enough of it for what he pours. */
export const glassNow = ({ glass, trade }: Pick<GameState, 'glass' | 'trade'>, count: number): GlassId | null => (glass && bottlesLeft(trade, glass) >= count ? glass : null)
export const pickGlass = (glass: GlassId | null): void => set({ glass })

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
const bottleOf = ({ report: { potion, quality }, count, glass }: InHand): Bottle => ({ potion, quality, ...(count ? { count } : {}), ...(glass ? { glass } : {}) })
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
  if (!sent) return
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
    set({ ...rest, station: hand && !inPerson ? s.station : null, notice: answer.kind === 'chapel' ? 'chapel' : answer.kind === 'waits' ? 'workWaits' : inPerson && s.talk ? MORE[s.talk.who] : answer.left === 1 ? 'oneMore' : 'twoMore' })
    rise()
  }
  saveNow()
}

const MORE = { bram: 'bramMore', elsa: 'elsaMore', marta: 'martaMore', tobias: 'tobiasMore', rowan: 'rowanMore' } as const

/** Somebody holds out a hand, and gets what he or she asked for. */
export function handOver(): void {
  const s = get()
  const order = s.talk && forPerson(s, s.talk.who)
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
const parted = (s: GameState): Partial<GameState> => heard(s)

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
function brewed(s: GameState, steps: number, hands: Hands): Pick<GameState, 'brewery' | 'world'> {
  let { brewery } = s
  const gear = gearNow(s)
  const { step } = BALANCE.clock
  const damp = dampOf(s)
  const { brewed: before } = s.world
  const { wind } = airOf(s.world)
  for (let i = 0; i < steps; i++) brewery = stepBrewery(brewery, hands, step, { damp, gust: gustAt(before + i * step, wind) }, gear)
  // Only time spent in front of it counts as having seen it.
  const seen = s.station === 'cauldron' && pointsToChain(s) ? { chain: (s.world.chain ?? 0) + steps * step } : {}
  return { brewery, world: { ...s.world, brewed: before + steps * step, ...seen } }
}

export function advanceBrewery(steps: number, hands: Hands): void {
  if (steps > 0) set((s) => (brewWaits(s) ? s : brewed(s, steps, hands)))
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
  const { world, brewery } = brewing(s) ? { world: later, brewery: s.brewery } : brewed({ ...s, world: later }, Math.round(hours / hoursIn(BALANCE.clock.step)), {})
  return { world, brewery: eased(brewery, later), trade: mail(s, s.world, later) }
}

/** Nobody falls asleep next to a brew that still needs them. At Marta's table it is out of sight, and waits. */
export const mayRest = (s: GameState): boolean => s.place === 'square' || (s.brewery.cauldron.charge === null && s.brewery.alembic.charge === null)

/** Dusk and night, if somebody has asked for a bottle at that hour and it is not there yet. Otherwise nobody needs to wait for them. */
export const lateWishes = ({ trade, world }: Pick<GameState, 'trade' | 'world'>): ('dusk' | 'night')[] =>
  (['dusk', 'night'] as const).filter((part) => partOf(world.time) !== part && trade.open.some((o) => wishOf(o) === part))

/** Sits by the fire until the clock shows this hour. */
export function restUntil(hour: number): void {
  const s = get()
  if ((s.station !== 'fireside' && s.station !== 'table') || s.rest || !mayRest(s)) return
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
