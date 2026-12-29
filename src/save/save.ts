import { BALANCE, EXTRA_IDS, FIRST_POTIONS, type FirstPotionId, INGREDIENT_IDS, POTION_IDS, TAUGHT, type IngredientId, type PotionId } from '../data/balance'
import { CLOTHES, isCloth, SLOTS } from '../data/clothes'
import { GLASS, LETTER_IDS, type LetterId, PEOPLE, THINGS, type ThingId, TRADE, WARES } from '../data/trade'
import { emptyAlembic } from '../sim/alembic'
import { newBrewery, type Brewery } from '../sim/brewery'
import { newWorld, WEATHERS, type Weather, type World } from '../sim/weather'
import { emptyCauldron } from '../sim/cauldron'
import { scoreBrew } from '../sim/scoring'
import { newCraft } from '../sim/craft'
import { movedUp } from '../trade/levels'
import type { AlembicState, Brew, BrewRecord, CauldronState, Craft, DryingLogs, JarState, Portion } from '../sim/types'
import type { Hand } from '../state/hand'
import { allFulfilled, newProgress, type Progress } from '../state/progress'
import { newMorning } from '../trade/mornings'
import { type Entry, newTrade, type Order, type Trade, tradeOf, type Work } from '../trade/trade'
import { DOOR, type Place, ROOM, SPAWN } from '../world/layout'
import { isFree, settle } from '../world/navigation'
import { LINES, type LineId, REMEMBERED, type VillagerId, VILLAGERS } from '../world/square/words'
import { OUTSIDE } from '../world/square/walk'

export const SAVE_VERSION = 1
export const SAVE_KEY = 'alchemists-ledger/save'
const SETTINGS_KEY = 'alchemists-ledger/settings'

export interface PlayerSpot {
  x: number
  z: number
  yaw: number
  /** Only there when he was outside. */
  place?: Exclude<Place, 'workshop'>
}

/** What he and the villagers know of each other. */
/** How often he talked with each of them, and what they said lately, oldest first. */
export type Folk = Record<VillagerId, { talks: number; heard: readonly LineId[] }>
export const strangers = (): Folk => ({ bram: { talks: 0, heard: [] }, elsa: { talks: 0, heard: [] }, marta: { talks: 0, heard: [] }, tobias: { talks: 0, heard: [] }, rowan: { talks: 0, heard: [] } })

export interface SaveData {
  progress: Progress
  hand: Hand
  brewery: Brewery
  player: PlayerSpot
  /** Not there in saves from before the clock and the weather. */
  world?: World
  /** Not there in saves from before there were orders. */
  trade?: Trade
  /** Not there until he has talked with somebody. */
  folk?: Folk
}

export type Quality = 'auto' | 'low' | 'medium' | 'high'
export type TextSize = 'small' | 'normal' | 'large' | 'huge'
export const QUALITIES: readonly Quality[] = ['auto', 'low', 'medium', 'high']
export const TEXT_SIZES: readonly TextSize[] = ['small', 'normal', 'large', 'huge']
export const SENSITIVITY = { min: 0.3, max: 2.5 } as const

export interface Settings {
  quality: Quality
  sensitivity: number
  textSize: TextSize
  reducedMotion: boolean
  /** Light from lightning. Reduced motion turns it off as well. */
  flashes: boolean
  muted: boolean
  /** How loud, 0 to 1: everything, and then each kind on its own. */
  volume: number
  music: number
  effects: number
  weather: number
}

export const VOLUMES = ['volume', 'music', 'effects', 'weather'] as const

export const DEFAULT_SETTINGS: Settings = { quality: 'auto', sensitivity: 1, textSize: 'normal', reducedMotion: false, flashes: true, muted: false, volume: 0.8, music: 0.6, effects: 0.8, weather: 0.8 }

/* Reading untrusted data: every reader returns undefined for anything unexpected. */

type Dict = Record<string, unknown>
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high
const isIngredient = (v: unknown): v is IngredientId => INGREDIENT_IDS.includes(v as IngredientId)

