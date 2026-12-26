import { create } from 'zustand'

/** True once the player is clearly using a touch screen. */
export const useTouch = create<{ touch: boolean }>()(() => ({ touch: window.matchMedia('(hover: none) and (pointer: coarse)').matches }))

window.addEventListener('pointerdown', (e) => {
  const touch = e.pointerType === 'touch'
  if (touch !== useTouch.getState().touch) useTouch.setState({ touch })
}, { capture: true })
