/**
 * Every number that decides how the game plays lives here.
 *
 * The model is a small chemical-engineering sketch, not a measurement:
 *  - extraction is first order, dE/dt = k (1 - E), with k from an Arrhenius law;
 *  - the cauldron is two lumps (iron, liquid), so heat arrives late and leaves late;
 *  - the alembic balances flame against heat loss and vaporisation.
 *
 * Temperatures are in °C, times in seconds unless they say hours, activation energies in J/mol.
 */

/** What a brew begins with. The first three stand on the shelf for nothing, the others come from Elsa. */
export type IngredientId = 'willowBark' | 'woodAsh' | 'vinegar' | 'comfreyRoot' | 'chamomile' | 'oakGalls'
/** What is added on the way. */
export type ExtraId = 'beeswax' | 'valerian' | 'honey' | 'ironVitriol' | 'gum'
/** The three that the first letters ask for. Everybody knows them from the beginning, and the masterpieces are made of them. */
export type FirstPotionId = 'feverDraught' | 'fieldTonic' | 'rustRemover'
/** The three that Elsa teaches. */
export type TaughtId = 'comfreyBalm' | 'sleepCordial' | 'ironGallInk'
export type PotionId = FirstPotionId | TaughtId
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
  /**
   * Nobody can stir a large batch well enough, and what sinks to the bottom is hotter than the glass shows: by this share of what
   * the iron is hotter for the second bottle, and by nearly twice that for the third.
   */
  settles: number
  /** Dust and petals that float in it whatever one does, until it has stood in the settling jar. */
  floats?: number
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
  /** The share that is clean in the best brew one can make of it. That is a purity of 100. */
  cleanest: number
  /** How much the last points of purity are held back, see `strictly` in scoring.ts. Smaller is stricter: what hardly spoils must be cleaner. */
  strict: number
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
  /** Hours on the clock that one bottle takes, from the first grain to the cork. */
  hours: number
  /** What is added on the way, for one bottle. Iron is not counted here: that is done by eye. */
  extras?: Partial<Record<ExtraId, number>>
}

export const INGREDIENT_IDS: readonly IngredientId[] = ['willowBark', 'woodAsh', 'vinegar', 'comfreyRoot', 'chamomile', 'oakGalls']
export const EXTRA_IDS: readonly ExtraId[] = ['beeswax', 'valerian', 'honey', 'ironVitriol', 'gum']
export const FIRST_POTIONS: readonly FirstPotionId[] = ['feverDraught', 'fieldTonic', 'rustRemover']
export const TAUGHT: readonly TaughtId[] = ['comfreyBalm', 'sleepCordial', 'ironGallInk']
export const POTION_IDS: readonly PotionId[] = [...FIRST_POTIONS, ...TAUGHT]
export const isTaught = (id: PotionId): id is TaughtId => (TAUGHT as readonly PotionId[]).includes(id)