/** Keeps `v` only when it has every numeric field of `example`, each inside its range. */
function numbers<T extends object>(v: unknown, ranges: Record<keyof T & string, readonly [number, number]>): T | undefined {
  if (!isDict(v)) return undefined
  const out: Dict = {}
  for (const [key, [low, high]] of Object.entries<readonly [number, number]>(ranges)) {
    if (!isNumber(v[key], low, high)) return undefined
    out[key] = v[key]
  }
  return out as T
}

const SHARE = [0, 1] as const
const LONG = 1e9
const { measures: MAX_MEASURES, water: MAX_WATER } = BALANCE.limits

const readRecord = (v: unknown) => numbers<BrewRecord>(v, { seconds: [0, LONG], hotSeconds: [0, LONG], peak: [0, 2000], heatSum: [0, 1e12] })

function readPortion(v: unknown): Portion | undefined {
  if (!isDict(v) || !isIngredient(v.ingredient)) return undefined
  const n = numbers<Omit<Portion, 'ingredient' | 'rich'>>(v, { measures: [1, MAX_MEASURES], fineness: SHARE })
  return n && { ingredient: v.ingredient, ...n, ...(isNumber(v.rich, 0.5, 1.5) ? { rich: v.rich } : {}) }
}

/** `null` is a valid charge (an empty vessel), so it must be told apart from a damaged one. */
const readCharge = (v: unknown): Portion | null | undefined => (v === null ? null : readPortion(v))

/** What belongs to a recipe of Elsa. Whatever is damaged begins again, so that nobody loses the pot for it. */
function readCraft(v: unknown): { craft: Craft } | undefined {
  if (!isDict(v)) return undefined
  const n = numbers<Omit<Craft, 'added'>>(v, { melted: SHARE, set: SHARE, lumps: SHARE, lost: SHARE, bitten: [0, 200], froth: SHARE, clots: SHARE })
  const added = Object.fromEntries(EXTRA_IDS.flatMap((id) => (isDict(v.added) && isNumber(v.added[id], 0.01, 200) ? [[id, v.added[id]]] : [])))
  return { craft: { ...newCraft(), ...n, added } }
}

function readCauldron(v: unknown): CauldronState {
  const n = numbers<Omit<CauldronState, 'charge' | 'record' | 'damp' | 'damper' | 'craft' | 'lid' | 'stir'>>(v, {
    water: [0, MAX_WATER],
    fuel: [0, BALANCE.cauldron.maxLogs],
    air: SHARE,
    fire: [0, 10],
    ironTemp: [0, 2000],
    temp: [0, 200],
    extracted: SHARE,
    bitter: SHARE,
    scorched: SHARE,
    cloud: SHARE,
  })
  const charge = readCharge((v as Dict | undefined)?.charge)
  const record = readRecord((v as Dict | undefined)?.record)
  if (!n || charge === undefined || !record) return emptyCauldron()
  const { damp, damper, lid } = v as Dict
  const taught = charge !== null && BALANCE.potions[BALANCE.ingredients[charge.ingredient].potion].extras !== undefined
  return { ...n, charge, record, ...(isNumber(damp, 0.001, BALANCE.cauldron.maxLogs) ? { damp } : {}), ...(damper === true ? { damper } : {}), ...(lid === true ? { lid } : {}), ...(taught ? (readCraft((v as Dict).craft) ?? { craft: newCraft() }) : {}) }
}

function readAlembic(v: unknown): AlembicState {
  const n = numbers<Omit<AlembicState, 'charge' | 'record' | 'cold'>>(v, {
    water: [0, MAX_WATER],
    flame: SHARE,
    heat: SHARE,
    temp: [0, 200],
    vapour: [0, BALANCE.alembic.vapourMax],
    collected: SHARE,
    impurity: SHARE,
  })
  const charge = readCharge((v as Dict | undefined)?.charge)
  const record = readRecord((v as Dict | undefined)?.record)
  const { cold } = isDict(v) ? v : {}
  return n && charge !== undefined && record ? { ...n, charge, record, ...(isNumber(cold, 0.001, 1) ? { cold } : {}) } : emptyAlembic()
}

