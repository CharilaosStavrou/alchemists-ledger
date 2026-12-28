/**
 * The mouse or a finger on the room itself: turning the camera while walking,
 * and dragging the pestle at the mortar.
 */
import { canWalk, useGame } from '../state/game'
import { useSettings } from '../state/settings'
import { controls, pestle, onScreen, view } from '../world/runtime'

const PITCH = { min: -0.28, max: 1.05 }

export function look(dx: number, dy: number): void {
  const speed = 0.0034 * useSettings.getState().sensitivity
  view.yaw -= dx * speed
  view.pitch = Math.max(PITCH.min, Math.min(PITCH.max, view.pitch + dy * speed))
  view.sinceLook = 0
}

/** The same for a finger, which has less room than a mouse. */
export const swipe = (dx: number, dy: number): void => look(dx * 1.7, dy * 1.4)

export function listenToPointer(canvas: HTMLElement): () => void {
  let dragging: number | null = null
  let last = { x: 0, y: 0 }
  let lastTime = 0
  const locked = () => document.pointerLockElement === canvas
  const walking = () => canWalk(useGame.getState())

  const down = (e: PointerEvent) => {
    if (dragging !== null) return
    dragging = e.pointerId
    last = { x: e.clientX, y: e.clientY }
    lastTime = e.timeStamp
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // The pointer may already be gone. Dragging still works without capture.
    }
    // With the mouse, one click hides the pointer and frees the view.
    if (e.pointerType === 'mouse' && walking() && !locked()) void lock()
  }

  const lock = async () => {
    try {
      await canvas.requestPointerLock()
    } catch {
      // Not allowed here. Holding the button and dragging does the same job.
    }
  }

  const move = (e: PointerEvent) => {
    const active = locked() || e.pointerId === dragging
    if (!active) return
    const dx = locked() ? e.movementX : e.clientX - last.x
    const dy = locked() ? e.movementY : e.clientY - last.y
    if (walking()) (e.pointerType === 'touch' ? swipe : look)(dx, dy)
    else if (useGame.getState().station === 'mortar') {
      const { x, y } = onScreen.mortar
      const before = Math.atan2(last.y - y, last.x - x)
      const now = Math.atan2(e.clientY - y, e.clientX - x)
      const turn = Math.atan2(Math.sin(now - before), Math.cos(now - before))
      const seconds = Math.max(0.004, (e.timeStamp - lastTime) / 1000)
      if (Math.hypot(e.clientX - x, e.clientY - y) > 12) {
        pestle.angle += turn
        controls.stir = Math.max(controls.stir, Math.min(1, Math.abs(turn) / seconds / 5))
      }
    }
    last = { x: e.clientX, y: e.clientY }
    lastTime = e.timeStamp
  }

  const up = (e: PointerEvent) => {
    if (e.pointerId === dragging) dragging = null
  }

  // The pointer comes back whenever there is something to click, and goes again afterwards.
  let released = false
  const stop = useGame.subscribe((s) => {
    if (!canWalk(s) && locked()) {
      released = true
      document.exitPointerLock()
    } else if (canWalk(s) && released) {
      released = false
      void lock()
    } else if (s.phase === 'title') released = false
  })
  const changed = () => canvas.closest('.game')?.classList.toggle('is-looking', locked())

  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  document.addEventListener('pointerlockchange', changed)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', up)
    document.removeEventListener('pointerlockchange', changed)
    stop()
  }
}
