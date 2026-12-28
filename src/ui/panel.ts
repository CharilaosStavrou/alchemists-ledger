/** The camera makes room for a panel at the bottom of the screen, whatever its height there. */
import { type RefObject, useLayoutEffect } from 'react'
import { onScreen } from '../world/runtime'

export function useRoomAbove(panel: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const watcher = new ResizeObserver(([entry]) => void (onScreen.panel = entry?.borderBoxSize[0]?.blockSize ?? 0))
    watcher.observe(panel.current!)
    return () => {
      watcher.disconnect()
      onScreen.panel = 0
    }
  }, [panel])
}
