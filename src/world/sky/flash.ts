/** The light of lightning, second by second. Apart from the rest, so that its safety can be tested. */
import { smooth } from '../../sim/maths'

/** Never closer together than this, and each one a single swell of light: nothing here can flicker fast. */
export const REST_SECONDS = 7
const [RISE, FALL] = [0.14, 0.75]

/** Brightness of one stroke, `t` seconds after it began. Soft up, slow down, with one faint second breath. */
export function glowOf(t: number): number {
  if (t < 0) return 0
  const swell = (at: number, rise: number, fall: number) => (t < at ? 0 : t < at + rise ? smooth(t, at, at + rise) : Math.exp(-(t - at - rise) / fall))
  return Math.max(swell(0, RISE, FALL * 0.45), swell(RISE * 1.6, RISE * 1.8, FALL) * 0.62)
}
