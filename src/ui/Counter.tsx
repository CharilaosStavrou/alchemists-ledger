/**
 * The counter of Bram: six things in a row at the bottom of the screen, one of them in his hand, with what it changes and what it costs.
 * It lies low, so that Bram is in view above it. Opened from the talk with him, by day.
 */
import { useRef, useState } from 'react'
import { THINGS, type ThingId, TRADE } from '../data/trade'
import { t } from '../i18n'
import { useStationActions } from '../input/actions'
import { buyThing, lookAtCounter, useGame } from '../state/game'
import { Coin, Key, ThingDrawing } from './icons'
import { useRoomAbove } from './panel'

export function Counter() {
  const counter = useGame((s) => s.talk?.counter)
  return counter ? <Wares sold={counter.sold} /> : null
}

function Wares({ sold }: { sold: ThingId | null }) {
  const { coins, owned } = useGame((s) => s.trade)
  // They lie there by price. So he looks first at the next one that is not his yet.
  const [held, setHeld] = useState<ThingId>(() => THINGS.find((id) => !owned.includes(id)) ?? THINGS[0]!)
  const panel = useRef<HTMLDivElement>(null)
  useRoomAbove(panel)
  const { price } = TRADE.things[held]
  const { name, about, sold: thanks } = t.counter.things[held]
  const mine = owned.includes(held)
  const dear = price > coins
  useStationActions([
    ...THINGS.map((id, i) => ({ key: String(i + 1), run: () => setHeld(id) })),
    { key: '←', run: () => setHeld(THINGS[(THINGS.indexOf(held) + THINGS.length - 1) % THINGS.length]!) },
    { key: '→', run: () => setHeld(THINGS[(THINGS.indexOf(held) + 1) % THINGS.length]!) },
    { key: 'E', run: () => buyThing(held), disabled: mine || dear },
  ])
  return (
    <div className="counter-wrap" ref={panel}>
      <div className="counter on-paper" role="dialog" aria-label={t.counter.title}>
        <div className="wares" role="radiogroup" aria-label={t.counter.title}>
          {THINGS.map((id, i) => (
            <button key={id} type="button" role="radio" aria-checked={held === id} aria-label={t.counter.things[id].name} data-thing={id} className={`ware${held === id ? ' is-held' : ''}${owned.includes(id) ? ' is-mine' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setHeld(id)}>
              <ThingDrawing thing={id} />
              <Key name={String(i + 1)} />
            </button>
          ))}
        </div>
        <p className="sum">
          <Coin />
          <b data-coins={coins}>{coins}</b>
          <span className="unseen">{t.counter.purse}</span>
        </p>
        <div className="ware-text" aria-live="polite">
          <h3>{name}</h3>
          <p>{sold === held ? thanks : about}</p>
        </div>
        <div className="choices">
          {mine ? (
            <span className="price">{t.counter.owned}</span>
          ) : (
            <button type="button" className={`board${dear ? '' : ' main'}`} disabled={dear} onMouseDown={(e) => e.preventDefault()} onClick={() => buyThing(held)}>
              <Key name="E" />
              {t.counter.buy(price)}
            </button>
          )}
          <button type="button" className="board plain" onMouseDown={(e) => e.preventDefault()} onClick={() => lookAtCounter(false)}>
            <Key name="Esc" />
            {t.talk.back}
          </button>
        </div>
      </div>
    </div>
  )
}
