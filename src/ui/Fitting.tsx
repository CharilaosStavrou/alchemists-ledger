/**
 * Clothes: before Rowan's counter, where he tries on what he likes and pays only for what he keeps, and at the pegs beside his own door,
 * where changing costs nothing. He stands in the middle of the picture and turns round, so the panel stays low.
 */
import { useRef } from 'react'
import { CLOTHES, type ClothesId, type Slot, SLOTS } from '../data/clothes'
import { t } from '../i18n'
import { useStationActions } from '../input/actions'
import { buyGoods, choicesFor, leaveStation, lookAt, lookAtCounter, mayHave, tryOn, turnRound, useGame, wearNow } from '../state/game'
import { hasCloth, wornNow } from '../trade/clothes'
import { ClothesDrawing, SlotDrawing } from './ClothesDrawing'
import { Coin, Key } from './icons'
import { useRoomAbove } from './panel'

const quiet = { onMouseDown: (e: React.MouseEvent) => e.preventDefault() }

export function Fitting() {
  const fitting = useGame((s) => s.fitting)
  return fitting ? <Mirror /> : null
}

function Mirror() {
  const { slot, held } = useGame((s) => s.fitting!)
  const talk = useGame((s) => s.talk)
  const trade = useGame((s) => s.trade)
  const shop = talk !== null
  const text = t.clothes
  const choices = choicesFor({ talk, trade }, slot)
  const at = Math.max(0, choices.indexOf(held))
  const panel = useRef<HTMLDivElement>(null)
  useRoomAbove(panel)
  const words = held && text.things[held]
  const mine = held !== null && hasCloth(trade, held)
  const worn = wornNow(trade)[slot] === held
  const can = held !== null && !mine && mayHave(trade, held)
  const justBought = shop && talk.counter?.sold === held
  const leave = shop ? () => lookAtCounter(false) : leaveStation
  const nextSlot = (by: number): Slot => SLOTS[(SLOTS.indexOf(slot) + by + SLOTS.length) % SLOTS.length]!
  useStationActions([
    ...choices.map((id, i) => ({ key: String(i + 1), run: () => tryOn(id) })),
    { key: '←', run: () => tryOn(choices[(at + choices.length - 1) % choices.length]!) },
    { key: '→', run: () => tryOn(choices[(at + 1) % choices.length]!) },
    { key: '↑', run: () => lookAt(nextSlot(-1)) },
    { key: '↓', run: () => lookAt(nextSlot(1)) },
    { key: 'R', run: turnRound },
    ...(shop ? [mine ? { key: 'E', run: () => wearNow(held), disabled: worn } : { key: 'E', run: () => held && buyGoods(held), disabled: !can }] : []),
  ])
  const nameOf = (id: ClothesId | null) => (id ? text.things[id].name : text.nothing[slot])
  return (
    <div className="counter-wrap" ref={panel}>
      <div className="counter fitting on-paper" role="dialog" aria-label={shop ? text.title.shop : text.title.pegs} data-slot={slot} data-held={held ?? 'none'}>
        <div className="slots" role="tablist" aria-label={shop ? text.title.shop : text.title.pegs}>
          {SLOTS.map((s) => (
            <button key={s} type="button" role="tab" aria-selected={s === slot} data-slot={s} className={s === slot ? 'is-held' : undefined} {...quiet} onClick={() => lookAt(s)}>
              <SlotDrawing slot={s} />
              <span>{text.slots[s]}</span>
            </button>
          ))}
        </div>
        {shop && (
          <p className="sum">
            <Coin />
            <b data-coins={trade.coins}>{trade.coins}</b>
            <span className="unseen">{t.counter.purse}</span>
          </p>
        )}
        <div className="wares" role="radiogroup" aria-label={text.slots[slot]}>
          {choices.map((id, i) => (
            <button key={id ?? 'none'} type="button" role="radio" aria-checked={held === id} aria-label={nameOf(id)} data-cloth={id ?? 'none'} className={`ware${held === id ? ' is-held' : ''}${shop && id && hasCloth(trade, id) ? ' is-mine' : ''}`} {...quiet} onClick={() => tryOn(id)}>
              <ClothesDrawing id={id} />
              <Key name={String(i + 1)} />
            </button>
          ))}
        </div>
        <div className="ware-text" aria-live="polite">
          <h3>{nameOf(held)}</h3>
          <p>{words ? (justBought ? words.sold : words.about) : text.nothingAbout[slot]}</p>
          {words && 'use' in words && <p className="helps">{words.use}</p>}
        </div>
        <div className="choices">
          {shop && !mine && held && (
            <button type="button" className={`board${can ? ' main' : ''}`} disabled={!can} {...quiet} onClick={() => buyGoods(held)}>
              <Key name="E" />
              {text.buy(CLOTHES[held].price!)}
            </button>
          )}
          {shop && mine && !worn && (
            <button type="button" className="board main" {...quiet} onClick={() => wearNow(held)}>
              <Key name="E" />
              {text.wear}
            </button>
          )}
          {shop && mine && worn && <span className="price">{text.worn}</span>}
          <button type="button" className="board" {...quiet} onClick={turnRound}>
            <Key name="R" />
            {text.turn}
          </button>
          <button type="button" className="board plain" {...quiet} onClick={leave}>
            <Key name="Esc" />
            {shop ? t.talk.back : text.done}
          </button>
        </div>
      </div>
    </div>
  )
}
