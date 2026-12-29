import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BALANCE, type Grade } from '../../src/data/balance'
import { en } from '../../src/i18n/en'
import type { DayPart } from '../../src/sim/day'
import type { Air, Weather } from '../../src/sim/weather'
import { BEAT, type Busy, dutyAt, type Event, forgeAt, hammerAt, hardness, leafAt, live, type Mind, PLACE_OF, placeMind, PUMP, READY, shutAt, type SpotName, SPOTS, wayTo } from '../../src/world/square/bram/mind'
import { bramSays as conversation, LINES, type LineId } from '../../src/world/square/bram/words'
import { type Moment, REMEMBERED } from '../../src/world/square/words'
import { isFree } from '../../src/world/navigation'
import { SMITHY } from '../../src/world/square/plan'
import { OUTSIDE } from '../../src/world/square/walk'

const FINE: Air = { cloud: 0, rain: 0, wind: 0.1, mist: 0, thunder: 0 }
const STORM: Air = { cloud: 1, rain: 1, wind: 0.9, mist: 0, thunder: 1 }
const DT = 1 / 60

/** Lets him live for a while at one hour, and notes what happens and when. */
function watch(m: Mind, seconds: number, hour: number, air: Air = FINE, guest: { x: number; z: number } | null = null, each?: (m: Mind) => void) {
  const seen: { at: number; event: Event }[] = []
  for (let i = 0; i < seconds / DT; i++) {
    for (const event of live(m, DT, { hour, air, guest, talks: false })) seen.push({ at: i * DT, event })
    each?.(m)
  }
  return seen
}

