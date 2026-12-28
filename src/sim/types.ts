import type { IngredientId, VesselId } from '../data/balance'

/** Something measured out: how much of it, and how finely it is ground (0 whole, 1 dust). */
export interface Portion {
  ingredient: IngredientId
  measures: number
  fineness: number
}

/** What the brew went through. Used only to explain the result. */
export interface BrewRecord {
  /** Seconds with both water and ingredient in the vessel. */
  seconds: number
  /** Seconds above the ingredient's spoiling point. */
  hotSeconds: number
  peak: number
  /** Sum of temperature over time, for the average. */
  heatSum: number
}

export interface CauldronState {
  water: number
  charge: Portion | null
  /** Logs on the fire. Falls slowly as they burn. */
  fuel: number
  /** Extra air from the bellows, 0 to 1. */
  air: number
  fire: number
  ironTemp: number
  temp: number
  extracted: number
  bitter: number
  scorched: number
  cloud: number
  record: BrewRecord
  /** Water in the wood on the fire, counted in soaked logs. Not there when the wood is dry. */
  damp?: number
  /** True while the damper of the chimney is half closed. */
  damper?: boolean
}

/** Logs that stand beside the hearth to dry, all equally damp. */
export interface DryingLogs {
  logs: number
  damp: number
}

/** What the weather does to the hearth. In clear weather, nothing. */
export interface Outside {
  /** How damp the wood is that comes from outside, 0 to 1. */
  damp: number
  /** What the wind does to the fire at this moment, -1 to 1. */
  gust: number
}

export interface AlembicState {
  water: number
  charge: Portion | null
  /** Where the player set the flame, 0 to 1. */
  flame: number
  /** What the flame really gives, a little later. */
  heat: number
  temp: number
  /** How fast it drips. 1 is the fastest clean drip. */
  vapour: number
  /** Share of the charge that has come over, 0 to 1. */
  collected: number
  /** Dirty share, counted within `collected`. */
  impurity: number
  /** Cold water on the copper head, 1 when it has just been poured. Not there when it is as warm as ever. */
  cold?: number
  record: BrewRecord
}

/** A finished liquid, on its way to a bottle. */
export interface Brew {
  vessel: VesselId
  ingredient: IngredientId
  measures: number
  water: number
  fineness: number
  /** Share of the good part that ended up in the liquid, 0 to 1. */
  extracted: number
  bitter: number
  scorched: number
  cloud: number
  /** Dirty share of a distillate. */
  carried: number
  /** Share distilled over (1 for a pot). */
  collected: number
  record: BrewRecord
}
