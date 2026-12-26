/** Colours that belong to the content: ingredients, brews and their recipe colour. */
import type { BrewLook } from '../sim/readings'
import type { IngredientId } from './balance'

export const INGREDIENT_LOOK: Record<IngredientId, { whole: string; dust: string }> = {
  willowBark: { whole: '#7a4a2a', dust: '#c79a63' },
  woodAsh: { whole: '#3d3a38', dust: '#b9b4ab' },
  vinegar: { whole: '#8a4b1f', dust: '#8a4b1f' },
}

/** The finished colour of a good brew. */
export const BREW_COLOUR: Record<IngredientId, string> = {
  willowBark: '#b8650f',
  woodAsh: '#3f7a3c',
  vinegar: '#86bfae',
}

const WATER = [122, 160, 170] as const
const MURK = [52, 34, 22] as const
const MILK = [186, 170, 142] as const

type Rgb = readonly [number, number, number]
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb

export function brewRgb(ingredient: IngredientId | null, look: BrewLook): Rgb {
  if (!ingredient) return WATER
  const tinted = mix(WATER, parse(BREW_COLOUR[ingredient]), look.tint)
  return mix(mix(tinted, MILK, look.cloud * 0.6), MURK, look.murk * 0.85)
}

export const cssRgb = (c: Rgb): string => `rgb(${c.map((v) => Math.round(v)).join(' ')})`
