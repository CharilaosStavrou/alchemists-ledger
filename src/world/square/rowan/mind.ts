/**
 * Rowan's day. She cuts at the table in her opening, sews on the bench outside while the light is good, hangs up what was dyed, and puts
 * bolts back on their shelf, each in its own place. In the rain, and by lamplight, she sews behind the table. Every stitch happens a
 * hand's breadth before her eyes.
 */
import { BALANCE } from '../../../data/balance'
import type { Air } from '../../../sim/weather'
import { type Around, type Life, liveOn, type Mind, settleIn } from '../day'
import { CLOTH, houseOf } from '../plan'

export type Busy = 'cut' | 'sew' | 'pegs' | 'shelve' | 'stitch' | 'wind' | 'serve' | 'away'
export type SpotName = 'table' | 'seat' | 'front' | 'line' | 'lane' | 'corner' | 'pass' | 'step' | 'hall' | 'shelf' | 'room'
type Duty = 'fine' | 'rough' | 'bench' | 'lamp' | 'away'
export type RowanMind = Mind<Busy, SpotName>

const [EAST, WEST] = [-Math.PI / 2, Math.PI / 2]
const { door } = houseOf('tailor')
const { table, seat, line, shelves, opening } = CLOTH
const H = BALANCE.rowan

export const dutyOf = (hour: number, air: Air, together = false): Duty => {
  if (hour < H.up || hour >= H.bed) return 'away'
  const rough = air.rain > 0.12 || air.thunder > 0.1 || air.wind > 0.7
  // In the last light she has company on the bench, since a certain day, and winds wool instead of sewing alone by the lamp.
  if (together && !rough && hour >= BALANCE.tobias.rests && hour < H.lamp + H.bench) return 'bench'
  if (hour >= H.lamp) return 'lamp'
  return rough ? 'rough' : 'fine'
}
/** She sells as long as her shutters are open. */
export const rowanAt = (hour: number, _air: Air): 'open' | 'away' => (hour >= H.opens && hour < H.closes ? 'open' : 'away')

export const ROWAN: Life<Busy, SpotName, Duty> = {
  spots: {
    /** Behind her table, with the square before her. */
    table: { x: table.x + table.w + 0.3, z: table.z + 0.12, yaw: WEST },
    seat: { x: seat.x - 0.04, z: seat.z - 0.27, yaw: WEST },
    /** Her skirt is wide, so she keeps an arm's length from the end of the bench. */
    front: { x: 12.42, z: seat.z - 0.2 },
    line: { x: line.x - 0.36, z: (line.z0 + line.z1) / 2 - 0.02, yaw: EAST },
    lane: { x: 14.2, z: 12.75 },
    corner: { x: 12.5, z: 13.45 },
    /** Round the yellow coat on its stand. */
    pass: { x: 12.45, z: 17.3 },
    step: { x: door.x - 0.62, z: door.z },
    hall: { x: door.x + 0.8, z: door.z },
    shelf: { x: shelves.x - 0.66, z: shelves.z0 + 1.0, yaw: EAST },
    room: { x: 16.2, z: 19, yaw: EAST },
  },
  ways: [['room', 'hall'], ['hall', 'step'], ['hall', 'table'], ['table', 'shelf'], ['step', 'front'], ['front', 'seat'], ['step', 'pass'], ['pass', 'corner'], ['corner', 'lane'], ['lane', 'line']],
  place: { cut: 'table', sew: 'seat', pegs: 'line', shelve: 'shelf', stitch: 'table', wind: 'seat', serve: 'table', away: 'room' },
  round: {
    fine: [['cut', 13], ['shelve', 6.5], ['sew', 17], ['pegs', 10], ['cut', 10], ['sew', 14]],
    rough: [['cut', 13], ['stitch', 13], ['shelve', 6.5]],
    bench: [['wind', 60]],
    lamp: [['stitch', 24], ['shelve', 6.5]],
    away: [['away', 60]],
  },
  duty: dutyOf,
  walk: H.walk,
  inside: ['away'],
  sits: ['sew', 'wind'],
  serves: { busy: 'serve', zone: { x0: 11.9, x1: 13.4, z0: opening.z0 - 0.1, z1: opening.z1 + 0.1 } },
}
export const placeRowan = (hour: number, air: Air, together = false): RowanMind => settleIn(ROWAN, hour, air, together)

/** What hangs on her line: the third cloth is there from the moment she has pegged it, and until the next morning. */
export const tailor = { hung: false }
/** Seconds until the cloth in her hands hangs on the line. */
export const PEGGED = 7.6
export function liveRowan(m: RowanMind, dt: number, around: Around) {
  if (m.busy === 'pegs' && !m.going) tailor.hung = m.since > PEGGED
  else if (around.hour < H.up || around.hour >= H.bed) tailor.hung = false
  return liveOn(ROWAN, m, dt, around)
}
