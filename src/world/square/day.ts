/**
 * How somebody lives through a day: walks from place to place, does one thing after the other, goes in when it is time, and
 * stops for a guest. What the places and the things are, each villager says for himself. Nothing here is drawn.
 * Bram was there before this, and has a mind of his own (bram/mind.ts).
 */
import type { Air } from '../../sim/weather'

export interface Spot {
  x: number
  z: number
  /** Which way one faces there. Not given for places that are only passed. */
  yaw?: number
}
export interface Life<B extends string, S extends string, D extends string> {
  spots: Readonly<Record<S, Spot>>
  /** Which places lie next to each other. Nobody walks through a table. */
  ways: readonly (readonly [S, S])[]
  /** Where each thing is done, and what is done one after the other, with the seconds it takes. */
  place: Readonly<Record<B, S>>
  round: Readonly<Record<D, readonly (readonly [B, number])[]>>
  duty: (hour: number, air: Air, together: boolean) => D
  /** Metres per second. */
  walk: number
  /** Things that are done inside, where nobody sees them. */
  inside: readonly B[]
  /** Things that are done sitting. */
  sits?: readonly B[]
  /** Somebody stands at the counter: then this is done, where one can be spoken to, until he has gone. */
  serves?: { busy: B; zone: { x0: number; x1: number; z0: number; z1: number } }
}

export interface Mind<B extends string = string, S extends string = string> {
  x: number
  z: number
  yaw: number
  speed: number
  busy: B
  going: boolean
  way: S[]
  at: S
  /** Seconds since it began. */
  since: number
  step: number
  indoors: boolean
  hour: number
  /** What was done before this. Whoever comes from the kitchen has something in her hands. */
  before: B | null
}

export interface Around {
  hour: number
  air: Air
  guest: { x: number; z: number } | null
  talks: boolean
  /** Tobias and Rowan have found out that they like the same bench. */
  together?: boolean
}

/** The way from one place to another, both included. */
export function wayBetween<S extends string>(ways: readonly (readonly [S, S])[], from: S, to: S): S[] {
  const before = new Map<S, S | null>([[from, null]])
  const next = [from]
  for (const at of next) {
    if (at === to) break
    for (const [a, b] of ways) {
      const other = a === at ? b : b === at ? a : null
      if (other && !before.has(other)) {
        before.set(other, at)
        next.push(other)
      }
    }
  }
  const way: S[] = []
  for (let at: S | null | undefined = to; at; at = before.get(at)) way.unshift(at)
  return way
}

/** Puts somebody where they would be at this hour, without walking there. */
export function settleIn<B extends string, S extends string, D extends string>(life: Life<B, S, D>, hour: number, air: Air, together = false): Mind<B, S> {
  const [busy] = life.round[life.duty(hour, air, together)][0]!
  const at = life.place[busy]
  const { x, z, yaw = 0 } = life.spots[at]
  return { x, z, yaw, speed: 0, busy, going: false, way: [], at, since: 0, step: 0, indoors: life.inside.includes(busy), hour, before: null }
}

const turnTo = (from: number, to: number, most: number): number => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + Math.max(-most, Math.min(most, gap))
}

/** One moment. Changes `m`, and says whether the door was used. */
export function liveOn<B extends string, S extends string, D extends string>(life: Life<B, S, D>, m: Mind<B, S>, dt: number, { hour, air, guest, talks, together = false }: Around): { door: boolean } {
  const jumped = Math.abs(((hour - m.hour + 36) % 24) - 12) > 0.4
  m.hour = hour
  if (jumped && !talks) Object.assign(m, settleIn(life, hour, air, together))
  if (talks && guest) {
    m.speed = 0
    // Whoever sits stays seated, and only turns the head.
    if (!(life.sits ?? ['sit' as B]).includes(m.busy) || m.going) m.yaw = turnTo(m.yaw, Math.atan2(m.x - guest.x, m.z - guest.z), 3.2 * dt)
    return { door: false }
  }
  let door = false
  const { serves } = life
  const waits = serves && guest && guest.x > serves.zone.x0 && guest.x < serves.zone.x1 && guest.z > serves.zone.z0 && guest.z < serves.zone.z1
  const all = life.round[life.duty(hour, air, together)]
  // At night nobody comes to the counter, however long one stands there.
  const round: Life<B, S, D>['round'][D] = waits && !life.inside.includes(all[0]![0]) ? [[serves.busy, 1e9]] : all
  const begin = (step: number) => {
    const [busy] = round[step]!
    m.step = step
    m.before = m.busy
    m.since = 0
    if (m.indoors && !life.inside.includes(busy)) {
      m.indoors = false
      door = true
    }
    m.busy = busy
    m.way = wayBetween(life.ways, m.at, life.place[busy]).slice(1)
    m.going = m.way.length > 0
  }
  // The hour or the weather asks for something else.
  if (round[m.step]?.[0] !== m.busy) begin(Math.max(0, round.findIndex(([b]) => b === m.busy)))

  if (m.going) {
    const goal = life.spots[m.way[0]!]
    const [dx, dz] = [goal.x - m.x, goal.z - m.z]
    const far = Math.hypot(dx, dz)
    // Nobody walks through people. They wait until one steps aside.
    const blocked = guest !== null && Math.hypot(guest.x - m.x - (dx / (far || 1)) * 0.5, guest.z - m.z - (dz / (far || 1)) * 0.5) < 0.55
    m.speed += ((blocked ? 0 : life.walk) - m.speed) * Math.min(1, dt * 5)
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
        if (life.inside.includes(m.busy) && !m.indoors) {
          m.indoors = true
          door = true
        }
      }
    }
    return { door }
  }

  const { x, z, yaw } = life.spots[m.at]
  const settle = 1 - Math.exp(-6 * dt)
  m.x += (x - m.x) * settle
  m.z += (z - m.z) * settle
  m.speed = Math.max(0, m.speed - dt * 6)
  if (yaw !== undefined) m.yaw = turnTo(m.yaw, yaw, 4 * dt)
  m.since += dt
  if (m.since > round[m.step]![1] && round.length > 1) begin((m.step + 1) % round.length)
  return { door }
}
