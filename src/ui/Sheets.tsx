/** The papers that arrive during play: a label for each bottle, and letters back. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BALANCE } from '../data/balance'
import { t } from '../i18n'
import { gradeOf, type BrewNote, type BrewReport } from '../sim/scoring'
import { POTION_IDS } from '../data/balance'
import { TRADE } from '../data/trade'
import { closeAnswer, closeReply, closeResult, useGame, type GameState } from '../state/game'
import { Coin, Drop, Plume, Seal } from './icons'
import { recipeMix } from './Ledger'
import { signed } from './Orders'

/** A sheet of paper over a darkened room. The main button takes the focus, so Enter works. */
export function Sheet({ className, label, children, late = false }: { className: string; label: string; children: ReactNode; late?: boolean | 'rare' }) {
  const paper = useRef<HTMLDivElement>(null)
  /** Whoever has seen the tail often enough clicks, and has the label at once. */
  const [waits, setWaits] = useState(late === 'rare')
  useEffect(() => {
    paper.current?.querySelector<HTMLElement>('.board.main, .board')?.focus({ preventScroll: true })
  }, [])
  return (
    <div className={`veil${waits ? ' is-rare' : late === true ? ' is-late' : ''}`} onPointerDown={() => setWaits(false)}>
      <div className={`sheet on-paper ${className}`} role="dialog" aria-modal="true" aria-label={label} ref={paper}>
        {children}
      </div>
    </div>
  )
}

const ofWhat = (note: BrewNote): string => ('of' in note && note.of ? t.ingredients[note.of].name.toLowerCase() : '')

/** What the last points are missing, for a part that is good already. */
function nearly(note: BrewNote, r: BrewReport): string | null {
  if (!note.nearly) return null
  if (note.about === 'strength') return t.notes.nearly.strength[note.nearly](r.ingredient)
  if (note.about === 'purity') return t.notes.nearly.purity[note.nearly](r.ingredient)
  return t.notes.nearly.proportions[note.nearly](recipeMix(r.potion), ofWhat(note))
}

