import { BALANCE } from '../data/balance'
import { emptyAlembic, stepAlembic } from './alembic'
import { bottlesOf } from './batch'
import { stepJar } from './craft'
import { BARE, type Gear } from './gear'
import { addLog, emptyCauldron, stepCauldron } from './cauldron'
import { relax } from './maths'
import { grind } from './mortar'
import type { AlembicState, CauldronState, DryingLogs, JarState, Outside, Portion } from './types'

/** Everything that is brewing in the workshop. Plain data, so it can be saved as it is. */
export interface Brewery {
  mortar: Portion | null
  cauldron: CauldronState
  alembic: AlembicState
  /** Only there when the player has set some beside the hearth. */
  drying?: DryingLogs
  /** The settling jar on the bottling table. Only there while something stands in it. */
  jar?: JarState
}

/** What his hands are doing at this moment: each from 0 to 1. */
export interface Hands {
  pestle?: number
  stick?: number
  /** He tilts the settling jar. */
  tilts?: boolean
}

export const CALM: Outside = { damp: 0, gust: 0 }

export const newBrewery = (): Brewery => ({ mortar: null, cauldron: emptyCauldron(), alembic: emptyAlembic() })

/** Logs dry in the warmth of the fire. Even without logs on it, the embers help a little. */
const dry = ({ logs, damp }: DryingLogs, fire: number, dt: number): DryingLogs => {
  const left = relax(damp, 0, BALANCE.cauldron.dryingSeconds / (0.25 + Math.min(1.2, fire)), dt)
  return { logs, damp: left < 0.08 ? 0 : left }
}

/** One fixed step for all stations. The weather comes in from outside. */
export const stepBrewery = (b: Brewery, { pestle = 0, stick = 0, tilts = false }: Hands, dt: number, outside: Outside = CALM, gear: Gear = BARE): Brewery => ({
  mortar: b.mortar && grind(b.mortar, pestle, dt, gear),
  cauldron: stepCauldron(b.cauldron, dt, outside.gust, gear, stick),
  alembic: stepAlembic(b.alembic, dt, gear),
  ...(b.drying ? { drying: dry(b.drying, b.cauldron.fire, dt) } : {}),
  ...(b.jar ? { jar: stepJar(b.jar, tilts, dt, bottlesOf(b.jar.brew), gear) } : {}),
})

/** A log for the fire: first from those beside the hearth, then from the pile outside. */
export function feedFire(b: Brewery, outside: Outside): Brewery {
  const { drying, ...rest } = b
  const cauldron = addLog(b.cauldron, drying ? drying.damp : outside.damp)
  if (cauldron === b.cauldron || !drying) return { ...b, cauldron }
  return drying.logs > 1 ? { ...rest, cauldron, drying: { ...drying, logs: drying.logs - 1 } } : { ...rest, cauldron }
}

/** Fills the place beside the hearth with logs from outside. */
export function setToDry(b: Brewery, outside: Outside): Brewery {
  const { logs, damp } = b.drying ?? { logs: 0, damp: 0 }
  const room = BALANCE.cauldron.dryingLogs - logs
  return room <= 0 ? b : { ...b, drying: { logs: logs + room, damp: (logs * damp + room * outside.damp) / (logs + room) } }
}
