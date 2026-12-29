/** The pages of the Ledger that came with the orders: the letters, the purse, and what he has learned. */
import { type ReactNode, useState } from 'react'
import { FIRST_POTIONS, type FirstPotionId, isTaught, type PotionId } from '../data/balance'
import { type ClothesId, isCloth } from '../data/clothes'
import { GLASS, type GlassId, type LetterId, madeBy, thingsOf, TRADE, type ThingId, type WareId, WARES } from '../data/trade'
import { t } from '../i18n'
import { hoursFor } from '../sim/batch'
import { chooseOrder, declineOrder, useGame } from '../state/game'
import { pointsFor } from '../trade/levels'
import { lateDays } from '../trade/mornings'
import { bottlesLeft, dueNow, levelNow, mayDecline, type Order, rankNow, rewardsBetween, stockOf, type Trade, whimOf, wishOf, workNow } from '../trade/trade'
import { Coin, Quill, Sprig } from './icons'

export const signed = (id: LetterId): string => {
  const { name, role } = t.people[TRADE.letters[id].who]
  return t.ledger.signed(name, role)
}
export const orderOf = (o: Pick<Order, 'id' | 'wants'>): string => t.orders.what(o.wants, t.potions[TRADE.letters[o.id].potion].name)

function OrderLetter({ order, today, chosen }: { order: Order; today: number; chosen: boolean }) {
  const { who, least, price, days, potion, dark } = TRADE.letters[order.id]
  const left = order.wants - order.sent.length
  // To say no takes two clicks, because the letter does not come back.
  const [sure, setSure] = useState(false)
  const late = lateDays(order, today)
  const wish = wishOf(order)
  const whim = whimOf(order)
  const state = order.sent.length > 0 ? t.orders.inBox(order.sent.length, order.wants) : null
  return (
    <article className={`request order${chosen ? ' is-chosen' : ''}`} data-order={order.id}>
      <header>
        <h3 className="wants">{orderOf(order)}</h3>
        {state && <span className="state is-done">{state}</span>}
      </header>
      <p className="body">
        {t.letters[order.id].letter}
        {whim !== null && ` ${t.whims[whim]}`}
        {dark && ` ${t.darkGlass[who]}`}
      </p>
      <p className="signed">{signed(order.id)}</p>
      <ul className="terms">
        <li>{t.orders.least(least)}</li>
        <li className={late > 0 ? 'is-late' : undefined}>{late > 0 ? t.orders.late(late) : t.orders.due(order.day + days - today)}</li>
        {wish && <li>{t.wishes[wish]}</li>}
        {dark && <li>{t.orders.dark}</li>}
        <li>{t.time.order(hoursFor(potion, 1), left, hoursFor(potion, left))}</li>
        <li className="pays">
          <Coin />
          {t.orders.price(price, order.wants)}
        </li>
      </ul>
      <div className="acts">
        <button type="button" className="option" aria-pressed={chosen} onClick={() => chooseOrder(order.id)}>
          {chosen ? t.orders.chosen : t.orders.choose}
        </button>
        {mayDecline(order) && (
          <button type="button" className="option is-quiet" onClick={() => (sure ? declineOrder(order.id) : setSure(true))} onBlur={() => setSure(false)}>
            {sure ? t.orders.declineSure : t.orders.decline}
          </button>
        )}
      </div>
    </article>
  )
}

function WorkLetter({ trade }: { trade: Trade }) {
  const due = workNow(trade)!
  const { good, waits } = trade.work!
  const text = t.masterpieces[due.rank as keyof typeof t.masterpieces]
  const how = (id: FirstPotionId): string => (good.includes(id) ? t.orders.accepted : waits[id] !== undefined ? t.orders.waits : t.orders.missing)
  return (
    <article className="request order is-work" data-order="work">
      <header>
        <h3 className="wants">{t.orders.work}</h3>
      </header>
      <p className="body">{trade.work!.tries > 0 ? text.again : text.letter}</p>
      <p className="signed">{text.from}</p>
      <ul className="pieces">
        {FIRST_POTIONS.map((id) => (
          <li key={id} className={how(id) === t.orders.missing ? undefined : 'is-done'}>
            <span>{t.potions[id].name}</span>
            <span>{how(id)}</span>
          </li>
        ))}
      </ul>
      <ul className="terms">
        <li>{t.orders.workLeast(due.least)}</li>
        <li>{t.orders.workTime}</li>
      </ul>
    </article>
  )
}

export function OrderPages(): [ReactNode, ReactNode] {
  return [<OrderPage key="left" side={0} />, <OrderPage key="right" side={1} />]
}

/** Both pages of the letters. They are shared out so that both sides are about equally full. */
function OrderPage({ side }: { side: 0 | 1 }) {
  const trade = useGame((s) => s.trade)
  const today = trade.day ?? 0
  const list: { long: number; what: ReactNode }[] = [
    ...(workNow(trade) ? [{ long: 520, what: <WorkLetter key="work" trade={trade} /> }] : []),
    // About as long as the letter and the terms below it.
    ...trade.open.map((o) => ({ long: t.letters[o.id].letter.length + (o.whims ? 110 : 0) + 190, what: <OrderLetter key={o.id} order={o} today={today} chosen={trade.chosen === o.id} /> })),
  ]
  const sides: [typeof list, typeof list] = [[], []]
  const length = (l: typeof list) => l.reduce((n, x) => n + x.long, 0)
  // The longest first, each on the page that has more room. In a book one would do the same.
  for (const x of [...list].sort((a, b) => b.long - a.long)) sides[length(sides[0]) <= length(sides[1]) ? 0 : 1].push(x)
  const shown = sides[side].sort((a, b) => list.indexOf(a) - list.indexOf(b)).map((x) => x.what)
  const gone = side === 1 || list.length < 2 ? trade.gone : []
  if (list.length === 0)
    return side === 0 ? (
      <>
        <h2>{t.orders.none}</h2>
        <p className="use">{t.orders.morning}</p>
        {trade.gone.map((id) => (
          <p key={id} className="gone">
            {t.manners[TRADE.letters[id].who].gone}
          </p>
        ))}
      </>
    ) : (
      <Quill />
    )
  return (
    <>
      {shown}
      {side === 1 &&
        gone.map((id) => (
          <p key={id} className="gone">
            {t.manners[TRADE.letters[id].who].gone}
          </p>
        ))}
    </>
  )
}

