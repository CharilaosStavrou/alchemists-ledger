/** Colours that belong to the content: ingredients, brews and their recipe colour. */
import type { BrewLook } from '../sim/readings'
import type { IngredientId } from './balance'

export const INGREDIENT_LOOK: Record<IngredientId, { whole: string; dust: string }> = {
  willowBark: { whole: '#7a4a2a', dust: '#c79a63' },
  woodAsh: { whole: '#3d3a38', dust: '#b9b4ab' },
  vinegar: { whole: '#8a4b1f', dust: '#8a4b1f' },
  comfreyRoot: { whole: '#3a2c22', dust: '#cbb48c' },
  chamomile: { whole: '#e3cf7a', dust: '#c9ac55' },
  oakGalls: { whole: '#6d4a2c', dust: '#a98556' },
}

/** The finished colour of a good brew. */
export const BREW_COLOUR: Record<IngredientId, string> = {
  willowBark: '#b8650f',
  woodAsh: '#3f7a3c',
  vinegar: '#86bfae',
  comfreyRoot: '#d9d3a2',
  chamomile: '#e0a92e',
  oakGalls: '#1c1b2b',
}

const WATER = [122, 160, 170] as const
const MURK = [52, 34, 22] as const
const MILK = [186, 170, 142] as const
/** Ink with too much iron in it. */
const HARSH = [104, 62, 30] as const
/** The colour of the plain broth, before wax makes it pale or iron makes it black. */
const BROTH: Partial<Record<IngredientId, string>> = { comfreyRoot: '#8d9a55', oakGalls: '#c39a5e' }
const before = (id: IngredientId): string => BROTH[id] ?? BREW_COLOUR[id]

type Rgb = readonly [number, number, number]
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb

export function brewRgb(ingredient: IngredientId | null, look: BrewLook): Rgb {
  if (!ingredient) return WATER
  const tinted = mix(WATER, parse(before(ingredient)), look.tint)
  if (look.creamy !== undefined) return mix(mix(mix(tinted, parse(BREW_COLOUR[ingredient]), look.creamy), MILK, look.cloud * 0.35), MURK, look.murk * 0.85)
  // Black swallows everything else. Only too much iron still shows through it.
  if (look.black !== undefined) return mix(mix(mix(tinted, MILK, look.cloud * 0.4), parse(BREW_COLOUR[ingredient]), look.black ** 0.8), HARSH, (look.harsh ?? 0) * 0.85)
  return mix(mix(tinted, MILK, look.cloud * 0.6), MURK, look.murk * 0.85)
}

export const cssRgb = (c: Rgb): string => `rgb(${c.map((v) => Math.round(v)).join(' ')})`

/** What sinks to the bottom of the settling jar: petals, crumbs and dust, browner than what stands above them. */
export const sedimentRgb = (ingredient: IngredientId, look: BrewLook): Rgb => mix(brewRgb(ingredient, look), parse('#7d5a30'), 0.62)
