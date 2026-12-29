/** What Tobias says. Chosen from the hour, the weather, how far his letters have come, and how things stand with somebody two doors along. The words are in src/i18n. */
import type { LetterId } from '../../../data/trade'
import type { DayPart } from '../../../sim/day'
import type { Weather } from '../../../sim/weather'
import { fresh } from '../fresh'
import type { Moment } from '../words'

export const LINES = [
  'first', 'firstMore',
  'dawn', 'dawnFeed', 'day', 'dayMind', 'evening', 'eveningGold', 'dusk', 'duskGlow', 'night',
  'rain', 'rainHiss', 'storm', 'stormJug', 'wind', 'mist', 'cloudy', 'clear', 'wet',
  'carried', 'counter', 'counterBottles', 'hat', 'coat',
  'nearly', 'nearlyLeft', 'swan', 'swanTurns', 'swanDust',
  'goose', 'needle', 'forgot', 'passing', 'fever', 'church', 'girl', 'vine', 'aunt', 'letter', 'floor',
  'fingers', 'hair', 'breath', 'broken', 'sand', 'green', 'pipe', 'bubble', 'bram', 'aldous', 'marta', 'rowan', 'blue',
  'together', 'togetherMore', 'ribbon', 'wool', 'saw',
  'bye', 'byeCrash', 'byeEvening', 'byeStorm',
] as const
export type LineId = (typeof LINES)[number]

const HOURS: Record<DayPart, readonly LineId[]> = { dawn: ['dawn', 'dawnFeed'], day: ['day', 'dayMind'], evening: ['evening', 'eveningGold'], dusk: ['dusk', 'duskGlow'], night: ['night'] }
const SKIES: Record<Weather, readonly LineId[]> = { clear: ['clear'], cloudy: ['cloudy'], mist: ['mist'], wind: ['wind'], rain: ['rain', 'rainHiss'], storm: ['storm', 'stormJug'] }
/** He goes on with a story once the letter that tells it was answered. The newest one first. */
const STORIES: readonly (readonly [LetterId, LineId])[] = [
  ['tobias27', 'floor'], ['tobias25', 'letter'], ['tobias24', 'aunt'], ['tobias26', 'girl'], ['tobias32', 'fever'], ['tobias22', 'swanDust'], ['tobias31', 'passing'], ['tobias11', 'church'], ['tobias2', 'vine'], ['tobias9', 'forgot'], ['tobias8', 'needle'], ['tobias4', 'goose'],
]
/** What he no longer says once it is all right. */
const OVER: readonly LineId[] = ['needle', 'forgot', 'passing', 'fever', 'rowan']

/** A greeting, something on his mind, and a way to end it, which with him takes longer than with others. */
export function tobiasSays(m: Moment, heard: readonly LineId[]): LineId[] {
  const rough = m.weather === 'rain' || m.weather === 'storm'
  const greeting: LineId = m.talks === 0 ? 'first' : fresh(m.talks % 2 === 1 || rough ? SKIES[m.weather] : m.wet ? ['wet', ...HOURS[m.part]] : HOURS[m.part], heard)
  const done = m.letters?.includes('tobias13') ?? false
  const bird: LineId[] = done ? ['swan', 'swanTurns'] : ['nearly', 'nearlyLeft']
  const stories = STORIES.filter(([letter]) => m.letters?.includes(letter)).map(([, line]) => line).filter((l) => !(m.together && OVER.includes(l)))
  const news = [...(m.together ? (['together', 'togetherMore', 'ribbon'] as const) : []), ...stories.slice(0, 1), bird[0]!, ...(m.counter ? (['counter'] as const) : []), ...(m.dressed ? (['coat'] as const) : []), ...(m.hat ? (['hat'] as const) : [])].filter((id) => !heard.includes(id))
  const chat: LineId[] = [...stories, ...bird, 'fingers', 'hair', 'breath', 'broken', 'sand', 'green', 'pipe', 'bubble', 'bram', 'aldous', 'marta', 'blue', ...(m.together ? (['wool', 'saw', 'ribbon'] as const) : (['rowan'] as const)), ...(m.counter ? (['counterBottles'] as const) : [])]
  const topic: LineId = m.carried ? 'carried' : m.talks === 0 ? 'firstMore' : news.length > 0 ? news[0]! : fresh(chat, heard)
  const late = m.part === 'evening' || m.part === 'dusk' || m.part === 'night'
  const end: LineId = m.weather === 'storm' ? 'byeStorm' : late ? 'byeEvening' : fresh(['bye', 'byeCrash'], heard)
  return [greeting, topic, end]
}
