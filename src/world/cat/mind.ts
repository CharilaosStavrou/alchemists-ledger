/**
 * What the cat wants. It dozes, sits, washes, looks at whoever comes near, and now and then walks to another of its places.
 * Thunder sends it under the nearest table. No graphics here, so its habits can be tested.
 */
import { OBSTACLES } from '../layout'

export type Doing = 'curl' | 'loaf' | 'sit' | 'wash' | 'stand' | 'stretch' | 'walk' | 'crouch'
type Spot = { x: number; z: number; yaw: number }

/** Favourite places: on the warm floor by the hearth, where it is in the first picture of the game, under the lantern beside the door, and on the edge of the rug. Nobody has to stand there to work. */
export const PLACES: Record<'hearth' | 'lantern' | 'rug', Spot> = {
  hearth: { x: -1.95, z: -0.55, yaw: 0.75 },
  lantern: { x: -1.78, z: 2.5, yaw: 2.5 },
  rug: { x: 1.02, z: 1.05, yaw: -2.5 },
}
/** Under the desk, in the dark between the stool and the drawers. */
export const SHELTER: Spot = { x: -3.24, z: 1.655, yaw: 1.5 }
/** Where it turns on its way, so that it goes round the furniture. */
const CORNERS = { middle: { x: -0.45, z: 0.3 }, west: { x: -1.7, z: 0.75 }, desk: { x: -2.4, z: 1.6 } }
/** Every way it knows, by the names of both ends. */
export const WAYS: Record<string, readonly { x: number; z: number }[]> = {
  'hearth lantern': [CORNERS.west],
  'hearth rug': [CORNERS.middle],
  'lantern rug': [],
  'hearth shelter': [CORNERS.west, CORNERS.desk],
  'lantern shelter': [CORNERS.desk],
  'rug shelter': [CORNERS.desk],
}
type Place = keyof typeof PLACES | 'shelter'

const spotOf = (p: Place): Spot => (p === 'shelter' ? SHELTER : PLACES[p])
/** The way from one place to another, both ends included. */
export function wayTo(from: Place, to: Place): { x: number; z: number }[] {
  const there = WAYS[`${from} ${to}`]
  const between = there ?? [...(WAYS[`${to} ${from}`] ?? [])].reverse()
  return [spotOf(from), ...between, spotOf(to)]
}

export const SPEED = { walk: 0.42, run: 1.5 } as const
/** Someone this near makes it look up, and purr. Someone this near on foot makes it leave. */
const [NEAR, TOO_NEAR] = [1.5, 0.42]

/** Curled up, its face lies this far to the left of where its body began. So it turns the other way first, and sleeps with its face to the room. */
export const FACE_ASLEEP = 2.05

export interface Mind {
  x: number
  z: number
  /** Which way it faces. 0 is +z, as its model does. */
  yaw: number
  speed: number
  doing: Doing
  /** Seconds left of what it is doing. */
  left: number
  place: Place
  goal: Place | null
  way: { x: number; z: number }[]
  /** Seconds it still stays hidden. */
  afraid: number
  /** Seconds the player has been near. It gets bored of them. */
  met: number
  /** Seconds it has been waiting for someone in its way. */
  waits: number
  looks: boolean
  purrs: boolean
  /** It is on its feet only to turn round once and lie down. */
  bed: boolean
}

export const newMind = (): Mind => ({ ...PLACES.hearth, yaw: PLACES.hearth.yaw - FACE_ASLEEP, speed: 0, doing: 'curl', left: 25, place: 'hearth', goal: null, way: [], afraid: 0, met: 0, waits: 0, looks: false, purrs: false, bed: false })

export interface Senses {
  player: { x: number; z: number; speed: number }
  /** A clap of thunder just now, 0 to 1. */
  bang: number
  /** Night: it sleeps more. */
  late: boolean
  chance: () => number
}

const between = (c: () => number, a: number, b: number) => a + (b - a) * c()
const turnTo = (from: number, to: number, most: number): number => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + Math.max(-most, Math.min(most, gap))
}

/** What may follow, and how long it lasts. */
function next(m: Mind, late: boolean, c: () => number): [Doing, number] {
  const r = c()
  switch (m.doing) {
    case 'curl':
      return ['stand', 0.8]
    case 'loaf':
      return r < 0.45 ? ['curl', between(c, 40, 90)] : ['sit', between(c, 4, 9)]
    case 'stretch':
      return r < 0.7 ? ['walk', 0] : ['sit', between(c, 4, 9)]
    case 'wash':
      return r < 0.55 ? ['sit', between(c, 3, 7)] : ['loaf', between(c, 15, 40)]
    case 'stand':
    case 'walk':
      return ['sit', between(c, 4, 10)]
    default: {
      if (r < (late ? 0.12 : 0.28)) return ['stretch', 3.4]
      if (r < 0.55) return ['wash', between(c, 9, 17)]
      return r < (late ? 0.92 : 0.80) ? ['loaf', between(c, 20, 45)] : ['sit', between(c, 4, 9)]
    }
  }
}

function setOut(m: Mind, to: Place): void {
  m.goal = to
  m.way = wayTo(m.place, to).slice(1)
  m.bed = false
  m.doing = 'walk'
}

