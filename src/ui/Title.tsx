import { useState } from 'react'
import { t } from '../i18n'
import { partOf } from '../sim/day'
import { continueGame, finishClosing, finishIntro, setSettingsOpen, startNewGame, useGame, wordsShowing } from '../state/game'
import { Sheet } from './Sheets'

export function TitleScreen() {
  const phase = useGame((s) => s.phase)
  const canContinue = useGame((s) => s.canContinue)
  const [asking, setAsking] = useState(false)
  if (phase !== 'title') return null
  return (
    <div className="layer">
      <h1 className="unseen">{t.title}</h1>
      <div className="title-shade" />
      <nav className="title-menu">
        {canContinue && (
          <button type="button" onClick={continueGame}>
            {t.menu.continue}
          </button>
        )}
        <button type="button" onClick={() => (canContinue ? setAsking(true) : startNewGame())}>
          {t.menu.newGame}
        </button>
        <button type="button" className="lesser" onClick={() => setSettingsOpen(true)}>
          {t.menu.settings}
        </button>
      </nav>
      {asking && (
        <Sheet className="confirm" label={t.menu.confirmTitle}>
          <h2>{t.menu.confirmTitle}</h2>
          <p style={{ marginTop: '0.6rem', fontSize: '1.15rem' }}>{t.menu.confirmText}</p>
          <div className="choices">
            <button type="button" className="board main" onClick={() => setAsking(false)}>
              {t.menu.confirmNo}
            </button>
            <button
              type="button"
              className="board"
              onClick={() => {
                setAsking(false)
                startNewGame()
              }}
            >
              {t.menu.confirmYes}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/** The words that fill the screen: the intro, or the closing. Never both. */
export function Words() {
  const showing = useGame(wordsShowing)
  if (showing === 'intro') return <Intro />
  return showing === 'closing' ? <Closing /> : null
}

/** Written on a loose sheet that is laid over the open book. */
function Intro() {
  const [at, setAt] = useState(0)
  const { lines, next, begin, skip } = t.intro
  const last = at === lines.length - 1
  return (
    <div className="words intro">
      <div className="leaflet on-paper">
        <p key={at}>{lines[at]}</p>
        <div className="turns">
          <button type="button" className="board main" autoFocus onClick={() => (last ? finishIntro() : setAt(at + 1))}>
            {last ? begin : next}
          </button>
          {!last && (
            <button type="button" className="board plain" onClick={finishIntro}>
              {skip}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** A quiet moment after the third delivery. */
function Closing() {
  const light = useGame((s) => ['dawn', 'day'].includes(partOf(s.world.time)))
  return (
    <div className="words closing">
      {[light ? t.closing.light : t.closing.dark, ...t.closing.lines].map((line, i) => (
        <p key={line} style={{ animationDelay: `${0.6 + i * 1.7}s`, animationDuration: '1.4s' }}>
          {line}
        </p>
      ))}
      <button type="button" className="board main" autoFocus style={{ animation: 'ink 1s ease 5.6s both' }} onClick={finishClosing}>
        {t.closing.keep}
      </button>
    </div>
  )
}
