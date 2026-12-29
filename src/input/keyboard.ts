import { canWalk, closeLedger, endTalk, finishRising, handOver, hurryLapse, leaveStation, lookAtCounter, nextLine, openLedger, setSettingsOpen, use, useGame } from '../state/game'
import { controls, view } from '../world/runtime'
import { actionFor, type StationAction } from './actions'

const WALK: Record<string, ['forward' | 'side', number]> = {
  KeyW: ['forward', 1],
  ArrowUp: ['forward', 1],
  KeyS: ['forward', -1],
  ArrowDown: ['forward', -1],
  KeyA: ['side', -1],
  ArrowLeft: ['side', -1],
  KeyD: ['side', 1],
  ArrowRight: ['side', 1],
}

/** The name printed on a button for each physical key. */
const LABEL: Record<string, string> = { KeyE: 'E', KeyX: 'X', KeyB: 'B', KeyR: 'R', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', KeyW: '↑', KeyS: '↓', KeyA: '←', KeyD: '→' }
const labelOf = (code: string): string | undefined => LABEL[code] ?? /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1]

const down = new Set<string>()
const held = new Map<string, StationAction>()

function readWalk(): void {
  controls.forward = controls.side = 0
  for (const code of down) {
    const move = WALK[code]
    if (move) controls[move[0]] = Math.max(-1, Math.min(1, controls[move[0]] + move[1]))
  }
}

export function letGo(): void {
  down.clear()
  readWalk()
  for (const action of held.values()) action.hold?.(false)
  held.clear()
  controls.hold = false
}

function onKeyDown(e: KeyboardEvent): void {
  const s = useGame.getState()
  if (e.ctrlKey || e.metaKey || e.altKey || s.phase !== 'play') return
  // The hours go by. The usual keys make them hurry, and whoever wants to walk on already holds the key for it.
  if (s.lapse) {
    if (WALK[e.code]) {
      e.preventDefault()
      down.add(e.code)
      readWalk()
    } else if (!e.repeat && ['KeyE', 'Enter', 'Space', 'Escape'].includes(e.code)) hurryLapse()
    return
  }
  const covered = s.settingsOpen || s.result !== null || s.reply !== null || s.answer !== null || s.closing === 'showing'

  if (e.code === 'Escape') {
    if (s.settingsOpen) setSettingsOpen(false)
    else if (s.ledger) closeLedger()
    else if (s.risen?.rank) finishRising()
    else if (s.talk?.counter) lookAtCounter(false)
    else if (s.talk && !covered) endTalk()
    else if (s.station) leaveStation()
    else if (!covered) setSettingsOpen(true)
    return
  }
  // On a sheet of paper, Tab moves between its buttons as usual.
  if (covered) return
  if (e.code === 'Tab') {
    e.preventDefault()
    if (e.repeat) return
    if (s.ledger) closeLedger()
    else openLedger()
    return
  }
  if (s.ledger || s.passing) return
  if (s.risen?.rank) return
  if (s.talk?.counter) {
    const label = e.code === 'Enter' ? 'E' : labelOf(e.code)
    if (!label) return
    e.preventDefault()
    if (!e.repeat) actionFor(label)?.run?.()
    return
  }
  if (s.talk) {
    if (e.repeat) return
    if (e.code === 'KeyC') return lookAtCounter(true)
    if (e.code === 'KeyG') return handOver()
    // A button that has the focus answers to Enter and Space by itself.
    if (e.code === 'KeyE' || (['Enter', 'Space'].includes(e.code) && !(document.activeElement instanceof HTMLButtonElement))) {
      e.preventDefault()
      if (!e.repeat) nextLine()
    }
    return
  }

  if (s.station) {
    const label = labelOf(e.code)
    if (!label) return
    e.preventDefault()
    if (e.repeat) return
    const action = actionFor(label)
    if (!action) return
    if (action.hold) {
      held.set(e.code, action)
      action.hold(true)
    } else action.run?.()
    return
  }

  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (!e.repeat && s.near && canWalk(s)) {
      letGo()
      use(s.near)
    }
    return
  }
  if (WALK[e.code]) {
    e.preventDefault()
    down.add(e.code)
    readWalk()
  }
}

function onKeyUp(e: KeyboardEvent): void {
  const action = held.get(e.code)
  if (action) {
    held.delete(e.code)
    action.hold?.(false)
  }
  if (down.delete(e.code)) readWalk()
}

export function listenToKeys(): () => void {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', letGo)
  // Nothing should keep walking or grinding behind a page that has just opened.
  const stop = useGame.subscribe((s, before) => {
    if (!canWalk(s) && canWalk(before)) letGo()
    if (s.station !== before.station) controls.hold = false
    if (s.station === null && before.station !== null) view.sinceLook = 0
  })
  return () => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', letGo)
    stop()
  }
}