function remark(note: BrewNote, r: BrewReport): string {
  if (note.about === 'strength') return t.notes.strength[note.reason](r.ingredient, r.strength < BALANCE.grades.good)
  if (note.about === 'purity') return t.notes.purity[note.reason](r.ingredient, r.purity < BALANCE.grades.good)
  return t.notes.proportions[note.reason](recipeMix(r.potion), ofWhat(note))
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
  const count = useGame((s) => (s.hand?.kind === 'bottle' ? (s.hand.count ?? 1) : 1))
  if (!result) return null
  const { report: r, best } = result
  const usable = r.quality >= BALANCE.acceptFrom
  const good = usable ? r.notes.filter((n) => n.good) : []
  // What did the most harm comes first.
  const improve = r.notes.filter((n) => !n.good).sort((a, b) => r[a.about] - r[b.about]).map((n) => remark(n, r))
  // Only when nothing is wrong any more does it say what separates it from a hundred.
  const missing = improve.length > 0 ? [] : r.notes.flatMap((n) => nearly(n, r) ?? [])
  const advice = improve.length > 0 ? improve : missing.length > 0 ? missing : [t.result.perfect]
  const title = t.result.title(t.grades[gradeOf(r.quality)], t.potions[r.potion].name)
  // A very good brew and a very bad one have their moment over the bottle first, see src/world/fx/Moments.tsx.
  const late = r.quality >= 100 ? 'rare' : r.quality >= BALANCE.grades.fine || !usable
  return (
    <Sheet className="result" label={title} late={late}>
      <h2>{title}</h2>
      <p className="score">
        <b data-quality={r.quality}>{r.quality}</b> {t.result.outOf}
        {r.quality >= 100 && <Plume />}
        {best && <span className="best">{t.result.best}</span>}
      </p>
      {count > 1 && <p className="alike">{t.batch.alike(count)}</p>}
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
      <h3>{!usable ? t.result.wrong : missing.length > 0 ? t.result.last : t.result.change}</h3>
      <ul className="remarks change">
        {advice.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="choices">
        <button type="button" className={`board${usable ? ' main' : ''}`} onClick={() => closeResult(true)}>
          {t.result.keep(count)}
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
      {!reply.inPerson && <Seal />}
      <p className="body">
        {t.replies[reply.potion][reply.grade]} {reply.extra && reply.accepted && t.replyExtra}
      </p>
      <p className="signed">{t.ledger.signed(from.from, from.role)}</p>
      <p className="outcome">
        {t.potions[reply.potion].name}, {reply.quality} {t.result.outOf}. {reply.accepted ? t.replyFulfilled : t.replyOpen}
        {reply.accepted && '.'}
      </p>
      {reply.pennies ? (
        <p className="enclosed">
          <Coin />
          {t.bill.enclosed(reply.pennies)}
        </p>
      ) : null}
      <div className="choices">
        <button type="button" className="board main" onClick={closeReply}>
          {t.replyClose}
        </button>
      </div>
    </Sheet>
  )
}

type Answered = NonNullable<GameState['answer']>['answer']

/** What an order brought, or what the judges say. */
export function AnswerSheet() {
  const shown = useGame((s) => s.answer)
  if (!shown) return null
  const { answer, inPerson } = shown
  return answer.kind === 'done' ? <Thanks answer={answer} inPerson={inPerson} /> : <Judgement answer={answer} />
}

function Thanks({ answer, inPerson }: { answer: Extract<Answered, { kind: 'done' }>; inPerson: boolean }) {
  const { id, sent, bill, lateDays, kept } = answer
  const { who, potion } = TRADE.letters[id]
  const { late, kept: inTime } = t.manners[who]
  const text = t.letters[id]
  // The same letter always finds the same words, so a saved game never changes its mind.
  const tease = lateDays > 0 ? late[(lateDays + id.length) % late.length] : null
  const lines: [string, number][] = [
    [t.bill.bottles(sent.length), bill.bottles],
    ...(bill.better > 0 ? [[t.bill.better, bill.better] as [string, number]] : []),
    ...(bill.wish > 0 ? [[t.bill.wish, bill.wish] as [string, number]] : []),
    ...(bill.glass > 0 ? [[t.bill.glass, bill.glass] as [string, number]] : []),
    ...(bill.late < 0 ? [[t.bill.late, bill.late] as [string, number]] : []),
  ]
  return (
    <Sheet className="letter" label={signed(id)}>
      {!inPerson && <Seal />}
      <p className="body">
        {tease} {Math.max(...sent) >= 90 ? text.best : text.thanks} {kept && inTime}
      </p>
      <p className="signed">{signed(id)}</p>
      <p className="outcome">
        {t.potions[potion].name}, {t.bill.quality(sent)}
      </p>
      <dl className="bill">
        {lines.map(([what, pennies]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{pennies < 0 ? `- ${-pennies}` : pennies}</dd>
          </div>
        ))}
        <div className="total">
          <dt>
            <Coin />
            {t.bill.total}
          </dt>
          <dd data-total={bill.total}>{t.bill.pennies(bill.total)}</dd>
        </div>
      </dl>
      <div className="choices">
        <button type="button" className="board main" onClick={closeAnswer}>
          {t.replyClose}
        </button>
      </div>
    </Sheet>
  )
}

/** Each of the three has tried one bottle, and says what they always say. */
function Judgement({ answer }: { answer: Extract<Answered, { kind: 'judged' }> }) {
  const { rank, verdicts, accepted } = answer
  const text = t.masterpieces[rank as keyof typeof t.masterpieces]
  return (
    <Sheet className="letter judges" label={t.judges.title}>
      <Seal />
      <h2>{t.judges.title}</h2>
      <ul className="pieces">
        {[...verdicts]
          .sort((a, b) => POTION_IDS.indexOf(a.potion) - POTION_IDS.indexOf(b.potion))
          .map((v) => (
            <li key={v.potion} className={v.good ? 'is-done' : undefined}>
              <span>
                {t.people[v.who].name}: {t.potions[v.potion].name}, {v.quality}
              </span>
              <span>{v.good ? t.judges.passed : t.judges.again}</span>
            </li>
          ))}
      </ul>
      <p className="body">{accepted ? text.accepted : text.again}</p>
      <p className="signed">{text.from}</p>
      <div className="choices">
        <button type="button" className="board main" onClick={closeAnswer}>
          {t.replyClose}
        </button>
      </div>
    </Sheet>
  )
}
