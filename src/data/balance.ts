/**
 * Every number that decides how the game plays lives here.
 *
 * The model is a small chemical-engineering sketch, not a measurement:
 *  - extraction is first order, dE/dt = k (1 - E), with k from an Arrhenius law;
 *  - the cauldron is two lumps (iron, liquid), so heat arrives late and leaves late;
 *  - the alembic balances flame against heat loss and vaporisation.
 *
 * Temperatures are in °C, times in seconds, activation energies in J/mol.
 */

export type IngredientId = 'willowBark' | 'woodAsh' | 'vinegar'
export type PotionId = 'feverDraught' | 'fieldTonic' | 'rustRemover'
export type VesselId = 'cauldron' | 'alembic'

/** A range that is ideal, for example of fineness or temperature. */
export type Window = readonly [low: number, high: number]

export interface CauldronProfile {
  /** Extraction rate per second at `refTemp` for a perfectly fine grind. */
  rate: number
  refTemp: number
  activation: number
  /** Share of the full rate that an unground piece still gives. */
  wholeShare: number
  /** How quickly the rate climbs with fineness. Below 1 means coarse is already good. */
  finenessPower: number
  /** Slow release of bitterness once most of the good part is out. */
  bitterRate: number
  bitterActivation: number
  /** Above this temperature the brew spoils. */
  spoilAbove: number
  /** Spoilage per second for every 10 °C above the limit. */
  spoilRate: number
  /** Dirt that a pot can never remove (vinegar needs a still). */
  residue: number
}

export interface AlembicProfile {
  /** How much of the good part can travel over with the vapour. */
  carries: number
}

export interface IngredientProfile {
  potion: PotionId
  liquid: boolean
  /** Fineness gained per second of full work. */
  grindRate: number
  idealGrind: Window
  /** Finer than this and the dust stays in the brew. */
  cloudAbove: number
  cloudMax: number
  cauldron: CauldronProfile
  alembic: AlembicProfile
}

export interface PotionProfile {
  ingredient: IngredientId
  vessel: VesselId
  /** The proportions written in the recipe. */
  measures: number
  water: number
  /** Temperatures the recipe asks for. */
  idealTemp: Window
}

export const INGREDIENT_IDS: readonly IngredientId[] = ['willowBark', 'woodAsh', 'vinegar']
export const POTION_IDS: readonly PotionId[] = ['feverDraught', 'fieldTonic', 'rustRemover']