function readJar(v: unknown): JarState | undefined {
  const n = numbers<Omit<JarState, 'brew'>>(v, { settled: SHARE, tilt: SHARE, poured: SHARE, drawn: [0, 10] })
  const brew = isDict(v) ? readBrew(v.brew) : undefined
  return n && brew && { brew, ...n }
}

function readBrewery(v: unknown): Brewery {
  if (!isDict(v)) return newBrewery()
  const drying = numbers<DryingLogs>(v.drying, { logs: [1, BALANCE.cauldron.dryingLogs], damp: SHARE })
  const jar = readJar(v.jar)
  return { mortar: readPortion(v.mortar) ?? null, cauldron: readCauldron(v.cauldron), alembic: readAlembic(v.alembic), ...(drying ? { drying } : {}), ...(jar ? { jar } : {}) }
}

const isWeather = (v: unknown): v is Weather => WEATHERS.includes(v as Weather)

function readWorld(v: unknown): World | undefined {
  if (!isDict(v) || !isWeather(v.weather) || !isWeather(v.before)) return undefined
  const n = numbers<Omit<World, 'weather' | 'before' | 'begun' | 'chain'>>(v, { time: [0, 1e7], seed: [0, 2 ** 32], spell: [0, LONG], since: [-24, 1e7], until: [0, 1e7 + 48], damp: SHARE, brewed: [0, LONG] })
  if (!n) return undefined
  const world = { ...n, weather: v.weather, before: v.before, begun: v.begun === true, ...(isNumber(v.chain, 0, LONG) ? { chain: v.chain } : {}) }
  // A spell that ended long ago, or never ends, was not written by this game.
  return world.begun && (n.until < n.time - 1 || n.until > n.time + 48 || n.since > n.time) ? undefined : world
}

/** The clock of a save from before there was one: the dusk that the workshop always had. Whoever has sent a potion already gets weather. */
export const olderWorld = (p: Progress): World => {
  const world = newWorld(BALANCE.day.title)
  return FIRST_POTIONS.some((id) => p.requests[id].fulfilled) ? { ...world, begun: true, until: world.time + BALANCE.weather.firstChange } : world
}

/** What the first deliveries would have brought, for a save from before there were orders. Older ones do not even know how good each bottle was. */
export function olderTrade(p: Progress, today: number): Trade {
  const sent = FIRST_POTIONS.flatMap((potion) => {
    const { fulfilled, sent } = p.requests[potion]
    return fulfilled ? [{ potion, quality: Math.max(BALANCE.acceptFrom, sent ?? p.notes[potion].best) }] : []
  })
  const trade = tradeOf(sent, Math.floor(Math.random() * 1e9))
  // Whoever had done all three has waited long enough. His letters are there already.
  return allFulfilled(p) ? newMorning(trade, today) : trade
}

const isLetter = (v: unknown): v is LetterId => LETTER_IDS.includes(v as LetterId)
const isThing = (v: unknown): v is ThingId => THINGS.includes(v as ThingId)
const oneOf = <T extends string>(ids: readonly T[]) => (v: unknown): v is T => (ids as readonly unknown[]).includes(v)
const isPotion = oneOf<PotionId>(POTION_IDS)
const isFirst = oneOf<FirstPotionId>(FIRST_POTIONS)
const isGoods = oneOf(WARES)
const isGlass = oneOf(GLASS)
const listOf = <T>(v: unknown, fits: (x: unknown) => x is T): T[] => (Array.isArray(v) ? [...new Set(v.filter(fits))] : [])
const isQuality = (v: unknown): v is number => isNumber(v, 0, 100)

