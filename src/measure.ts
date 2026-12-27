/**
 * Addresses for testing. Each opens the workshop at once, with a borrowed game: nothing is saved.
 *  - `?time=night&weather=storm` holds that hour and that weather. `time` is a part of the day or an hour, such as 17.5.
 *  - `?run=60` lets the clock run, sixty times as fast. Without it time stands still, so two measurements can be compared.
 *  - `?corner` stands in front of the lit hearth, `?stand=cauldron` at a station, and `?heavy` where the big window
 *    and the hearth are in view together, which is the most a graphics card gets to draw.
 *  - `?bare` leaves out everything that came with the clock and the weather, to see what it costs.
 */
import { BALANCE } from './data/balance'
import type { DayPart } from './sim/day'
import { newWorld, WEATHERS, type Weather } from './sim/weather'
import { useGame } from './state/game'
import { readRequests } from './state/progress'
import { useLoading } from './world/art/progress'
import { STATIONS, type StationId } from './world/layout'
import { held, placePlayer, view } from './world/runtime'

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

held.speed = Number(asked.get('run')) || 0

const { air } = BALANCE.weather
const world = { ...newWorld(time, 7), begun: true, weather, before: weather, until: time + 6, damp: air[weather].rain > 0 ? 1 : 0 }

function light(): void {
  useGame.setState((s) => ({
    brewery: { ...s.brewery, cauldron: { ...s.brewery.cauldron, water: 4, charge: { ingredient: 'willowBark', measures: 3, fineness: 0.55 }, fuel: 3.4, fire: 0.85, temp: 91, ironTemp: 112, extracted: 0.7, record }, alembic: { ...s.brewery.alembic, water: 1, charge: { ingredient: 'vinegar', measures: 4, fineness: 0 }, flame: 0.5, heat: 0.5, temp: 97, vapour: 0.8, collected: 0.4, impurity: 0.004, record } },
  }))
}

const stop = useLoading.subscribe(({ art }) => {
  if (!art) return
  stop()
  useGame.setState((s) => ({ phase: 'play', progress: readRequests(s.progress), station, world }))
  placePlayer(station ? STATIONS[station].stand : asked.has('corner') ? spots.corner : spots.heavy)
  view.pitch = 0.16
  light()
  setInterval(light, 15_000)
})
