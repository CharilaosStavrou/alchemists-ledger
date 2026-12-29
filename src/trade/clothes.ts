/** What hangs on his pegs, and what he has on. Pure functions over the trade. */
import { CLOTHES, CLOTHES_IDS, type ClothesId, type Slot, SLOTS } from '../data/clothes'
import type { Trade } from './trade'

type Rich = Pick<Trade, 'made' | 'clothes' | 'wears'>
export type Worn = Readonly<Record<Slot, ClothesId | null>>

/** Bought, or his from the beginning, or with his rank. */
export const hasCloth = (t: Rich, id: ClothesId): boolean => {
  const { price, rank = 0 } = CLOTHES[id]
  return price === undefined ? t.made >= rank : (t.clothes ?? []).includes(id)
}
export const ofSlot = (slot: Slot): ClothesId[] => CLOTHES_IDS.filter((id) => CLOTHES[id].slot === slot)
/** What hangs there for this part of him. Without a robe nobody goes out, so of that there is always one. */
export const pegsFor = (t: Rich, slot: Slot): (ClothesId | null)[] => [...ofSlot(slot).filter((id) => hasCloth(t, id)), ...(slot === 'robe' ? [] : [null])]

/** As long as he has not chosen: the best of what was given to him. Nobody gave him a cloak. */
const usual = (t: Rich, slot: Slot): ClothesId | null => ofSlot(slot).filter((id) => CLOTHES[id].price === undefined && hasCloth(t, id)).at(-1) ?? null

export function wornNow(t: Rich): Worn {
  return Object.fromEntries(
    SLOTS.map((slot) => {
      const id = t.wears?.[slot]
      return [slot, id === undefined || (id !== null && !hasCloth(t, id)) || (id === null && slot === 'robe') ? usual(t, slot) : id]
    }),
  ) as Record<Slot, ClothesId | null>
}

export const putOn = (t: Trade, slot: Slot, id: ClothesId | null): Trade => ((id === null ? slot === 'robe' : CLOTHES[id].slot !== slot || !hasCloth(t, id)) ? t : { ...t, wears: { ...t.wears, [slot]: id } })

export const mayWear = (t: Trade, id: ClothesId): boolean => CLOTHES[id].price !== undefined && !hasCloth(t, id) && t.coins >= CLOTHES[id].price!

/** With a new rank comes something new, and that he puts on at once. */
export function dressedFor(t: Trade): Trade {
  const slots = CLOTHES_IDS.filter((id) => CLOTHES[id].rank === t.made).map((id) => CLOTHES[id].slot)
  if (slots.length === 0) return { ...t, gifts: t.made }
  return { ...t, gifts: t.made, wears: Object.fromEntries(Object.entries(t.wears ?? {}).filter(([slot]) => !slots.includes(slot as Slot))) }
}
/** He had his rank before anything came with it. Then it hangs there one morning, and somebody should tell him. */
export const giftsWait = (t: Trade): boolean => t.made > (t.gifts ?? 0) && CLOTHES_IDS.some((id) => (CLOTHES[id].rank ?? 0) > Math.max(1, t.gifts ?? 0) && hasCloth(t, id))
