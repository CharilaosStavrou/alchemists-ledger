import { describe, expect, it } from 'vitest'
import { newBrewery } from '../../src/sim/brewery'
import { scoreBrew } from '../../src/sim/scoring'
import { DEFAULT_SETTINGS, SAVE_KEY, SAVE_VERSION, clearSave, loadSave, loadSettings, parseSave, storeSave, storeSettings, type SaveData } from '../../src/save/save'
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
