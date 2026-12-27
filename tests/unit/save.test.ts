import { describe, expect, it } from 'vitest'
import { newBrewery } from '../../src/sim/brewery'
import { partOf } from '../../src/sim/day'
import { scoreBrew } from '../../src/sim/scoring'
import { newWorld, passTime } from '../../src/sim/weather'
import { DEFAULT_SETTINGS, SAVE_KEY, SAVE_VERSION, clearSave, loadSave, loadSettings, olderWorld, parseSave, storeSave, storeSettings, type SaveData } from '../../src/save/save'
import { newProgress, noteBrew } from '../../src/state/progress'
import { SPAWN } from '../../src/world/layout'
import { carefulFever, portion, potWith, runPot } from './helpers'

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  }
}

const sample = (): SaveData => ({
  progress: noteBrew(newProgress(), scoreBrew(carefulFever())),
  hand: { kind: 'ingredient', portion: portion('willowBark', 3, 0.5) },
  brewery: { ...newBrewery(), cauldron: runPot(potWith(portion('woodAsh', 4, 0.3), 3, 4), 20) },
  player: { x: 1, z: 1, yaw: 0.5 },
})

describe('save', () => {
  it('gives back exactly what was stored, half-finished brew included', () => {
    const store = memoryStorage()
    storeSave(store, sample())
    expect(loadSave(store)).toEqual(sample())
  })

  it('keeps a finished bottle and a brew in hand', () => {
    const store = memoryStorage()
    const brew = carefulFever()
    for (const hand of [{ kind: 'brew', brew }, { kind: 'bottle', brew, report: scoreBrew(brew) }] as const) {
      storeSave(store, { ...sample(), hand })
      expect(loadSave(store)!.hand).toEqual(hand)
    }
  })

  it('keeps the clock, the weather, damp wood, drying logs and the damper', () => {
    const store = memoryStorage()
    const world = { ...passTime({ ...newWorld(8, 12345), begun: true }, 63.4), chain: 12.5 }
    const brewery = { ...sample().brewery, cauldron: { ...sample().brewery.cauldron, damp: 1.3, damper: true }, drying: { logs: 2, damp: 0.4 } }
    storeSave(store, { ...sample(), world, brewery })
    expect(loadSave(store)).toEqual({ ...sample(), world, brewery })
  })

  it('opens a save from before there was a clock, at dusk, with weather only for whoever has sent a potion', () => {
    const old = parseSave(JSON.stringify({ version: SAVE_VERSION, ...sample() }))!
    expect(old.world).toBeUndefined()
    const world = olderWorld(old.progress)
    expect(partOf(world.time)).toBe('dusk')
    expect(world.begun).toBe(false)
    const sent = { ...old.progress, requests: { ...old.progress.requests, feverDraught: { read: true, fulfilled: true } } }
    expect(olderWorld(sent).begun).toBe(true)
    expect(passTime(olderWorld(sent), 200).spell).toBeGreaterThan(5)
  })

  it('does not believe a damaged clock', () => {
    const world = { ...newWorld(30, 4), begun: true, until: 33 }
    const read = (more: object) => parseSave(JSON.stringify({ version: SAVE_VERSION, ...sample(), world: { ...world, ...more } }))!.world
    expect(read({})).toEqual(world)
    for (const bad of [{ time: -4 }, { time: 'noon' }, { weather: 'frogs' }, { until: 1e6 }, { until: 2 }, { since: 99 }, { damp: 7 }]) expect(read(bad), JSON.stringify(bad)).toBeUndefined()
  })

  it('writes a version number', () => {
    const store = memoryStorage()
    storeSave(store, sample())
    expect(JSON.parse(store.getItem(SAVE_KEY)!).version).toBe(SAVE_VERSION)
  })

  it('has nothing to continue when there is no save', () => {
    expect(loadSave(memoryStorage())).toBeNull()
  })

  it.each([
    ['empty text', ''],
    ['not JSON', '{"version":1,'],
    ['null', 'null'],
    ['a list', '[]'],
    ['a number', '42'],
    ['no version', '{"progress":{}}'],
    ['a version from the future', JSON.stringify({ version: 999, ...sample() })],
    ['no progress', '{"version":1}'],
  ])('survives a damaged save: %s', (_, raw) => {
    expect(parseSave(raw)).toBeNull()
  })

  it('keeps the good parts when only some are damaged', () => {
    const raw = JSON.parse(JSON.stringify({ version: SAVE_VERSION, ...sample() }))
    raw.brewery.cauldron.temp = 'hot'
    raw.hand = { kind: 'ingredient', portion: { ingredient: 'unobtainium', measures: 3, fineness: 0 } }
    raw.player = { x: 9999, z: null }
    const loaded = parseSave(JSON.stringify(raw))!
    expect(loaded.progress).toEqual(sample().progress)
    expect(loaded.brewery.cauldron).toEqual(newBrewery().cauldron)
    expect(loaded.hand).toBeNull()
    expect(loaded.player).toEqual(SPAWN)
  })

  it('never crashes on random damage', () => {
    const text = JSON.stringify({ version: SAVE_VERSION, ...sample() })
    for (let i = 0; i < text.length; i += 7) {
      expect(() => parseSave(text.slice(0, i) + text.slice(i + 3))).not.toThrow()
      expect(() => parseSave(text.slice(0, i) + 'null' + text.slice(i + 1))).not.toThrow()
    }
  })

  it('sets a damaged save aside instead of losing it', () => {
    const store = memoryStorage()
    store.setItem(SAVE_KEY, '{broken')
    expect(loadSave(store)).toBeNull()
    expect(store.getItem(`${SAVE_KEY}.damaged`)).toBe('{broken')
  })

  it('goes on without saving when the browser refuses storage', () => {
    const refuses = { ...memoryStorage(), getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('full') }, removeItem: () => { throw new Error('denied') } } as Storage
    expect(storeSave(refuses, sample())).toBe(false)
    expect(loadSave(refuses)).toBeNull()
    expect(() => clearSave(refuses)).not.toThrow()
    expect(loadSettings(refuses)).toEqual(DEFAULT_SETTINGS)
    expect(loadSave(null)).toBeNull()
  })
})

describe('settings', () => {
  it('are remembered apart from the save', () => {
    const store = memoryStorage()
    storeSettings(store, { ...DEFAULT_SETTINGS, textSize: 'large', sensitivity: 1.4 })
    clearSave(store)
    expect(loadSettings(store)).toMatchObject({ textSize: 'large', sensitivity: 1.4 })
  })

  it('fall back one by one when damaged', () => {
    const store = memoryStorage()
    storeSettings(store, { ...DEFAULT_SETTINGS, quality: 'low' })
    const key = store.key(0)!
    store.setItem(key, JSON.stringify({ quality: 'low', sensitivity: 'fast', textSize: 9, reducedMotion: 'yes' }))
    expect(loadSettings(store)).toEqual({ ...DEFAULT_SETTINGS, quality: 'low' })
  })
})
