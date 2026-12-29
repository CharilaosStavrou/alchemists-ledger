/** What Elsa and Marta do at this moment. Values that change every frame, outside React. */
import { type ElsaMind, liveElsa, placeElsa } from './elsa/mind'
import type { Leg, Skirt } from '../character/skirt'
import type { Around, Mind } from './day'
import { liveMarta, type MartaMind, placeMarta } from './marta/mind'

export type WomanId = 'elsa' | 'marta'
export interface Now<M extends Mind> {
  mind: M | null
  /** How far each palm is from what it holds, in metres, and how far each wrist is bent. The tests watch it. */
  miss: Record<'l' | 'r', number | null>
  bend: Record<'l' | 'r', number | null>
  /** Seconds since a door was used last. */
  door: number
  /** Her skirt and her legs, as they were drawn last. */
  cloth: { skirt: Skirt; legs: readonly [Leg, Leg] } | null
}
const nobody = <M extends Mind>(): Now<M> => ({ mind: null, miss: { l: null, r: null }, bend: { l: null, r: null }, door: 99, cloth: null })

export const women: { elsa: Now<ElsaMind>; marta: Now<MartaMind> } = { elsa: nobody(), marta: nobody() }

/** One moment of her day. Says whether she used her door. */
export function moveOn(who: WomanId, dt: number, around: Around): boolean {
  const now = women[who]
  now.door += dt
  let door: boolean
  if (who === 'elsa') door = liveElsa((women.elsa.mind ??= placeElsa(around.hour, around.air)), dt, around).door
  else door = liveMarta((women.marta.mind ??= placeMarta(around.hour, around.air)), dt, around).door
  if (door) now.door = 0
  return door
}
