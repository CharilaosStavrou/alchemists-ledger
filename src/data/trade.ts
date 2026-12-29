/**
 * Every number behind orders, silver, Bram's counter and the ranks lives here, and nothing else does.
 * How a brew behaves is in balance.ts. What the letters say is in src/i18n/letters.ts.
 *
 * A day begins when the letters come. Prices are in silver pennies, quality is out of 100.
 */
import type { DayPart } from '../sim/day'
import { BALANCE, type ExtraId, type FirstPotionId, type IngredientId, type PotionId, type TaughtId } from './balance'

export type PersonId = 'marta' | 'elsa' | 'bram' | 'tobias' | 'rowan' | 'aldous' | 'lord'
export type RankId = 'apprentice' | 'journeyman' | 'adept' | 'master' | 'grand'
export type RewardId = 'tobias' | 'rowan' | 'hat' | 'aldous' | 'larger' | 'lord' | 'apron' | 'robe'
/** What stands in the workshop for good. The first six are made by Bram, the last three by Tobias. */
export type ThingId = 'mortar' | 'rack' | 'marks' | 'bellows' | 'coil' | 'cauldron' | 'lens' | 'tall' | 'head'
/** Better bottles from Tobias, used up one by one. A plain one costs nothing. */
export type GlassId = 'clearGlass' | 'darkGlass'
/** What is bought by the handful, and used up. The three old ingredients are not among them: they cost nothing. */
export type WareId = Exclude<IngredientId, 'willowBark' | 'woodAsh' | 'vinegar'> | ExtraId
/** Who sells by the handful. */
export type SellerId = 'elsa' | 'marta'

export interface Ware {
  from: SellerId
  /** What it is for. Nobody offers him anything that he could not use. */
  recipe: TaughtId
  /** So much of it is enough for one bottle, and that costs so many pennies. */
  portion: number
  price: number
}

/** What Elsa teaches. */
export interface Lesson {
  recipe: TaughtId
  price: number
  /** The level from which on she offers it. */
  level: number
  /** She only comes to speak of it once this letter has been written. */
  after?: 'aldous21'
}

export interface Letter {
  who: PersonId
  potion: PotionId
  /** How many bottles. Three only once larger orders come, see `rewards`. Until then such a letter asks for two. */
  bottles: 1 | 2 | 3
  /** The least quality that is taken. */
  least: number
  /** Pennies for each bottle that is just good enough. Better ones earn more, see `pay`. */
  price: number
  /** Days until it is late, the day it comes included. */
  days: number
  /** When they would like to have it. Whoever keeps to it earns a little more, and nobody loses anything. */
  wish?: DayPart
  /** It has to stand in the light, and what is in it does not like that. Dark glass earns more. */
  dark?: true
  /** It only comes once this one was answered or put aside, whoever wrote it. */
  after?: string
  /** It belongs to the time before Rowan wears the spectacles, or to the time after. */
  when?: 'before' | 'after'
  /** It tells the story of the two of them, and comes before what else they have to say. */
  tale?: true
  /** A short note without a story, for whoever has told all theirs. It may come again. */
  usual?: true
}

/** The masterpiece for a new rank: one bottle of each of the three old potions, and three villagers who judge them. */
export interface Masterpiece {
  rank: RankId
  least: number
  judges: Record<FirstPotionId, PersonId>
}

const ask = (who: PersonId, potion: PotionId, bottles: 1 | 2 | 3, least: number, price: number, days: number, wish?: DayPart): Letter => ({ who, potion, bottles, least, price, days, ...(wish ? { wish } : {}) })
/** The same, when it has to wait for something. */
const then = (letter: Letter, more: Pick<Letter, 'after' | 'when' | 'tale'>): Letter => ({ ...letter, ...more })
/** It will stand in the light, and what is in it does not like that. */
const dark = (letter: Letter): Letter => ({ ...letter, dark: true })
const usual = (who: PersonId, potion: PotionId, bottles: 1 | 2 | 3, price: number): Letter => ({ who, potion, bottles, least: 45, price, days: 3, usual: true })
const [FEVER, TONIC, RUST, BALM, SLEEP, INK] = ['feverDraught', 'fieldTonic', 'rustRemover', 'comfreyBalm', 'sleepCordial', 'ironGallInk'] as const

