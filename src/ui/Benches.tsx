/** The tools that appear at the bottom of the screen while a station is in use. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BALANCE, EXTRA_IDS, type ExtraId, FIRST_POTIONS, type FirstPotionId, type IngredientId, isTaught, type PotionId, type Window } from '../data/balance'
import { BREW_COLOUR, brewRgb, cssRgb, sedimentRgb } from '../data/look'
import { t } from '../i18n'
import { GLASS, thingsOf, TRADE, type WareId } from '../data/trade'
import { bottlesOf, hoursFor } from '../sim/batch'
import { useStationActions, type StationAction } from '../input/actions'
import { dampShare } from '../sim/cauldron'
import { type Gear, gearOf } from '../sim/gear'
import { hourOf, partOf } from '../sim/day'
import { cleanRate, contents as inStill } from '../sim/alembic'
import { ironShare } from '../sim/craft'
import { grindWord, GRIND_WORDS } from '../sim/mortar'
import { flaskLook, headedPot, headedStill, potLook, stillLook } from '../sim/readings'
import { gradeOf } from '../sim/scoring'
import type { CauldronState, JarState } from '../sim/types'
import { airOf } from '../sim/weather'
import { bottlesLeft, enoughFor, isWare, knows, mayBuy, stockOf, tooGoodFor, wishOf, workNow } from '../trade/trade'
import {
  bottlesNow,
  dampOf,
  dryLogs,
  emptyHands,
  extraNow,
  firstDays,
  gearNow,
  lateWishes,
  glassNow,
  goalsFor,
  jarEmpty,
  jarFill,
  jarTake,
  jarWaits,
  ladlesFor,
  type Goal,
  leaveStation,
  mayRest,
  mostBottles,
  onShelf,
  pickGlass,
  plentyOf,
  potAddCharge,
  potAddExtra,
  potAddLog,
  potAddWater,
  potEmpty,
  potPump,
  potRemoveLog,
  potTake,
  potTurnDamper,
  potTurnLid,
  pointsToChain,
  putBack,
  restUntil,
  roomNow,
  scoopFromMortar,
  sendBottle,
  sendOff,
  stillAddCharge,
  stillAddWater,
  stillPourCold,
  drips,
  stillEmpty,
  stillTake,
  stillTurnFlame,
  takeIngredient,
  tipIntoMortar,
  useGame,
} from '../state/game'
import { nextOpenRequest } from '../state/progress'
import type { StationId } from '../world/layout'
import { controls } from '../world/runtime'
import { Fitting } from './Fitting'
import { BottlesIcon, GoodsDrawing, GrainIcon, Key } from './icons'
import { benchPotion } from './Ledger'
import { orderOf } from './Orders'
import { useRoomAbove } from './panel'
import { Thermometer } from './Thermometer'

const potionOf = (i: IngredientId): PotionId => BALANCE.ingredients[i].potion

interface Tool extends StationAction {
  label: string
  main?: boolean
  /** For something that is either on or off. */
  on?: boolean
  /** Just pointed out for the first time. */
  fresh?: boolean
  /** The key works, but the button is drawn elsewhere. */
  silent?: boolean
}

