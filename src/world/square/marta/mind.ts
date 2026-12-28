/**
 * Marta's day, which is longer than anybody else's. She sweeps, wipes the tables, sets out her honey, and goes in and out with a
 * tray. When it rains she stands below the upper floor with folded arms and enjoys it. The inn closes late.
 */
import { BALANCE } from '../../../data/balance'
import type { Air } from '../../../sim/weather'
import { type Around, type Life, liveOn, type Mind, settleIn } from '../day'
import { houseOf, INN } from '../plan'

export type Busy = 'sweep' | 'wipe' | 'wares' | 'fetch' | 'serve' | 'watch' | 'away'
export type SpotName = 'floor' | 'near' | 'far' | 'wares' | 'kitchen' | 'post' | 'step' | 'middle'
type Duty = 'morning' | 'day' | 'rough' | 'evening' | 'away'
export type MartaMind = Mind<Busy, SpotName>

const [NORTH, EAST, WEST] = [0, -Math.PI / 2, Math.PI / 2]
const { door } = houseOf('inn')
const [near, far] = INN.tables
const H = BALANCE.marta

export const dutyOf = (hour: number, air: Air): Duty => {
  if (hour < H.up || hour >= H.bed) return 'away'
  if (air.rain > 0.12 || air.thunder > 0.1) return 'rough'
  return hour < 10 ? 'morning' : hour < H.evening ? 'day' : 'evening'
}
export const martaAt = (hour: number, air: Air): 'open' | 'away' => (dutyOf(hour, air) === 'away' ? 'away' : 'open')

export const MARTA: Life<Busy, SpotName, Duty> = {
  spots: {
    floor: { x: 8.75, z: 20.75, yaw: NORTH + 0.25 },
    /** At the short end of each table. */
    near: { x: near.x - near.w - 0.19, z: near.z, yaw: EAST },
    far: { x: far.x + far.w + 0.22, z: far.z, yaw: WEST },
    /** Beside the small table with the honey. */
    wares: { x: INN.wares.x - INN.wares.w - 0.34, z: INN.wares.z - 0.08, yaw: EAST },
    kitchen: { x: door.x, z: door.z + 1.05 },
    post: { x: door.x - 0.98, z: door.z - 0.72, yaw: NORTH },
    step: { x: door.x, z: door.z - 0.62 },
    middle: { x: 9.15, z: 20.35 },
  },
  ways: [['kitchen', 'step'], ['step', 'post'], ['step', 'wares'], ['step', 'middle'], ['middle', 'near'], ['middle', 'far'], ['middle', 'floor'], ['step', 'floor'], ['post', 'floor']],
  place: { sweep: 'floor', wipe: 'near', wares: 'wares', fetch: 'kitchen', serve: 'far', watch: 'post', away: 'kitchen' },
  round: {
    morning: [['sweep', 14], ['wipe', 8], ['wares', 9], ['watch', 6]],
    day: [['wares', 9], ['fetch', 5], ['serve', 5], ['wipe', 9], ['watch', 9]],
    rough: [['watch', 12], ['wares', 9], ['fetch', 7]],
    evening: [['fetch', 4], ['serve', 6], ['wipe', 7], ['watch', 10]],
    away: [['away', 60]],
  },
  duty: dutyOf,
  walk: H.walk,
  inside: ['fetch', 'away'],
}
export const placeMarta = (hour: number, air: Air): MartaMind => settleIn(MARTA, hour, air)
export const liveMarta = (m: MartaMind, dt: number, around: Around) => liveOn(MARTA, m, dt, around)
