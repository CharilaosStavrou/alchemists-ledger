import { create } from 'zustand'
import type { IngredientId } from '../data/balance'
import { BALANCE } from '../data/balance'
import * as alembic from '../sim/alembic'
import { feedFire, newBrewery, setToDry, stepBrewery, type Brewery } from '../sim/brewery'
import * as cauldron from '../sim/cauldron'
import { hoursIn, nextTime, partOf } from '../sim/day'
import { smooth } from '../sim/maths'
import { scoreBrew, type BrewReport } from '../sim/scoring'
import type { Outside } from '../sim/types'
import { airOf, gustAt, letWeatherIn, newWorld, passTime, type Weather, type World } from '../sim/weather'
import { browserStorage, clearSave, loadSave, olderWorld, storeSave, strangers, type Folk, type SaveData } from '../save/save'
import { DOOR, isStation, type Nearby, type Place, SPAWN, type StationId } from '../world/layout'
import { placePlayer, player, pulse } from '../world/runtime'
import { conversation, type LineId, type Moment, REMEMBERED } from '../world/square/bram/words'
import type { Hand } from './hand'
import { deliver, newProgress, noteBrew, readRequests, received, type Progress, type Reply } from './progress'

export type Phase = 'title' | 'intro' | 'play'
export type LedgerPage = 'recipes' | 'requests' | 'notes'
/** A line that stands on the screen for a few seconds, and then goes by itself. */
export type Notice = 'brewLeft' | 'brewBack' | 'doorStuck'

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
  /** Sitting by the fire while the hours go by. `spent` counts real seconds. */
  rest: { from: number; until: number; spent: number } | null

  /** What Bram is saying: three lines, and which of them is on the screen. */
  talk: { lines: readonly LineId[]; at: number } | null
  folk: Folk
  notice: Notice | null

  /** Cards that wait for the player: the bottled result, the letter back, the closing. */
  result: { report: BrewReport; best: boolean } | null
  reply: Reply | null
  closing: 'no' | 'due' | 'showing'
}

const store = browserStorage()

const fresh = (): Pick<GameState, 'progress' | 'hand' | 'brewery' | 'world' | 'rest' | 'result' | 'reply' | 'closing' | 'near' | 'station' | 'ledger' | 'place' | 'passing' | 'talk' | 'folk' | 'notice'> => ({
  place: 'workshop',
  passing: null,
  talk: null,
  folk: strangers(),
  notice: null,
  progress: newProgress(),
  hand: null,
  brewery: newBrewery(),
  world: newWorld(BALANCE.day.start, Math.floor(Math.random() * 1e9)),
  rest: null,
  result: null,
  reply: null,
  closing: 'no',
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
  s.phase !== 'play' || s.ledger !== null || s.settingsOpen || s.result !== null || s.reply !== null || s.closing === 'showing' || s.talk !== null || s.passing !== null || (s.place === 'square' && !s.squareReady)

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
  brewery: s.brewery,
  world: s.world,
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
  set({ ...fresh(), progress: save.progress, hand: save.hand, brewery: save.brewery, world: save.world ?? olderWorld(save.progress), place: save.player.place ?? 'workshop', folk: save.folk ?? strangers(), phase: 'play' })
}

export function returnToTitle(): void {
  saveNow()
  set({ phase: 'title', station: null, rest: null, near: null, ledger: null, settingsOpen: false, result: null, reply: null, closing: 'no', talk: null, passing: null, notice: null, place: 'workshop' })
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
  if (s.phase !== 'play' || s.settingsOpen || s.result || s.reply || s.closing === 'showing' || s.talk || s.passing) return
  set({ ledger: page ?? 'recipes' })
  if (page === 'requests') turnTo('requests')
}

export function turnTo(page: LedgerPage): void {
  set((s) => ({ ledger: page, progress: page === 'requests' ? readRequests(s.progress) : s.progress }))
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

export const momentOf = ({ world, progress, hand, folk }: Pick<GameState, 'world' | 'progress' | 'hand' | 'folk'>): Moment => ({
  part: partOf(world.time),
  weather: skyNow(world),
  wet: world.damp > 0.3,
  rust: received(progress, 'rustRemover'),
  carried: hand?.kind === 'bottle' && hand.report.potion === 'rustRemover',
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

/** Walks away in the middle of it. It still counts: he has been heard. */
export function endTalk(): void {
  const { talk, folk } = get()
  if (!talk) return
  set({ talk: null, folk: { bram: { talks: folk.bram.talks + 1, heard: [...folk.bram.heard, ...talk.lines.slice(0, talk.at + 1)].slice(-REMEMBERED) } } })
  saveNow()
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
  pulse('splash')
  pot(cauldron.addWater)
}

export function potAddCharge(): void {
  const { hand, brewery } = get()
  if (hand?.kind !== 'ingredient' || brewery.cauldron.charge) return
  pulse('tip')
  set({ hand: null })
  pot((c) => cauldron.addCharge(c, hand.portion))
}

/** What the weather does to the hearth at this moment. */
export const outsideNow = ({ world }: GameState): Outside => ({ damp: world.damp, gust: gustAt(world.brewed, airOf(world).wind) })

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
  pot(cauldron.pumpBellows)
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
  pulse('splash')
  still(alembic.addWater)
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
  const { hand, progress } = get()
  if (hand?.kind !== 'brew') return
  const report = scoreBrew(hand.brew)
  const best = report.quality > progress.notes[report.potion].best && progress.notes[report.potion].brewed > 0
  pulse('cork')
  set({ hand: { kind: 'bottle', brew: hand.brew, report }, progress: noteBrew(progress, report), result: { report, best } })
  saveNow()
}

export function closeResult(keep: boolean): void {
  set((s) => ({ result: null, hand: keep ? s.hand : null, station: null }))
  saveNow()
}

export function sendBottle(): void {
  const { hand, progress, world } = get()
  if (hand?.kind !== 'bottle') return
  const sent = deliver(progress, hand.report)
  pulse('post')
  set({ hand: null, progress: sent.progress, world: letWeatherIn(world), reply: sent.reply, ...(sent.closing ? { closing: 'due' } : {}) })
  saveNow()
}

export function closeReply(): void {
  set((s) => ({ reply: null, station: null, closing: s.closing === 'due' ? 'showing' : s.closing }))
}

export function finishClosing(): void {
  set({ closing: 'no' })
  saveNow()
}

/* The clock */

/** Works the brews on by whole steps. Gusts are counted in the same steps, so the same play always ends the same. */
function brewed(s: GameState, steps: number, pestle: number): Pick<GameState, 'brewery' | 'world'> {
  let { brewery } = s
  const { step } = BALANCE.clock
  const { damp, brewed: before } = s.world
  const { wind } = airOf(s.world)
  for (let i = 0; i < steps; i++) brewery = stepBrewery(brewery, pestle, step, { damp, gust: gustAt(before + i * step, wind) })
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
  set(brewery === s.brewery ? { world } : { world, brewery })
}

/** Nobody falls asleep next to a brew that still needs them. */
export const mayRest = (s: GameState): boolean => s.brewery.cauldron.charge === null && s.brewery.alembic.charge === null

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
  const hours = Math.max(0, time - s.world.time)
  const world = passTime(s.world, hours)
  const steps = Math.round(hours / hoursIn(BALANCE.clock.step))
  const next = brewed({ ...s, world }, steps, 0)
  set({ world: next.world, brewery: eased(next.brewery, world), rest: spent < BALANCE.day.restSeconds ? { from, until, spent } : null })
  if (spent >= BALANCE.day.restSeconds) saveNow()
}
