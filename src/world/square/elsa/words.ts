/** What Elsa says. Chosen from the hour, the weather, what she got, and how far her letters have come. The words are in src/i18n. */
import type { LetterId } from '../../../data/trade'
import type { DayPart } from '../../../sim/day'
import type { Weather } from '../../../sim/weather'
import { fresh } from '../fresh'
import type { Moment } from '../words'

export const LINES = [
  'first', 'firstMore',
  'dawn', 'dawnDew', 'day', 'dayRoots', 'evening', 'eveningBees', 'dusk', 'duskOwl',
  'rain', 'rainDrink', 'storm', 'stormBeans', 'wind', 'mist', 'cloudy', 'clear', 'wet',
  'tonicWaits', 'tonicPatience', 'tonicCarried', 'tonicPoor', 'tonicFair', 'tonicGood', 'tonicFine', 'tonicMasterful',
  'lesson', 'lessonWaits', 'counter', 'balm', 'cordial', 'ink', 'hat',
  'seed', 'shears', 'leaf', 'mint', 'mole', 'babies', 'bud', 'frost', 'opened', 'seven', 'labels', 'leaning', 'written',
  'thyme', 'parsley', 'cat', 'master', 'marta', 'bram', 'nettle', 'worms', 'cart',
  'bye', 'byeGate', 'byeEvening', 'byeStorm',
] as const
export type LineId = (typeof LINES)[number]

const HOURS: Record<DayPart, readonly LineId[]> = { dawn: ['dawn', 'dawnDew'], day: ['day', 'dayRoots'], evening: ['evening', 'eveningBees'], dusk: ['dusk', 'duskOwl'], night: ['duskOwl', 'dusk'] }
const SKIES: Record<Weather, readonly LineId[]> = { clear: ['clear'], cloudy: ['cloudy'], mist: ['mist'], wind: ['wind'], rain: ['rain', 'rainDrink'], storm: ['storm', 'stormBeans'] }
/** She goes on with a story once the letter that tells it was answered. The newest one first. */
const STORIES: readonly (readonly [LetterId, LineId])[] = [
  ['elsa25', 'written'], ['elsa24', 'leaning'], ['elsa23', 'labels'], ['elsa21', 'seven'], ['elsa13', 'opened'], ['elsa12', 'frost'], ['elsa10', 'bud'], ['elsa9', 'babies'], ['elsa8', 'mole'], ['elsa7', 'mint'], ['elsa6', 'leaf'], ['elsa4', 'shears'], ['elsa3', 'seed'],
]

const aboutTonic = ({ got }: Moment): readonly LineId[] => {
  switch (got) {
    case null: return ['tonicWaits', 'tonicPatience']
    case 'poor': return ['tonicPoor']
    case 'fair': return ['tonicFair']
    case 'good': return ['tonicGood']
    case 'fine': return ['tonicFine']
    case 'masterful': return ['tonicMasterful']
  }
}

/** A greeting, something on her mind, and a way to end it. */
export function elsaSays(m: Moment, heard: readonly LineId[]): LineId[] {
  const rough = m.weather === 'rain' || m.weather === 'storm'
  const greeting: LineId = m.talks === 0 ? 'first' : fresh(m.talks % 2 === 1 || rough ? SKIES[m.weather] : m.wet ? ['wet', ...HOURS[m.part]] : HOURS[m.part], heard)
  const knows = (id: 'comfreyBalm' | 'sleepCordial' | 'ironGallInk') => m.knows?.includes(id)
  const tonic = aboutTonic(m)
  const stories = STORIES.filter(([letter]) => m.letters?.includes(letter)).map(([, line]) => line)
  const learned: LineId[] = [...(knows('comfreyBalm') ? (['balm'] as const) : []), ...(knows('sleepCordial') ? (['cordial'] as const) : []), ...(knows('ironGallInk') ? (['ink'] as const) : [])]
  const news = [...(m.counter ? (['lesson'] as const) : []), ...tonic, ...stories.slice(0, 1), ...learned.slice(-1), ...(m.hat ? (['hat'] as const) : [])].filter((id) => !heard.includes(id))
  const chat: LineId[] = [...stories, 'thyme', 'parsley', 'cat', 'master', 'nettle', 'worms', 'cart', ...(m.fever ? (['marta'] as const) : []), ...(m.rust ? (['bram'] as const) : []), ...(learned.length > 0 ? (['counter'] as const) : []), ...(m.counter ? (['lessonWaits'] as const) : [])]
  // The bottle comes first, then what is new, and after that whatever has not been told for the longest time.
  const topic: LineId = m.carried ? 'tonicCarried' : m.talks === 0 ? 'firstMore' : news.length > 0 ? news[0]! : fresh(m.talks % 9 === 8 ? tonic : chat, heard)
  const late = m.part === 'evening' || m.part === 'dusk' || m.part === 'night'
  const end: LineId = m.weather === 'storm' ? 'byeStorm' : late ? 'byeEvening' : fresh(['bye', 'byeGate'], heard)
  return [greeting, topic, end]
}
