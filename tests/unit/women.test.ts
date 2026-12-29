import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { BALANCE, type Grade, TAUGHT } from '../../src/data/balance'
import { LETTER_IDS, type LetterId, TRADE } from '../../src/data/trade'
import { en } from '../../src/i18n/en'
import type { DayPart } from '../../src/sim/day'
import { type Air, WEATHERS } from '../../src/sim/weather'
import { isFree } from '../../src/world/navigation'
import { type Around, type Life, type Mind, wayBetween } from '../../src/world/square/day'
import { ELSA, elsaAt, liveElsa, placeElsa } from '../../src/world/square/elsa/mind'
import { LINES as ELSA_LINES } from '../../src/world/square/elsa/words'
import { liveMarta, MARTA, martaAt, placeMarta } from '../../src/world/square/marta/mind'
import { LINES as MARTA_LINES } from '../../src/world/square/marta/words'
import { HERBS, houseOf, INN } from '../../src/world/square/plan'
import { underRoof } from '../../src/world/square/underfoot'
import { OUTSIDE } from '../../src/world/square/walk'
import { conversation, type LineId, type Moment, REMEMBERED } from '../../src/world/square/words'

const FINE: Air = { cloud: 0, rain: 0, wind: 0.1, mist: 0, thunder: 0 }
const STORM: Air = { cloud: 1, rain: 1, wind: 0.9, mist: 0, thunder: 1 }
const DT = 1 / 30

const WOMEN = {
  elsa: { life: ELSA as Life<string, string, string>, place: placeElsa as (hour: number, air: Air) => Mind, live: liveElsa as (m: Mind, dt: number, a: Around) => { door: boolean }, at: elsaAt, hours: BALANCE.elsa, lines: ELSA_LINES as readonly LineId[] },
  marta: { life: MARTA as Life<string, string, string>, place: placeMarta as (hour: number, air: Air) => Mind, live: liveMarta as (m: Mind, dt: number, a: Around) => { door: boolean }, at: martaAt, hours: BALANCE.marta, lines: MARTA_LINES as readonly LineId[] },
}
type Woman = keyof typeof WOMEN
const both = ['elsa', 'marta'] as const

/** Lets her live for a while at one hour. Returns what she did, and how often the door was used. */
function watch(who: Woman, m: Mind, seconds: number, hour: number, air: Air = FINE, guest: { x: number; z: number } | null = null, each?: (m: Mind) => void) {
  const done: string[] = []
  let doors = 0
  for (let i = 0; i < seconds / DT; i++) {
    if (WOMEN[who].live(m, DT, { hour, air, guest, talks: false }).door) doors++
    if (!m.going && done.at(-1) !== m.busy) done.push(m.busy)
    each?.(m)
  }
  return { done, doors }
}

