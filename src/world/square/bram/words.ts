/** What Bram says. Chosen from the hour, the weather, and what has happened between the two of them. The words are in src/i18n. */
import type { DayPart } from '../../../sim/day'
import type { Grade } from '../../../data/balance'
import type { Weather } from '../../../sim/weather'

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

export interface Moment {
  part: DayPart
  weather: Weather
  /** The stones are still wet from rain that has stopped. */
  wet: boolean
  /** How good the Rust Remover was that he got, or null when none has come. Below fair he still waits for a better one. */
  rust: Grade | null
  /** The alchemist holds a bottle of it right now. */
  carried: boolean
  fever: boolean
  tonic: boolean
  /** How often the two have talked. */
  talks: number
  /** Something lies on his counter that the alchemist has the silver for. */
  counter?: boolean
  /** The alchemist wears the hat of a Journeyman. */
  hat?: boolean
}

/** The first of these that was not said lately. When all were, the one that was said longest ago. */
function fresh(choices: readonly LineId[], heard: readonly LineId[]): LineId {
  const age = (id: LineId) => {
    const at = heard.lastIndexOf(id)
    return at < 0 ? Infinity : heard.length - at
  }
  return choices.reduce((best, id) => (age(id) > age(best) ? id : best))
}

const HOURS: Record<DayPart, readonly LineId[]> = { dawn: ['dawn', 'dawnKnee'], day: ['day', 'daySpot'], evening: ['evening', 'eveningPeace'], dusk: ['dusk', 'duskSpoons'], night: ['duskSpoons', 'dusk'] }
const SKIES: Record<Weather, readonly LineId[]> = { clear: ['clear'], cloudy: ['cloudy'], mist: ['mist'], wind: ['wind'], rain: ['rain', 'rainRoof'], storm: ['storm', 'stormHammer'] }

const aboutRust = ({ rust, carried }: Moment): readonly LineId[] => {
  if (carried) return ['rustCarried']
  switch (rust) {
    case null: return ['rustWaits', 'rustPatience']
    case 'poor': return ['rustPoor']
    case 'fair': return ['rustFair']
    case 'good': return ['rustGood']
    case 'fine': return ['rustFine']
    case 'masterful': return ['rustMasterful', 'rustHidden']
  }
}

/** Three things he says now: a greeting, something on his mind, and a way to end it. `heard` is what he said before, oldest first. */
export function conversation(m: Moment, heard: readonly LineId[]): LineId[] {
  const rough = m.weather === 'rain' || m.weather === 'storm'
  const greeting: LineId = m.talks === 0 ? 'first' : fresh(m.talks % 2 === 1 || rough ? SKIES[m.weather] : m.wet ? ['wet', ...HOURS[m.part]] : HOURS[m.part], heard)
  const rust = aboutRust(m)
  const news = rust.filter((id) => !heard.includes(id))
  const seen: LineId[] = [...(m.counter ? (['counter', 'counterWaits'] as const) : []), ...(m.hat ? (['hat', 'hatBrim'] as const) : [])]
  const newest = [...news, ...seen.filter((id) => !heard.includes(id))]
  const gossip: LineId[] = [...(m.fever ? (['fever'] as const) : []), ...(m.tonic ? (['tonic'] as const) : []), ...(m.fever && m.tonic && m.rust !== null && m.rust !== 'poor' ? (['allDone'] as const) : []), 'paving', 'cart', 'roof', 'well', 'cat', 'luck', 'bell']
  // The bottle comes first. After that it comes up again only now and then.
  const topic: LineId = m.talks === 0 && !m.carried ? 'firstMore' : m.carried ? 'rustCarried' : newest.length > 0 ? newest[0]! : fresh(m.talks % 8 === 7 ? rust : gossip, heard)
  const late = m.part === 'evening' || m.part === 'dusk' || m.part === 'night'
  const end: LineId = m.weather === 'storm' ? 'byeStorm' : late ? 'byeEvening' : fresh(['bye', 'byeNews'], heard)
  return [greeting, topic, end]
}

/** How much of what was said is remembered. */
export const REMEMBERED = 24
