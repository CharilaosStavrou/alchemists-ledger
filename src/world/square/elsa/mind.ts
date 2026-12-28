/**
 * Elsa's day. She is up before the sun, plants, waters, ties bundles and sorts what lies on her table. When it rains she stays
 * below her porch. In the evening she sits on the bench among her herbs, and goes in when it gets dark.
 */
import { BALANCE } from '../../../data/balance'
import type { Air } from '../../../sim/weather'
import { type Around, type Life, liveOn, type Mind, settleIn } from '../day'
import { HERBS, houseOf } from '../plan'

export type Busy = 'sort' | 'hang' | 'plant' | 'water' | 'look' | 'sit' | 'away'
export type SpotName = 'table' | 'rack' | 'bed' | 'path' | 'corner' | 'gate' | 'seat' | 'front' | 'step' | 'room'
type Duty = 'garden' | 'porch' | 'rest' | 'away'
export type ElsaMind = Mind<Busy, SpotName>

const [SOUTH, WEST] = [Math.PI, Math.PI / 2]
const { door } = houseOf('herbalist')
const { table, seat, beds, rack } = HERBS
const H = BALANCE.elsa

export const dutyOf = (hour: number, air: Air): Duty => {
  if (hour < H.up || hour >= H.bed) return 'away'
  const rough = air.rain > 0.12 || air.thunder > 0.1 || air.wind > 0.65
  if (hour >= H.rests) return rough ? 'porch' : 'rest'
  return rough ? 'porch' : 'garden'
}
/** Whether one finds her outside, and she has an eye for whoever wants something. */
export const elsaAt = (hour: number, air: Air): 'open' | 'away' => (dutyOf(hour, air) === 'away' ? 'away' : 'open')

export const ELSA: Life<Busy, SpotName, Duty> = {
  spots: {
    /** Behind her table, with the square before her. */
    table: { x: table.x - 0.1, z: table.z - table.d - 0.42, yaw: SOUTH },
    rack: { x: rack.x1 - 0.62, z: rack.z - 0.40, yaw: SOUTH },
    /** She kneels at the end of the first bed, and waters the second from the path between them. */
    bed: { x: beds[0].x1 + 0.34, z: (beds[0].z0 + beds[0].z1) / 2, yaw: WEST },
    path: { x: 7.55, z: (beds[0].z1 + beds[1].z0) / 2, yaw: SOUTH },
    corner: { x: beds[0].x1 + 0.36, z: (beds[0].z1 + beds[1].z0) / 2 },
    gate: { x: 9.35, z: 6.9, yaw: SOUTH + 0.4 },
    seat: { x: seat.x, z: seat.z + 0.05, yaw: SOUTH },
    front: { x: seat.x + 0.72, z: seat.z + 0.48 },
    step: { x: door.x, z: door.z + 0.62 },
    room: { x: door.x, z: door.z - 0.9 },
  },
  ways: [['room', 'step'], ['step', 'table'], ['table', 'rack'], ['step', 'front'], ['front', 'seat'], ['front', 'bed'], ['step', 'bed'], ['bed', 'corner'], ['corner', 'path'], ['corner', 'gate'], ['step', 'gate']],
  place: { sort: 'table', hang: 'rack', plant: 'bed', water: 'path', look: 'gate', sit: 'seat', away: 'room' },
  round: {
    garden: [['sort', 11], ['plant', 11.1], ['water', 7.6], ['look', 5], ['sort', 9], ['hang', 9]],
    porch: [['sort', 13], ['hang', 11], ['sort', 9]],
    rest: [['sit', 60]],
    away: [['away', 60]],
  },
  duty: dutyOf,
  walk: H.walk,
  inside: ['away'],
}
export const placeElsa = (hour: number, air: Air): ElsaMind => settleIn(ELSA, hour, air)
export const liveElsa = (m: ElsaMind, dt: number, around: Around) => liveOn(ELSA, m, dt, around)