function readOrder(v: unknown): Order[] {
  if (!isDict(v) || !isLetter(v.id) || !isNumber(v.day, -1e6, 1e6) || !isNumber(v.wants, 1, 3) || !Array.isArray(v.sent)) return []
  const sent = v.sent.filter(isQuality)
  return sent.length < v.wants ? [{ id: v.id, day: Math.floor(v.day), wants: Math.floor(v.wants), sent, ...(Array.isArray(v.glass) && v.glass.some(isGlass) ? { glass: sent.map((_, i) => { const g: unknown = (v.glass as unknown[])[i]; return isGlass(g) ? g : null }) } : {}), ...(isNumber(v.whims, 1, 1e6) ? { whims: Math.floor(v.whims) } : {}) }] : []
}

function readWork(v: unknown): Work | null {
  if (!isDict(v)) return null
  const good = listOf(v.good, isFirst)
  const waits = Object.fromEntries(Object.entries(isDict(v.waits) ? v.waits : {}).filter(([id, q]) => isFirst(id) && !good.includes(id) && isQuality(q))) as Work['waits']
  // With everything there the judges would have met. So something is wrong with this one, and it begins again.
  return good.length + Object.keys(waits).length < FIRST_POTIONS.length ? { good, waits, tries: isNumber(v.tries, 0, LONG) ? Math.floor(v.tries) : 0 } : { good: [], waits: {}, tries: 0 }
}

const readEntry = (v: unknown): Entry[] =>
  isDict(v) && isNumber(v.day, -1e6, 1e6) && isNumber(v.pennies, -1e6, 1e6) && (isLetter(v.what) || isThing(v.what) || isPotion(v.what) || isGoods(v.what) || isCloth(v.what) || isGlass(v.what)) ? [{ day: v.day, what: v.what, pennies: v.pennies }] : []

/** What hangs on his pegs. Anything that belongs somewhere else, or that nobody sells, is left out. */
function readClothes(v: Dict): Pick<Trade, 'clothes' | 'wears' | 'gifts'> {
  const clothes = listOf(v.clothes, isCloth).filter((id) => CLOTHES[id].price !== undefined)
  const wears = Object.fromEntries(SLOTS.flatMap((slot) => { const id = isDict(v.wears) ? v.wears[slot] : undefined; return id === null || (isCloth(id) && CLOTHES[id].slot === slot) ? [[slot, id]] : [] }))
  return { ...(clothes.length > 0 ? { clothes } : {}), ...(Object.keys(wears).length > 0 ? { wears } : {}), ...(isNumber(v.gifts, 0, TRADE.levels.masterpieces.length) ? { gifts: Math.floor(v.gifts) } : {}) }
}

function readTrade(v: unknown): Trade | undefined {
  if (!isDict(v) || (v.day !== null && !isNumber(v.day, -1e6, 1e6))) return undefined
  const n = numbers<Pick<Trade, 'seed' | 'points' | 'made' | 'coins'>>(v, { seed: [0, 2 ** 32], points: [0, 1e7], made: [0, TRADE.levels.masterpieces.length], coins: [0, 1e7] })
  if (!n) return undefined
  const orders = (Array.isArray(v.open) ? v.open : []).flatMap(readOrder)
  const open = orders.filter((o, i) => orders.findIndex((other) => other.id === o.id) === i).slice(0, TRADE.mornings.open)
  const wrote = Object.fromEntries(Object.entries(isDict(v.wrote) ? v.wrote : {}).filter(([who, day]) => (PEOPLE as readonly string[]).includes(who) && isNumber(day, -1e6, 1e6))) as Trade['wrote']
  const knows = listOf(v.knows, oneOf(TAUGHT))
  const stock = Object.fromEntries(WARES.flatMap((id) => (isDict(v.stock) && isNumber(v.stock[id], 1, TRADE.shelf) ? [[id, Math.floor(v.stock[id])]] : [])))
  return {
    ...newTrade(n.seed),
    points: v.count === 2 ? Math.floor(n.points) : movedUp(Math.floor(n.points)),
    made: Math.floor(n.made),
    coins: Math.floor(n.coins),
    day: v.day === null ? null : Math.floor(v.day as number),
    owned: listOf(v.owned, isThing),
    open,
    chosen: open.some((o) => o.id === v.chosen) ? (v.chosen as LetterId) : null,
    past: listOf(v.past, isLetter),
    gone: listOf(v.gone, isLetter),
    wrote,
    unread: v.unread === true && open.length > 0,
    work: readWork(v.work),
    book: (Array.isArray(v.book) ? v.book : []).flatMap(readEntry).slice(0, 20),
    ...(isDict(v.served) ? { served: Object.fromEntries(PEOPLE.flatMap((who) => (isDict(v.served) && isNumber(v.served[who], 0, 1e6) ? [[who, Math.floor(v.served[who])]] : []))) } : {}),
    ...(knows.length > 0 ? { knows } : {}),
    ...(Object.keys(stock).length > 0 ? { stock } : {}),
    ...(isLetter(v.rumour) ? { rumour: v.rumour } : {}),
    ...readClothes(v),
    ...(isDict(v.glass) && GLASS.some((id) => isNumber((v.glass as Dict)[id], 1, TRADE.bottles)) ? { glass: Object.fromEntries(GLASS.flatMap((id) => { const n = (v.glass as Dict)[id]; return isNumber(n, 1, TRADE.bottles) ? [[id, Math.floor(n)]] : [] })) } : {}),
  }
}