/** Each person tells one story after the other, in this order. */
const LETTERS = {
  marta1: ask('marta', FEVER, 1, 40, 5, 2),
  marta2: ask('marta', RUST, 2, 45, 6, 3, 'day'),
  marta3: ask('marta', FEVER, 1, 50, 6, 2, 'evening'),
  marta4: ask('marta', TONIC, 1, 45, 5, 3),
  marta5: ask('marta', FEVER, 2, 50, 6, 3, 'dusk'),
  marta6: ask('marta', RUST, 2, 50, 6, 3),
  marta7: ask('marta', TONIC, 2, 50, 6, 4, 'dawn'),
  marta8: dark(ask('marta', FEVER, 2, 60, 7, 2)),
  marta9: ask('marta', RUST, 1, 70, 11, 3, 'day'),
  marta10: ask('marta', FEVER, 3, 50, 6, 4),
  marta11: ask('marta', TONIC, 3, 50, 6, 5),
  marta12: ask('marta', RUST, 3, 60, 7, 4, 'day'),
  marta13: dark(ask('marta', FEVER, 2, 65, 8, 2, 'dawn')),
  marta14: dark(ask('marta', TONIC, 2, 70, 9, 4)),

  elsa1: ask('elsa', TONIC, 1, 45, 5, 3, 'dawn'),
  elsa2: ask('elsa', FEVER, 1, 50, 6, 2),
  elsa3: ask('elsa', TONIC, 1, 50, 6, 3),
  elsa4: ask('elsa', RUST, 1, 45, 6, 3),
  elsa5: ask('elsa', FEVER, 2, 50, 6, 2, 'evening'),
  elsa6: ask('elsa', TONIC, 1, 60, 9, 3, 'night'),
  elsa7: ask('elsa', TONIC, 2, 50, 6, 4),
  elsa8: ask('elsa', RUST, 2, 50, 6, 3),
  elsa9: dark(ask('elsa', FEVER, 2, 65, 8, 2, 'dusk')),
  elsa10: dark(ask('elsa', TONIC, 1, 76, 13, 3, 'night')),
  elsa11: ask('elsa', FEVER, 3, 55, 6, 4),
  elsa12: ask('elsa', TONIC, 3, 50, 6, 5),
  elsa13: dark(ask('elsa', TONIC, 1, 84, 16, 4, 'night')),
  elsa14: ask('elsa', RUST, 2, 60, 7, 3),

  bram1: ask('bram', RUST, 1, 50, 6, 3),
  bram2: ask('bram', FEVER, 2, 40, 5, 2),
  bram3: ask('bram', RUST, 2, 50, 6, 3),
  bram4: ask('bram', TONIC, 1, 45, 6, 4),
  bram5: ask('bram', RUST, 1, 60, 9, 3, 'day'),
  bram6: ask('bram', FEVER, 1, 50, 6, 2, 'evening'),
  bram7: ask('bram', RUST, 2, 50, 6, 3),
  bram8: ask('bram', TONIC, 1, 60, 9, 3, 'dawn'),
  bram9: ask('bram', RUST, 3, 55, 6, 4),
  bram10: ask('bram', RUST, 1, 76, 13, 3),
  bram11: dark(ask('bram', FEVER, 2, 50, 6, 3, 'evening')),
  bram12: ask('bram', TONIC, 2, 60, 7, 4),
  bram13: ask('bram', RUST, 3, 65, 8, 4),

  tobias1: ask('tobias', RUST, 1, 50, 6, 3, 'day'),
  tobias2: ask('tobias', TONIC, 2, 50, 6, 3),
  tobias3: ask('tobias', FEVER, 1, 50, 6, 2),
  tobias4: then(ask('tobias', RUST, 1, 65, 10, 3), { tale: true }),
  tobias5: ask('tobias', TONIC, 1, 50, 6, 3, 'evening'),
  tobias6: ask('tobias', FEVER, 2, 55, 7, 3),
  tobias7: ask('tobias', RUST, 2, 55, 7, 3),
  tobias8: then(ask('tobias', FEVER, 1, 60, 8, 2, 'dawn'), { tale: true }),
  tobias9: then(ask('tobias', RUST, 1, 76, 13, 3, 'day'), { tale: true }),
  tobias10: ask('tobias', TONIC, 2, 55, 7, 4),
  tobias11: ask('tobias', RUST, 3, 60, 7, 4),
  tobias12: dark(ask('tobias', FEVER, 2, 65, 8, 3)),
  tobias13: then(ask('tobias', RUST, 1, 84, 16, 3, 'day'), { tale: true, after: 'tobias31' }),

  rowan1: ask('rowan', RUST, 1, 50, 6, 3, 'day'),
  rowan2: ask('rowan', FEVER, 1, 50, 6, 2),
  rowan3: ask('rowan', TONIC, 1, 50, 6, 4),
  rowan4: ask('rowan', RUST, 1, 60, 9, 3),
  rowan5: then(ask('rowan', TONIC, 2, 55, 7, 4, 'dawn'), { tale: true }),
  rowan6: ask('rowan', FEVER, 1, 60, 8, 2, 'evening'),
  rowan7: ask('rowan', RUST, 2, 55, 7, 3),
  rowan8: then(ask('rowan', TONIC, 1, 65, 10, 3), { tale: true }),
  rowan9: dark(ask('rowan', FEVER, 2, 60, 7, 3)),
  rowan10: then(ask('rowan', RUST, 1, 70, 12, 3, 'day'), { tale: true, after: 'tobias9' }),
  rowan11: ask('rowan', TONIC, 3, 55, 6, 5),
  rowan12: dark(ask('rowan', FEVER, 2, 65, 8, 2, 'dusk')),

  aldous1: ask('aldous', RUST, 1, 50, 7, 4),
  aldous2: ask('aldous', FEVER, 1, 50, 7, 2, 'night'),
  aldous3: ask('aldous', TONIC, 1, 50, 7, 4),
  aldous4: ask('aldous', RUST, 2, 55, 7, 3),
  aldous5: ask('aldous', FEVER, 1, 60, 9, 2, 'dawn'),
  aldous6: dark(ask('aldous', TONIC, 2, 55, 7, 4)),
  aldous7: ask('aldous', RUST, 1, 70, 12, 3, 'day'),
  aldous8: dark(ask('aldous', FEVER, 2, 60, 7, 3)),
  aldous9: ask('aldous', TONIC, 1, 70, 12, 3, 'dusk'),
  aldous10: ask('aldous', RUST, 3, 60, 7, 4),
  aldous11: ask('aldous', FEVER, 3, 60, 7, 4),
  aldous12: dark(ask('aldous', TONIC, 2, 70, 9, 4)),

  lord1: ask('lord', FEVER, 2, 65, 22, 3, 'dawn'),
  lord2: dark(ask('lord', TONIC, 3, 65, 22, 4, 'night')),
  lord3: ask('lord', RUST, 3, 70, 25, 4, 'day'),
  lord4: ask('lord', FEVER, 3, 70, 25, 3, 'dawn'),
  lord5: dark(ask('lord', TONIC, 2, 76, 30, 4, 'dusk')),
  lord6: ask('lord', RUST, 2, 76, 32, 3, 'night'),

  // Two people, two small glasses, a swan, and a blue that will not come. This leads to a certain morning in the square.
  tobias31: then(ask('tobias', RUST, 1, 55, 8, 3, 'day'), { tale: true, after: 'tobias9' }),
  tobias32: then(ask('tobias', FEVER, 1, 60, 9, 2, 'evening'), { tale: true, after: 'rowan32', when: 'before' }),
  rowan31: then(ask('rowan', FEVER, 1, 55, 8, 2, 'evening'), { tale: true, after: 'rowan10', when: 'before' }),
  rowan32: then(ask('rowan', TONIC, 1, 60, 10, 3), { tale: true, after: 'rowan31', when: 'before' }),
  rowan33: then(ask('rowan', RUST, 1, 60, 10, 3, 'day'), { tale: true, after: 'rowan32', when: 'before' }),
  tobias37: then(ask('tobias', RUST, 1, 50, 8, 3), { after: 'tobias31', when: 'before' }),
  tobias33: then(ask('tobias', TONIC, 1, 50, 7, 3), { when: 'before' }),
  rowan34: then(ask('rowan', RUST, 2, 55, 8, 3), {}),
  tobias38: then(ask('tobias', RUST, 2, 55, 8, 3, 'day'), { when: 'after' }),
  rowan38: then(ask('rowan', TONIC, 2, 60, 9, 4), { when: 'after' }),
  tobias39: then(ask('tobias', FEVER, 1, 60, 9, 2), { when: 'after' }),

  // The recipes of Elsa. Everybody has a second thread of their story for these.
  marta21: ask('marta', BALM, 1, 45, 9, 4),
  marta22: dark(ask('marta', SLEEP, 1, 45, 10, 3, 'dusk')),
  marta23: ask('marta', BALM, 2, 45, 8, 4, 'evening'),
  marta24: ask('marta', SLEEP, 2, 50, 10, 3, 'night'),
  marta25: ask('marta', BALM, 2, 55, 9, 4),
  marta26: dark(ask('marta', SLEEP, 1, 65, 13, 3, 'dusk')),
  marta27: ask('marta', BALM, 3, 60, 9, 5),

  elsa21: ask('elsa', BALM, 1, 45, 9, 4),
  elsa22: ask('elsa', SLEEP, 1, 50, 10, 3, 'night'),
  elsa23: ask('elsa', INK, 1, 50, 12, 4),
  elsa24: dark(ask('elsa', SLEEP, 2, 60, 11, 3, 'dusk')),
  elsa25: ask('elsa', INK, 1, 76, 18, 4, 'night'),

  bram21: ask('bram', BALM, 1, 45, 9, 4),
  bram22: ask('bram', SLEEP, 1, 45, 10, 3, 'night'),
  bram23: ask('bram', BALM, 1, 50, 10, 3, 'evening'),
  bram24: ask('bram', SLEEP, 2, 55, 10, 3, 'dusk'),
  bram25: ask('bram', BALM, 2, 55, 9, 4),
  bram26: ask('bram', SLEEP, 2, 65, 11, 2, 'dusk'),
  bram27: ask('bram', BALM, 3, 60, 9, 5, 'dawn'),

  tobias21: ask('tobias', BALM, 1, 45, 9, 4, 'day'),
  tobias22: then(ask('tobias', SLEEP, 1, 50, 10, 3, 'night'), { after: 'tobias13' }),
  tobias23: then(ask('tobias', INK, 1, 50, 13, 4, 'day'), { after: 'tobias13' }),
  tobias24: then(ask('tobias', BALM, 1, 60, 11, 3), { after: 'tobias13' }),
  tobias25: ask('tobias', INK, 1, 65, 15, 3, 'evening'),
  tobias26: ask('tobias', SLEEP, 2, 65, 11, 3, 'dusk'),
  tobias27: then(ask('tobias', BALM, 2, 60, 10, 4), { after: 'tobias24' }),

  rowan21: then(ask('rowan', BALM, 1, 45, 9, 4), { after: 'rowan10' }),
  rowan22: then(ask('rowan', INK, 1, 45, 12, 4, 'day'), { after: 'rowan10' }),
  rowan23: ask('rowan', SLEEP, 1, 50, 10, 3, 'dusk'),
  rowan24: ask('rowan', BALM, 2, 55, 9, 4),
  rowan25: then(ask('rowan', INK, 2, 60, 12, 4), { after: 'tobias25' }),
  rowan26: ask('rowan', SLEEP, 1, 70, 14, 2, 'night'),
  rowan27: then(ask('rowan', BALM, 1, 76, 15, 4, 'evening'), { after: 'rowan25' }),

  tobias34: then(ask('tobias', BALM, 1, 45, 10, 4), { after: 'tobias8' }),
  tobias35: then(ask('tobias', INK, 1, 50, 13, 4, 'evening'), { after: 'tobias9', when: 'before' }),
  tobias36: then(ask('tobias', SLEEP, 1, 50, 11, 3, 'dusk'), { after: 'tobias13', when: 'before' }),
  rowan35: then(ask('rowan', INK, 1, 50, 13, 4), { after: 'tobias35', when: 'before' }),
  rowan36: then(ask('rowan', SLEEP, 1, 50, 11, 3, 'night'), { after: 'rowan31', when: 'before' }),
  rowan37: then(ask('rowan', BALM, 1, 45, 10, 4, 'day'), { after: 'rowan10' }),
  tobias40: then(ask('tobias', BALM, 1, 55, 11, 3, 'evening'), { when: 'after' }),
  rowan39: then(ask('rowan', BALM, 1, 55, 11, 3, 'night'), { when: 'after' }),
  rowan40: then(ask('rowan', INK, 1, 65, 16, 4), { when: 'after' }),

  aldous21: ask('aldous', INK, 1, 45, 13, 9),
  aldous22: ask('aldous', INK, 2, 50, 12, 4, 'day'),
  aldous23: dark(ask('aldous', SLEEP, 1, 50, 11, 3, 'night')),
  aldous24: ask('aldous', INK, 1, 60, 14, 3),
  aldous25: ask('aldous', BALM, 1, 55, 11, 4),
  aldous26: ask('aldous', INK, 1, 70, 16, 3, 'day'),
  aldous27: dark(ask('aldous', SLEEP, 2, 60, 12, 3, 'dusk')),
  aldous28: ask('aldous', INK, 2, 65, 14, 4),
  aldous29: ask('aldous', BALM, 3, 60, 10, 5, 'dawn'),
  aldous30: ask('aldous', INK, 1, 84, 24, 5, 'day'),

  lord21: dark(ask('lord', SLEEP, 2, 65, 26, 4, 'night')),
  lord22: ask('lord', INK, 2, 70, 30, 4, 'day'),
  lord23: ask('lord', BALM, 2, 76, 32, 4, 'dusk'),

  martaFever: usual('marta', FEVER, 1, 6),
  martaRust: usual('marta', RUST, 2, 6),
  martaTonic: usual('marta', TONIC, 1, 6),
  elsaTonic: usual('elsa', TONIC, 2, 6),
  elsaFever: usual('elsa', FEVER, 2, 6),
  elsaRust: usual('elsa', RUST, 1, 6),
  bramRust: usual('bram', RUST, 2, 6),
  bramFever: usual('bram', FEVER, 1, 6),
  bramTonic: usual('bram', TONIC, 1, 6),
  tobiasRust: usual('tobias', RUST, 1, 7),
  tobiasFever: usual('tobias', FEVER, 1, 7),
  rowanRust: usual('rowan', RUST, 1, 7),
  rowanTonic: usual('rowan', TONIC, 2, 7),
  aldousFever: usual('aldous', FEVER, 2, 7),
  aldousTonic: usual('aldous', TONIC, 1, 7),
  martaSleep: usual('marta', SLEEP, 1, 10),
  martaBalm: usual('marta', BALM, 1, 9),
  elsaInk: usual('elsa', INK, 1, 12),
  bramBalm: usual('bram', BALM, 2, 9),
  tobiasInk: usual('tobias', INK, 1, 13),
  rowanBalm: usual('rowan', BALM, 1, 10),
  rowanSleep: usual('rowan', SLEEP, 1, 11),
  aldousInk: usual('aldous', INK, 2, 12),
} as const satisfies Record<string, Letter>

