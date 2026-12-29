/**
 * The weather. It changes in spells of a few hours, and one melts into the next. Everything follows from
 * the seed and the clock, so a saved game goes on with the weather it had.
 */
import { BALANCE } from '../data/balance'
import { hourOf } from './day'
import { lerp, relax, smooth } from './maths'

export type Weather = 'clear' | 'cloudy' | 'mist' | 'wind' | 'rain' | 'storm'
export const WEATHERS: readonly Weather[] = ['clear', 'cloudy', 'mist', 'wind', 'rain', 'storm']

/** What is in the air right now, each from 0 to 1. */
export interface Air {
  cloud: number
  rain: number
  wind: number
  mist: number
  thunder: number
}

export interface World {
  /** Hours since the first midnight. */
  time: number
  /** Together with the number of the spell, this decides what comes next. */
  seed: number
  spell: number
  weather: Weather
  /** What it was before. It fades while the new weather comes up. */
  before: Weather
  since: number
  until: number
  /** How wet the firewood outside is, 0 to 1. */
  damp: number
  /** Seconds of brewing so far. Gusts come and go by this count, never by chance. */
  brewed: number
  /** False until the first potion is on its way. Until then the sky stays clear. */
  begun: boolean
  /** Seconds that the chain of the damper was pointed out to the player. Once it was pulled, or shown long enough, it no longer is. */
  chain?: number
}

const W = BALANCE.weather

export const newWorld = (time: number = BALANCE.day.start, seed = 1): World => ({
  time,
  seed,
  spell: 0,
  weather: 'clear',
  before: 'clear',
  since: time - W.fadeHours,
  until: time,
  damp: 0,
  brewed: 0,
  begun: false,
})

/** A number from 0 to 1 that is always the same for the same spell. */
function drawn(w: World, salt: number): number {
  let a = (Math.imul(w.seed, 0x9e3779b1) + Math.imul(w.spell + 1, 0x85ebca6b) + Math.imul(salt, 0xc2b2ae35)) | 0
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d)
  a = Math.imul(a ^ (a >>> 12), 0x297a2d39)
  return ((a ^ (a >>> 15)) >>> 0) / 4294967296
}

const nearDawn = (time: number): boolean => {
  const h = hourOf(time)
  return h >= W.mistFrom - 0.01 && h < W.mistFrom + 2
}

/** Ends one spell and begins the next. */
function change(w: World): World {
  const spell = { ...w, spell: w.spell + 1 }
  const choices = Object.entries(W.next[w.weather]) as [Weather, number][]
  const likely = choices.map(([kind, weight]): [Weather, number] => [kind, kind === 'mist' && !nearDawn(w.until) ? 0 : weight])
  let left = drawn(spell, 1) * likely.reduce((sum, [, weight]) => sum + weight, 0)
  const weather = likely.find(([, weight]) => (left -= weight) < 0)?.[0] ?? 'cloudy'
  const [shortest, longest] = W.hours[weather]
  let until = w.until + lerp(shortest, longest, drawn(spell, 2))
  // Quiet air is looked at again before dawn, because that is when mist rises.
  if (weather === 'clear' || weather === 'cloudy') {
    const dawn = w.until + hourOf(W.mistFrom - hourOf(w.until))
    if (dawn > w.until + 2 && dawn < until) until = dawn
  }
  return { ...spell, before: w.weather, weather, since: w.until, until }
}

/** What is in the air: the old weather fading into the new one. */
export function airOf(w: World): Air {
  const [a, b, t] = [W.air[w.before], W.air[w.weather], smooth(w.time - w.since, 0, W.fadeHours)]
  const mixed = (key: keyof Air): number => lerp(a[key], b[key], t)
  return { cloud: mixed('cloud'), rain: mixed('rain'), wind: mixed('wind'), mist: mixed('mist'), thunder: mixed('thunder') }
}

/** Lets time pass: the clock, the weather and the wood outside. */
export function passTime(w: World, hours: number): World {
  let now = w
  for (let left = hours; left > 1e-9; ) {
    const step = Math.min(left, W.stepHours)
    left -= step
    now = { ...now, time: now.time + step }
    if (now.begun) while (now.time >= now.until) now = change(now)
    const raining = airOf(now).rain > W.wetFrom
    const damp = relax(now.damp, raining ? 1 : 0, raining ? W.soakHours : W.dryHours, step)
    now.damp = damp < 0.01 ? 0 : damp
  }
  return now
}

/** The first potion is on its way: from now on the weather is its own master. */
export const letWeatherIn = (w: World): World => (w.begun ? w : { ...w, begun: true, since: w.time - W.fadeHours, until: w.time + W.firstChange })

/** What the wind does to the fire at one moment: below 0 it holds it down, above 0 it blows into it. */
export const gustAt = (seconds: number, wind: number): number =>
  wind <= W.gustFrom ? 0 : wind * (0.62 * Math.sin(seconds / 4.9) + 0.38 * Math.sin(seconds / 2.03 + 1.3))

/** What a sky looks like to somebody who stands under it. */
export function skyOf(air: Air): Weather {
  if (air.thunder > 0.4) return 'storm'
  if (air.rain > 0.3) return 'rain'
  if (air.wind > 0.5) return 'wind'
  if (air.mist > 0.5) return 'mist'
  return air.cloud > 0.5 ? 'cloudy' : 'clear'
}

/** The hours at which somebody would look up tomorrow. */
const LOOKS = [7, 9.5, 12, 14.5, 17, 19.5] as const
const ROUGH: readonly Weather[] = ['storm', 'rain', 'wind', 'mist', 'cloudy', 'clear']
/** Tomorrow, as it really will be: the roughest weather of the day, and whether it comes before noon or after. */
export function tomorrow(w: World): { weather: Weather; early: boolean; late: boolean } {
  const midnight = w.time - hourOf(w.time) + 24
  let at = w
  const skies = LOOKS.map((hour) => {
    at = passTime(at, midnight + hour - at.time)
    return skyOf(airOf(at))
  })
  const weather = ROUGH.find((kind) => skies.includes(kind))!
  return { weather, early: skies.slice(0, 3).includes(weather), late: skies.slice(3).includes(weather) }
}
