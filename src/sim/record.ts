import type { BrewRecord } from './types'

export const emptyRecord = (): BrewRecord => ({ seconds: 0, hotSeconds: 0, peak: 0, heatSum: 0 })

export const addToRecord = (r: BrewRecord, temp: number, tooHot: boolean, dt: number): BrewRecord => ({
  seconds: r.seconds + dt,
  hotSeconds: r.hotSeconds + (tooHot ? dt : 0),
  peak: Math.max(r.peak, temp),
  heatSum: r.heatSum + temp * dt,
})
