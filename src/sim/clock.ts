import { BALANCE } from '../data/balance'

/** Turns uneven frames into whole, equal simulation steps. */
export function createClock(step: number = BALANCE.clock.step, maxCatchUp: number = BALANCE.clock.maxCatchUp) {
  let held = 0
  return {
    steps(frameSeconds: number): number {
      held += Math.min(Math.max(0, frameSeconds), maxCatchUp)
      const n = Math.floor(held / step + 1e-6)
      held = Math.max(0, held - n * step)
      return n
    },
  }
}
