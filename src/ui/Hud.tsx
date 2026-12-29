import { useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../i18n'
import { swipe } from '../input/pointer'
import { useTouch } from '../input/touch'
import { brewing, canWalk, clearNotice, openLedger, pointsToChain, setSettingsOpen, use, useGame } from '../state/game'
import { nextHint, type HintId, WARNINGS } from '../state/guide'
import { isStation } from '../world/layout'
import { useEdge } from '../world/square/edge'
import { controls, onScreen } from '../world/runtime'
import { describeHand, weatherNote } from './Benches'
import { Dial } from './Dial'
import { BookIcon, GearIcon, Key } from './icons'

const ALARMS: readonly HintId[] = WARNINGS.filter((id) => id !== 'wrongVessel')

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

const Paper = ({ children }: { children: string }): ReactNode => (
  <div className="hint-wrap" role="status">
    <p key={children} className="hint">
      {children}
    </p>
  </div>
)

const NOTICE_SECONDS = 9

function HintNote() {
  const indoors = useGame((s) => s.place === 'workshop')
  const key = useGame((s) => (s.place === 'workshop' ? hintKey(s) : ''))
  const notice = useGame((s) => s.notice)
  const atDoor = useGame((s) => s.near === 'door' && brewing(s))
  const { edge } = useEdge()
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(clearNotice, NOTICE_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [notice])
  if (notice) return <Paper>{t.notices[notice]}</Paper>
  if (atDoor) return <Paper>{t.brewAtDoor}</Paper>
  if (!indoors) return edge ? <Paper>{t.edges[edge]}</Paper> : null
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
  // While the words over a step up stand there, nothing stands behind them.
  const near = useGame((s) => (canWalk(s) && !s.risen ? s.near : null))
  const tag = useRef<HTMLDivElement>(null)
  useEffect(() => {
    onScreen.prompt = tag.current
    return () => void (onScreen.prompt = null)
  }, [near])
  // A finger that lands on the sign and slides on turns the camera, as it does anywhere else. Only a tap presses it.
  const finger = useRef<{ x: number; y: number } | null>(null)
  const slide = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return
    if (e.type === 'pointermove' && finger.current) swipe(e.clientX - finger.current.x, e.clientY - finger.current.y)
    finger.current = e.type === 'pointerdown' || (e.type === 'pointermove' && finger.current) ? { x: e.clientX, y: e.clientY } : null
  }
  if (!near) return null
  return (
    <div className="prompt" ref={tag} onPointerDown={slide} onPointerMove={slide} onPointerUp={slide} onPointerCancel={slide}>
      <button type="button" className="board main" onMouseDown={(e) => e.preventDefault()} onClick={() => use(near)}>
        <Key name="E" />
        {isStation(near) ? t.stations[near].prompt : t.spots[near]}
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
  const covered = useGame((s) => s.ledger !== null || s.settingsOpen || s.result !== null || s.reply !== null || s.answer !== null || s.closing === 'showing' || s.talk !== null || s.risen?.rank !== undefined)
  const near = useGame((s) => s.near)
  const hand = useGame((s) => s.hand)
  const saving = useGame((s) => s.saving)
  const { touch } = useTouch()
  // At a station the clock stands still, and so there is nothing to read.
  const passing = useGame((s) => canWalk(s) || s.station === 'fireside' || s.station === 'table')
  const lapsing = useGame((s) => s.lapse !== null)
  if (phase !== 'play' || covered) return null
  // While the hours go by there is only the small brass dial, and the sun moves over it.
  if (lapsing)
    return (
      <div className="layer">
        <div className="corner">
          <Dial />
        </div>
      </div>
    )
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
              <button type="button" className="act" disabled={!near} onClick={() => near && use(near)}>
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
