/** What Elsa, Marta, Tobias and Rowan do at this moment. Values that change every frame, outside React. */
import { type ElsaMind, liveElsa, placeElsa } from './elsa/mind'
import type { Leg, Skirt } from '../character/skirt'
import type { Around, Mind } from './day'
import { liveMarta, type MartaMind, placeMarta } from './marta/mind'
import { liveRowan, placeRowan, type RowanMind } from './rowan/mind'
import { liveTobias, placeTobias, type TobiasMind } from './tobias/mind'

export type NeighbourId = 'elsa' | 'marta' | 'tobias' | 'rowan'
export const NEIGHBOURS: readonly NeighbourId[] = ['elsa', 'marta', 'tobias', 'rowan']
export interface Now<M extends Mind> {
  mind: M | null
  /** How far each palm is from what it holds, in metres, and how far each wrist is bent. The tests watch it. */
  miss: Record<'l' | 'r', number | null>
  bend: Record<'l' | 'r', number | null>
  /** Seconds since a door was used last. */
  door: number
  /** A skirt and the legs in it, as they were drawn last. */
  cloth: { skirt: Skirt; legs: readonly [Leg, Leg] } | null
}
const nobody = <M extends Mind>(): Now<M> => ({ mind: null, miss: { l: null, r: null }, bend: { l: null, r: null }, door: 99, cloth: null })

interface Minds {
  elsa: ElsaMind
  marta: MartaMind
  tobias: TobiasMind
  rowan: RowanMind
}
export const neighbours: { [W in NeighbourId]: Now<Minds[W]> } = { elsa: nobody(), marta: nobody(), tobias: nobody(), rowan: nobody() }

type Days = { [W in NeighbourId]: { place: (hour: number, air: Around['air'], together: boolean) => Minds[W]; live: (m: Minds[W], dt: number, around: Around) => { door: boolean } } }
const DAYS: Days = {
  elsa: { place: placeElsa, live: liveElsa },
  marta: { place: placeMarta, live: liveMarta },
  tobias: { place: placeTobias, live: liveTobias },
  rowan: { place: placeRowan, live: liveRowan },
}

/** One moment of somebody's day. Says whether a door was used. */
export function moveOn<W extends NeighbourId>(who: W, dt: number, around: Around): boolean {
  const now = neighbours[who] as Now<Minds[W]>
  now.door += dt
  const { place, live } = DAYS[who]
  const { door } = live((now.mind ??= place(around.hour, around.air, around.together ?? false)), dt, around)
  if (door) now.door = 0
  return door
}
