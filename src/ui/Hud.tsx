import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { useTouch } from '../input/touch'
import { canWalk, openLedger, pointsToChain, setSettingsOpen, useGame, enterStation } from '../state/game'
import { nextHint, type HintId } from '../state/guide'
import { controls, onScreen } from '../world/runtime'
import { describeHand, weatherNote } from './Benches'
import { Dial } from './Dial'
import { BookIcon, GearIcon, Key } from './icons'

const ALARMS: readonly HintId[] = ['potTooHot', 'potSpoiled', 'stillTooFast', 'stillSpoiled']

/** At the cauldron, what the weather does to the fire comes before the usual advice, but not before these. */
const FIRST: readonly HintId[] = [...ALARMS, 'addWater', 'potReady']

/** The current hint as one string, so the interface only redraws when it changes. */
const hintKey = (s: ReturnType<typeof useGame.getState>): string => {
  const h = nextHint(s)
  const weather = (s.station === 'cauldron' || (s.station === null && pointsToChain(s))) && !(h && FIRST.includes(h.id)) ? weatherNote(s) : null
  if (weather) return `| ${weather}`
  // "Go there" is no help to someone who is already there.
  return h && !(h.id.startsWith('go') && h.station === s.station) ? `${h.id} ${h.potion}` : ''
}

function HintNote() {
  const key = useGame(hintKey)
  if (!key) return null
  if (key.startsWith('| '))
    return (
      <div className="hint-wrap" role="status">
        <p key={key} className="hint">
          {key.slice(2)}
        </p>
      </div>
    )
  const [id, potion] = key.split(' ') as [HintId, keyof (typeof t.hints)[HintId]]
  return (
    <div className="hint-wrap" role="status">
      <p key={key} className={`hint${ALARMS.includes(id) ? ' is-alarm' : ''}`}>
        {t.hints[id][potion]}
      </p>
    </div>
  )
}

function Prompt() {
  const near = useGame((s) => (canWalk(s) ? s.near : null))
  const tag = useRef<HTMLDivElement>(null)
  useEffect(() => {
    onScreen.prompt = tag.current
    return () => void (onScreen.prompt = null)
  }, [near])
  if (!near) return null
  return (
    <div className="prompt" ref={tag}>
      <button type="button" className="board main" onMouseDown={(e) => e.preventDefault()} onClick={() => enterStation(near)}>
        <Key name="E" />
        {t.stations[near].prompt}
      </button>
    </div>
  )
}

/** The thumb stick. It writes straight to the controls, without any React updates. */
function Stick() {
  const knob = useRef<HTMLElement>(null)
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.type !== 'pointerdown' && !e.currentTarget.hasPointerCapture(e.pointerId)) return
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    const box = e.currentTarget.getBoundingClientRect()
    const reach = box.width / 2
    let x = (e.clientX - box.left - reach) / reach
    let y = (e.clientY - box.top - reach) / reach
    const length = Math.hypot(x, y)
    if (length > 1) {
      x /= length
      y /= length
    }
    controls.side = x
    controls.forward = -y
    if (knob.current) knob.current.style.translate = `${x * reach * 0.6}px ${y * reach * 0.6}px`
  }
  const release = () => {
    controls.side = controls.forward = 0
    if (knob.current) knob.current.style.translate = ''
  }
  useEffect(() => release, [])
  return (
    <div className="stick" onPointerDown={move} onPointerMove={move} onPointerUp={release} onPointerCancel={release}>
      <i ref={knob} />
    </div>
  )
}

export function Hud() {
  const phase = useGame((s) => s.phase)
  const walking = useGame(canWalk)
  const covered = useGame((s) => s.ledger !== null || s.settingsOpen || s.result !== null || s.reply !== null || s.closing === 'showing')
  const near = useGame((s) => s.near)
  const hand = useGame((s) => s.hand)
  const saving = useGame((s) => s.saving)
  const { touch } = useTouch()
  // At a station the clock stands still, and so there is nothing to read.
  const passing = useGame((s) => canWalk(s) || s.station === 'fireside')
  if (phase !== 'play' || covered) return null
  return (
    <div className="layer">
      <HintNote />
      <div className="corner">
        {passing && <Dial />}
        <button type="button" className="round" aria-label={t.hud.openLedger} title={`${t.hud.openLedger} (Tab)`} onMouseDown={(e) => e.preventDefault()} onClick={() => openLedger()}>
          <BookIcon />
        </button>
        <button type="button" className="round quiet" aria-label={t.hud.openSettings} title={`${t.hud.openSettings} (Esc)`} onMouseDown={(e) => e.preventDefault()} onClick={() => setSettingsOpen(true)}>
          <GearIcon />
        </button>
      </div>
      {!saving && <p className="whisper is-warning">{t.hud.saveFailed}</p>}
      {walking && (
        <>
          <Prompt />
          {/* One above the other, so that neither can ever lie on the other. */}
          <div className="foot">
            {hand && (
              <p className="holding">
                <span className="unseen">{t.hud.handLabel}: </span>
                {describeHand(hand)}
              </p>
            )}
            {!(touch && hand) && <Controls touch={touch} />}
          </div>
          {touch && (
            <>
              <Stick />
              <button type="button" className="act" disabled={!near} onClick={() => near && enterStation(near)}>
                {t.hud.use}
              </button>
            </>
          )}
        </>
      )}
    </div>
  )
}

/** Says how to move, until the player has moved. */
function Controls({ touch }: { touch: boolean }) {
  const [done, setDone] = useState(controlsKnown)
  useEffect(() => {
    if (done) return
    const timer = setInterval(() => {
      if (controls.forward === 0 && controls.side === 0) return
      setTimeout(() => {
        controlsKnown = true
        setDone(true)
      }, 2500)
      clearInterval(timer)
    }, 200)
    return () => clearInterval(timer)
  }, [done])
  return done ? null : <p className="whisper">{touch ? t.hud.touchHint : t.hud.lookHint}</p>
}
let controlsKnown = false
