import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BALANCE, POTION_IDS, type PotionId } from '../data/balance'
import { BREW_COLOUR } from '../data/look'
import { t } from '../i18n'
import { gradeOf } from '../sim/scoring'
import { hoursFor } from '../sim/batch'
import { closeLedger, mostBottles, turnTo, useGame, type LedgerPage } from '../state/game'
import { nextOpenRequest } from '../state/progress'
import { TRADE } from '../data/trade'
import type { Trade } from '../trade/trade'
import { Key, RecipeDrawing, TurnIcon } from './icons'
import { OrderPages, PursePages, RankPages } from './Orders'

const PAGES: readonly LedgerPage[] = ['recipes', 'requests', 'notes', 'purse', 'rank']

/** The potion of the order that he has put on his bench. */
export const benchPotion = ({ chosen }: Trade): PotionId | null => (chosen ? TRADE.letters[chosen].potion : null)

/** The mix as the recipe writes it: "3 handfuls of willow bark to 4 ladles of water". */
export function recipeMix(potion: PotionId): string {
  const { ingredient, measures, water } = BALANCE.potions[potion]
  return t.ledger.recipeMix(t.ingredients[ingredient].measure(measures), t.ingredients[ingredient].name, t.water(water))
}

/** Once he may make several bottles at once: how long that takes, and what changes. */
const Larger = ({ children }: { children: ReactNode }) => (useGame((s) => mostBottles(s) > 1) ? <p className="takes">{children}</p> : null)

