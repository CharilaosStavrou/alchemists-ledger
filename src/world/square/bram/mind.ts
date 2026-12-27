/**
 * What Bram does, and where. By day he heats iron, strikes it and cools it. In the evening he sits on his bench,
 * unless the weather sends him back under his roof. Then he lets the shutters down and goes up to bed.
 * Nothing here is drawn: it only says where he stands, what he is busy with, and when the hammer lands.
 */
import { BALANCE } from '../../../data/balance'
import { smooth } from '../../../sim/maths'
import type { Air } from '../../../sim/weather'
import { SMITHY } from '../plan'

export type Busy = 'heat' | 'pump' | 'hammer' | 'cool' | 'watch' | 'sit' | 'boards' | 'away'
export type SpotName = 'forge' | 'lever' | 'anvil' | 'trough' | 'open' | 'seat' | 'boards' | 'stair' | 'road' | 'front'

const [EAST, WEST, NORTH] = [-Math.PI / 2, Math.PI / 2, 0]
interface Spot {
  x: number
  z: number
  /** Which way he faces there. Not given for places he only passes. */
  yaw?: number
}
const S = SMITHY
export const SPOTS: Readonly<Record<SpotName, Spot>> = {
  forge: { x: S.forge.x + S.forge.w + 0.42, z: S.forge.z + 0.1, yaw: WEST },
  lever: { x: S.bellows.lever.x + 0.35, z: S.bellows.lever.z + 0.25, yaw: WEST + 0.1 },
  /** He strikes with the square before him, so that whoever comes sees his face. */
  anvil: { x: S.anvil.x - 0.62, z: S.anvil.z + 0.02, yaw: EAST },
  trough: { x: S.trough.x + 0.1, z: S.trough.z + 0.66, yaw: NORTH },
  open: { x: -4.75, z: 11.35, yaw: EAST },
  boards: { x: -4.55, z: 11.9, yaw: EAST },
  stair: { x: S.stair.x + 0.62, z: S.stair.z + 0.05, yaw: WEST },
  seat: { x: S.seat.x + 0.25, z: S.seat.z - 0.02, yaw: NORTH },
  road: { x: -5.35, z: 9.2 },
  front: { x: -5.6, z: 7.95 },
}

/** Which places lie next to each other. He walks along these, and never through his anvil. */
const WAYS: readonly (readonly [SpotName, SpotName])[] = [
  ['forge', 'lever'], ['forge', 'anvil'], ['forge', 'trough'], ['trough', 'stair'], ['forge', 'stair'], ['anvil', 'trough'],
  ['trough', 'road'], ['trough', 'open'], ['road', 'open'], ['open', 'boards'], ['road', 'front'], ['front', 'seat'],
]

/** The way from one place to another, both included. */
export function wayTo(from: SpotName, to: SpotName): SpotName[] {
  const before = new Map<SpotName, SpotName | null>([[from, null]])
  const next = [from]
  for (const at of next) {
    if (at === to) break
    for (const [a, b] of WAYS) {
      const other = a === at ? b : b === at ? a : null
      if (other && !before.has(other)) {
        before.set(other, at)
        next.push(other)
      }
    }
  }
  const way: SpotName[] = []
  for (let at: SpotName | null | undefined = to; at; at = before.get(at)) way.unshift(at)
  return way
}

export const PLACE_OF: Readonly<Record<Busy, SpotName>> = { heat: 'forge', pump: 'lever', hammer: 'anvil', cool: 'trough', watch: 'open', sit: 'seat', boards: 'boards', away: 'stair' }

const H = BALANCE.bram
/** What the hour and the weather ask of him. Work is a round of its own, see `ROUND`. */
export type Duty = 'work' | 'rest' | 'shelter' | 'boards' | 'away'
export function dutyAt(hour: number, air: Air): Duty {
  if (hour < H.up || hour >= H.bed) return 'away'
  if (hour < H.starts || hour >= H.closes) return 'boards'
  if (hour < H.ends) return 'work'
  return air.rain > 0.12 || air.thunder > 0.1 || air.wind > 0.65 ? 'shelter' : 'rest'
}

