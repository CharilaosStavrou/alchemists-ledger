/** What the people outside say, on the same paper as their letters. */
import { useEffect, useRef } from 'react'
import { TRADE } from '../data/trade'
import { t } from '../i18n'
import { counterOpen, endTalk, forPerson, handOver, lookAtCounter, nextLine, type Talk as TalkState, useGame } from '../state/game'
import type { LinesOf } from '../world/square/words'
import { Key } from './icons'

function lineOf({ who, lines, at, gossip }: TalkState): string {
  const line = lines[at]!
  if (who === 'marta') {
    if (line !== 'gossip') return t.marta[line as Exclude<LinesOf<'marta'>, 'gossip'>]
    const next = gossip!.next && TRADE.letters[gossip!.next]
    return t.marta.gossip(gossip!, next ? t.people[next.who].name : null, next ? t.potions[next.potion].name : null)
  }
  return who === 'elsa' ? t.elsa[line as LinesOf<'elsa'>] : t.bram[line as LinesOf<'bram'>]
}

export function Talk() {
  const talk = useGame((s) => s.talk)
  // At the counter, and while somebody reads what is on a bottle, there is other paper on the table.
  const covered = useGame((s) => s.settingsOpen || s.reply !== null || s.answer !== null || s.talk?.counter !== undefined)
  const sells = useGame((s) => s.talk !== null && counterOpen(s, s.talk.who))
  const gives = useGame((s) => s.talk !== null && forPerson(s, s.talk.who) !== null)
  const next = useRef<HTMLButtonElement>(null)
  const open = talk !== null && !covered
  useEffect(() => {
    if (open) next.current?.focus({ preventScroll: true })
  }, [open])
  if (!open) return null
  const line = talk.lines[talk.at]!
  const last = talk.at === talk.lines.length - 1
  const { name, role } = t.people[talk.who]
  return (
    <div className="talk-wrap">
      <div className="talk on-paper" role="dialog" aria-label={t.ledger.signed(name, role)} data-who={talk.who}>
        <p className="who">{name}</p>
        <p key={line} className="line" aria-live="polite" data-line={line}>
          {lineOf(talk)}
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
              {t.talk.counter[talk.who]}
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
