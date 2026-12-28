import type { ExtraId, IngredientId, VesselId } from '../data/balance'

/** Something measured out: how much of it, and how finely it is ground (0 whole, 1 dust). */
export interface Portion {
  ingredient: IngredientId
  measures: number
  fineness: number
  /** Galls only: how strong this basket is, around 1. One finds out by the colour. */
  rich?: number
}

/** What happens in the pot besides heat and time, in the three recipes of Elsa. Not there in any other brew. */
export interface Craft {
  /** What was added after the first ingredient, in measures. */
  added: Partial<Record<ExtraId, number>>
  /** Wax: how much of it has melted, how far that has set again, and how much of it in lumps. All 0 to 1. */
  melted: number
  set: number
  lumps: number
  /** Share of the scent that has gone off with the steam. */
  lost: number
  /** Iron that has bitten the galls, in pinches. What was added and is not in here yet is still loose. */
  bitten: number
  /** Air that was stirred in, and clots of iron. */
  froth: number
  clots: number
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
  /** Only there once one of the recipes of Elsa is in it. */
  craft?: Craft
  /** The lid is on. */
  lid?: true
  /** How fast it turns with the stick, 0 to 1. Not there when it stands still. */
  stir?: number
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
  craft?: Craft
  /** Galls only, see `Portion`. */
  rich?: number
  /** It has stood in the settling jar, and so much of it was poured off, 0 to 1. */
  poured?: number
}

/** The settling jar: what stands in it, how much of what floated has sunk, and what was poured off. */
export interface JarState {
  brew: Brew
  /** 0 to 1. */
  settled: number
  /** How far it is tilted, 0 to 1. */
  tilt: number
  /** Share that is in the clean flask, and how much sediment went with it. */
  poured: number
  drawn: number
}