/** What a line in the purse book is about. */
function entryName(what: LetterId | ThingId | PotionId | WareId | ClothesId | GlassId): string {
  if (what in TRADE.letters) {
    const { who, potion } = TRADE.letters[what as LetterId]
    return `${t.people[who].name}, ${t.potions[potion].name}`
  }
  if (what in TRADE.things) return `${t.people[madeBy(what as ThingId)].name}, ${t.counter.things[what as ThingId].short}`
  if (what in TRADE.glass) return `${t.people.tobias.name}, ${t.counter.glass[what as GlassId].name.toLowerCase()}`
  if (isCloth(what)) return `${t.people.rowan.name}, ${t.clothes.things[what].name.toLowerCase()}`
  if (what in TRADE.wares) return `${t.people[TRADE.wares[what as WareId].from].name}, ${t.ingredients[what as WareId].name.toLowerCase()}`
  const { name } = t.potions[what as PotionId]
  return isTaught(what as PotionId) ? t.purse.learned(name) : t.purse.first(name)
}

export function PursePages(): [ReactNode, ReactNode] {
  return [<PurseLeft key="left" />, <PurseRight key="right" />]
}

function PurseLeft() {
  const { coins, book } = useGame((s) => s.trade)
  return (
    <>
      <h2>{t.purse.title}</h2>
      <p className="sum">
        <Coin />
        <b data-coins={coins}>{coins}</b>
        <span>{t.purse.intro}</span>
      </p>
      <h3>{t.purse.came}</h3>
      {book.length === 0 && <p>{t.purse.empty}</p>}
      <ul className="book">
        {book.map((e, i) => (
          <li key={`${e.what}${i}`} className={e.pennies < 0 ? 'is-spent' : undefined}>
            <span>{entryName(e.what)}</span>
            <span>{e.pennies < 0 ? `- ${-e.pennies}` : `+ ${e.pennies}`}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function PurseRight() {
  const trade = useGame((s) => s.trade)
  const { owned } = trade
  const stock = WARES.filter((id) => stockOf(trade, id) > 0)
  const next = thingsOf('bram').find((id) => !owned.includes(id))
  return (
    <>
      <h3>{t.purse.owned}</h3>
      {owned.length === 0 && <p>{t.purse.ownedNone}</p>}
      <ul className="mine">
        {owned.map((id) => (
          <li key={id}>
            <b>{t.counter.things[id].name}</b>
            {t.counter.things[id].about}
          </li>
        ))}
      </ul>
      <p className="use">{next ? t.purse.more(t.counter.things[next].short, TRADE.things[next].price) : t.purse.all}</p>
      {(stock.length > 0 || GLASS.some((id) => bottlesLeft(trade, id) > 0)) && (
        <>
          <h3>{t.purse.house}</h3>
          <ul className="book stock">
            {GLASS.filter((id) => bottlesLeft(trade, id) > 0).map((id) => (
              <li key={id} data-stock={id}>
                <span>{t.counter.glass[id].name}</span>
                <span>{bottlesLeft(trade, id)}</span>
              </li>
            ))}
            {stock.map((id) => (
              <li key={id} data-stock={id}>
                <span>{t.ingredients[id].name}</span>
                <span>{t.ingredients[id].measure(stockOf(trade, id))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

export function RankPages(): [ReactNode, ReactNode] {
  return [<RankLeft key="left" />, <RankRight key="right" />]
}

function RankLeft() {
  const trade = useGame((s) => s.trade)
  const level = levelNow(trade)
  const [from, to] = [pointsFor(level), pointsFor(level + 1)]
  const last = level === TRADE.levels.last
  const { points } = trade
  return (
    <>
      <h2>{t.ranks[rankNow(trade)]}</h2>
      <p className="level" data-level={level}>
        {t.rank.level(level)}
      </p>
      {!last && (
        <>
          <Sprig share={(points - from) / (to - from)} />
          <p className="points">{t.rank.points(Math.min(points, to) - from, to - from)}</p>
        </>
      )}
      <p className="use">{t.rank.how}</p>
    </>
  )
}

function RankRight() {
  const trade = useGame((s) => s.trade)
  const level = levelNow(trade)
  const due = dueNow(trade)
  const came = rewardsBetween(1, level)
  const coming = rewardsBetween(level, level + 1)[0]
  const rank = due ? t.ranks[due.rank] : ''
  return (
    <>
      <h3>{t.rank.next}</h3>
      {level === TRADE.levels.last ? <p>{t.rank.top}</p> : due ? <p>{trade.work ? t.rank.asks(rank) : t.rank.soon(rank)}</p> : <p>{t.rank.toNext(pointsFor(level + 1) - trade.points, level + 1)}</p>}
      {coming && <p>{t.rank.coming[coming]}</p>}
      {came.length > 0 && (
        <>
          <h3 className="so">{t.rank.so}</h3>
          <ul className="remarks">
            {came.map((r) => (
              <li key={r}>{t.rank.came[r]}</li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