function Recipes({ potion }: { potion: PotionId }): [ReactNode, ReactNode] {
  const p = t.potions[potion]
  return [
    <>
      <h2>{p.name}</h2>
      <p className="use">{p.use}</p>
      <RecipeDrawing potion={potion} />
      <p className="takes">{t.time.takes(hoursFor(potion, 1))}</p>
      <Larger>{t.batch.longer(hoursFor(potion, 2), hoursFor(potion, 3))}</Larger>
    </>,
    <>
      <p className="mix">{recipeMix(potion)}</p>
      <ol className="steps">
        {p.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="ready">
        <i style={{ backgroundColor: BREW_COLOUR[BALANCE.potions[potion].ingredient] }} />
        <span>{p.ready}</span>
      </p>
      <Larger>{t.batch.larger[potion]}</Larger>
    </>,
  ]
}

function Request({ potion }: { potion: PotionId }) {
  const { fulfilled } = useGame((s) => s.progress.requests[potion])
  const r = t.requests[potion]
  return (
    <article className="request">
      <header>
        <h3 className="wants">{t.ledger.wants(t.potions[potion].name)}</h3>
        <span className={`state${fulfilled ? ' is-done' : ''}`}>{fulfilled ? t.ledger.fulfilled : t.ledger.open}</span>
      </header>
      <p className="body">{r.letter}</p>
      <p className="signed">{t.ledger.signed(r.from, r.role)}</p>
    </article>
  )
}

function Requests(): [ReactNode, ReactNode] {
  return [
    <>
      <Request potion="feverDraught" />
      <Request potion="fieldTonic" />
    </>,
    <Request potion="rustRemover" />,
  ]
}

function Jotting({ potion }: { potion: PotionId }) {
  const { best, brewed } = useGame((s) => s.progress.notes[potion])
  const full = brewed ? best / 100 : 0
  const id = `level-${potion}`
  return (
    <article className="jotting">
      <svg className="flask" viewBox="0 0 40 56" aria-hidden="true">
        <clipPath id={id}>
          <rect x="0" y={52 - full * 34} width="40" height="60" />
        </clipPath>
        <path d="M15 5v14C2 25 2 52 13 52h14c11 0 11-27-2-33V5z" fill={BREW_COLOUR[BALANCE.potions[potion].ingredient]} opacity="0.85" clipPath={`url(#${id})`} />
        <path d="M15 5v14C2 25 2 52 13 52h14c11 0 11-27-2-33V5M11 5h18" fill="none" stroke="#4a2d18" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div>
        <h3>{t.potions[potion].name}</h3>
        {brewed ? (
          <p>
            {t.ledger.best}: <b>{best}</b> {t.grades[gradeOf(best)]}
            <br />
            {t.ledger.brewed(brewed)}
          </p>
        ) : (
          <p>{t.ledger.neverBrewed}</p>
        )}
      </div>
    </article>
  )
}

function Notes(): [ReactNode, ReactNode] {
  return [
    <>
      <h2>{t.ledger.notes}</h2>
      <p className="use">{t.ledger.notesIntro}</p>
      <Jotting potion="feverDraught" />
    </>,
    <>
      <Jotting potion="fieldTonic" />
      <Jotting potion="rustRemover" />
    </>,
  ]
}

export function Ledger() {
  const page = useGame((s) => s.ledger)
  return page ? <OpenLedger page={page} /> : null
}

function OpenLedger({ page }: { page: LedgerPage }) {
  const open = useGame((s) => nextOpenRequest(s.progress) ?? benchPotion(s.trade))
  /** The first three letters stay until the next ones come. */
  const daily = useGame((s) => s.trade.day !== null)
  // The purse and the rank have a page once there is something on it.
  const started = useGame((s) => s.trade.points > 0)
  const pages = started ? PAGES : PAGES.slice(0, 3)
  const [recipe, setRecipe] = useState(open ? POTION_IDS.indexOf(open) : 0)
  const [turn, setTurn] = useState<{ id: number; back: boolean } | null>(null)
  const book = useRef<HTMLDivElement>(null)

  useEffect(() => book.current?.focus({ preventScroll: true }), [])

  // The braces matter: scrollTo may return a promise, which React must not see.
  useEffect(() => {
    book.current?.parentElement?.scrollTo(0, 0)
  }, [page, recipe])

  const flip = (back: boolean) => setTurn((old) => ({ id: (old?.id ?? 0) + 1, back }))
  const go = (next: LedgerPage) => {
    if (next === page) return
    flip(PAGES.indexOf(next) < PAGES.indexOf(page))
    turnTo(next)
  }
  const leafThrough = (by: number) => {
    const next = recipe + by
    if (next < 0 || next >= POTION_IDS.length) return
    flip(by < 0)
    setRecipe(next)
  }

  const potion = POTION_IDS[recipe]!
  const [left, right] = page === 'recipes' ? Recipes({ potion }) : page === 'requests' ? (daily ? OrderPages() : Requests()) : page === 'purse' ? PursePages() : page === 'rank' ? RankPages() : Notes()
  return (
    <div className="veil tome-veil" onPointerDown={(e) => e.target === e.currentTarget && closeLedger()}>
      <div className="tome" role="dialog" aria-modal="true" aria-label={t.ledger.label} ref={book} tabIndex={-1}>
        <div className="tome-bar">
          <div className={`ribbons${started ? ' is-many' : ''}`} role="tablist">
            {pages.map((p) => (
              <button key={p} type="button" role="tab" aria-selected={p === page} className="ribbon" onClick={() => go(p)}>
                {t.ledger[p]}
              </button>
            ))}
          </div>
          <button type="button" className="board tome-close" onClick={closeLedger}>
            <Key name="Tab" />
            {t.ledger.close}
          </button>
        </div>
        <div className="spread">
          <section className="page left">{left}</section>
          <section className="page right">{right}</section>
          {turn && <div key={turn.id} className={`leaf${turn.back ? ' back' : ''}`} onAnimationEnd={() => setTurn(null)} />}
        </div>
        {page === 'recipes' && (
          <div className="turners">
            <button type="button" className="turner" aria-label={t.ledger.previous} disabled={recipe === 0} onClick={() => leafThrough(-1)}>
              <TurnIcon back />
            </button>
            <button type="button" className="turner" aria-label={t.ledger.next} disabled={recipe === POTION_IDS.length - 1} onClick={() => leafThrough(1)}>
              <TurnIcon />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