function readBrew(v: unknown): Brew | undefined {
  if (!isDict(v) || !isIngredient(v.ingredient) || (v.vessel !== 'cauldron' && v.vessel !== 'alembic')) return undefined
  const n = numbers<Omit<Brew, 'ingredient' | 'vessel' | 'record' | 'craft' | 'rich' | 'poured'>>(v, {
    measures: [1, MAX_MEASURES],
    water: [0, MAX_WATER],
    fineness: SHARE,
    extracted: SHARE,
    bitter: SHARE,
    scorched: SHARE,
    cloud: SHARE,
    carried: SHARE,
    collected: SHARE,
  })
  const record = readRecord(v.record)
  return n && record && { vessel: v.vessel, ingredient: v.ingredient, ...n, record, ...readCraft(v.craft), ...(isNumber(v.rich, 0.5, 1.5) ? { rich: v.rich } : {}), ...(isNumber(v.poured, 0, 1) ? { poured: v.poured } : {}) }
}

/** A bottle is stored with the brew it came from, and scored again when loaded. */
function readHand(v: unknown): Hand {
  if (!isDict(v)) return null
  if (v.kind === 'ingredient') {
    const portion = readPortion(v.portion)
    return portion ? { kind: 'ingredient', portion } : null
  }
  const brew = readBrew(v.brew)
  if (!brew) return null
  if (v.kind === 'brew') return { kind: 'brew', brew }
  return v.kind === 'bottle' ? { kind: 'bottle', brew, report: scoreBrew(brew), ...(isGlass(v.glass) ? { glass: v.glass } : {}), ...(isNumber(v.count, 2, BALANCE.batch.most) ? { count: Math.floor(v.count) } : {}) } : null
}

function readProgress(v: unknown): Progress | undefined {
  if (!isDict(v)) return undefined
  const { requests, notes } = v
  if (!isDict(requests) || !isDict(notes)) return undefined
  const out = newProgress()
  for (const id of FIRST_POTIONS) {
    const request = requests[id]
    if (isDict(request)) out.requests[id] = { read: request.read === true, fulfilled: request.fulfilled === true, ...(isNumber(request.sent, 0, 100) ? { sent: request.sent } : {}) }
  }
  for (const id of POTION_IDS) {
    const note = numbers<Progress['notes'][typeof id]>(notes[id], { best: [0, 100], brewed: [0, LONG] })
    if (note) out.notes[id] = note
  }
  return out
}

const FIRST_ROOM = { x: 5.5, z: 4.25 } as const