/** One moment in the life of a cat. Changes the mind it is given. */
export function live(m: Mind, dt: number, s: Senses): void {
  const far = Math.hypot(s.player.x - m.x, s.player.z - m.z)
  m.left -= dt
  if (s.bang > 0.25) {
    m.afraid = Math.max(m.afraid, 14 + s.bang * 22)
    // From wherever it is now: back onto the way it knows, and under the table.
    if (m.goal !== 'shelter' && m.place !== 'shelter') {
      const here = m.goal ? nearest(m) : m.place
      m.place = here
      setOut(m, 'shelter')
    }
  }
  m.afraid = Math.max(0, m.afraid - dt)
  m.met = far < NEAR ? Math.min(30, m.met + dt) : Math.max(0, m.met - dt * 0.4)
  m.looks = m.afraid === 0 && far < 2.6 && m.doing !== 'curl' && m.doing !== 'wash' && m.doing !== 'stretch' && m.doing !== 'walk'
  m.purrs = m.afraid === 0 && far < NEAR && m.met > 1.2 && m.doing !== 'walk' && m.doing !== 'stretch'

  if (m.doing === 'walk') return void walk(m, dt, far, s)
  m.speed = 0
  // Arrived, it turns to where it likes to look, on its own four feet.
  const yaw = spotOf(m.place).yaw - (m.bed ? FACE_ASLEEP : 0)
  if (m.doing === 'stand' || m.doing === 'crouch') m.yaw = turnTo(m.yaw, yaw, dt * 1.5)
  if (m.doing === 'stand' && Math.abs(Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw))) > 0.05) m.left = Math.max(m.left, 0.7)
  if (m.place === 'shelter') {
    m.doing = 'crouch'
    // Out again once it has been quiet for a while.
    if (m.afraid === 0 && far > 0.7) setOut(m, s.chance() < 0.6 ? 'rug' : 'hearth')
    return
  }
  // Whoever walks right into it finds it already on its feet.
  if (far < TOO_NEAR && s.player.speed > 0.5) return setOut(m, elsewhere(m, s))
  if (m.left > 0) return
  if (m.bed) return void Object.assign(m, { doing: 'curl', left: between(s.chance, 40, 90), bed: false })
  const [doing, left] = next(m, s.late, s.chance)
  if (doing === 'walk') setOut(m, elsewhere(m, s))
  else if (doing === 'curl') Object.assign(m, { doing: 'stand', left: 0.9, bed: true })
  else {
    m.doing = doing
    m.left = left
  }
}

const nearest = (m: Mind): Place => (Object.keys(PLACES) as Place[]).reduce((a, b) => (Math.hypot(spotOf(a).x - m.x, spotOf(a).z - m.z) <= Math.hypot(spotOf(b).x - m.x, spotOf(b).z - m.z) ? a : b))

/** Another of its places, not one where the player stands. */
function elsewhere(m: Mind, s: Senses): Place {
  const free = (Object.keys(PLACES) as Place[]).filter((p) => p !== m.place && Math.hypot(spotOf(p).x - s.player.x, spotOf(p).z - s.player.z) > 0.9)
  return free[Math.floor(s.chance() * free.length)] ?? (m.place === 'hearth' ? 'lantern' : 'hearth')
}

function walk(m: Mind, dt: number, player: number, s: Senses): void {
  const to = m.way[0]
  if (!to || !m.goal) return void Object.assign(m, { doing: 'stand', left: 0.6 })
  const [dx, dz] = [to.x - m.x, to.z - m.z]
  const far = Math.hypot(dx, dz)
  const last = m.way.length === 1
  const afraid = m.afraid > 0 && m.goal === 'shelter'
  const wanted = Math.atan2(dx, dz)
  const off = Math.abs(Math.atan2(Math.sin(wanted - m.yaw), Math.cos(wanted - m.yaw)))
  // It waits for whoever crosses its way, but not for ever. It slows down for a turn, and comes to rest softly.
  const inTheWay = player < 0.6 && Math.sin(m.yaw) * (s.player.x - m.x) + Math.cos(m.yaw) * (s.player.z - m.z) > 0.1
  m.waits = inTheWay ? m.waits + dt : 0
  const top = afraid ? SPEED.run : inTheWay && m.waits < 1.4 ? 0 : SPEED.walk
  const goal = Math.min(top * Math.max(0.12, 1 - off * 0.85), last ? Math.max(0.07, far * 1.5) : top)
  m.speed += Math.max(-dt * 1.6, Math.min(dt * (afraid ? 5 : 0.8), goal - m.speed))
  m.yaw = turnTo(m.yaw, wanted, dt * (0.5 + m.speed * (afraid ? 4 : 3.2)))
  m.x += Math.sin(m.yaw) * m.speed * dt
  m.z += Math.cos(m.yaw) * m.speed * dt
  if (far < (last ? 0.05 : 0.22) || (last && far < 0.14 && off > 1.2)) {
    m.way.shift()
    if (m.way.length) return
    m.place = m.goal
    m.goal = null
    m.speed = 0
    m.doing = m.place === 'shelter' ? 'crouch' : 'stand'
    m.left = 0.9
  }
}

/** True where a cat can be: not inside furniture that reaches the floor. Tables have room below. */
export const HOLLOW = new Set(['bottling table', 'alembic bench', 'desk', 'mortar bench', 'letter box'])
export const fits = (x: number, z: number, wide = 0.1): boolean =>
  OBSTACLES.every((o) => HOLLOW.has(o.name) || o.y0 > 0.4 || Math.abs(x - o.x) > o.w / 2 + wide || Math.abs(z - o.z) > o.d / 2 + wide)
