/** What Bram says, on the same paper as his letters. */
import { useEffect, useRef } from 'react'
import { t } from '../i18n'
import { counterOpen, endTalk, forBram, handOver, lookAtCounter, nextLine, useGame } from '../state/game'
import { Key } from './icons'

export function Talk() {
  const talk = useGame((s) => s.talk)
  // At the counter, and while he reads what is on a bottle, there is other paper on the table.
  const covered = useGame((s) => s.settingsOpen || s.reply !== null || s.answer !== null || s.talk?.counter !== undefined)
  const sells = useGame(counterOpen)
  const gives = useGame((s) => forBram(s) !== null)
  const next = useRef<HTMLButtonElement>(null)
  const open = talk !== null && !covered
  useEffect(() => {
    if (open) next.current?.focus({ preventScroll: true })
  }, [open])
  if (!open) return null
  const line = talk.lines[talk.at]!
  const last = talk.at === talk.lines.length - 1
  return (
    <div className="talk-wrap">
      <div className="talk on-paper" role="dialog" aria-label={t.ledger.signed(t.talk.who, t.talk.role)}>
        <p className="who">{t.talk.who}</p>
        <p key={line} className="line" aria-live="polite" data-line={line}>
          {t.bram[line]}
        </p>
        <div className="choices">
          {!last && (
            <button type="button" className="board plain" onClick={endTalk}>
              <Key name="Esc" />
              {t.talk.leave}
            </button>
          )}
          {sells && (
            <button type="button" className="board" onClick={() => lookAtCounter(true)}>
              <Key name="C" />
              {t.talk.counter}
            </button>
          )}
          {gives && (
            <button type="button" className="board" onClick={handOver}>
              <Key name="G" />
              {t.talk.give}
            </button>
          )}
          <button type="button" className="board main" ref={next} onClick={nextLine}>
            <Key name="E" />
            {last ? t.talk.end : t.talk.next}
          </button>
        </div>
      </div>
    </div>
  )
}
