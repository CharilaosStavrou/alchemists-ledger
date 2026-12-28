/** The counter of Bram: six things, what each of them changes, and what it costs. Opened from the talk with him, by day. */
import { THINGS, TRADE } from '../data/trade'
import { t } from '../i18n'
import { buyThing, lookAtCounter, useGame } from '../state/game'
import { Coin, Key, ThingDrawing } from './icons'

export function Counter() {
  const counter = useGame((s) => s.talk?.counter)
  const { coins, owned } = useGame((s) => s.trade)
  if (!counter) return null
  return (
    <div className="veil counter-veil">
      <div className="sheet on-paper counter" role="dialog" aria-label={t.counter.title}>
        <header>
          <h2>{t.counter.title}</h2>
          <p className="sum">
            <Coin />
            <b data-coins={coins}>{coins}</b>
            <span className="unseen">{t.counter.purse}</span>
          </p>
        </header>
        <ul className="goods">
          {THINGS.map((id, i) => {
            const { price } = TRADE.things[id]
            const mine = owned.includes(id)
            const dear = price > coins
            return (
              <li key={id} className={`good${mine ? ' is-mine' : ''}`} data-thing={id}>
                <ThingDrawing thing={id} />
                <h3>{t.counter.things[id].name}</h3>
                <p>{t.counter.things[id].about}</p>
                {mine ? (
                  <span className="price">{t.counter.owned}</span>
                ) : (
                  <button type="button" className={`board${dear ? '' : ' main'}`} disabled={dear} onClick={() => buyThing(id)}>
                    <Key name={String(i + 1)} />
                    {t.counter.buy(price)}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        <footer>
          <p className="line" aria-live="polite">
            {counter.sold ? t.counter.things[counter.sold].sold : owned.length === THINGS.length ? t.counter.empty : ''}
          </p>
          <button type="button" className="board plain" onClick={() => lookAtCounter(false)}>
            <Key name="Esc" />
            {t.talk.back}
          </button>
        </footer>
      </div>
    </div>
  )
}