/** How far the shutters are let down, 0 to 1. */
export const shutAt = (hour: number): number => (hour > 12 ? smooth(hour, H.closes + 0.08, H.closes + 0.26) : 1 - smooth(hour, H.up + 0.1, H.up + 0.28))
/** How bright the forge burns: he wakes it in the morning and covers the coals in the evening. */
export const forgeAt = (hour: number): number => 0.16 + 0.84 * smooth(hour, H.up + 0.1, H.starts + 0.3) * (1 - smooth(hour, H.ends, H.closes))

/** One round of work, with the seconds each part takes. */
const ROUND: readonly (readonly [Busy, number])[] = [['heat', 6], ['pump', 9], ['heat', 4.5], ['hammer', 0], ['heat', 7], ['hammer', 0], ['cool', 4.5], ['watch', 7]]
/** Seconds from one blow to the next, and how many he strikes before the iron is too cold. */
export const BEAT = 0.62
const BLOWS = [7, 9, 8, 11] as const

export interface Mind {
  x: number
  z: number
  yaw: number
  /** Metres per second. */
  speed: number
  busy: Busy
  /** True while he is on his way there. */
  going: boolean
  way: SpotName[]
  at: SpotName
  /** Seconds since he began with it. */
  since: number
  step: number
  bout: number
  blows: number
  /** How hot the iron in his tongs is, 0 to 1, and how much heat is in the coals from the bellows. */
  iron: number
  blown: number
  /** He is upstairs. */
  indoors: boolean
  hour: number
}

/** Things that happen at one moment, for whoever makes the sound and the sparks. */
export type Event = { kind: 'blow'; hard: number } | { kind: 'step' } | { kind: 'pump' } | { kind: 'hiss' } | { kind: 'boards' } | { kind: 'door' }

const firstOf = (duty: Duty): Busy => ({ work: 'hammer', rest: 'sit', shelter: 'watch', boards: 'boards', away: 'away' }) [duty] as Busy

/** Puts him where he would be at this hour, without walking there: at the start, and whenever the clock has jumped. */
export function placeMind(hour: number, air: Air): Mind {
  const busy = firstOf(dutyAt(hour, air))
  const at = PLACE_OF[busy]
  const { x, z, yaw = 0 } = SPOTS[at]
  return { x, z, yaw, speed: 0, busy, going: false, way: [], at, since: 0, step: busy === 'hammer' ? 3 : 0, bout: 0, blows: BLOWS[0], iron: 1, blown: 0.4, indoors: busy === 'away', hour }
}

const turnTo = (from: number, to: number, most: number): number => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + Math.max(-most, Math.min(most, gap))
}

export interface Around {
  hour: number
  air: Air
  /** Where the alchemist stands, or null when he is not here. */
  guest: { x: number; z: number } | null
  /** They are talking: whatever he does waits. */
  talks: boolean
}

function begin(m: Mind, busy: Busy): void {
  if (busy === m.busy && !m.going) return void (m.since = 0)
  m.busy = busy
  m.since = 0
  m.way = wayTo(m.at, PLACE_OF[busy]).slice(1)
  m.going = m.way.length > 0
}