export const BALANCE = {
  clock: {
    step: 1 / 30,
    /** After a long pause (hidden tab) only this much time is caught up. */
    maxCatchUp: 0.25,
  },

  day: {
    /** Real seconds from one midnight to the next. The clock runs only while the player walks about. */
    seconds: 900,
    /** The hour a new game begins, and the one the title shows. */
    start: 8,
    title: 20.4,
    /** The hour each part of the day begins. */
    parts: { dawn: 5, day: 7.5, evening: 17, dusk: 19.6, night: 21.4 },
    sunrise: 5.6,
    sunset: 20,
    moonrise: 19.5,
    moonset: 6.5,
    /** Whoever sits down by the fire gets up at one of these. */
    morning: 7,
    dayEnd: 18,
    /** Real seconds a rest takes, however long the night is. */
    restSeconds: 9,
    /** And how long the light takes to move on when a bottle is filled. */
    lapseSeconds: 4.2,
  },

  /** The day of the blacksmith, in hours, and how fast he walks, in metres per second. */
  bram: { up: 6, starts: 6.7, ends: 18.3, closes: 20.5, bed: 21, walk: 1.05 },
  /** Elsa is up with the birds, and sits outside in the evening. The inn of Marta closes when the last guest has gone. */
  elsa: { up: 5.6, rests: 18.8, bed: 21.2, walk: 1.25 },
  marta: { up: 6.1, evening: 17.5, bed: 23.4, walk: 0.95 },
  /** Tobias blows glass as long as the light is good, and then looks at it. Rowan sews by lamplight until her shutters go down. */
  tobias: { up: 6.9, opens: 7.3, rests: 18.6, closes: 22.3, bed: 22.6, walk: 1.35 },
  rowan: { up: 6.6, opens: 7, lamp: 18.9, /** So many hours after that two people still sit on her bench. */ bench: 1.5, closes: 21.4, bed: 21.7, walk: 1.1 },

  weather: {
    air: {
      clear: { cloud: 0.08, rain: 0, wind: 0.08, mist: 0, thunder: 0 },
      cloudy: { cloud: 0.8, rain: 0, wind: 0.2, mist: 0.08, thunder: 0 },
      mist: { cloud: 0.45, rain: 0, wind: 0, mist: 1, thunder: 0 },
      wind: { cloud: 0.5, rain: 0, wind: 0.85, mist: 0, thunder: 0 },
      rain: { cloud: 0.95, rain: 0.65, wind: 0.25, mist: 0.35, thunder: 0 },
      storm: { cloud: 1, rain: 1, wind: 1, mist: 0.3, thunder: 1 },
    },
    /** What may follow, and how likely. Mist comes only before dawn, and a storm only out of wind or rain. */
    next: {
      clear: { clear: 3, cloudy: 4, wind: 1.6, mist: 7 },
      cloudy: { clear: 4, wind: 1.6, rain: 4, mist: 5 },
      mist: { clear: 4, cloudy: 2 },
      wind: { clear: 2.4, cloudy: 3, rain: 2.4, storm: 1.5 },
      rain: { clear: 1.4, cloudy: 4, wind: 0.8, storm: 1.5 },
      storm: { rain: 3, cloudy: 1 },
    },
    /** How long each lasts, in hours. */
    hours: { clear: [5, 11], cloudy: [3, 7], mist: [3, 4.5], wind: [3, 6], rain: [3, 7], storm: [2, 3.5] },
    /** One weather takes this long to turn into the next. */
    fadeHours: 1,
    stepHours: 0.05,
    mistFrom: 4.3,
    /** After the first potion, the sky stays as it is for this long. */
    firstChange: 1.5,
    wetFrom: 0.25,
    soakHours: 0.8,
    dryHours: 2.5,
    /** Less wind than this does not reach the fire. */
    gustFrom: 0.3,
    /** From here on the player is told. */
    damp: 0.2,
    windy: 0.4,
    /** For how long the chain of the damper is pointed out, the first time that the wind gets at the fire. */
    chainSeconds: 45,
  },

  /** Room for three bottles in one batch. */
  limits: { measures: 12, water: 12 },

  /**
   * A larger batch, with the same proportions. It behaves as a real scale-up does: there is more to heat and the same fire under it,
   * the same pestle has more to break, and the still has little more surface for much more vinegar. Up to `from` nothing changes.
   */
  batch: {
    most: 3,
    /** So much of the next bottle may be missing, and it still counts. */
    enough: 0.25,
    /** Each further bottle takes this share of the hours of the first. */
    moreHours: 0.35,
    from: 6,
    /** For each further bottle in the pot: how much more heat it loses, and how much later the heat of the iron arrives in it. */
    loss: 0.12,
    lag: 0.27,
    /** What sinks to the bottom of a larger batch turns bitter there. Only this share of the difference burns as well. */
    burns: 0.72,
    /** More in the mortar is ground more slowly, and more in the still comes over more slowly, both by these powers of the amount. */
    grind: 0.7,
    still: 0.25,
    /** A full still has little room above the liquid, and dirt comes over sooner, by this power of the amount. */
    froth: 0.4,
    /** The flame reaches only the lowest part of a full still. So it follows the flame faster than its size would say, by this power of the amount. */
    mass: 0.4,
    /** And at the end of a larger charge there are more dregs, by this power of the amount. */
    dregs: 2.75,
    /** When it runs too fast, a full still spits, and more dirt comes over with it, by this power of the amount. */
    spits: 1.55,
  },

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
    /** A soaked log gives this much less heat until its water is gone, and lets the fire grow this much slower. */
    dampLoss: 0.62,
    dampSlows: 2,
    /** Time for a soaked log to dry on a strong fire. */
    dampSeconds: 16,
    /** How far a full gust moves the fire, and how much of that is left behind a half-closed damper. */
    gustPower: 0.7,
    damperLeaves: 0.18,
    /** Logs set to dry beside the hearth: how many, and how long they take next to a strong fire. */
    dryingLogs: 3,
    dryingSeconds: 24,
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
    distilRate: 0.0225,
    /** A ladle of cold water over the copper head: so much more of the steam turns into drops, for about so many seconds. It cools the still a little as well. */
    coldGain: 0.9,
    coldSeconds: 8,
    coldChills: 1.1,
    carryOver: 0.17,
    carryPower: 1.2,
    /** After this share has come over, the dregs follow. */
    tailsAfter: 0.78,
    tailsStrength: 3.2,
    /** Where the thermometer changes word: warm, dripping, running, rushing. */
    zones: [40, 87.5, 98.5, 101] as const,
  },

  /** The stirring stick. */
  stick: {
    /** Seconds until the brew stands still again once nobody stirs, and until it turns with the stick. */
    fades: 1.1,
    catches: 0.35,
    /** Each further bottle in the pot takes this much of its effect away. */
    larger: 0.08,
  },

  /** Comfrey Balm: wax melts into the brew, and sets again as that cools. */
  balm: {
    /** Wax begins to melt here, and melts quickly there. */
    melts: [58, 70] as Window,
    /** How fast it melts then, per second, and how much faster when it is stirred. */
    meltRate: 0.1,
    meltStirred: 0.8,
    /** One cake is cold, and takes this much heat with it. */
    heatPerCake: 2.6,
    /** Between these it sets: at the first it begins, at the second it is firm. */
    sets: [61, 53] as Window,
    /** Lumps, as a share of what sets while nobody stirs, and for every degree a second that it cools faster than wax likes. */
    lumps: 0.8,
    fast: 0.5,
    gently: 0.82,
    /** What was not firm yet when it was ladled out sets in the bottle, where nobody stirs. */
    inBottle: 0.62,
    /** Warmed up again, the lumps melt, in about so many seconds. */
    forgives: 7,
    /** Stirred while it is thin and hot, it takes in air, and froths. */
    frothFrom: 62,
    froth: 0.0125,
  },

  /** Sleep Cordial: the scent is what brings sleep, and it leaves with the steam. */
  cordial: {
    /** Under the lid less heat is lost, and next to nothing of the scent. */
    lidKeeps: 0.62,
    lidScent: 0.05,
    /** Share of the scent that goes in a second, when it is as warm as that. */
    scent: 0.011,
    scentFrom: [38, 66] as Window,
  },

  /** The settling jar on the bottling table. */
  jar: {
    /** Seconds until most of what floats has sunk, and how much longer that takes in a fuller jar, as a power of the bottles. */
    sinks: 6.5,
    fuller: 0.35,
    /** How fast it tilts, and how fast it comes up again. */
    tilts: 0.42,
    rights: 1.5,
    /** Share of the jar that runs out in a second when it is tilted all the way. */
    runs: 0.2,
    /** What runs faster than this draws the sediment with it: while the jar is full, and when it is nearly empty. */
    clear: [0.105, 0.024] as const,
    nearly: [0.5, 0.92] as Window,
    /** How much it draws, and what lies at the very bottom. */
    draws: 1.1,
    bottom: 0.9,
    deep: 4,
    /** Share of the finest dust that never sinks. */
    stays: 0.45,
    /** So much of it has to be poured off for a full bottle. */
    enough: 0.86,
  },

  /** Iron Gall Ink: iron bites the galls black. */
  ink: {
    /** Pinches of iron that a handful of good galls can bind, once they have given everything. */
    binds: 2,
    /** No two baskets of galls are equally strong. */
    strongest: 0.16,
    /** Seconds until most of a pinch has turned the colour. */
    bites: 3.2,
    /** How much longer that takes in a fuller pot, as a power of the bottles. */
    slower: 0.05,
    /** More than so many loose pinches for one bottle clot, and that clouds it. */
    loose: 1.45,
    fuller: 0.92,
    clots: 0.045,
    /** Share of the iron that clots at the edge of a fuller pot, for each further bottle, however slowly it goes in. */
    edges: 0.008,
    /** From this share of the iron on it is as black as it gets, and from here it turns brown and harsh. */
    black: 0.9,
    harsh: 1.14,
    /** How harsh, for each further part, and how much paler with too little. */
    burns: 1.2,
    pale: 1.15,
  },

  ingredients: {
    willowBark: {
      potion: 'feverDraught',
      liquid: false,
      grindRate: 0.135,
      idealGrind: [0.68, 0.88],
      cleanest: 0.959,
      strict: 0.48,
      cloudAbove: 0.9,
      cloudMax: 0.3,
      cauldron: {
        rate: 0.11,
        refTemp: 82,
        activation: 60_000,
        wholeShare: 0.05,
        finenessPower: 2.5,
        bitterRate: 0.007,
        bitterActivation: 80_000,
        spoilAbove: 93,
        spoilRate: 0.078,
        residue: 0,
        settles: 0.052,
      },
      alembic: { carries: 0.3 },
    },
    woodAsh: {
      potion: 'fieldTonic',
      liquid: false,
      grindRate: 0.16,
      idealGrind: [0.18, 0.45],
      cleanest: 0.947,
      strict: 0.072,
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
        settles: 0.006,
      },
      alembic: { carries: 0.08 },
    },
    vinegar: {
      potion: 'rustRemover',
      liquid: true,
      grindRate: 0,
      idealGrind: [0, 1],
      cleanest: 0.9902,
      strict: 0.72,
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
        residue: 0.66,
        settles: 0,
      },
      alembic: { carries: 1 },
    },
    comfreyRoot: {
      potion: 'comfreyBalm',
      liquid: false,
      grindRate: 0.15,
      idealGrind: [0.24, 0.46],
      cleanest: 0.979,
      strict: 0.24,
      cloudAbove: 0.52,
      cloudMax: 0.5,
      cauldron: {
        rate: 0.085,
        refTemp: 72,
        activation: 48_000,
        wholeShare: 0.05,
        finenessPower: 0.6,
        bitterRate: 0.0008,
        bitterActivation: 60_000,
        spoilAbove: 82,
        spoilRate: 0.07,
        residue: 0,
        settles: 0.03,
      },
      alembic: { carries: 0.05 },
    },
    chamomile: {
      potion: 'sleepCordial',
      liquid: false,
      grindRate: 0.24,
      idealGrind: [0, 0.1],
      cleanest: 0.971,
      strict: 0.4,
      cloudAbove: 0.12,
      cloudMax: 0.42,
      cauldron: {
        rate: 0.06,
        refTemp: 65,
        activation: 45_000,
        wholeShare: 0.94,
        finenessPower: 1,
        bitterRate: 0.0016,
        bitterActivation: 70_000,
        spoilAbove: 76,
        spoilRate: 0.1,
        residue: 0,
        settles: 0.03,
        floats: 0.4,
      },
      alembic: { carries: 0.35 },
    },
    oakGalls: {
      potion: 'ironGallInk',
      liquid: false,
      grindRate: 0.115,
      idealGrind: [0.5, 0.68],
      cleanest: 0.9718,
      strict: 0.28,
      cloudAbove: 0.74,
      cloudMax: 0.42,
      cauldron: {
        rate: 0.085,
        refTemp: 88,
        activation: 60_000,
        wholeShare: 0.06,
        finenessPower: 1.5,
        bitterRate: 0.0013,
        bitterActivation: 60_000,
        spoilAbove: 97.5,
        spoilRate: 0.07,
        residue: 0,
        settles: 0.03,
      },
      alembic: { carries: 0.02 },
    },
  } satisfies Record<IngredientId, IngredientProfile> as Record<IngredientId, IngredientProfile>,

  potions: {
    feverDraught: { ingredient: 'willowBark', vessel: 'cauldron', measures: 3, water: 4, idealTemp: [74, 91], hours: 2 },
    fieldTonic: { ingredient: 'woodAsh', vessel: 'cauldron', measures: 4, water: 3, idealTemp: [97, 102.5], hours: 1.5 },
    rustRemover: { ingredient: 'vinegar', vessel: 'alembic', measures: 4, water: 1, idealTemp: [90, 98.5], hours: 3 },
    comfreyBalm: { ingredient: 'comfreyRoot', vessel: 'cauldron', measures: 3, water: 4, idealTemp: [66, 79], hours: 2, extras: { beeswax: 2 } },
    sleepCordial: { ingredient: 'chamomile', vessel: 'cauldron', measures: 3, water: 4, idealTemp: [58, 71], hours: 2.5, extras: { valerian: 1, honey: 2 } },
    ironGallInk: { ingredient: 'oakGalls', vessel: 'cauldron', measures: 3, water: 3, idealTemp: [82, 95], hours: 3, extras: { gum: 1 } },
  } satisfies Record<PotionId, PotionProfile> as Record<PotionId, PotionProfile>,

  scoring: {
    weights: { strength: 0.4, purity: 0.4, proportions: 0.2 },
    /** Share extracted that scores 0 and 100. */
    potStrength: [0.15, 0.84] as Window,
    stillStrength: [0.08, 0.8] as Window,
    /** From here on it is good, and the game says so. The best moment comes a breath or two later, and that one has to be seen. */
    potReady: 0.82,
    stillReady: 0.775,
    /** The same for the last points of strength. */
    strict: 0.25,
    /** What is not spoiled stays usable: with half of it still clean, purity is worth this much. What scores 100 is different for each ingredient, see `cleanest`. */
    usable: 0.2,
    /** Proportions: free error and falloff, both as a natural log of the ratio. */
    ratioFree: 0.12,
    ratioWidth: 0.45,
    ratioFloor: 0.08,
    /** With no water at all, count this much. */
    minWater: 0.25,
    /** Once this share is burnt, bitter or dirty, the brew is spoiled. The pot shows it with a cloud of smoke, the hints suggest starting again, and the score falls quickly. */
    spoiledFrom: 0.5,
    /** A part of the score at or above this is praised instead of corrected. */
    praiseFrom: 88,
  },

  grades: { fair: 40, good: 60, fine: 80, masterful: 95 },

  /** A request is fulfilled from this quality up. Below it the villager asks again. */
  acceptFrom: 40,
} as const

export type Grade = 'poor' | keyof typeof BALANCE.grades