function ToolButton({ tool }: { tool: Tool }) {
  const [held, setHeld] = useState(false)
  const release = () => {
    if (!held) return
    setHeld(false)
    tool.hold?.(false)
  }
  return (
    <button
      type="button"
      className={`board${tool.main ? ' main' : ''}${held ? ' is-held' : ''}${tool.on ? ' is-on' : ''}${tool.fresh ? ' is-fresh' : ''}`}
      disabled={tool.disabled}
      aria-pressed={tool.on}
      data-key={tool.key}
      // Keep the keyboard focus on the game, so the space bar never presses a button twice.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => tool.run?.()}
      onPointerDown={() => {
        if (!tool.hold || tool.disabled) return
        setHeld(true)
        tool.hold(true)
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Key name={tool.key} />
      {tool.label}
    </button>
  )
}

/** `beside` stands on the panel: the thermometer on its left, the recipe on its right, whatever its height. `crowded` asks for the compact layout on a small screen, and what is `minor` is not said there. */
function Bench({ says, tools, children, beside, crowded, minor, back = t.station.back }: { says?: string | null; tools: Tool[]; children?: ReactNode; beside?: ReactNode; crowded?: boolean; minor?: boolean; back?: string }) {
  useStationActions(tools)
  const panel = useRef<HTMLDivElement>(null)
  useRoomAbove(panel)
  return (
    <div className={`bench${tools.length > 8 || crowded ? ' is-full' : tools.length > 7 ? ' is-fuller' : ''}`} ref={panel}>
      {beside}
      <div className="facts">
        {says && <p className={`says${minor ? ' is-minor' : ''}`}>{says}</p>}
        {children}
      </div>
      <div className="tools">
        {tools.map((tool) => !tool.silent && <ToolButton key={tool.key} tool={tool} />)}
        <button type="button" className="board plain" onMouseDown={(e) => e.preventDefault()} onClick={leaveStation}>
          <Key name="Esc" />
          {back}
        </button>
      </div>
    </div>
  )
}

/** The recipe in short, copied from the Ledger, with the colour to aim for. */
function Slip({ potion, now }: { potion: PotionId; now?: string }) {
  const p = t.potions[potion]
  return (
    <aside className={`slip${now ? '' : ' no-colour'}`} aria-label={t.station.recipe}>
      <h2>{p.name}</h2>
      <ul>
        {p.short.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {now && (
        <div className="spoons">
          <div className="spoon">
            <i style={{ backgroundColor: now }} />
            {t.station.colour.now}
          </div>
          <div className="spoon">
            <i style={{ backgroundColor: BREW_COLOUR[BALANCE.potions[potion].ingredient] }} />
            {t.station.colour.wanted}
          </div>
        </div>
      )}
    </aside>
  )
}

/** How long it will take, and what the clock will show by then. More is only said when it matters for the choice. */
function Plan({ potion, bottles }: { potion: PotionId; bottles: number }) {
  const time = useGame((s) => s.world.time)
  const trade = useGame((s) => s.trade)
  const hours = hoursFor(potion, bottles)
  const then = time + hours
  const order = trade.open.find((o) => o.id === trade.chosen && TRADE.letters[o.id].potion === potion)
  const wish = order ? wishOf(order) : null
  const { starts, ends } = BALANCE.bram
  const closes = hourOf(time) > starts && hourOf(time) < ends && hourOf(then) > ends && thingsOf('bram').some((id) => mayBuy(trade, id))
  return (
    <p className="plan" data-hours={hours}>
      {t.time.until(hours, hourOf(then))} {order && wish === partOf(then) ? t.time.right(t.people[TRADE.letters[order.id].who].name) : closes ? t.time.bram : null}
    </p>
  )
}

/** The first thing that is missing for a recipe of Elsa, and who has it. */
function missingFor(trade: Parameters<typeof knows>[0], potion: PotionId | null): string | null {
  if (!potion || !isTaught(potion) || !knows(trade, potion) || enoughFor(trade, potion) > 0) return null
  const { ingredient, extras } = BALANCE.potions[potion]
  const needs: WareId[] = [ingredient as WareId, ...EXTRA_IDS.filter((id) => extras?.[id] || (potion === 'ironGallInk' && id === 'ironVitriol'))]
  const id = needs.find((ware) => stockOf(trade, ware) < TRADE.wares[ware].portion)
  return id ? t.station.cauldron.out(t.ingredients[id].name, t.people[TRADE.wares[id].from].name) : null
}

function ShelfBench() {
  const hand = useGame((s) => s.hand)
  const open = useGame((s) => nextOpenRequest(s.progress) ?? benchPotion(s.trade))
  const order = useGame((s) => s.trade.open.find((o) => o.id === s.trade.chosen))
  const trade = useGame((s) => s.trade)
  const jars = onShelf({ trade })
  const wanted = open ? BALANCE.potions[open].ingredient : 'willowBark'
  const [held, setPicked] = useState<IngredientId>(wanted)
  const picked = jars.includes(held) ? held : 'willowBark'
  const [measures, setMeasures] = useState(3)
  const [bottles, setBottles] = useState(1)
  const most = useGame(mostBottles)
  // As much as he can carry, and as much as there is.
  const room = Math.min(useGame(roomNow), plentyOf({ trade }, picked))
  const text = t.ingredients[picked]
  // For several bottles everything grows alike, so what he has measured out for one is taken as often.
  const change = (by: number) => setMeasures((n) => Math.max(bottles, Math.min(room, n + by * bottles)))
  const makeFor = (n: number) => {
    setMeasures((m) => Math.max(n, Math.min(room, Math.round(m / bottles) * n)))
    setBottles(n)
  }
  const take = Math.min(measures, room)

  if (hand) {
    const own = hand.kind === 'ingredient'
    return <Bench says={`${t.station.handsFull} ${describeHand(hand)}.`} tools={[{ key: 'E', label: own ? t.station.putBack : t.station.pourAway, run: own ? putBack : emptyHands }]} />
  }
  return (
    <Bench
      says={missingFor(trade, isWare(picked) ? potionOf(picked) : (open ?? null)) ?? (order ? t.orders.bench(t.people[TRADE.letters[order.id].who].name, orderOf({ id: order.id, wants: order.wants - order.sent.length }), TRADE.letters[order.id].least) : null)}
      tools={[
        { key: '←', label: t.station.shelf.less, run: () => change(-1), disabled: take <= bottles },
        { key: '→', label: t.station.shelf.more, run: () => change(1), disabled: measures + bottles > room },
        { key: 'E', label: t.station.shelf.take(text.measure(take)), run: () => takeIngredient(picked, take), main: true },
        ...jars.map((id, i) => ({ key: String(i + 1), label: t.ingredients[id].name, run: () => setPicked(id), silent: true })),
        ...(most > 1 ? [{ key: 'B', label: t.batch.howMany, run: () => makeFor((bottles % most) + 1), silent: true }] : []),
      ]}
    >
      <div className={`jars${jars.length > 3 ? ' is-many' : ''}`} role="radiogroup" aria-label={t.stations.shelf.name}>
        {jars.map((id, i) => (
          <button key={id} type="button" role="radio" aria-checked={picked === id} data-jar={id} className={`jar${picked === id ? ' is-picked' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setPicked(id)}>
            <strong>
              {t.ingredients[id].name}
              <Key name={String(i + 1)} />
            </strong>
            <span>{jars.length > 3 ? (isWare(id) ? t.station.shelf.there(t.ingredients[id].measure(stockOf(trade, id))) : t.station.shelf.plenty) : t.ingredients[id].about}</span>
          </button>
        ))}
      </div>
      <div className="planned">
        {most > 1 && (
          <div className="batches" role="radiogroup" aria-label={t.batch.howMany}>
            {Array.from({ length: most }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" role="radio" aria-checked={bottles === n} aria-label={t.batch.of(n)} data-bottles={n} className={bottles === n ? 'is-picked' : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => makeFor(n)}>
                <BottlesIcon count={n} />
              </button>
            ))}
            <Key name="B" />
          </div>
        )}
        <Plan potion={potionOf(picked)} bottles={bottles} />
      </div>
    </Bench>
  )
}

function MortarBench() {
  const hand = useGame((s) => s.hand)
  const load = useGame((s) => s.brewery.mortar)
  const word = load ? grindWord(load.fineness) : null
  const wanted = load ? BALANCE.ingredients[load.ingredient].idealGrind : null
  const ingredient = load?.ingredient ?? (hand?.kind === 'ingredient' ? hand.portion.ingredient : null)
  const lens = useGame((s) => s.trade.owned.includes('lens'))

  if (!load) {
    const liquid = hand?.kind === 'ingredient' && BALANCE.ingredients[hand.portion.ingredient].liquid
    const ready = hand?.kind === 'ingredient' && !liquid
    return (
      <Bench
        says={ready ? describeHand(hand) : liquid ? t.station.mortar.liquid : t.station.mortar.empty}
        tools={[{ key: 'E', label: t.station.mortar.pour, run: tipIntoMortar, main: true, disabled: !ready }]}
        beside={ingredient && <Slip potion={potionOf(ingredient)} />}
      />
    )
  }
  return (
      <Bench
        beside={<Slip potion={potionOf(load.ingredient)} />}
        says={hand ? t.station.handsFull : t.station.mortar.howTo}
        tools={[
          { key: 'Space', label: t.station.mortar.grind, hold: (down) => void (controls.hold = down), main: load.fineness < wanted![0] },
          { key: 'E', label: t.station.mortar.scoop, run: scoopFromMortar, disabled: hand !== null, main: load.fineness >= wanted![0] },
          ...(hand ? [{ key: 'X', label: t.station.pourAway, run: emptyHands }] : []),
        ]}
      >
        <div className="grains" role="img" aria-label={`${t.station.mortar.grainLabel}: ${t.station.mortar.grains[word!]}`} data-fineness={load.fineness.toFixed(3)}>
          {GRIND_WORDS.map((g) => (
            <div key={g} className={`grain${g === word ? ' is-now' : ''}${g === grindWord((wanted![0] + wanted![1]) / 2) ? ' is-wanted' : ''}`}>
              <GrainIcon word={g} />
              {t.station.mortar.grains[g]}
            </div>
          ))}
        </div>
        {lens && <Lens fineness={load.fineness} wanted={wanted!} />}
      </Bench>
  )
}

/** Through the lens: a brass scale from whole to dust, the best grind marked green on it, and a thread that shows where he is. */
function Lens({ fineness, wanted: [from, to] }: { fineness: number; wanted: Window }) {
  const at = (v: number) => 8 + v * 284
  return (
    <svg className="lens" width="300" height="26" viewBox="0 0 300 26" role="img" aria-label={t.station.mortar.lens(fineness < from ? 'before' : fineness > to ? 'past' : 'right')} data-side={fineness < from ? 'before' : fineness > to ? 'past' : 'right'}>
      <rect x="6" y="9" width="288" height="9" rx="4" fill="#c99a45" stroke="#4a2d18" strokeWidth="1.5" />
      <rect x={at(from)} y="9" width={at(to) - at(from)} height="9" fill="#4c8a55" />
      {Array.from({ length: 21 }, (_, i) => (
        <path key={i} d={`M${at(i / 20)} 18v${i % 5 ? 4 : 7}`} stroke="#f2dfb2" strokeWidth="1.4" />
      ))}
      <path d={`M${at(fineness)} 3v18`} stroke="#b3261c" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

/** What the weather is doing to the fire, in one plain sentence, or nothing. */
export function weatherNote(s: ReturnType<typeof useGame.getState>): string | null {
  const text = t.station.cauldron
  const { cauldron, drying } = s.brewery
  if (cauldron.damper) return text.steadied
  if (pointsToChain(s)) return text.chain
  if (airOf(s.world).wind > BALANCE.weather.windy) return text.windy
  // Logs from the rack are dry, whatever it does outside.
  if (gearNow(s).rack) return null
  if (dampShare(cauldron) > 0.35) return drying ? text.dampNow : text.damp
  if (drying) return drying.damp > 0 ? text.drying : text.dried
  return s.world.damp > BALANCE.weather.damp ? text.damp : null
}

/** ", for two bottles", once there is enough in it for more than one. */
const fillsOf = (g: ReturnType<typeof useGame.getState>, vessel: 'cauldron' | 'alembic'): string => {
  const { charge, water } = g.brewery[vessel]
  const n = charge ? Math.min(mostBottles(g), bottlesOf({ ...charge, vessel, water })) : 1
  return n > 1 ? `, ${t.batch.fills(n)}` : ''
}

const wantedOf = (potion: PotionId | null, id: ExtraId): number => (potion ? (BALANCE.potions[potion].extras?.[id] ?? 0) : 0)
const bottlesIn = (measures: number, potion: PotionId | null): number => (potion ? Math.max(1, Math.round(measures / BALANCE.potions[potion].measures)) : 1)
/** What the brew on the fire still needs, and is not in the house. */
function missingNow(trade: Parameters<typeof knows>[0], pot: CauldronState, potion: PotionId): string | null {
  const id = EXTRA_IDS.find((x) => (wantedOf(potion, x) > 0 || (potion === 'ironGallInk' && x === 'ironVitriol')) && !pot.craft?.added[x] && stockOf(trade, x) === 0)
  return id ? t.station.cauldron.out(t.ingredients[id].name, t.people[TRADE.wares[id].from].name) : null
}

function CauldronBench() {
  const pointed = useGame(pointsToChain)
  const windy = useGame((g) => airOf(g.world).wind > BALANCE.weather.windy)
  const damp = useGame((g) => dampOf(g) > BALANCE.weather.damp)
  const owned = useGame((g) => g.trade.owned)
  const gear = gearOf(owned)
  const drying = useGame((g) => g.brewery.drying?.logs ?? 0)
  const s = useGame((g) => g.brewery.cauldron)
  const hand = useGame((g) => g.hand)
  const { charge } = s
  const ladles = useGame((g) => ladlesFor(g, 'cauldron'))
  const room = useGame(roomNow)
  const fills = useGame((g) => fillsOf(g, 'cauldron'))
  const holding = hand?.kind === 'ingredient' ? hand.portion : null
  const potion = charge ? potionOf(charge.ingredient) : holding ? potionOf(holding.ingredient) : null
  const text = t.station.cauldron
  // What a recipe of Elsa asks for on the way. Only what is in the house, and only as long as it is needed.
  const trade = useGame((g) => g.trade)
  const portions = useGame((g) => EXTRA_IDS.map((id) => extraNow(g, id)).join())
  const amounts = portions.split(',').map(Number)
  const extras = EXTRA_IDS.flatMap((id, i) => (id !== 'ironVitriol' && amounts[i]! > 0 && (s.craft?.added[id] ?? 0) < wantedOf(potion, id) * bottlesIn(charge?.measures ?? 0, potion) ? [{ id, n: amounts[i]! }] : []))
  const iron = amounts[EXTRA_IDS.indexOf('ironVitriol')]!
  const waxed = potion === 'comfreyBalm' && s.craft?.added.beeswax !== undefined
  useEffect(() => () => void (controls.hold = false), [])
  /** Each recipe of Elsa has its own trick on the longest key. For all others that is the bellows. */
  const trick: Tool = waxed
    ? { key: 'Space', label: text.stir, hold: (down) => void (controls.hold = down), main: s.temp < BALANCE.balm.sets[0] + 1 && (s.craft?.melted ?? 0) > 0.9 && (s.craft?.set ?? 0) < 0.96 }
    : charge && potion === 'sleepCordial'
      ? { key: 'Space', label: s.lid ? text.lidOff : text.lidOn, run: potTurnLid, on: s.lid === true }
      : iron > 0 && s.extracted > 0.5
        ? { key: 'Space', label: text.iron(iron), run: () => potAddExtra('ironVitriol') }
        : { key: 'Space', label: text.bellows, run: potPump }
  const added = EXTRA_IDS.flatMap((id) => (s.craft?.added[id] ? [t.ledger.of(t.ingredients[id].measure(s.craft.added[id]), t.ingredients[id].name)] : []))
  const contents = charge
    ? text.contents(t.ingredients[charge.ingredient].measure(charge.measures), t.ingredients[charge.ingredient].name, t.water(s.water)) + (added.length > 0 ? text.with(added) : '') + fills
    : s.water > 0
      ? text.onlyWater(t.water(s.water))
      : text.emptyPot
  const lacks = charge && potion && isTaught(potion) ? missingNow(trade, s, potion) : null
  const drawn = charge !== null && s.extracted >= BALANCE.scoring.potReady
  const done = drawn && (potion === 'comfreyBalm' ? (s.craft?.set ?? 0) > 0.96 : potion === 'ironGallInk' ? ironShare(s) > BALANCE.ink.black && s.craft?.added.gum !== undefined : true)
  return (
      <Bench
        beside={
          <>
            <Thermometer temp={s.temp} ahead={gear.marks ? headedPot(s, gear) : null} edges={BALANCE.cauldron.zones} words={t.station.thermometer.pot} wanted={potion && BALANCE.potions[potion].vessel === 'cauldron' ? BALANCE.potions[potion].idealTemp : null} />
            {potion && <Slip potion={potion} {...(charge && !s.lid ? { now: cssRgb(brewRgb(charge.ingredient, potLook(s))) } : {})} />}
          </>
        }
        says={lacks ?? contents}
        crowded={charge !== null && potion !== null && isTaught(potion)}
        minor={lacks === null && charge !== null && isTaught(potionOf(charge.ingredient))}
        tools={[
          { key: '1', label: ladles > 1 ? text.waterMore(ladles) : text.water, run: potAddWater, disabled: s.water >= room, main: charge !== null && s.water === 0 },
          // What the pot has already gets makes room for what it still needs.
          ...(extras.length > 0 ? [] : [{ key: '2', label: text.charge, run: potAddCharge, disabled: !holding || charge !== null, main: holding !== null && charge === null }]),
          ...extras.map(({ id, n }, i) => ({ key: i === 0 ? '2' : String(6 + i), label: text.add(t.ledger.of(t.ingredients[id].measure(n), t.ingredients[id].name)), run: () => potAddExtra(id) })),
          { key: '3', label: text.addLog, run: potAddLog, disabled: s.fuel >= BALANCE.cauldron.maxLogs },
          { key: '4', label: text.removeLog, run: potRemoveLog, disabled: s.fuel <= 0 },
          trick,
          // Only offered when the weather asks for them, so on a clear day there is nothing more to learn.
          ...(damp ? [{ key: '5', label: text.dry, run: dryLogs, disabled: drying >= BALANCE.cauldron.dryingLogs }] : []),
          ...(windy || s.damper ? [{ key: '6', label: text.damper, run: potTurnDamper, on: s.damper === true, fresh: pointed }] : []),
          { key: 'E', label: text.take, run: potTake, disabled: !charge || s.water === 0 || hand !== null, main: done },
          { key: 'X', label: hand && charge ? t.station.pourAway : text.empty, run: hand && charge ? emptyHands : potEmpty, disabled: s.water === 0 && !charge },
        ]}
      >
        <Logs fuel={s.fuel} />
      </Bench>
  )
}

/** The wood on the fire. Each log shrinks as it burns, so it is clear when to add one. */
function Logs({ fuel }: { fuel: number }) {
  const { maxLogs } = BALANCE.cauldron
  return (
    <div className="gauge" role="meter" aria-label={t.station.cauldron.logs} aria-valuemin={0} aria-valuemax={maxLogs} aria-valuenow={Math.round(fuel * 10) / 10}>
      <svg width="250" height="24" viewBox="0 0 250 24" aria-hidden="true">
        {Array.from({ length: maxLogs }, (_, i) => {
          const left = Math.max(0, Math.min(1, fuel - i))
          return (
            <g key={i} transform={`translate(${i * 50 + 3} 4)`}>
              <rect width="44" height="16" rx="8" fill="rgb(255 226 170 / 0.2)" />
              {left > 0.04 && <rect width={Math.max(12, 44 * left)} height="16" rx="8" fill="#b97a45" />}
              {left > 0.04 && <ellipse cx={Math.max(12, 44 * left) - 6} cy="8" rx="4.500" ry="6.500" fill="#f2cd8c" />}
              {left > 0.04 && <path d={`M7 5.500h${Math.max(2, 44 * left - 22)}M9 11h${Math.max(1, 44 * left - 26)}`} stroke="#7c4c28" strokeWidth="1.600" strokeLinecap="round" />}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function AlembicBench() {
  const s = useGame((g) => g.brewery.alembic)
  const hand = useGame((g) => g.hand)
  const owned = useGame((g) => g.trade.owned)
  const gear = gearOf(owned)
  const { charge } = s
  const ladles = useGame((g) => ladlesFor(g, 'alembic'))
  const dripping = useGame(drips)
  const room = useGame(roomNow)
  const fills = useGame((g) => fillsOf(g, 'alembic'))
  const holding = hand?.kind === 'ingredient' ? hand.portion : null
  const potion = charge ? potionOf(charge.ingredient) : holding ? potionOf(holding.ingredient) : null
  const text = t.station.alembic
  const contents = charge
    ? t.station.cauldron.contents(t.ingredients[charge.ingredient].measure(charge.measures), t.ingredients[charge.ingredient].name, t.water(s.water)) + fills
    : s.water > 0
      ? t.station.cauldron.onlyWater(t.water(s.water))
      : text.emptyStill
  const done = s.collected >= BALANCE.scoring.stillReady
  return (
      <Bench
        beside={
          <>
            <Thermometer temp={s.temp} ahead={gear.marks ? headedStill(s, gear) : null} edges={BALANCE.alembic.zones} words={t.station.thermometer.still} wanted={potion && BALANCE.potions[potion].vessel === 'alembic' ? stillHeat(potion, gear, inStill(s)) : null} />
            {potion && <Slip potion={potion} {...(s.collected > 0.01 && charge?.ingredient === 'vinegar' ? { now: cssRgb(brewRgb('vinegar', stillLook(s))) } : {})} />}
          </>
        }
        says={contents}
        tools={[
          // Once it drips, the same ladle goes over the copper head.
          dripping
            ? { key: '1', label: text.cool, run: stillPourCold }
            : { key: '1', label: ladles > 1 ? t.station.cauldron.waterMore(ladles) : text.water, run: stillAddWater, disabled: s.water >= room || s.collected > 0, main: charge !== null && s.water === 0 && s.collected === 0 },
          { key: '2', label: text.charge, run: stillAddCharge, disabled: !holding || charge !== null, main: holding !== null && charge === null },
          { key: '↑', label: text.raise, run: () => stillTurnFlame(1), disabled: s.flame >= 1 },
          { key: '↓', label: text.lower, run: () => stillTurnFlame(-1), disabled: s.flame <= 0 },
          { key: 'E', label: text.take, run: stillTake, disabled: s.collected <= 0.01 || hand !== null, main: done },
          { key: 'X', label: hand && charge ? t.station.pourAway : text.empty, run: hand && charge ? emptyHands : stillEmpty, disabled: s.water === 0 && !charge },
        ]}
      >
        <Flame level={s.flame} />
      </Bench>
  )
}

/** The right heat for the still. With the long coil it may be a little hotter, because more vapour comes over clean. A full still wants it cooler. */
const stillHeat = (potion: PotionId, gear: Gear, volume: number): Window => {
  const [low, high] = BALANCE.potions[potion].idealTemp
  return [low, high + BALANCE.alembic.vapourScale * Math.log(cleanRate(gear, volume))]
}

/** How high the flame is set: ten small flames, lit from the left. */
function Flame({ level }: { level: number }) {
  const { flameSteps } = BALANCE.alembic
  const lit = Math.round(level * flameSteps)
  return (
    <div className="gauge" role="meter" aria-label={t.station.alembic.raise} aria-valuemin={0} aria-valuemax={flameSteps} aria-valuenow={lit}>
      <svg width="250" height="26" viewBox="0 0 250 26" aria-hidden="true">
        {Array.from({ length: flameSteps }, (_, i) => (
          <path key={i} transform={`translate(${i * 25 + 12} 24) scale(${0.72 + i * 0.05})`} d="M0-24C6-16 8-12 8-7a8 8 0 0 1-16 0c0-4 4-7 8-17z" fill={i < lit ? (i < 6 ? '#ffb23e' : '#f0632a') : 'rgb(255 226 170 / 0.2)'} />
        ))}
      </svg>
    </div>
  )
}

function BottlingBench() {
  const hand = useGame((s) => s.hand)
  const n = useGame(bottlesNow)
  const jar = useGame((s) => s.brewery.jar)
  const waits = useGame(jarWaits)
  const text = t.station.bottling
  const trade = useGame((s) => s.trade)
  const picked = useGame((s) => glassNow(s, n))
  useEffect(() => () => void (controls.hold = false), [])
  const pour = (down: boolean) => void (controls.hold = down)
  if (hand?.kind === 'brew') {
    const what = `${describeHand(hand)}${n > 1 ? `, ${t.batch.fills(n)}` : ''}`
    if (waits)
      return (
        <Bench
          says={`${what}. ${text.cloudy}`}
          tools={[
            { key: 'E', label: text.toJar, run: jarFill, main: true },
            { key: 'Space', label: text.pour, hold: pour },
          ]}
        />
      )
    // Better bottles are only spoken of once there are some.
    const kinds = [null, ...GLASS.filter((id) => bottlesLeft(trade, id) > 0)]
    if (kinds.length < 2) return <Bench says={what} tools={[{ key: 'E', label: text.pour, hold: pour, main: true }]} />
    const dark = trade.open.some((o) => TRADE.letters[o.id].dark && TRADE.letters[o.id].potion === potionOf(hand.brew.ingredient))
    return (
      <Bench
        says={`${what}. ${picked ? text.into[picked] : dark ? text.wantsDark : text.into.plain}`}
        tools={[
          { key: 'E', label: text.pour, hold: pour, main: true },
          ...kinds.map((id, i) => ({ key: String(i + 1), label: id ? t.counter.glass[id].name : text.plain, run: () => pickGlass(id), disabled: id !== null && bottlesLeft(trade, id) < n, silent: true })),
        ]}
      >
        <div className="glasses" role="radiogroup" aria-label={text.which}>
          {kinds.map((id, i) => (
            <button key={id ?? 'plain'} type="button" role="radio" aria-checked={picked === id} data-glass={id ?? 'plain'} disabled={id !== null && bottlesLeft(trade, id) < n} className={picked === id ? 'is-picked' : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => pickGlass(id)}>
              <GoodsDrawing goods={id ?? 'plain'} />
              <span>
                {id ? t.counter.glass[id].name : text.plain}
                <small>{id ? text.left(bottlesLeft(trade, id)) : text.free}</small>
              </span>
              <Key name={String(i + 1)} />
            </button>
          ))}
        </div>
      </Bench>
    )
  }
  if (jar) {
    const clear = jar.settled > 0.93
    return (
      <Bench
        beside={<Slip potion={potionOf(jar.brew.ingredient)} />}
        says={hand ? t.station.handsFull : clear ? text.settled : text.settling}
        tools={[
          { key: 'Space', label: text.tilt, hold: pour, main: clear && jar.poured < 0.75, disabled: jar.poured >= 1 },
          { key: 'E', label: text.takeClear, run: jarTake, disabled: hand !== null || jar.poured < 0.2, main: jar.poured >= 0.75 },
          { key: 'X', label: text.emptyJar, run: jarEmpty },
        ]}
      >
        <JarGlass jar={jar} />
      </Bench>
    )
  }
  return <Bench says={hand?.kind === 'bottle' ? t.station.bottling.already : t.station.bottling.empty} tools={[]} />
}

/** The settling jar from the side: clear above, the sediment below, and how much has run into the flask beside it. */
function JarGlass({ jar: { brew, settled, poured, drawn, tilt } }: { jar: JarState }) {
  const [clear, murky] = [cssRgb(brewRgb(brew.ingredient, flaskLook(brew, 0))), cssRgb(sedimentRgb(brew.ingredient, flaskLook(brew, brew.cloud)))]
  const top = 12 + 66 * poured * 0.86
  // The sediment gathers at the bottom, and the line above it gets lower and sharper.
  const line = 12 + 66 * (0.12 + 0.72 * settled)
  const cloudy = Math.min(1, (drawn / Math.max(poured, 0.05)) * 1.4 + (1 - settled) * 0.8)
  return (
    <div className="gauge glass" role="img" aria-label={t.station.bottling.jar} data-settled={settled.toFixed(2)} data-poured={poured.toFixed(2)}>
      <svg width="190" height="92" viewBox="0 0 190 92" aria-hidden="true">
        <g transform={`rotate(${tilt * 26} 78 84)`}>
          <clipPath id="settling">
            <path d="M22 8h56v60c0 10-6 14-14 14H36c-8 0-14-4-14-14z" />
          </clipPath>
          <g clipPath="url(#settling)">
            <rect x="10" y={top} width="80" height="80" fill={clear} />
            <rect x="10" y={Math.max(top, line)} width="80" height="80" fill={murky} opacity={0.35 + 0.65 * settled} />
            <rect x="10" y={top} width="80" height="80" fill={murky} opacity={(1 - settled) * 0.85} />
          </g>
          <path d="M22 8h56v60c0 10-6 14-14 14H36c-8 0-14-4-14-14zM17 8h66" fill="none" stroke="#f2dfb2" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <clipPath id="poured">
          <rect x="110" y={82 - 48 * poured} width="70" height="60" />
        </clipPath>
        <path d="M138 20v16c-22 10-22 46-4 46h26c18 0 18-36-4-46V20z" fill={clear} clipPath="url(#poured)" />
        <path d="M138 20v16c-22 10-22 46-4 46h26c18 0 18-36-4-46V20z" fill={murky} opacity={cloudy} clipPath="url(#poured)" />
        <path d="M138 20v16c-22 10-22 46-4 46h26c18 0 18-36-4-46V20M133 20h28" fill="none" stroke="#f2dfb2" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

/** At Marta's table, until evening. */
function TableBench() {
  const text = t.station.fireside
  const resting = useGame((s) => s.rest !== null)
  const time = useGame((s) => hourOf(s.world.time))
  const part = partOf(useGame((s) => s.world.time))
  const { dayEnd, parts } = BALANCE.day
  // Marta sends everybody home before midnight. So one sits here until evening, or until it is dark.
  const until = [['evening', dayEnd], ['dusk', parts.dusk + 0.1], ['night', parts.night + 0.1]] as const
  const ahead = until.filter(([, hour]) => time >= BALANCE.day.parts.dawn && time < hour - 0.2)
  return (
    <Bench
      says={resting ? `${text.resting} ${t.day[part]}.` : ahead.length > 0 ? text.outside : text.late}
      tools={ahead.map(([name, hour], i) => ({ key: i === 0 ? 'E' : String(i + 1), label: text[name], run: () => restUntil(hour), disabled: resting, main: i === 0 }))}
      back={text.up}
    />
  )
}

function FiresideBench() {
  const text = t.station.fireside
  const resting = useGame((s) => s.rest !== null)
  const may = useGame(mayRest)
  const lit = useGame((s) => s.brewery.cauldron.fire > 0.2)
  const part = useGame((s) => partOf(s.world.time))
  const wishes = useGame((s) => lateWishes(s).join())
  const { morning, dayEnd, parts } = BALANCE.day
  const toMorning = { label: text.morning, run: () => restUntil(morning), disabled: resting || !may }
  const toEvening = { label: text.evening, run: () => restUntil(dayEnd), disabled: resting || !may }
  // The one that comes next is the main one.
  const [first, second] = part === 'dawn' || part === 'day' ? [toEvening, toMorning] : [toMorning, toEvening]
  return <Bench says={!may ? text.brewing : resting ? `${text.resting} ${t.day[part]}.` : lit ? text.invites : text.embers} tools={[
        { key: 'E', ...first, main: true },
        { key: '2', ...second },
        // A little after it has begun, so that he does not miss it by a minute.
        ...(['dusk', 'night'] as const).filter((p) => wishes.includes(p)).map((p, i) => ({ key: String(3 + i), label: text[p], run: () => restUntil(parts[p] + 0.1), disabled: resting || !may })),
      ]} back={text.up} />
}

/** Once the letters come every morning: everybody who would take this bottle, the one that he has on his bench first. */
function GoalsBench() {
  const hand = useGame((s) => s.hand)
  const trade = useGame((s) => s.trade)
  const text = t.station.delivery
  if (hand?.kind !== 'bottle') return null
  const { potion, quality } = hand.report
  const goals = goalsFor({ hand, trade })
  const nameOf = (g: Goal): string => (g.to === 'order' ? text.forWho(t.people[TRADE.letters[g.id].who].name) : g.to === 'work' ? text.forWork : text.forChapel)
  const [first] = goals
  const weak = tooGoodFor(trade, { potion, quality })[0]
  const says = (): string => {
    if (first?.to === 'order') {
      const order = trade.open.find((o) => o.id === first.id)!
      return text.asked(t.people[TRADE.letters[first.id].who].name, orderOf(order), TRADE.letters[first.id].least, order.sent.length)
    }
    if (first?.to === 'work') return text.work(workNow(trade)!.least)
    const why = weak ? text.tooWeak(t.people[TRADE.letters[weak.id].who].name, TRADE.letters[weak.id].least, quality) : text.nobody(t.potions[potion].name)
    return `${why} ${first ? text.chapel : text.poor}`
  }
  return <Bench says={says()} tools={goals.map((g, i) => ({ key: i === 0 ? 'E' : String(i + 1), label: nameOf(g), run: () => sendOff(g), main: i === 0 }))} />
}

const isFirst = (id: PotionId): id is FirstPotionId => (FIRST_POTIONS as readonly PotionId[]).includes(id)

function DeliveryBench() {
  const hand = useGame((s) => s.hand)
  const first = useGame(firstDays)
  if (hand?.kind !== 'bottle') return <Bench says={t.station.delivery.empty} tools={[]} />
  if (!first) return <GoalsBench />
  const { potion } = hand.report
  if (!isFirst(potion)) return <GoalsBench />
  const { from } = t.requests[potion]
  return <Bench says={t.station.delivery.wants(from, t.potions[potion].name)} tools={[{ key: 'E', label: t.station.delivery.send(from), run: () => sendBottle(), main: true }]} />
}

export function describeHand(hand: NonNullable<ReturnType<typeof useGame.getState>['hand']>): string {
  if (hand.kind === 'brew') return t.hand.brew(t.potions[potionOf(hand.brew.ingredient)].name)
  if (hand.kind === 'bottle') return t.hand.bottle(t.potions[hand.report.potion].name, t.grades[gradeOf(hand.report.quality)], hand.count ?? 1)
  const { ingredient, measures, fineness } = hand.portion
  const text = t.ingredients[ingredient]
  const what = t.hand.ingredient(text.measure(measures), text.name)
  return BALANCE.ingredients[ingredient].liquid ? what : `${what}, ${t.hand.ground[grindWord(fineness)]}`
}

const BENCHES: Record<Exclude<StationId, 'desk'>, () => ReactNode> = {
  shelf: ShelfBench,
  mortar: MortarBench,
  cauldron: CauldronBench,
  alembic: AlembicBench,
  bottling: BottlingBench,
  delivery: DeliveryBench,
  fireside: FiresideBench,
  table: TableBench,
  pegs: Fitting,
}

export function StationBench() {
  const station = useGame((s) => s.station)
  if (!station || station === 'desk') return null
  const Open = BENCHES[station]
  return <Open key={station} />
}
