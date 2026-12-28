/** Things from Bram's counter that change how a brew behaves. Without them every number is exactly the one in balance.ts. */
import type { ThingId } from '../data/trade'

export type Gear = Readonly<Partial<Record<ThingId, true>>>
export const BARE: Gear = {}
export const gearOf = (owned: readonly ThingId[]): Gear => (owned.length ? Object.fromEntries(owned.map((id) => [id, true])) : BARE)
