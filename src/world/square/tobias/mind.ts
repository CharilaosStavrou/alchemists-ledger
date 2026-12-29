/**
 * Tobias's day. He gathers glass from the furnace, blows it in the middle of his workshop, rolls it on the marver, warms it again and sets
 * it down to cool. Between two pieces he runs to the window, to see whether the swan is still there. When somebody comes to the counter
 * he drops everything and hurries over. In the evening he stands outside, before his own window.
 */
import { BALANCE } from '../../../data/balance'
import type { Air } from '../../../sim/weather'
import { type Around, type Life, liveOn, type Mind, settleIn } from '../day'
import { CLOTH, GLASS, houseOf } from '../plan'

export type Busy = 'gather' | 'blow' | 'roll' | 'warm' | 'open' | 'cool' | 'peek' | 'serve' | 'admire' | 'wool' | 'away'
export type SpotName = 'mouth' | 'middle' | 'marver' | 'lehr' | 'window' | 'counter' | 'hall' | 'step' | 'before' | 'past' | 'round' | 'front' | 'bench' | 'room'
type Duty = 'work' | 'evening' | 'bench' | 'rough' | 'away'
export type TobiasMind = Mind<Busy, SpotName>

const [NORTH, SOUTH, EAST, WEST] = [0, Math.PI, -Math.PI / 2, Math.PI / 2]
const { door } = houseOf('glassblower')
const { furnace, marver, lehr, swan, counter, opening } = GLASS
const { seat } = CLOTH
const H = BALANCE.tobias

export const dutyOf = (hour: number, air: Air, together = false): Duty => {
  if (hour < H.up || hour >= H.bed) return 'away'
  if (hour < H.rests) return 'work'
  if (air.rain > 0.12 || air.thunder > 0.1) return 'rough'
  // Rowan sits on her bench until her candle is lit, and since a certain day she does not sit there alone.
  return together && hour < BALANCE.rowan.lamp + BALANCE.rowan.bench ? 'bench' : 'evening'
}
/** He sells as long as his shutters are open. */
export const tobiasAt = (hour: number, _air: Air): 'open' | 'away' => (hour >= H.opens && hour < H.closes ? 'open' : 'away')

/** Where he comes when somebody waits. One stands between the two racks of glass. */
const talks = { x: counter.x + 0.7, z: (GLASS.racks[0].z1 + GLASS.racks[1].z0) / 2 }

export const TOBIAS: Life<Busy, SpotName, Duty> = {
  spots: {
    /** The pipe is as long as his arm and leg together. So far away he stands, and still it is too hot. */
    mouth: { x: furnace.mouth.x - 1.02, z: furnace.mouth.z + 0.2, yaw: EAST },
    middle: { x: 14.86, z: 8.82, yaw: SOUTH - 0.62 },
    marver: { x: marver.x + 0.1, z: marver.z - marver.d - 0.30, yaw: SOUTH },
    lehr: { x: lehr.x - 0.08, z: lehr.z - lehr.d - 0.34, yaw: SOUTH },
    window: { x: swan.x + 0.78, z: swan.z + 0.18, yaw: WEST - 0.16 },
    counter: { ...talks, yaw: WEST },
    hall: { x: door.x + 0.72, z: door.z },
    step: { x: door.x - 0.62, z: door.z },
    /** On the stones before his window. He never stands to the right of it. */
    before: { x: swan.x - 1.62, z: swan.z + 0.86, yaw: EAST + 0.42 },
    /** Along the fronts to Rowan's bench, round everything that stands there. */
    past: { x: 12.45, z: 11.6 },
    round: { x: 12.4, z: 17.3 },
    front: { x: 12.4, z: seat.z + 0.3 },
    bench: { x: seat.x - 0.04, z: seat.z + 0.27, yaw: WEST },
    room: { x: 17.9, z: 6.5, yaw: NORTH },
  },
  ways: [['room', 'hall'], ['hall', 'window'], ['hall', 'step'], ['step', 'before'], ['step', 'past'], ['before', 'past'], ['past', 'round'], ['round', 'front'], ['front', 'bench'], ['hall', 'middle'], ['middle', 'counter'], ['middle', 'mouth'], ['middle', 'marver'], ['marver', 'lehr'], ['mouth', 'marver'], ['mouth', 'lehr']],
  place: { gather: 'mouth', blow: 'middle', roll: 'marver', warm: 'mouth', open: 'middle', cool: 'lehr', peek: 'window', serve: 'counter', admire: 'before', wool: 'bench', away: 'room' },
  round: {
    work: [['gather', 7.5], ['blow', 10], ['roll', 7], ['warm', 5], ['open', 9], ['cool', 3.6], ['peek', 5.5]],
    evening: [['admire', 60]],
    bench: [['wool', 60]],
    rough: [['peek', 14], ['serve', 10]],
    away: [['away', 60]],
  },
  duty: dutyOf,
  walk: H.walk,
  inside: ['away'],
  sits: ['wool'],
  serves: { busy: 'serve', zone: { x0: 12.1, x1: 13.4, z0: opening.z0 - 0.1, z1: opening.z1 + 0.1 } },
}
export const placeTobias = (hour: number, air: Air, together = false): TobiasMind => settleIn(TOBIAS, hour, air, together)
export const liveTobias = (m: TobiasMind, dt: number, around: Around) => liveOn(TOBIAS, m, dt, around)

/** How large the glass on his pipe is, 0 to 1, how hot it still is, and how long it has been drawn. Follows from what he does, so that it is always the same piece. */
export interface Gob {
  there: boolean
  size: number
  heat: number
  long: number
}
const NONE: Gob = { there: false, size: 0, heat: 0, long: 0 }
const step = (x: number, a: number, b: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export function gobOf(m: Pick<TobiasMind, 'busy' | 'going' | 'since' | 'before'>): Gob {
  const s = m.going ? 0 : m.since
  switch (m.busy) {
    case 'gather':
      return m.going || s < 2.4 ? NONE : { there: true, size: 0.16 + 0.10 * step(s, 2.4, 6), heat: 1, long: 0 }
    case 'blow':
      return m.before !== 'gather' ? NONE : { there: true, size: 0.26 + 0.40 * step(s, 1.2, 8.6), heat: 1 - 0.38 * step(s, 0, 10), long: 0.10 * step(s, 3, 9) }
    case 'roll':
      return m.before !== 'blow' ? NONE : { there: true, size: 0.66 - 0.05 * step(s, 0, 7), heat: 0.62 - 0.30 * step(s, 0, 7), long: 0.10 + 0.32 * step(s, 0.5, 6) }
    case 'warm':
      return m.before !== 'roll' ? NONE : { there: true, size: 0.61, heat: 0.32 + 0.56 * step(s, 0.5, 4.5), long: 0.42 }
    case 'open':
      return m.before !== 'warm' ? NONE : { there: true, size: 0.61 + 0.32 * step(s, 0.8, 7), heat: 0.88 - 0.62 * step(s, 0, 9), long: 0.42 + 0.40 * step(s, 1, 8) }
    case 'cool':
      // It is knocked off the pipe, and lies in the ash of the lehr from then on.
      return m.before !== 'open' || s > 2.5 ? NONE : { there: true, size: 0.93, heat: 0.26 - 0.16 * step(s, 0, 2.5), long: 0.82 }
    default:
      return NONE
  }
}
