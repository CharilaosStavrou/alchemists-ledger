/**
 * Addresses for testing. Each opens the workshop at once, with a borrowed game: nothing is saved.
 *  - `?time=night&weather=storm` holds that hour and that weather. `time` is a part of the day or an hour, such as 17.5.
 *  - `?run=60` lets the clock run, sixty times as fast. Without it time stands still, so two measurements can be compared.
 *  - `?place=smithy` stands outside at the forge, `?place=door` outside before his own door, `?place=well`, `?place=road` and `?place=across` elsewhere
 *    in the square, `?place=elsa` and `?place=garden` before her house, `?place=inn` and `?place=tables` before Marta's, `?place=glass` and
 *    `?place=swan` before Tobias's, `?place=cloth` and `?place=bench` before Rowan's, `?place=lane` between them and `?place=east` before both.
 *  - `?corner` stands in front of the lit hearth, `?stand=cauldron` at a station, and `?heavy` where the big window
 *    and the hearth are in view together, which is the most a graphics card gets to draw.
 *  - `?level=5&coins=200&run=1` begins with that level and that much silver, on the morning after the letters came. `&things=all` puts everything
 *    from the counter of Bram into the workshop, `&things=rack,coil` only these.
 *  - `?bare` leaves out everything that came with the clock and the weather, to see what it costs.
 */
import { BALANCE, FIRST_POTIONS } from './data/balance'
import type { DayPart } from './sim/day'
import { newWorld, WEATHERS, type Weather } from './sim/weather'
import { THINGS, TRADE } from './data/trade'
import { useGame } from './state/game'
import { pointsFor } from './trade/levels'
import { newMorning } from './trade/mornings'
import { mailDay } from './trade/today'
import { newTrade, type Trade } from './trade/trade'
import { type Progress, readRequests } from './state/progress'
import { useLoading } from './world/art/progress'
import { STATIONS, type StationId } from './world/layout'
import { held, placePlayer, view } from './world/runtime'
import { newProgress } from './state/progress'

// A borrowed evening: the player's own save stays as it is.
Storage.prototype.setItem = () => {}

const record = { seconds: 0, hotSeconds: 0, peak: 0, heatSum: 0 }
const HOURS: Record<DayPart | 'noon', number> = { dawn: 6.4, day: 10, noon: 12.5, evening: 18.2, dusk: BALANCE.day.title, night: 0.5 }

const asked = new URLSearchParams(location.search)
const wanted = asked.get('stand')
const station = wanted && wanted in STATIONS ? (wanted as StationId) : null
const hour = asked.get('time') ?? 'dusk'
const time = 24 + (hour in HOURS ? HOURS[hour as DayPart] : Number(hour) || 0)
const weather = WEATHERS.find((w) => w === asked.get('weather')) ?? ('clear' as Weather)
const spots = { heavy: { x: 1.9, z: 0.75, yaw: 1.05 }, corner: { x: 0.55, z: -0.1, yaw: 0.16 } }

/** Places in the square: where he stands and looks. */
const OUTSIDE = {
  door: { x: -0.5, z: 5.9, yaw: Math.PI - 0.02 },
  smithy: { x: -3.0, z: 11.7, yaw: Math.PI / 2 + 0.06 },
  well: { x: 1.6, z: 9.6, yaw: Math.PI + 0.72 },
  road: { x: -3.2, z: 6.2, yaw: Math.PI / 2 },
  home: { x: 1.2, z: 11.6, yaw: 0.16 },
  elsa: { x: 8.4, z: 9.6, yaw: -0.35 },
  garden: { x: 9.6, z: 8.0, yaw: 0.75 },
  inn: { x: 8.6, z: 15.4, yaw: Math.PI - 0.1 },
  tables: { x: 9.2, z: 18.4, yaw: Math.PI - 0.6 },
  across: { x: 9.4, z: 20.2, yaw: 0.35 },
  glass: { x: 11.3, z: 9.9, yaw: -Math.PI / 2 + 0.16 },
  swan: { x: 12.3, z: 7.4, yaw: -1.0 },
  cloth: { x: 11.0, z: 15.9, yaw: -Math.PI / 2 },
  bench: { x: 11.4, z: 18.6, yaw: -Math.PI / 2 - 0.3 },
  lane: { x: 11.4, z: 12.5, yaw: -Math.PI / 2 + 0.04 },
  east: { x: 6.6, z: 13.2, yaw: -Math.PI / 2 + 0.1 },
}
const out = asked.get('place')
const place = out && out in OUTSIDE ? (out as keyof typeof OUTSIDE) : null

held.speed = Number(asked.get('run')) || 0

const { air } = BALANCE.weather
const world = { ...newWorld(time, 7), begun: true, weather, before: weather, until: time + 6, damp: air[weather].rain > 0 ? 1 : 0 }

/** Somebody who has come so far. */
const level = Math.min(TRADE.levels.last, Math.max(0, Math.floor(Number(asked.get('level')) || 0)))
function trained(): { trade: Trade; progress: Progress } {
  const made = TRADE.levels.ranks.filter((r) => r.from > 1 && r.from <= level).length
  const things = asked.get('things')
  const owned = THINGS.filter((id) => things === 'all' || things?.split(',').includes(id))
  const wrote = { marta: 0, elsa: 0, bram: 0 }
  const trade = newMorning({ ...newTrade(7), points: pointsFor(level), made, coins: Math.max(0, Math.floor(Number(asked.get('coins')) || 0)), owned, wrote }, mailDay(world.time))
  const progress = newProgress()
  for (const id of FIRST_POTIONS) progress.requests[id] = { read: true, fulfilled: true, sent: 85 }
  return { trade, progress }
}

function light(): void {
  useGame.setState((s) => ({
    brewery: { ...s.brewery, cauldron: { ...s.brewery.cauldron, water: 4, charge: { ingredient: 'willowBark', measures: 3, fineness: 0.55 }, fuel: 3.4, fire: 0.85, temp: 91, ironTemp: 112, extracted: 0.7, record }, alembic: { ...s.brewery.alembic, water: 1, charge: { ingredient: 'vinegar', measures: 4, fineness: 0 }, flame: 0.5, heat: 0.5, temp: 97, vapour: 0.8, collected: 0.4, impurity: 0.004, record } },
  }))
}

const stop = useLoading.subscribe(({ art }) => {
  if (!art) return
  stop()
  useGame.setState((s) => ({ phase: 'play', progress: readRequests(place ? newProgress() : s.progress), station: place ? null : station, world, ...(place ? { place: 'square' as const } : {}) }))
  placePlayer(place ? OUTSIDE[place] : station ? STATIONS[station].stand : asked.has('corner') ? spots.corner : spots.heavy)
  view.pitch = 0.16
  if (level) useGame.setState(trained())
  if (place || level) return
  light()
  setInterval(light, 15_000)
})
