/**
 * The buttons of the open station, by key. Each station panel says what its
 * keys do, so the button on screen and the key always do the same thing.
 */
import { useEffect, useLayoutEffect } from 'react'

export interface StationAction {
  /** Shown on the button. `Space`, `E`, an arrow, or a number. */
  key: string
  run?: () => void
  /** For things that last as long as the key is down. */
  hold?: (down: boolean) => void
  disabled?: boolean
}

let current: readonly StationAction[] = []

export const actionFor = (key: string): StationAction | undefined => current.find((a) => a.key === key && !a.disabled)

export function useStationActions(actions: readonly StationAction[]): void {
  // Before the buttons are painted, so a quick key press is never lost.
  useLayoutEffect(() => {
    current = actions
  })
  useEffect(() => () => void (current = []), [])
}
