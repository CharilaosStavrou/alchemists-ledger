/**
 * What somebody sells: the things of Bram, the recipes and herbs of Elsa, honey and wax from Marta, glass from Tobias. Clothes have a panel of
 * their own, see Fitting.tsx. They lie in a row at the
 * bottom of the screen, one of them in his hand, with what it is and what it costs. The row lies low, so that whoever sells is
 * in view above it.
 */
import { useRef, useState } from 'react'
import type { TaughtId } from '../data/balance'
import { CLOTHES, isCloth } from '../data/clothes'
import { type ThingId, TRADE, type WareId } from '../data/trade'
import { t } from '../i18n'
import { useStationActions } from '../input/actions'
import { buyGoods, goodsOf, type GoodsId, lookAtCounter, mayHave, type Talk, useGame } from '../state/game'
import { bottlesLeft, isGlass, isWare, stockOf, type Trade } from '../trade/trade'
import type { VillagerId } from '../world/square/words'
import { Fitting } from './Fitting'
import { Coin, GoodsDrawing, Key } from './icons'
import { useRoomAbove } from './panel'

export function Counter() {
  const talk = useGame((s) => s.talk)
  if (!talk?.counter) return null
  return talk.who === 'rowan' ? <Fitting /> : <Goods key={talk.who} who={talk.who} counter={talk.counter} />
}

const isThing = (id: GoodsId): id is ThingId => id in TRADE.things
const priceOf = (id: GoodsId): number => (isThing(id) ? TRADE.things[id].price : isCloth(id) ? CLOTHES[id].price! : isGlass(id) ? TRADE.glass[id].price : isWare(id) ? TRADE.wares[id].price : TRADE.lessons.find((l) => l.recipe === id)!.price)
export const nameOf = (id: GoodsId): string => (isThing(id) ? t.counter.things[id].name : isCloth(id) ? t.clothes.things[id].name : isGlass(id) ? t.counter.glass[id].name : isWare(id) ? t.ingredients[id].name : t.potions[id].name)

/** What it is, and once it is his, what they say to that. */
function wordsOn(id: GoodsId, who: VillagerId, trade: Trade, sold: boolean): string {
  if (isThing(id)) return sold ? t.counter.things[id].sold : t.counter.things[id].about
  if (isGlass(id)) {
    const there = bottlesLeft(trade, id)
    const { count } = TRADE.glass[id]
    return sold ? `${t.counter.breaks[(there / count) % t.counter.breaks.length | 0]} ${t.counter.bottles(count, there)}` : `${t.counter.glass[id].about} ${t.counter.bottles(count, there)}`
  }
  if (!isWare(id)) return sold ? t.counter.lessons[id as TaughtId].sold : t.counter.lessons[id as TaughtId].about
  const { portion } = TRADE.wares[id as WareId]
  const measure = t.ingredients[id].measure(portion)
  const home = Math.floor(stockOf(trade, id) / portion)
  const thanks = t.counter.thanks[who === 'marta' ? 'marta' : 'elsa']
  // Never the same words twice in a row.
  if (sold) return `${thanks[home % thanks.length]} ${t.counter.home(home)}`
  return `${id === 'ironVitriol' ? t.counter.iron(measure) : t.counter.portion(measure)} ${t.counter.home(home)}`
}

function Goods({ who, counter }: { who: VillagerId; counter: NonNullable<Talk['counter']> }) {
  const trade = useGame((s) => s.trade)
  const { coins, owned } = trade
  const { sold } = counter
  const goods = goodsOf({ trade }, who)
  // They lie there by price. So he looks first at the next one that is not his yet.
  const [picked, setHeld] = useState<GoodsId>(() => goods.find((id) => !isThing(id) || !owned.includes(id)) ?? goods[0]!)
  // A recipe that he has just learned is no longer on the table, but he still holds the page.
  const held = goods.includes(picked) || picked === sold ? picked : goods[0]!
  const panel = useRef<HTMLDivElement>(null)
  useRoomAbove(panel)
  const at = Math.max(0, goods.indexOf(held))
  const mine = (isThing(held) && (owned as readonly GoodsId[]).includes(held)) || !goods.includes(held)
  const can = !mine && mayHave(trade, held)
  const price = priceOf(held)
  const title = t.counter.title[who]
  useStationActions([
    ...goods.map((id, i) => ({ key: String(i + 1), run: () => setHeld(id) })),
    { key: '←', run: () => setHeld(goods[(at + goods.length - 1) % goods.length]!) },
    { key: '→', run: () => setHeld(goods[(at + 1) % goods.length]!) },
    { key: 'E', run: () => buyGoods(held), disabled: !can },
  ])
  return (
    <div className="counter-wrap" ref={panel}>
      <div className="counter on-paper" role="dialog" aria-label={title} data-who={who}>
        <div className="wares" role="radiogroup" aria-label={title}>
          {goods.map((id, i) => (
            <button key={id} type="button" role="radio" aria-checked={held === id} aria-label={nameOf(id)} data-thing={id} className={`ware${held === id ? ' is-held' : ''}${(owned as readonly GoodsId[]).includes(id) ? ' is-mine' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setHeld(id)}>
              <GoodsDrawing goods={id} />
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
          <h3>{nameOf(held)}</h3>
          <p>{wordsOn(held, who, trade, sold === held)}</p>
        </div>
        <div className="choices">
          {mine ? (
            <span className="price">{t.counter.owned}</span>
          ) : (
            <button type="button" className={`board${can ? ' main' : ''}`} disabled={!can} onMouseDown={(e) => e.preventDefault()} onClick={() => buyGoods(held)}>
              <Key name="E" />
              {isThing(held) || isWare(held) || isGlass(held) ? t.counter.buy(price) : t.counter.learn(price)}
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