export const BALANCE = {
  clock: {
    step: 1 / 30,
    /** After a long pause (hidden tab) only this much time is caught up. */
    maxCatchUp: 0.25,
  },

  limits: { measures: 6, water: 6 },

  mortar: {
    /** Grinding slows a little as the grains get smaller. */
    slowdown: 0.45,
  },

  cauldron: {
    ambient: 18,
    maxLogs: 5,
    firePerLog: 0.25,
    /** Time for a stack of logs to burn down to about a third. */
    burnSeconds: 210,
    airBurnsFaster: 1.2,
    airBoost: 0.7,
    airPerPump: 0.4,
    airFadeSeconds: 5,
    fireRiseSeconds: 2.5,
    fireFallSeconds: 4,
    heatPower: 124,
    ironHeat: 8,
    ironContact: 1.6,
    baseHeat: 7,
    heatPerLadle: 4.5,
    boilFrom: 96,
    boilLoss: 3.67,
    boilPower: 1.5,
    /** How fast dust clouds the liquid. */
    cloudSeconds: 14,
    /** Where the thermometer changes word: warm, simmer, boil, scorch. */
    zones: [40, 72, 93, 102.8] as const,
  },

  alembic: {
    ambient: 18,
    flameSteps: 10,
    flameLagSeconds: 2.5,
    heatPower: 182,
    baseHeat: 5,
    heatPerMeasure: 4.4,
    /** Vapour rate is 1 at this temperature: the fastest clean drip. */
    cleanTemp: 98,
    vapourScale: 5,
    vapourMax: 7,
    latent: 15,
    /** Heat loss that disappears as the still empties, so a fixed flame drifts hotter. */
    lossWithLevel: 0.25,
    /** Share of a five-measure charge that comes over per second at rate 1. */
    distilRate: 0.018,
    carryOver: 0.4,
    carryPower: 1.2,
    /** After this share has come over, the dregs follow. */
    tailsAfter: 0.78,
    tailsStrength: 5,
    /** Where the thermometer changes word: warm, dripping, running, rushing. */
    zones: [40, 87.5, 98.5, 101] as const,
  },

  ingredients: {
    willowBark: {
      potion: 'feverDraught',
      liquid: false,
      grindRate: 0.135,
      idealGrind: [0.68, 0.88],
      cloudAbove: 0.9,
      cloudMax: 0.5,
      cauldron: {
        rate: 0.11,
        refTemp: 82,
        activation: 60_000,
        wholeShare: 0.05,
        finenessPower: 2.5,
        bitterRate: 0.007,
        bitterActivation: 80_000,
        spoilAbove: 93,
        spoilRate: 0.1,
        residue: 0,
      },
      alembic: { carries: 0.3 },
    },
    woodAsh: {
      potion: 'fieldTonic',
      liquid: false,
      grindRate: 0.16,
      idealGrind: [0.18, 0.45],
      cloudAbove: 0.5,
      cloudMax: 0.62,
      cauldron: {
        rate: 0.075,
        refTemp: 100,
        activation: 165_000,
        wholeShare: 0.18,
        finenessPower: 0.5,
        bitterRate: 0.005,
        bitterActivation: 60_000,
        spoilAbove: 102.8,
        spoilRate: 0.12,
        residue: 0,
      },
      alembic: { carries: 0.08 },
    },
    vinegar: {
      potion: 'rustRemover',
      liquid: true,
      grindRate: 0,
      idealGrind: [0, 1],
      cloudAbove: 1,
      cloudMax: 0,
      cauldron: {
        rate: 0.05,
        refTemp: 98,
        activation: 60_000,
        wholeShare: 1,
        finenessPower: 1,
        bitterRate: 0.003,
        bitterActivation: 60_000,
        spoilAbove: 101,
        spoilRate: 0.05,
        residue: 0.52,
      },
      alembic: { carries: 1 },
    },
  } satisfies Record<IngredientId, IngredientProfile> as Record<IngredientId, IngredientProfile>,

  potions: {
    feverDraught: { ingredient: 'willowBark', vessel: 'cauldron', measures: 3, water: 4, idealTemp: [74, 91] },
    fieldTonic: { ingredient: 'woodAsh', vessel: 'cauldron', measures: 4, water: 3, idealTemp: [97, 102.5] },
    rustRemover: { ingredient: 'vinegar', vessel: 'alembic', measures: 4, water: 1, idealTemp: [90, 98.5] },
  } satisfies Record<PotionId, PotionProfile> as Record<PotionId, PotionProfile>,

  scoring: {
    weights: { strength: 0.4, purity: 0.4, proportions: 0.2 },
    /** Share extracted that scores 0 and 100. */
    potStrength: [0.15, 0.8] as Window,
    stillStrength: [0.08, 0.6] as Window,
    /** Clean share that scores 0 and 100. */
    purity: [0.38, 0.95] as Window,
    /** Proportions: free error and falloff, both as a natural log of the ratio. */
    ratioFree: 0.12,
    ratioWidth: 0.45,
    ratioFloor: 0.08,
    /** With no water at all, count this much. */
    minWater: 0.25,
    /** Once this share is dirty or spoiled, the hints suggest starting again. */
    spoiledFrom: 0.35,
    /** A part of the score at or above this is praised instead of corrected. */
    praiseFrom: 88,
  },

  grades: { fair: 40, good: 60, fine: 80, masterful: 95 },

  /** A request is fulfilled from this quality up. Below it the villager asks again. */
  acceptFrom: 40,
} as const

export type Grade = 'poor' | keyof typeof BALANCE.grades