function readPlayer(v: unknown): PlayerSpot {
  const p = numbers<Omit<PlayerSpot, 'place'>>(v, { x: [-100, 100], z: [-100, 100], yaw: [-LONG, LONG] })
  if (!p) return { ...SPAWN }
  // Outside he wakes up where he stood, or before his own door.
  if ((v as Dict).place === 'square') return { ...(isFree(p.x, p.z, OUTSIDE) ? p : DOOR.outside), place: 'square' }
  if (isFree(p.x, p.z)) return p
  // The first workshop was larger. Whoever saved there wakes up at the same place in the smaller one.
  const { x, z } = FIRST_ROOM
  const spot = Math.abs(p.x) <= x && Math.abs(p.z) <= z ? settle((p.x * ROOM.maxX) / x, (p.z * ROOM.maxZ) / z) : null
  return spot ? { ...spot, yaw: p.yaw } : { ...SPAWN }
}

function readFolk(v: unknown): Folk | undefined {
  if (!isDict(v)) return undefined
  // Whoever is not in the save has not met him yet.
  const out = strangers()
  for (const who of VILLAGERS) {
    const p = v[who]
    if (!isDict(p) || !isNumber(p.talks, 0, LONG) || !Array.isArray(p.heard)) continue
    out[who] = { talks: Math.floor(p.talks), heard: p.heard.filter((id): id is LineId => (LINES[who] as readonly unknown[]).includes(id)).slice(-REMEMBERED) }
  }
  return VILLAGERS.some((who) => out[who].talks > 0) ? out : undefined
}

/** Reads a stored save. Returns null when there is nothing trustworthy to continue from. */
export function parseSave(raw: string): SaveData | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  // Older versions would be upgraded here, one step at a time. Version 1 is the first.
  if (!isDict(data) || data.version !== SAVE_VERSION) return null
  const progress = readProgress(data.progress)
  if (!progress) return null
  const world = readWorld(data.world)
  const folk = readFolk(data.folk)
  const trade = readTrade(data.trade)
  return { progress, hand: readHand(data.hand), brewery: readBrewery(data.brewery), player: readPlayer(data.player), ...(world ? { world } : {}), ...(trade ? { trade } : {}), ...(folk ? { folk } : {}) }
}

export function loadSave(store: Storage | null): SaveData | null {
  try {
    const raw = store?.getItem(SAVE_KEY)
    if (raw == null) return null
    const save = parseSave(raw)
    if (!save) store?.setItem(`${SAVE_KEY}.damaged`, raw)
    return save
  } catch {
    return null
  }
}

/** Returns false when the browser would not store it (private window, full disk). */
export function storeSave(store: Storage | null, save: SaveData): boolean {
  try {
    if (!store) return false
    store.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, ...save }))
    return true
  } catch {
    return false
  }
}

export function clearSave(store: Storage | null): void {
  try {
    store?.removeItem(SAVE_KEY)
  } catch {
    // Nothing was stored, so there is nothing to clear.
  }
}

export function loadSettings(store: Storage | null, fallback: Settings = DEFAULT_SETTINGS): Settings {
  let v: unknown
  try {
    v = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null')
  } catch {
    v = null
  }
  if (!isDict(v)) return { ...fallback }
  const yes = (key: 'reducedMotion' | 'flashes' | 'muted'): boolean => (typeof v[key] === 'boolean' ? v[key] : fallback[key])
  const share = (key: (typeof VOLUMES)[number]): number => (isNumber(v[key], 0, 1) ? v[key] : fallback[key])
  return {
    quality: QUALITIES.includes(v.quality as Quality) ? (v.quality as Quality) : fallback.quality,
    sensitivity: isNumber(v.sensitivity, SENSITIVITY.min, SENSITIVITY.max) ? v.sensitivity : fallback.sensitivity,
    textSize: TEXT_SIZES.includes(v.textSize as TextSize) ? (v.textSize as TextSize) : fallback.textSize,
    reducedMotion: yes('reducedMotion'),
    flashes: yes('flashes'),
    muted: yes('muted'),
    volume: share('volume'),
    music: share('music'),
    effects: share('effects'),
    weather: share('weather'),
  }
}

export function storeSettings(store: Storage | null, settings: Settings): void {
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Settings then last only until the page is closed.
  }
}

/** The browser's storage, or null where even asking for it is forbidden. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
