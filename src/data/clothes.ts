/**
 * Everything he can wear: what he came with, what a new rank brings, and what Rowan sells. How it looks is in art/garments.py, and what is
 * said about it in src/i18n/clothes.ts. Three of them help a little. None of them is ever needed for a perfect brew.
 */
export const SLOTS = ['hat', 'robe', 'apron', 'gloves', 'cloak'] as const
export type Slot = (typeof SLOTS)[number]

interface Piece {
  slot: Slot
  /** What Rowan asks for it, in silver pennies. Not there for what she does not sell. */
  price?: number
  /** It comes with this rank: 1 is the Journeyman, 2 the Adept, 3 the Master. */
  rank?: number
}
const piece = <T extends Record<string, Piece>>(all: T) => all as { readonly [K in keyof T]: Piece }
/** In each slot the later ones without a price are the better ones: what comes with a rank is worn until he puts on something else. */
export const CLOTHES = piece({
  cap: { slot: 'hat' },
  journeyman: { slot: 'hat', rank: 1 },
  coif: { slot: 'hat', price: 6 },
  straw: { slot: 'hat', price: 9 },
  chaperon: { slot: 'hat', price: 20 },
  acorn: { slot: 'hat', price: 28 },

  robe: { slot: 'robe' },
  master: { slot: 'robe', rank: 3 },
  yellow: { slot: 'robe', price: 28 },
  red: { slot: 'robe', price: 44 },
  brown: { slot: 'robe', price: 52 },
  blue: { slot: 'robe', price: 75 },

  leather: { slot: 'apron' },
  adept: { slot: 'apron', rank: 2 },
  linen: { slot: 'apron', price: 8 },
  canvas: { slot: 'apron', price: 14 },
  waxed: { slot: 'apron', price: 20 },

  gloves: { slot: 'gloves' },
  adepts: { slot: 'gloves', rank: 2 },
  mitts: { slot: 'gloves', price: 9 },
  fine: { slot: 'gloves', price: 16 },
  thick: { slot: 'gloves', price: 18 },

  cloak: { slot: 'cloak', price: 36 },
})
export type ClothesId = keyof typeof CLOTHES
export const CLOTHES_IDS = Object.keys(CLOTHES) as ClothesId[]
export const isCloth = (id: unknown): id is ClothesId => typeof id === 'string' && Object.hasOwn(CLOTHES, id)

/** The small, honest uses. */
export const USES = {
  /** With thick gloves he can lay the wet cloth right on the hot copper: cold water on the still works this much longer. */
  thick: { cold: 1.25 },
  /** With thin ones he feels how the jar tilts: this much less of what has settled is stirred up. */
  fine: { stirred: 0.85 },
  /** Under the cloak he carries his wood home dry. In damp weather the logs are only this damp. */
  cloak: { damp: 0.5 },
} as const