export type LetterId = keyof typeof LETTERS

export const TRADE = {
  levels: {
    last: 20,
    /** Points for the first step up, and how many more each next one takes. */
    first: 100,
    more: 50,
    /** What the three recipes of Elsa teach on the way is asked for on top, from these levels on. So nobody gets a rank sooner by it. */
    besides: { 4: 150, 5: 200, 6: 300, 7: 400, 8: 450 } as Readonly<Record<number, number>>,
    /** What a bottle brings besides its quality. */
    perfect: 50,
    storm: 25,
    ranks: [
      { id: 'apprentice', from: 1 },
      { id: 'journeyman', from: 4 },
      { id: 'adept', from: 8 },
      { id: 'master', from: 13 },
      { id: 'grand', from: 18 },
    ] as readonly { id: RankId; from: number }[],
    /** What a level brings. From 8 on the points count, and the next phase says what for. */
    rewards: { 2: 'tobias', 3: 'rowan', 4: 'hat', 5: 'aldous', 6: 'larger', 7: 'lord', 8: 'apron', 13: 'robe' } as Readonly<Record<number, RewardId>>,
    masterpieces: [
      { rank: 'journeyman', least: 80, judges: { feverDraught: 'marta', fieldTonic: 'elsa', rustRemover: 'bram' } },
      { rank: 'adept', least: 83, judges: { feverDraught: 'rowan', fieldTonic: 'aldous', rustRemover: 'tobias' } },
      { rank: 'master', least: 87, judges: { feverDraught: 'marta', fieldTonic: 'elsa', rustRemover: 'lord' } },
      { rank: 'grand', least: 90, judges: { feverDraught: 'aldous', fieldTonic: 'elsa', rustRemover: 'bram' } },
    ] as readonly Masterpiece[],
  },

  /** When Rowan wears the spectacles: both have written these, and got so many bottles from him. */
  tale: { who: ['tobias', 'rowan'], last: ['tobias32', 'rowan33'], enough: 6, /** How much sooner than others the two write as long as it is told. */ sooner: 5 } as { who: readonly PersonId[]; last: readonly ('tobias32' | 'rowan33')[]; enough: number; sooner: number },

  mornings: {
    /** The hour the letters come. */
    hour: 6.5,
    /** How many orders are open once they have come. With the hours that a brew takes, three fill a day. */
    open: 3,
    /** Among them is always one that asks for no more than this. */
    easy: 50,
    /** So many days after it was due, an order that nobody has begun is taken back, without a word of blame. */
    patience: 2,
    /** The nobleman is quiet for this many days after a letter. Everybody is grateful. */
    peace: 4,
  },

  pay: {
    /** A bottle of 100 earns this much more than one that is just good enough. */
    better: 0.5,
    /** For keeping to the hour they wished for. */
    wish: 0.4,
    /** What each late day takes off, and what is paid at the very least. */
    late: 0.2,
    floor: 0.5,
    /** The first three letters promised nothing. This comes with the thanks. */
    thanks: 5,
    /** What a finer bottle earns, as a share of the price, and at least a penny for each: clear glass everywhere, dark glass where it is needed. */
    clear: 0.16,
    dark: 0.4,
  },

  /** What Bram makes. Each number is a change to the brewing in balance.ts. None of it is needed for 100. */
  things: {
    /** Quick up to the right grain, and slow to go past it. */
    mortar: { price: 18, before: 1.9, within: 0.5 },
    /** The wood is always dry. It catches and dies down this much faster, so the fire does at once what he wants of it, and gusts take only this share of their usual hold on it. */
    rack: { price: 40, answers: 0.2, gusts: 0.35 },
    /** A second hand on the thermometer shows where the heat will be in this many seconds. */
    marks: { price: 85, ahead: 5 },
    /** One push fills it with so much air, 1 being all it holds. While it blows, heat goes through the iron so much faster, and less of it is left to come late. */
    bellows: { price: 150, push: 1, through: 1.6 },
    /** The still may run this much faster before dirt comes over, and then less of it does. A full still fills the coil as well, and it helps less, by this power of the amount. */
    coil: { price: 280, clean: 1.8, dirt: 0.4, full: 0.55 },
    /** Good heat changes this much slower: down at any time, and up in the last few degrees before the brew would spoil. */
    cauldron: { price: 440, changes: 0.35, near: 6 },
    /** From Tobias. A lens over the mortar: one sees exactly how fine it is, and where the best grind begins and ends. It changes nothing in the bowl. */
    lens: { price: 35 },
    /** A settling jar as tall as an arm. What sinks lies deeper: it may run this much faster, and so much less comes along at the end. */
    tall: { price: 90, clear: 1.35, bottom: 0.45 },
    /** A head of glass on the still. One sees the first drops, and what comes last runs back: the tails begin later, and carry less. */
    head: { price: 160, tails: 0.03, dirt: 0.88 },
  },
  /** Finer bottles: what Tobias asks for one, and how many he gives at once. */
  glass: { clearGlass: { price: 3, count: 3 }, darkGlass: { price: 4, count: 2 } },
  /** As many of each as fit on the shelf. */
  bottles: 24,

  /**
   * What Elsa teaches, and what she and Marta sell. The first recipe comes soon after one has met her, the ink when Brother Aldous has none left.
   * With each lesson comes enough of everything for one bottle, for practice.
   */
  lessons: [
    { recipe: 'comfreyBalm', price: 8, level: 2 },
    { recipe: 'sleepCordial', price: 36, level: 4 },
    { recipe: 'ironGallInk', price: 60, level: 5, after: 'aldous21' },
  ] as readonly Lesson[],
  /** Points for a new recipe. */
  lesson: 150,
  wares: {
    comfreyRoot: { from: 'elsa', recipe: 'comfreyBalm', portion: 3, price: 3 },
    beeswax: { from: 'marta', recipe: 'comfreyBalm', portion: 2, price: 3 },
    chamomile: { from: 'elsa', recipe: 'sleepCordial', portion: 3, price: 3 },
    valerian: { from: 'elsa', recipe: 'sleepCordial', portion: 1, price: 1 },
    honey: { from: 'marta', recipe: 'sleepCordial', portion: 2, price: 3 },
    oakGalls: { from: 'elsa', recipe: 'ironGallInk', portion: 3, price: 4 },
    /** Nobody knows beforehand how many pinches it will be. This is enough for the strongest galls, with one to spare. */
    ironVitriol: { from: 'elsa', recipe: 'ironGallInk', portion: 8, price: 3 },
    gum: { from: 'elsa', recipe: 'ironGallInk', portion: 1, price: 2 },
  } satisfies Record<WareId, Ware> as Readonly<Record<WareId, Ware>>,
  /** So much of one ware fits on the shelf. */
  shelf: 60,

  letters: LETTERS as Readonly<Record<LetterId, Letter>>,
} as const