describe('the days of Elsa and Marta', () => {
  it('have another rhythm: Elsa is up first, Marta goes to bed last', () => {
    expect(BALANCE.elsa.up).toBeLessThan(BALANCE.marta.up)
    expect(BALANCE.marta.bed).toBeGreaterThan(BALANCE.elsa.bed)
    expect([4, 6, 12, 19, 21, 22.5].map((h) => elsaAt(h, FINE))).toEqual(['away', 'open', 'open', 'open', 'open', 'away'])
    expect([4, 6, 7, 12, 19, 23, 23.9].map((h) => martaAt(h, FINE))).toEqual(['away', 'away', 'open', 'open', 'open', 'open', 'away'])
  })
  it('depend on the hour', () => {
    const doing = (who: Woman, hour: number, seconds = 100) => new Set(watch(who, WOMEN[who].place(hour, FINE), seconds, hour).done)
    expect(doing('elsa', 11)).toEqual(new Set(['sort', 'plant', 'water', 'look', 'hang']))
    expect(doing('elsa', 19.5)).toEqual(new Set(['sit']))
    expect(doing('marta', 8)).toEqual(new Set(['sweep', 'wipe', 'wares', 'watch']))
    expect(doing('marta', 13)).toEqual(new Set(['wares', 'fetch', 'serve', 'wipe', 'watch']))
    expect(doing('marta', 20)).toEqual(new Set(['fetch', 'serve', 'wipe', 'watch']))
  })
  it('depend on the weather: both stay dry in a storm, at every hour', () => {
    for (const who of both)
      for (const hour of [8, 12, 16, 19.5]) {
        const m = WOMEN[who].place(hour, STORM)
        watch(who, m, 60, hour, STORM, null, () => expect(m.indoors || underRoof(m.x, m.z) > 0.5, `${who} at ${hour}: ${m.busy} ${m.x.toFixed(2)}, ${m.z.toFixed(2)}`).toBe(true))
      }
  })
  it('Elsa gets up from her bench when it starts to rain', () => {
    const m = WOMEN.elsa.place(19.5, FINE)
    expect(m.busy).toBe('sit')
    watch('elsa', m, 25, 19.5, STORM)
    expect(['sort', 'hang']).toContain(m.busy)
  })
  it.each(both)('%s is inside at night, and the door is used once on the way', (who) => {
    const { bed } = WOMEN[who].hours
    const m = WOMEN[who].place(bed - 0.05, FINE)
    if (m.indoors) watch(who, m, 8, bed - 0.05)
    expect(m.indoors).toBe(false)
    expect(watch(who, m, 40, bed + 0.01).doors).toBe(1)
    expect(m.indoors).toBe(true)
    // Slept through: the clock has jumped, and she stands where she would stand.
    watch(who, m, 1, 9)
    expect(m.indoors).toBe(false)
  })
  it.each(both)('%s finds a way from everywhere to everywhere', (who) => {
    const { life } = WOMEN[who]
    const spots = Object.keys(life.spots)
    for (const from of spots) for (const to of spots) expect(wayBetween(life.ways, from, to).at(-1), `${from} to ${to}`).toBe(to)
  })
  it.each(both)('%s never walks through a table, a bed of herbs or a wall', (who) => {
    const { life } = WOMEN[who]
    const { table, beds } = HERBS
    const things = [
      { x0: table.x - table.w, x1: table.x + table.w, z0: table.z - table.d, z1: table.z + table.d },
      ...beds.map((b) => ({ ...b })),
      ...INN.tables.map((t) => ({ x0: t.x - t.w, x1: t.x + t.w, z0: t.z - t.d, z1: t.z + t.d })),
      { x0: INN.wares.x - INN.wares.w, x1: INN.wares.x + INN.wares.w, z0: INN.wares.z - INN.wares.d, z1: INN.wares.z + INN.wares.d },
    ]
    for (const [a, b] of life.ways) {
      const [p, q] = [life.spots[a]!, life.spots[b]!]
      for (let k = 0; k <= 1; k += 0.02) {
        const [x, z] = [p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k]
        for (const t of things) expect(x > t.x0 - 0.12 && x < t.x1 + 0.12 && z > t.z0 - 0.12 && z < t.z1 + 0.12, `${a} to ${b} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(false)
      }
    }
  })
  it.each(both)('%s waits when somebody stands in her way, and goes on when it is free', (who) => {
    const hour = who === 'elsa' ? 11 : 8
    const m = WOMEN[who].place(hour, FINE)
    // Until she sets off for the next thing.
    for (let i = 0; i < 40 / DT && !(m.going && m.speed > 0.5); i++) WOMEN[who].live(m, DT, { hour, air: FINE, guest: null, talks: false })
    const goal = WOMEN[who].life.spots[m.way[0]!]!
    const far = Math.hypot(goal.x - m.x, goal.z - m.z)
    const guest = { x: m.x + ((goal.x - m.x) / far) * 0.9, z: m.z + ((goal.z - m.z) / far) * 0.9 }
    const { busy } = m
    watch(who, m, 10, hour, FINE, guest, () => expect(Math.hypot(m.x - guest.x, m.z - guest.z)).toBeGreaterThan(0.3))
    expect([m.busy, m.going]).toEqual([busy, true])
    watch(who, m, 12, hour)
    expect(m.busy !== busy || !m.going).toBe(true)
  })
  it.each(both)('%s stops and turns to whoever talks to her', (who) => {
    const m = WOMEN[who].place(12, FINE)
    if (m.indoors) watch(who, m, 8, 12)
    const guest = { x: m.x + 1.2, z: m.z }
    const before = [m.x, m.z, m.since]
    for (let i = 0; i < 60; i++) WOMEN[who].live(m, DT, { hour: 12, air: FINE, guest, talks: true })
    expect([m.x, m.z, m.since]).toEqual(before)
    expect(-Math.sin(m.yaw)).toBeCloseTo(1, 1)
  })
  it('works where one can get to her', () => {
    // A guest stands before the table of Elsa, and before Marta wherever she is.
    expect(isFree(ELSA.spots.table.x, HERBS.table.z + HERBS.table.d + 0.45, OUTSIDE)).toBe(true)
    for (const busy of ['sweep', 'wipe', 'watch', 'wares'] as const) {
      const { x, z } = MARTA.spots[MARTA.place[busy]]
      expect([0, 1, 2, 3, 4, 5, 6, 7].some((k) => isFree(x + Math.sin((k * Math.PI) / 4) * 1.1, z + Math.cos((k * Math.PI) / 4) * 1.1, OUTSIDE)), busy).toBe(true)
    }
    expect(houseOf('inn').door!.z).toBeGreaterThan(MARTA.spots.step.z)
  })
})

const PARTS: readonly DayPart[] = ['dawn', 'day', 'evening', 'dusk', 'night']
const GRADES: (Grade | null)[] = [null, 'poor', 'fair', 'good', 'fine', 'masterful']
const moment = (who: Woman, more: Partial<Moment> = {}): Moment => ({ who, part: 'day', weather: 'clear', wet: false, got: null, carried: false, fever: false, tonic: false, rust: false, talks: 5, ...more })
/** What Marta has heard is put together from pieces. Here is one piece of news, as long as it can be. */
const NEWS = en.marta.gossip({ weather: 'storm', early: false, late: true, next: null }, 'Brother Aldous', 'Iron Gall Ink')
const words: Record<Woman, Record<string, string>> = { elsa: en.elsa, marta: { ...en.marta, gossip: NEWS } }
/** What they say about: letters that were answered, and recipes that were learned. */
const LETTERS = (who: Woman): LetterId[] => LETTER_IDS.filter((id) => TRADE.letters[id].who === who)

describe('what Elsa and Marta say', () => {
  it.each(both)('%s has words for every line, short enough for the paper, and none twice', (who) => {
    const { lines } = WOMEN[who]
    expect(lines.length).toBeGreaterThanOrEqual(50)
    expect(Object.keys(words[who]).sort()).toEqual([...lines].sort())
    for (const id of lines) {
      expect(words[who][id], id).toBeTruthy()
      expect(words[who][id]!.length, id).toBeLessThan(175)
    }
    expect(new Set(Object.values(words[who])).size).toBe(lines.length)
  })
  it('nobody says what somebody else says', () => {
    const all = [...Object.values(en.bram), ...Object.values(en.elsa), ...Object.values(words.marta)]
    expect(new Set(all).size).toBe(all.length)
  })
  it.each(both)('%s introduces herself once, and only once', (who) => {
    expect(conversation(moment(who, { talks: 0 }), [])[0]).toBe('first')
    for (let talks = 1; talks < 12; talks++) expect(conversation(moment(who, { talks }), [])).not.toContain('first')
  })
  it.each(both)('%s has at least thirty lines that depend on the letters, the hour, the weather and what was delivered', (who) => {
    const usual = new Set<string>(conversation(moment(who), []))
    const depend = new Set<string>()
    const add = (more: Partial<Moment>, heard: readonly LineId[] = []) => {
      for (const talks of [1, 2, 3, 4]) for (const id of conversation(moment(who, { talks, ...more }), heard)) if (!usual.has(id)) depend.add(id)
    }
    for (const part of PARTS) for (const heard of WOMEN[who].lines) add({ part }, [heard])
    for (const weather of WEATHERS) for (const heard of WOMEN[who].lines) add({ weather }, [heard])
    for (const got of GRADES) add({ got })
    add({ carried: true })
    add({ wet: true })
    for (const id of LETTERS(who)) add({ letters: [id], got: 'good' }, [who === 'elsa' ? 'tonicGood' : 'feverGood'])
    expect(depend.size).toBeGreaterThanOrEqual(30)
  })
  it.each(both)('%s notices how good the bottle was', (who) => {
    const about = who === 'elsa' ? 'tonic' : 'fever'
    const said = GRADES.map((got) => conversation(moment(who, { got }), []).find((id) => id.startsWith(about)))
    expect(said).toEqual(['Waits', 'Poor', 'Fair', 'Good', 'Fine', 'Masterful'].map((k) => about + k))
    expect(conversation(moment(who, { carried: true }), [])).toContain(`${about}Carried`)
  })
  it.each(both)('%s talks about a storm in a storm, and not on a clear day', (who) => {
    expect(conversation(moment(who, { weather: 'storm' }), []).join()).toMatch(/storm/i)
    expect(conversation(moment(who, { weather: 'clear' }), []).join()).not.toMatch(/storm|rain/i)
  })
  it.each(both)('%s goes on with the story of a letter only after it was answered', (who) => {
    const told = (letters: readonly LetterId[]) => {
      let heard: LineId[] = []
      const said = new Set<string>()
      for (let talks = 1; talks <= 60; talks++) {
        const lines = conversation(moment(who, { talks, got: 'good', letters }), heard)
        for (const id of lines) said.add(id)
        heard = [...heard, ...lines].slice(-REMEMBERED)
      }
      return said
    }
    const before = told([])
    const after = told(LETTERS(who))
    expect([...after].filter((id) => !before.has(id)).length).toBeGreaterThanOrEqual(12)
  })
  it.each(both)('%s does not repeat herself while there is something else to say', (who) => {
    let heard: LineId[] = []
    const topics: string[] = []
    for (let talks = 1; talks <= 10; talks++) {
      const lines = conversation(moment(who, { talks, got: 'good' }), heard)
      expect(new Set(lines).size).toBe(3)
      topics.push(lines[1]!)
      heard = [...heard, ...lines].slice(-REMEMBERED)
    }
    expect(new Set(topics).size).toBeGreaterThanOrEqual(8)
  })
  it.each(both)('%s always finds something to say, whatever has happened', (who) => {
    const { lines } = WOMEN[who]
    for (const part of PARTS) for (const weather of WEATHERS) for (const got of GRADES) for (const carried of [false, true]) for (const talks of [0, 1, 2, 8])
      for (const id of conversation(moment(who, { part, weather, got, carried, talks, fever: true, tonic: true, rust: true, counter: true, hat: true, knows: TAUGHT, letters: LETTERS(who) }), lines)) expect(lines).toContain(id)
  })
  it('Elsa says when she has something to teach, and Marta always has the news', () => {
    expect(conversation(moment('elsa', { counter: true, got: 'good' }), [])).toContain('lesson')
    expect(conversation(moment('elsa', { got: 'good' }), [])).not.toContain('lesson')
    const gossip = { weather: 'rain', early: true, late: false, next: null } as const
    expect(conversation(moment('marta', { gossip }), [])).toContain('gossip')
    expect(conversation(moment('marta'), [])).not.toContain('gossip')
  })
})

describe('the models of Elsa and Marta', () => {
  interface Glb {
    nodes: { name?: string; mesh?: number }[]
    meshes: { primitives: { attributes: Record<string, number>; indices: number; targets?: unknown[] }[] }[]
    accessors: { count: number; min: number[]; max: number[] }[]
    animations: { name: string }[]
  }
  /** Only the list of contents at the start of the file. The points themselves are packed. */
  const read = (who: string): Glb => {
    const file = gunzipSync(readFileSync(new URL(`../../public/art/village/${who}.glb.gz`, import.meta.url)))
    return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as Glb
  }
  const MODELS = { elsa: read('elsa'), marta: read('marta') }
  const triangles = (glb: Glb, low: boolean) => glb.nodes.filter((n) => n.mesh !== undefined && !n.name!.startsWith('far/') && n.name!.startsWith('low/') === low).reduce((sum, n) => sum + glb.meshes[n.mesh!]!.primitives.reduce((k, p) => k + glb.accessors[p.indices]!.count / 3, 0), 0)

  it.each(both)('%s has everything she wears and grows on Low as well, and far lighter', (who) => {
    const glb = MODELS[who]
    const names = glb.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name!)
    for (const name of names.filter((n) => !/^(low|far)\//.test(n))) expect(names.includes(`low/${name}`) || name === 'body/lashes', name).toBe(true)
    expect(names).toEqual(expect.arrayContaining(['outfit/skirt', 'outfit/apron', 'outfit/scarf', 'outfit/bodice', 'outfit/shoes', 'low/outfit/skirt']))
    expect(triangles(glb, true)).toBeLessThan(42_000)
    expect(triangles(glb, true)).toBeLessThan(triangles(glb, false) * 0.4)
  })
  it.each(both)('%s has a skirt of twelve lines with four bones each, for the cloth', (who) => {
    const names = MODELS[who].nodes.map((n) => n.name)
    for (let c = 0; c < 12; c++) for (let k = 0; k < 4; k++) expect(names).toContain(`skirt_${String(c).padStart(2, '0')}_${k}`)
  })
  it('one is slim, the other broad', () => {
    const wide = (who: Woman, name: string) => {
      const { nodes, meshes, accessors } = MODELS[who]
      const { min, max } = accessors[meshes[nodes.find((n) => n.name === name)!.mesh!]!.primitives[0]!.attributes.POSITION!]!
      return max[2]! - min[2]!
    }
    expect(wide('marta', 'outfit/bodice')).toBeGreaterThan(wide('elsa', 'outfit/bodice') * 1.15)
  })
})
