/** What Marta says. Chosen from the hour, the weather, what she got, and how far her letters have come, and always with the news. The words are in src/i18n. */
import type { LetterId } from '../../../data/trade'
import type { DayPart } from '../../../sim/day'
import type { Weather } from '../../../sim/weather'
import { fresh } from '../fresh'
import type { Moment } from '../words'

export const LINES = [
  'first', 'firstMore',
  'dawn', 'dawnBread', 'day', 'dayPie', 'evening', 'eveningFull', 'dusk', 'duskLamps', 'night',
  'rain', 'rainGuests', 'storm', 'stormCellar', 'wind', 'mist', 'cloudy', 'clear', 'wet',
  'feverWaits', 'feverPatience', 'feverCarried', 'feverPoor', 'feverFair', 'feverGood', 'feverFine', 'feverMasterful',
  'gossip', 'counter', 'counterSoon', 'table', 'hat',
  'singer', 'tankards', 'beans', 'heldHand', 'key', 'yes', 'wedding', 'cabbages', 'stairs', 'paviours', 'trough', 'margaret',
  'pie', 'soup', 'cat', 'swan', 'buttons', 'bramSister', 'aldous', 'elsa', 'sign', 'rope',
  'bye', 'byePie', 'byeEvening', 'byeStorm',
] as const
export type LineId = (typeof LINES)[number]

const HOURS: Record<DayPart, readonly LineId[]> = { dawn: ['dawn', 'dawnBread'], day: ['day', 'dayPie'], evening: ['evening', 'eveningFull'], dusk: ['dusk', 'duskLamps'], night: ['night'] }
const SKIES: Record<Weather, readonly LineId[]> = { clear: ['clear'], cloudy: ['cloudy'], mist: ['mist'], wind: ['wind'], rain: ['rain', 'rainGuests'], storm: ['storm', 'stormCellar'] }
/** She goes on with a story once the letter that tells it was answered. The newest one first. */
const STORIES: readonly (readonly [LetterId, LineId])[] = [
  ['marta27', 'margaret'], ['marta25', 'trough'], ['marta23', 'paviours'], ['marta22', 'stairs'], ['marta14', 'cabbages'], ['marta13', 'wedding'], ['marta11', 'yes'], ['marta9', 'key'], ['marta8', 'heldHand'], ['marta7', 'beans'], ['marta6', 'tankards'], ['marta3', 'singer'],
]

const aboutFever = ({ got }: Moment): readonly LineId[] => {
  switch (got) {
    case null: return ['feverWaits', 'feverPatience']
    case 'poor': return ['feverPoor']
    case 'fair': return ['feverFair']
    case 'good': return ['feverGood']
    case 'fine': return ['feverFine']
    case 'masterful': return ['feverMasterful']
  }
}

/** A greeting, something on her mind, what the village says, and a way to end it. */
export function martaSays(m: Moment, heard: readonly LineId[]): LineId[] {
  const rough = m.weather === 'rain' || m.weather === 'storm'
  const greeting: LineId = m.talks === 0 ? 'first' : fresh(m.talks % 2 === 1 || rough ? SKIES[m.weather] : m.wet ? ['wet', ...HOURS[m.part]] : HOURS[m.part], heard)
  const fever = aboutFever(m)
  const stories = STORIES.filter(([letter]) => m.letters?.includes(letter)).map(([, line]) => line)
  const buys = m.knows?.some((id) => id !== 'ironGallInk') ?? false
  const news = [...fever, ...(m.counter ? (['counter'] as const) : []), ...stories.slice(0, 1), ...(m.hat ? (['hat'] as const) : []), 'table' as const].filter((id) => !heard.includes(id))
  const chat: LineId[] = [...stories, 'pie', 'soup', 'cat', 'aldous', 'elsa', 'sign', 'rope', ...(m.hat ? (['swan', 'buttons', 'bramSister'] as const) : []), ...(buys ? [] : (['counterSoon'] as const))]
  const topic: LineId = m.carried ? 'feverCarried' : m.talks === 0 ? 'firstMore' : news.length > 0 ? news[0]! : fresh(m.talks % 9 === 8 ? fever : chat, heard)
  const late = m.part === 'evening' || m.part === 'dusk' || m.part === 'night'
  const end: LineId = m.weather === 'storm' ? 'byeStorm' : late ? 'byeEvening' : fresh(['bye', 'byePie'], heard)
  return [greeting, topic, ...(m.gossip ? (['gossip'] as const) : []), end]
}
