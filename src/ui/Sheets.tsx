/** The papers that arrive during play: a label for each bottle, and letters back. */
import { useEffect, useRef, type ReactNode } from 'react'
import { BALANCE } from '../data/balance'
import { t } from '../i18n'
import { gradeOf, type BrewNote, type BrewReport } from '../sim/scoring'
import { closeReply, closeResult, useGame } from '../state/game'
import { Drop, Seal } from './icons'
import { recipeMix } from './Ledger'

/** A sheet of paper over a darkened room. The main button takes the focus, so Enter works. */
export function Sheet({ className, label, children, late = false }: { className: string; label: string; children: ReactNode; late?: boolean }) {
  const paper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    paper.current?.querySelector<HTMLElement>('.board.main, .board')?.focus({ preventScroll: true })
  }, [])
  return (
    <div className={`veil${late ? ' is-late' : ''}`}>
      <div className={`sheet on-paper ${className}`} role="dialog" aria-modal="true" aria-label={label} ref={paper}>
        {children}
      </div>
    </div>
  )
}

function remark(note: BrewNote, r: BrewReport): string {
  if (note.about === 'strength') return t.notes.strength[note.reason](r.ingredient)
  if (note.about === 'purity') return t.notes.purity[note.reason](r.ingredient)
  return t.notes.proportions[note.reason](recipeMix(r.potion))
}

function Part({ name, score }: { name: string; score: number }) {
  const full = Math.round(score / 20)
  return (
    <>
      <span>{name}</span>
      <span className="drops" role="img" aria-label={`${score} / 100`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Drop key={n} full={n <= full} />
        ))}
      </span>
    </>
  )
}

export function ResultSheet() {
  const result = useGame((s) => s.result)
  if (!result) return null
  const { report: r, best } = result
  const good = r.notes.filter((n) => n.good)
  const improve = r.notes.filter((n) => !n.good)
  const title = t.result.title(t.grades[gradeOf(r.quality)], t.potions[r.potion].name)
  const usable = r.quality >= BALANCE.acceptFrom
  // A very good brew and a very bad one have their moment over the bottle first, see src/world/fx/Moments.tsx.
  const late = r.quality >= BALANCE.grades.fine || !usable
  return (
    <Sheet className="result" label={title} late={late}>
      <h2>{title}</h2>
      <p className="score">
        <b data-quality={r.quality}>{r.quality}</b> {t.result.outOf}
        {best && <span className="best">{t.result.best}</span>}
      </p>
      <div className="parts">
        <Part name={t.result.strength} score={r.strength} />
        <Part name={t.result.purity} score={r.purity} />
        <Part name={t.result.proportions} score={r.proportions} />
      </div>
      {good.length > 0 && (
        <>
          <h3>{t.result.went}</h3>
          <ul className="remarks">
            {good.map((n) => (
              <li key={n.about}>{remark(n, r)}</li>
            ))}
          </ul>
        </>
      )}
      <h3>{t.result.change}</h3>
      <ul className="remarks change">{improve.length > 0 ? improve.map((n) => <li key={n.about}>{remark(n, r)}</li>) : <li>{t.result.perfect}</li>}</ul>
      <div className="choices">
        <button type="button" className={`board${usable ? ' main' : ''}`} onClick={() => closeResult(true)}>
          {t.result.keep}
        </button>
        <button type="button" className={usable ? 'board plain' : 'board main'} onClick={() => closeResult(false)}>
          {t.result.pourAway}
        </button>
      </div>
    </Sheet>
  )
}

export function ReplySheet() {
  const reply = useGame((s) => s.reply)
  if (!reply) return null
  const from = t.requests[reply.potion]
  return (
    <Sheet className="letter" label={t.ledger.signed(from.from, from.role)}>
      <Seal />
      <p className="body">
        {t.replies[reply.potion][reply.grade]} {reply.extra && reply.accepted && t.replyExtra}
      </p>
      <p className="signed">{t.ledger.signed(from.from, from.role)}</p>
      <p className="outcome">
        {t.potions[reply.potion].name}, {reply.quality} {t.result.outOf}. {reply.accepted ? t.replyFulfilled : t.replyOpen}
        {reply.accepted && '.'}
      </p>
      <div className="choices">
        <button type="button" className="board main" onClick={closeReply}>
          {t.replyClose}
        </button>
      </div>
    </Sheet>
  )
}
