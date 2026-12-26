export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x))

/** 0 at `from`, 1 at `to`, straight in between. Works in both directions. */
export const ramp = (x: number, from: number, to: number): number => clamp((x - from) / (to - from))

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

export const smooth = (x: number, from: number, to: number): number => {
  const t = ramp(x, from, to)
  return t * t * (3 - 2 * t)
}

/** Moves `value` toward `target` with time constant `tau`. Exact for any step. */
export const relax = (value: number, target: number, tau: number, dt: number): number =>
  target + (value - target) * Math.exp(-dt / tau)

const GAS_CONSTANT = 8.314
const KELVIN = 273.15

/** Arrhenius factor relative to `refTemp`, both in °C. */
export const arrhenius = (temp: number, refTemp: number, activation: number): number =>
  Math.exp((-activation / GAS_CONSTANT) * (1 / (temp + KELVIN) - 1 / (refTemp + KELVIN)))
