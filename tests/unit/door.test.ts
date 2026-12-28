import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld } from '../../src/sim/weather'
import { portion, potWith, stillWith } from './helpers'

/** A browser with nothing but a memory. */
const kept = new Map<string, string>()
const localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
vi.stubGlobal('window', { localStorage })
vi.stubGlobal('localStorage', localStorage)

const game = await import('../../src/state/game')
const { DOOR, SPAWN } = await import('../../src/world/layout')
const { player } = await import('../../src/world/runtime')
const { SAVE_KEY, SAVE_VERSION, parseSave, strangers } = await import('../../src/save/save')
const { newProgress } = await import('../../src/state/progress')
const { useGame: { getState: get, setState: set } } = game

/** What the 3D side does while it gets dark and light again. */
function through(to: 'square' | 'workshop'): void {
  game.goThrough(to)
  game.arrive()
  game.finishPassing()
}
const cooking = () => ({ ...newBrewery(), cauldron: potWith(portion('woodAsh', 4, 0.3), 3, 4) })
const STEPS = 30 / BALANCE.clock.step

beforeEach(() => {
  kept.clear()
  game.startNewGame()
  game.finishIntro()
  set({ squareReady: true, world: newWorld(10, 7), brewery: newBrewery() })
})

describe('the door', () => {
  it('takes him out, and in again', () => {
    game.use('door')
    expect([get().passing, get().place]).toEqual(['square', 'workshop'])
    // On the way nothing else can happen, and the clock waits.
    expect(game.isPaused(get())).toBe(true)
    const { time } = get().world
    game.advanceWorld(5)
    expect(get().world.time).toBe(time)
    game.arrive()
    expect(get().place).toBe('square')
    expect([player.x, player.z]).toEqual([DOOR.outside.x, DOOR.outside.z])
    game.finishPassing()
    expect(game.canWalk(get())).toBe(true)
    through('workshop')
    expect([get().place, player.z]).toEqual(['workshop', DOOR.back.z])
  })
  it('says so when the square is not there yet, instead of showing nothing', () => {
    set({ squareReady: false })
    game.use('door')
    expect([get().passing, get().notice]).toEqual([null, 'doorStuck'])
  })
  it('stays shut while he reads or works', () => {
    game.openLedger('requests')
    game.goThrough('square')
    expect(get().passing).toBeNull()
  })
})

describe('time outside', () => {
  it('goes on as it does inside', () => {
    through('square')
    const { time } = get().world
    game.advanceWorld(60)
    expect(get().world.time).toBeGreaterThan(time)
  })
  it('leaves a brew exactly as it was, and says so on the way out and on the way in', () => {
    const brewery = cooking()
    set({ brewery })
    through('square')
    expect(get().notice).toBe('brewLeft')
    game.advanceBrewery(STEPS, {})
    game.advanceWorld(600)
    expect(get().brewery).toEqual(brewery)
    through('workshop')
    expect(get().notice).toBe('brewBack')
    game.advanceBrewery(STEPS, {})
    expect(get().brewery.cauldron.temp).toBeGreaterThan(brewery.cauldron.temp)
  })
  it('does the same for the still', () => {
    const brewery = { ...newBrewery(), alembic: stillWith(portion('willowBark', 2, 0.5), 2, 0.6) }
    set({ brewery })
    through('square')
    game.advanceBrewery(STEPS, {})
    expect(get().brewery).toEqual(brewery)
  })
  it('lets an empty hearth burn down, and says nothing', () => {
    set({ brewery: { ...newBrewery(), cauldron: potWith(null, 0, 3) } })
    through('square')
    expect(get().notice).toBeNull()
    const { fuel } = get().brewery.cauldron
    game.advanceBrewery(STEPS * 4, {})
    expect(get().brewery.cauldron.fuel).toBeLessThan(fuel)
  })
})

describe('saving outside', () => {
  it('brings him back to the same stone, at the same hour, with the same brew', () => {
    set({ brewery: cooking() })
    through('square')
    Object.assign(player, { x: 1.5, z: 9.5, yaw: 0.7 })
    game.returnToTitle()
    const { world, brewery } = get()
    game.continueGame()
    expect([get().place, player.x, player.z, player.yaw]).toEqual(['square', 1.5, 9.5, 0.7])
    expect([get().world, get().brewery]).toEqual([world, brewery])
    // Until the square is loaded, time waits for it.
    set({ squareReady: false })
    expect(game.isPaused(get())).toBe(true)
  })
  it('remembers what the two have talked about', () => {
    through('square')
    game.greet('bram')
    while (get().talk) game.nextLine()
    const { folk } = get()
    expect(folk.bram.talks).toBe(1)
    expect(folk.bram.heard.length).toBe(3)
    game.returnToTitle()
    game.continueGame()
    expect(get().folk).toEqual(folk)
  })
  it('puts him before his door when the place he stood in is no longer free', () => {
    const at = (player: object) => parseSave(JSON.stringify({ version: SAVE_VERSION, progress: newProgress(), hand: null, brewery: newBrewery(), player }))!.player
    expect(at({ x: 4.4, z: 12.6, yaw: 0, place: 'square' })).toEqual({ ...DOOR.outside, place: 'square' })
    expect(at({ x: 1.5, z: 9.5, yaw: 0, place: 'the moon' })).toEqual(SPAWN)
  })
  it('opens a save from before there was a square, and one with nonsense about Bram in it', () => {
    const old = { version: SAVE_VERSION, progress: newProgress(), hand: null, brewery: newBrewery(), player: { x: 1, z: 1, yaw: 0.5 } }
    expect(parseSave(JSON.stringify(old))).toEqual({ progress: old.progress, hand: null, brewery: old.brewery, player: old.player })
    expect(parseSave(JSON.stringify({ ...old, folk: { bram: { talks: -3, heard: 'x' } } }))!.folk).toBeUndefined()
    expect(parseSave(JSON.stringify({ ...old, folk: { bram: { talks: 2, heard: ['first', 'nonsense', 'bye'] } } }))!.folk).toEqual({ ...strangers(), bram: { talks: 2, heard: ['first', 'bye'] } })
  })
  it('writes nothing about the square for whoever never went out', () => {
    game.saveNow()
    const raw = JSON.parse(kept.get(SAVE_KEY)!)
    expect(raw.player.place).toBeUndefined()
    expect(raw.folk).toBeUndefined()
  })
})

describe('talking', () => {
  it('stops the clock, goes line by line, and can be left at any time', () => {
    through('square')
    game.use('bram')
    expect(get().talk).toMatchObject({ at: 0 })
    expect(game.isPaused(get())).toBe(true)
    game.nextLine()
    expect(get().talk!.at).toBe(1)
    game.endTalk()
    expect([get().talk, get().folk.bram.heard.length]).toEqual([null, 2])
  })
  it('knows the bottle in his hand and the one that was sent', () => {
    const { progress } = get()
    set({ progress: { ...progress, requests: { ...progress.requests, rustRemover: { read: true, fulfilled: true, sent: 95 } } } })
    expect(game.momentOf(get(), 'bram').got).toBe('masterful')
    set({ progress: { ...progress, requests: { ...progress.requests, rustRemover: { read: true, fulfilled: false, sent: 20 } } } })
    expect(game.momentOf(get(), 'bram').got).toBe('poor')
  })
})