/** One moment of his life. Changes `m` and returns what happened. */
export function live(m: Mind, dt: number, { hour, air, guest, talks }: Around): Event[] {
  const events: Event[] = []
  const jumped = Math.abs(((hour - m.hour + 36) % 24) - 12) > 0.4
  m.hour = hour
  if (jumped && !talks) Object.assign(m, placeMind(hour, air))
  m.iron = Math.max(0.12, m.iron - dt * (m.busy === 'cool' && !m.going && m.since > 1 ? 1.4 : 0.045))
  m.blown = Math.max(0, m.blown - dt * 0.09)

  if (talks && guest) {
    m.speed = 0
    m.yaw = turnTo(m.yaw, m.busy === 'sit' && !m.going ? m.yaw : Math.atan2(m.x - guest.x, m.z - guest.z), 3.2 * dt)
    return events
  }

  const duty = dutyAt(hour, air)
  const fits: Record<Duty, readonly Busy[]> = { work: ['heat', 'pump', 'hammer', 'cool', 'watch'], rest: ['sit'], shelter: ['watch'], boards: ['boards'], away: ['away'] }
  if (!fits[duty].includes(m.busy)) {
    if (m.indoors && duty !== 'away') {
      m.indoors = false
      m.at = 'stair'
      events.push({ kind: 'door' })
    }
    m.step = 0
    begin(m, duty === 'work' ? 'heat' : firstOf(duty))
  }

  if (m.going) {
    const goal = SPOTS[m.way[0]!]
    const [dx, dz] = [goal.x - m.x, goal.z - m.z]
    const far = Math.hypot(dx, dz)
    // He does not walk through people. He waits until they step aside.
    const blocked = guest !== null && Math.hypot(guest.x - m.x - (dx / (far || 1)) * 0.5, guest.z - m.z - (dz / (far || 1)) * 0.5) < 0.55
    const wanted = blocked ? 0 : H.walk
    m.speed += (wanted - m.speed) * Math.min(1, dt * 5)
    const go = Math.min(far, m.speed * dt)
    if (far > 1e-4) {
      m.x += (dx / far) * go
      m.z += (dz / far) * go
      m.yaw = turnTo(m.yaw, Math.atan2(-dx, -dz), 5.5 * dt)
    }
    if (far - go < 0.04) {
      m.at = m.way.shift()!
      if (m.way.length === 0) {
        m.going = false
        m.since = 0
        if (m.busy === 'boards') events.push({ kind: 'boards' })
      }
    }
    return events
  }

  m.speed = Math.max(0, m.speed - dt * 6)
  const { x, z, yaw } = SPOTS[m.at]
  const settle = 1 - Math.exp(-6 * dt)
  m.x += (x - m.x) * settle
  m.z += (z - m.z) * settle
  if (yaw !== undefined) m.yaw = turnTo(m.yaw, yaw, 4 * dt)
  const before = m.since
  m.since += dt

  if (m.busy === 'away' && !m.indoors && m.since > 0.9) {
    m.indoors = true
    events.push({ kind: 'door' })
  }
  if (duty !== 'work') return events

  const passed = (seconds: number) => before < seconds && m.since >= seconds
  const [, lasts] = ROUND[m.step]!
  if (m.busy === 'heat') m.iron = Math.min(1, m.iron + dt * (0.12 + m.blown * 0.2))
  if (m.busy === 'pump') {
    m.blown = Math.min(1, m.blown + dt * 0.2)
    if (Math.floor(before / PUMP) !== Math.floor(m.since / PUMP)) events.push({ kind: 'pump' })
  }
  if (m.busy === 'cool' && passed(1.1)) events.push({ kind: 'hiss' })
  if (m.busy === 'hammer') {
    const [n, was] = [Math.floor((m.since - READY) / BEAT), Math.floor((before - READY) / BEAT)]
    if (n !== was && n >= 0 && n < m.blows) events.push({ kind: 'blow', hard: hardness(n) })
  }
  const done = m.busy === 'hammer' ? m.since > READY + m.blows * BEAT + 0.5 : m.since > lasts
  if (done) {
    if (m.busy === 'hammer') {
      m.bout++
      m.blows = BLOWS[m.bout % BLOWS.length]!
    }
    m.step = (m.step + 1) % ROUND.length
    begin(m, ROUND[m.step]![0])
  }
  return events
}

/** Seconds for one stroke of the bellows. */
export const PUMP = 1.7
/** Seconds between stepping up to the anvil and the first blow. */
export const READY = 1.0
/** One hard, one to feel where the iron went, as every smith does. */
export const hardness = (n: number): number => (n % 2 === 0 ? 1 : 0.55)

/** How high the hammer is, 0 on the iron to 1 at the top, `since` seconds after he stepped up to the anvil. */
export function hammerAt(since: number, blows: number): number {
  const t = (since - READY) / BEAT
  // Up slowly, a short rest at the top, and down fast. It lands exactly on the beat.
  const rise = (p: number) => (p < 0.12 ? smooth(p, 0, 0.12) * 0.22 : p < 0.62 ? 0.22 + 0.78 * smooth(p, 0.12, 0.62) : 1 - smooth(p, 0.62, 1) ** 1.8)
  if (t < 0) return smooth(since, 0.1, READY * 0.62) * (since < READY * 0.7 ? 1 : 1 - smooth(since, READY * 0.72, READY) ** 1.8)
  if (t >= blows - 1) return 0.35 * smooth(t, blows - 1, blows)
  const n = Math.floor(t)
  return rise(t - n) * (0.55 + 0.45 * hardness(n + 1))
}
