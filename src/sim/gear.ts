/** Things from the counters of Bram and Tobias that change how a brew behaves, and two pairs of gloves from Rowan. Without them every number is exactly the one in balance.ts. */
import type { ClothesId } from '../data/clothes'
import type { ThingId } from '../data/trade'

export type Gear = Readonly<Partial<Record<ThingId | 'thick' | 'fine', true>>>
export const BARE: Gear = {}
export const gearOf = (owned: readonly ThingId[], gloves: ClothesId | null = null): Gear => {
  const all = [...owned, ...(gloves === 'thick' || gloves === 'fine' ? [gloves] : [])]
  return all.length ? Object.fromEntries(all.map((id) => [id, true])) : BARE
}