describe('the day of Bram', () => {
  it('works by day, rests in the evening, and sleeps at night', () => {
    expect([3, 6.3, 9, 14, 18, 19, 20.7, 22].map((h) => dutyAt(h, FINE))).toEqual(['away', 'boards', 'work', 'work', 'work', 'rest', 'boards', 'away'])
  })
  it('stays under his roof in a storm, at every hour', () => {
    expect(dutyAt(19, STORM)).toBe('shelter')
    expect(dutyAt(12, STORM)).toBe('work')
    for (const hour of [7, 12, 18.5, 20]) {
      const m = placeMind(hour, STORM)
      watch(m, 60, hour, STORM, null, () => expect(m.x < -3.65 && m.z > 9 && m.z < 16.2, `${hour}: ${m.x}, ${m.z}`).toBe(true))
    }
  })
  it('gets up from his bench when it starts to rain', () => {
    const m = placeMind(19, FINE)
    expect(m.busy).toBe('sit')
    watch(m, 25, 19, STORM)
    expect([m.busy, m.at]).toEqual(['watch', 'open'])
  })
  it('has the shutters up while he works, and down at night', () => {
    expect([shutAt(3), shutAt(12), shutAt(19), shutAt(22)]).toEqual([1, 0, 0, 1])
    expect(shutAt(BALANCE.bram.closes + 0.36)).toBeGreaterThan(0.2)
    expect(forgeAt(12)).toBe(1)
    expect(forgeAt(23)).toBeLessThan(0.2)
  })
  it('is there before the shutters move, and walks with them', () => {
    const hourOf = (seconds: number, from: number) => from + (seconds / BALANCE.day.seconds) * 24
    for (const [from, start] of [[BALANCE.bram.closes, 0], [BALANCE.bram.up, 1]] as const) {
      const m = placeMind(from - 0.01, FINE)
      const [closest, held] = [[] as number[], [] as number[]]
      for (let s = 0; s < 18; s += 0.05) {
        const hour = hourOf(s, from)
        live(m, 0.05, { hour, air: FINE, guest: null, talks: false })
        const leaf = leafAt(shutAt(hour))
        if (Math.abs(shutAt(hour) - start) > 0.01) expect(m.going, `${from}, after ${s.toFixed(1)} s`).toBe(false)
        if (leaf.held > 0.9) {
          held.push(leaf.held)
          closest.push(leaf.x - m.x)
        }
      }
      expect(held.length).toBeGreaterThan(40)
      expect(Math.min(...closest)).toBeGreaterThan(0.2)
      expect(Math.max(...closest)).toBeLessThan(0.62)
    }
  })
  it('goes through a whole round of work: heat, bellows, hammer, water', () => {
    const m = placeMind(10, FINE)
    const done = new Set<Busy>()
    const kinds = new Set(watch(m, 90, 10, FINE, null, () => done.add(m.busy)).map(({ event }) => event.kind))
    expect([...done].sort()).toEqual(['cool', 'hammer', 'heat', 'pump', 'watch'])
    expect([...kinds].sort()).toEqual(['blow', 'hiss', 'pump'])
  })
  it('lets the hammer land exactly when the blow is heard', () => {
    const m = placeMind(10, FINE)
    watch(m, 60, 10, FINE, null, () => undefined)
    const blows: number[] = []
    for (let i = 0; i < 60 / DT; i++)
      for (const e of live(m, DT, { hour: 10, air: FINE, guest: null, talks: false }))
        if (e.kind === 'blow') {
          blows.push(i * DT)
          // The head is on the iron in the picture of the same moment, and high above it half a beat earlier.
          expect(hammerAt(m.since, m.blows)).toBeLessThan(0.12)
          expect(hammerAt(m.since - BEAT * 0.4, m.blows)).toBeGreaterThan(0.3)
        }
    expect(blows.length).toBeGreaterThan(8)
    const gaps = blows.slice(1).map((t, i) => t - blows[i]!).filter((g) => g < 1)
    for (const g of gaps) expect(Math.abs(g - BEAT)).toBeLessThan(0.03)
    expect(hardness(0)).toBeGreaterThan(hardness(1))
    expect(READY).toBeGreaterThan(0.5)
    expect(PUMP).toBeGreaterThan(1)
  })
  it('goes up to bed, and comes down again in the morning', () => {
    const m = placeMind(20.9, FINE)
    const out = watch(m, 30, 21.1)
    expect(m.indoors).toBe(true)
    expect(out.map((e) => e.event.kind)).toEqual(['door'])
    // Slept through: the clock has jumped, and he stands where he would stand.
    watch(m, 1, 9)
    expect([m.indoors, dutyAt(9, FINE)]).toEqual([false, 'work'])
  })
  it('walks around his anvil, and never through people', () => {
    for (const from of Object.keys(SPOTS) as SpotName[]) for (const to of Object.keys(SPOTS) as SpotName[]) expect(wayTo(from, to).at(-1)).toBe(to)
    const m = placeMind(10, FINE)
    watch(m, 120, 10, FINE, null, () => expect(Math.hypot(m.x + 6.2, m.z - 12.3), `${m.x}, ${m.z}`).toBeGreaterThan(0.3))
    // Somebody stands in his way to the bench. He waits, and goes on when the way is free.
    const e = placeMind(18.2, FINE)
    const guest = { x: SPOTS.road.x, z: SPOTS.road.z }
    watch(e, 20, 18.31, FINE, guest, () => expect(Math.hypot(e.x - guest.x, e.z - guest.z)).toBeGreaterThan(0.3))
    expect(e.busy === 'sit' && !e.going).toBe(false)
    watch(e, 20, 18.32)
    expect([e.busy, e.going]).toEqual(['sit', false])
  })
  it('stands only where there is room for him', () => {
    for (const busy of ['heat', 'pump', 'hammer', 'cool', 'watch', 'boards'] as const) {
      const { x, z } = SPOTS[PLACE_OF[busy]]
      // At the anvil he stands closer than a guest would: his arms are no longer than those of anybody else.
      const around = busy === 'hammer' ? { ...OUTSIDE, rails: OUTSIDE.rails.filter((r) => r.ax !== SMITHY.anvil.x || r.az !== SMITHY.anvil.z) } : OUTSIDE
      expect(isFree(x, z, around), busy).toBe(true)
      expect(Math.hypot(x - SMITHY.anvil.x, z - SMITHY.anvil.z), busy).toBeGreaterThan(0.5)
    }
  })
  it('stops and turns to whoever talks to him', () => {
    const m = placeMind(12, FINE)
    const guest = { x: m.x + 1.2, z: m.z }
    const before = { x: m.x, since: m.since }
    for (let i = 0; i < 90; i++) expect(live(m, DT, { hour: 12, air: FINE, guest, talks: true })).toEqual([])
    expect([m.x, m.since]).toEqual([before.x, before.since])
    // Facing east, where the guest stands.
    expect(-Math.sin(m.yaw)).toBeCloseTo(1, 1)
  })
})

const PARTS: DayPart[] = ['dawn', 'day', 'evening', 'dusk', 'night']
const WEATHERS: Weather[] = ['clear', 'cloudy', 'mist', 'wind', 'rain', 'storm']
const GRADES: (Grade | null)[] = [null, 'poor', 'fair', 'good', 'fine', 'masterful']
const moment = (more: Partial<Moment> = {}): Moment => ({ who: 'bram', part: 'day', weather: 'clear', wet: false, got: null, carried: false, fever: false, tonic: false, rust: false, talks: 5, ...more })

