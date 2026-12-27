/** Hours, and what they are called. The clock counts hours since the first midnight. */
import { BALANCE } from '../data/balance'
import { clamp } from './maths'

export type DayPart = 'dawn' | 'day' | 'evening' | 'dusk' | 'night'

const D = BALANCE.day

export const hourOf = (time: number): number => ((time % 24) + 24) % 24
export const dayOf = (time: number): number => Math.floor(time / 24)

/** Real seconds of walking about, as hours on the clock. */
export const hoursIn = (seconds: number): number => (seconds * 24) / D.seconds

export function partOf(time: number): DayPart {
  const h = hourOf(time)
  const { dawn, day, evening, dusk, night } = D.parts
  if (h < dawn || h >= night) return 'night'
  if (h < day) return 'dawn'
  if (h < evening) return 'day'
  return h < dusk ? 'evening' : 'dusk'
}

/** The next time the clock shows this hour. */
export function nextTime(time: number, hour: number): number {
  const today = dayOf(time) * 24 + hour
  return today > time + 0.01 ? today : today + 24
}

/** Share of the day behind the sun: 0 when it rises, 1 when it sets. Outside that it is below the hills. */
export const sunRun = (time: number): number => (hourOf(time) - D.sunrise) / (D.sunset - D.sunrise)
/** The moon crosses the night the same way. It is up a little before the sun is gone. */
export const moonRun = (time: number): number => {
  const since = hourOf(hourOf(time) - D.moonrise)
  return since / (24 - D.moonrise + D.moonset)
}

/** How many strokes the bell gives when the clock has moved from one time to another: one on the hour, nine at six, noon and six. */
export function strokes(before: number, now: number): number {
  const hour = Math.floor(now)
  if (hour <= Math.floor(before) || now - before > 1) return 0
  return [6, 12, 18].includes(hourOf(hour)) ? 9 : 1
}

/** 0 by night, 1 in full daylight. */
export const daylight = (time: number): number => {
  const h = hourOf(time)
  return clamp(Math.min((h - D.parts.dawn) / 2.5, (D.parts.night - h) / 2.5))
}
