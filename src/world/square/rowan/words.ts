/** What Rowan says. Chosen from the hour, the weather, what he wears, how far her letters have come, and whether she sees who stands before her. The words are in src/i18n. */
import type { LetterId } from '../../../data/trade'
import type { DayPart } from '../../../sim/day'
import type { Weather } from '../../../sim/weather'
import { fresh } from '../fresh'
import type { Moment } from '../words'

export const LINES = [
  'first', 'firstMore',
  'dawn', 'dawnThread', 'day', 'dayPins', 'evening', 'eveningSeam', 'dusk', 'duskLamp', 'night',
  'rain', 'rainRinse', 'storm', 'stormSail', 'wind', 'mist', 'cloudy', 'clear', 'wet',
  'carried', 'counter', 'counterColours', 'hat', 'newHat', 'coat', 'apron', 'gloves', 'cloak',
  'needles', 'sleeve', 'fringes', 'sea', 'found', 'checked', 'pond', 'ribbon', 'bride', 'choir', 'moth', 'buttons', 'travels',
  'eyes', 'chair', 'madder', 'weld', 'walnut', 'tape', 'chalk', 'shears', 'waist', 'bram', 'elsa', 'marta', 'tobias', 'blue',
  'together', 'togetherMore', 'faces', 'stars', 'swan', 'dust',
  'bye', 'byeStitch', 'byeEvening', 'byeStorm',
] as const
export type LineId = (typeof LINES)[number]

const HOURS: Record<DayPart, readonly LineId[]> = { dawn: ['dawn', 'dawnThread'], day: ['day', 'dayPins'], evening: ['evening', 'eveningSeam'], dusk: ['dusk', 'duskLamp'], night: ['night'] }
const SKIES: Record<Weather, readonly LineId[]> = { clear: ['clear'], cloudy: ['cloudy'], mist: ['mist'], wind: ['wind'], rain: ['rain', 'rainRinse'], storm: ['storm', 'stormSail'] }
/** She goes on with a story once the letter that tells it was answered. The newest one first. */
const STORIES: readonly (readonly [LetterId, LineId])[] = [
  ['rowan26', 'travels'], ['rowan25', 'buttons'], ['rowan23', 'moth'], ['rowan33', 'ribbon'], ['rowan32', 'pond'], ['rowan12', 'choir'], ['rowan6', 'bride'], ['rowan31', 'checked'], ['rowan10', 'found'], ['rowan8', 'sea'], ['rowan4', 'fringes'], ['rowan2', 'sleeve'], ['rowan1', 'needles'],
]
/** What she says only as long as her eyes are perfectly good. */
const OVER: readonly LineId[] = ['found', 'checked', 'ribbon', 'pond', 'sea', 'eyes', 'chair', 'tobias', 'blue']

/** What he has on, besides what he came with. She sees that first. */
const WORN = { hat: 'newHat', robe: 'coat', apron: 'apron', gloves: 'gloves', cloak: 'cloak' } as const

/** A greeting, something on her mind, and a way to end it, to the point. */
export function rowanSays(m: Moment, heard: readonly LineId[]): LineId[] {
  const rough = m.weather === 'rain' || m.weather === 'storm'
  const greeting: LineId = m.talks === 0 ? 'first' : fresh(m.talks % 2 === 1 || rough ? SKIES[m.weather] : m.wet ? ['wet', ...HOURS[m.part]] : HOURS[m.part], heard)
  const stories = STORIES.filter(([letter]) => m.letters?.includes(letter)).map(([, line]) => line).filter((l) => !(m.together && OVER.includes(l)))
  const worn = (m.dressed ?? []).map((slot) => WORN[slot])
  const news = [...(m.together ? (['together', 'togetherMore', 'faces'] as const) : []), ...stories.slice(0, 1), ...(m.counter ? (['counter'] as const) : []), ...worn, ...(m.hat ? (['hat'] as const) : [])].filter((id) => !heard.includes(id))
  const chat: LineId[] = [...stories, 'madder', 'weld', 'walnut', 'tape', 'chalk', 'shears', 'waist', 'bram', 'elsa', 'marta', ...(m.together ? (['stars', 'swan', 'dust', 'faces'] as const) : (['eyes', 'chair', 'tobias', 'blue'] as const)), ...(m.counter ? (['counterColours'] as const) : [])]
  const topic: LineId = m.carried ? 'carried' : m.talks === 0 ? 'firstMore' : news.length > 0 ? news[0]! : fresh(chat, heard)
  const late = m.part === 'evening' || m.part === 'dusk' || m.part === 'night'
  const end: LineId = m.weather === 'storm' ? 'byeStorm' : late ? 'byeEvening' : fresh(['bye', 'byeStitch'], heard)
  return [greeting, topic, end]
}
