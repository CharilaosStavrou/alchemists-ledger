/** What Bram says. Chosen from the hour, the weather, and what has happened between the two of them. The words are in src/i18n. */
import type { DayPart } from '../../../sim/day'
import type { Weather } from '../../../sim/weather'
import { fresh } from '../fresh'
import type { Moment } from '../words'

export const LINES = [
  'first', 'firstMore',
  'dawn', 'dawnKnee', 'day', 'daySpot', 'evening', 'eveningPeace', 'dusk', 'duskSpoons',
  'rain', 'rainRoof', 'storm', 'stormHammer', 'wind', 'mist', 'cloudy', 'clear', 'wet',
  'rustWaits', 'rustPatience', 'rustCarried', 'rustPoor', 'rustFair', 'rustGood', 'rustFine', 'rustMasterful', 'rustHidden',
  'fever', 'tonic', 'allDone', 'paving', 'cart', 'well', 'roof', 'cat', 'luck', 'bell',
  'counter', 'counterWaits', 'hat', 'hatBrim',
  'bye', 'byeNews', 'byeEvening', 'byeStorm',
] as const
export type LineId = (typeof LINES)[number]

const HOURS: Record<DayPart, readonly LineId[]> = { dawn: ['dawn', 'dawnKnee'], day: ['day', 'daySpot'], evening: ['evening', 'eveningPeace'], dusk: ['dusk', 'duskSpoons'], night: ['duskSpoons', 'dusk'] }
const SKIES: Record<Weather, readonly LineId[]> = { clear: ['clear'], cloudy: ['cloudy'], mist: ['mist'], wind: ['wind'], rain: ['rain', 'rainRoof'], storm: ['storm', 'stormHammer'] }

const aboutRust = ({ got, carried }: Moment): readonly LineId[] => {
  if (carried) return ['rustCarried']
  switch (got) {
    case null: return ['rustWaits', 'rustPatience']
    case 'poor': return ['rustPoor']
    case 'fair': return ['rustFair']
    case 'good': return ['rustGood']
    case 'fine': return ['rustFine']
    case 'masterful': return ['rustMasterful', 'rustHidden']
  }
}

/** Three things he says now: a greeting, something on his mind, and a way to end it. `heard` is what he said before, oldest first. */
export function bramSays(m: Moment, heard: readonly LineId[]): LineId[] {
  const rough = m.weather === 'rain' || m.weather === 'storm'
  const greeting: LineId = m.talks === 0 ? 'first' : fresh(m.talks % 2 === 1 || rough ? SKIES[m.weather] : m.wet ? ['wet', ...HOURS[m.part]] : HOURS[m.part], heard)
  const rust = aboutRust(m)
  const news = rust.filter((id) => !heard.includes(id))
  const seen: LineId[] = [...(m.counter ? (['counter', 'counterWaits'] as const) : []), ...(m.hat ? (['hat', 'hatBrim'] as const) : [])]
  const newest = [...news, ...seen.filter((id) => !heard.includes(id))]
  const gossip: LineId[] = [...(m.fever ? (['fever'] as const) : []), ...(m.tonic ? (['tonic'] as const) : []), ...(m.fever && m.tonic && m.got !== null && m.got !== 'poor' ? (['allDone'] as const) : []), 'paving', 'cart', 'roof', 'well', 'cat', 'luck', 'bell']
  // The bottle comes first. After that it comes up again only now and then.
  const topic: LineId = m.talks === 0 && !m.carried ? 'firstMore' : m.carried ? 'rustCarried' : newest.length > 0 ? newest[0]! : fresh(m.talks % 8 === 7 ? rust : gossip, heard)
  const late = m.part === 'evening' || m.part === 'dusk' || m.part === 'night'
  const end: LineId = m.weather === 'storm' ? 'byeStorm' : late ? 'byeEvening' : fresh(['bye', 'byeNews'], heard)
  return [greeting, topic, end]
}