describe('what Bram says', () => {
  it('has words for every line, short enough for the paper', () => {
    for (const id of LINES) {
      expect(en.bram[id], id).toBeTruthy()
      expect(en.bram[id].length, id).toBeLessThan(170)
    }
    expect(Object.keys(en.bram).sort()).toEqual([...LINES].sort())
    expect(new Set(Object.values(en.bram)).size).toBe(LINES.length)
  })
  it('introduces himself once, and only once', () => {
    expect(conversation(moment({ talks: 0 }), [])[0]).toBe('first')
    for (let talks = 1; talks < 12; talks++) expect(conversation(moment({ talks }), [])).not.toContain('first')
  })
  it('has at least fifteen lines that depend on the hour, the weather and the Rust Remover', () => {
    const usual = new Set<LineId>(conversation(moment(), []))
    const depend = new Set<LineId>()
    for (const talks of [1, 2, 3, 4]) {
      for (const part of PARTS) for (const id of conversation(moment({ part, talks }), [])) depend.add(id)
      for (const weather of WEATHERS) for (const id of conversation(moment({ weather, talks }), [])) depend.add(id)
      for (const got of GRADES) for (const id of conversation(moment({ got, talks }), [])) depend.add(id)
      for (const id of conversation(moment({ carried: true, talks }), [])) depend.add(id)
      for (const id of conversation(moment({ wet: true, talks }), [])) depend.add(id)
    }
    expect([...depend].filter((id) => !usual.has(id)).length).toBeGreaterThanOrEqual(15)
  })
  it('notices how good the bottle was', () => {
    const said = GRADES.map((got) => conversation(moment({ got }), []).find((id) => id.startsWith('rust')))
    expect(said).toEqual(['rustWaits', 'rustPoor', 'rustFair', 'rustGood', 'rustFine', 'rustMasterful'])
    expect(conversation(moment({ carried: true }), [])).toContain('rustCarried')
  })
  it('talks about a storm in a storm, and not on a clear day', () => {
    expect(conversation(moment({ weather: 'storm' }), []).join()).toMatch(/storm/)
    expect(conversation(moment({ weather: 'clear' }), []).join()).not.toMatch(/storm|rain/i)
  })
  it('does not repeat himself while there is something else to say', () => {
    let heard: LineId[] = []
    const topics: LineId[] = []
    for (let talks = 1; talks <= 8; talks++) {
      const lines = conversation(moment({ talks, got: 'good' }), heard)
      expect(new Set(lines).size).toBe(3)
      topics.push(lines[1]!)
      heard = [...heard, ...lines].slice(-REMEMBERED)
    }
    expect(new Set(topics).size).toBeGreaterThanOrEqual(7)
  })
  it('always finds three lines, whatever has happened', () => {
    for (const part of PARTS) for (const weather of WEATHERS) for (const got of GRADES) for (const carried of [false, true]) for (const talks of [0, 1, 2, 3, 7])
      for (const id of conversation(moment({ part, weather, got, carried, fever: true, tonic: true, talks }), [...LINES])) expect(LINES).toContain(id)
  })
})

describe('the model of Bram', () => {
  interface Glb {
    nodes: { name?: string; mesh?: number }[]
    meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
    accessors: { count: number; min: number[]; max: number[] }[]
  }
  /** Only the list of contents at the start of the file. The points themselves are packed. */
  const file = gunzipSync(readFileSync(new URL('../../public/art/village/smith.glb.gz', import.meta.url)))
  const glb = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as Glb
  const piece = (name: string) => {
    const { attributes, indices } = glb.meshes[glb.nodes.find((n) => n.name === name)!.mesh!]!.primitives[0]!
    return { points: attributes.POSITION!, place: glb.accessors[attributes.POSITION!]!, triangles: glb.accessors[indices]!.count / 3 }
  }
  it('has everything he wears and grows on Low as well', () => {
    const names = glb.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name!)
    for (const name of names.filter((n) => !/^(low|far)\//.test(n))) expect(names).toContain(`low/${name}`)
  })
  it('has a full beard on Low: one of its own, and no shorter or narrower than the fine one', () => {
    const [fine, low] = [piece('body/beard'), piece('low/body/beard')]
    // A part of the fine one would be short, dark and full of holes.
    expect(low.points).not.toBe(fine.points)
    const [tall, wide] = [fine.place.max[1]! - fine.place.min[1]!, fine.place.max[0]! - fine.place.min[0]!]
    expect(low.place.min[1]!).toBeLessThan(fine.place.min[1]! + tall * 0.05)
    expect(low.place.max[0]! - low.place.min[0]!).toBeGreaterThan(wide * 0.8)
    expect(low.triangles).toBeGreaterThan(6000)
    expect(low.triangles).toBeLessThan(12000)
  })
})