export const PEOPLE: readonly PersonId[] = ['marta', 'elsa', 'bram', 'tobias', 'rowan', 'aldous', 'lord']
export const THINGS = Object.keys(TRADE.things) as ThingId[]
/** Who made it. */
export const madeBy = (id: ThingId): 'bram' | 'tobias' => (id === 'lens' || id === 'tall' || id === 'head' ? 'tobias' : 'bram')
export const thingsOf = (who: 'bram' | 'tobias'): ThingId[] => THINGS.filter((id) => madeBy(id) === who)
export const GLASS = Object.keys(TRADE.glass) as GlassId[]
export const LETTER_IDS = Object.keys(LETTERS) as LetterId[]
export const WARES = Object.keys(TRADE.wares) as WareId[]
/** Everything that one bottle of a recipe needs. */
export const needsOf = (recipe: TaughtId): WareId[] => WARES.filter((id) => TRADE.wares[id].recipe === recipe)
/** What the things for one bottle cost, all together. */
export const costOf = (recipe: TaughtId): number => needsOf(recipe).reduce((sum, id) => sum + TRADE.wares[id].price, 0)
/** How much of it one bottle takes, as the recipe says. */
export const measureOf = (id: WareId): number => {
  const recipe = BALANCE.potions[TRADE.wares[id].recipe]
  return id === recipe.ingredient ? recipe.measures : (recipe.extras?.[id as ExtraId] ?? TRADE.wares[id].portion)
}
