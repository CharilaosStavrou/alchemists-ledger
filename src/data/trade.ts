/**
 * Every number behind orders, silver, Bram's counter and the ranks lives here, and nothing else does.
 * How a brew behaves is in balance.ts. What the letters say is in src/i18n/letters.ts.
 *
 * A day begins when the letters come. Prices are in silver pennies, quality is out of 100.
 */
import type { DayPart } from '../sim/day'
import type { PotionId } from './balance'

export type PersonId = 'marta' | 'elsa' | 'bram' | 'tobias' | 'rowan' | 'aldous' | 'lord'
export type RankId = 'apprentice' | 'journeyman' | 'adept' | 'master' | 'grand'
export type RewardId = 'tobias' | 'rowan' | 'hat' | 'aldous' | 'larger' | 'lord'
export type ThingId = 'mortar' | 'rack' | 'marks' | 'bellows' | 'coil' | 'cauldron'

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
  /** A short note without a story, for whoever has told all theirs. It may come again. */
  usual?: true
}

/** The masterpiece for a new rank: one bottle of each potion, and three villagers who judge them. */
export interface Masterpiece {
  rank: RankId
  least: number
  judges: Record<PotionId, PersonId>
}

const ask = (who: PersonId, potion: PotionId, bottles: 1 | 2 | 3, least: number, price: number, days: number, wish?: DayPart): Letter => ({ who, potion, bottles, least, price, days, ...(wish ? { wish } : {}) })
const usual = (who: PersonId, potion: PotionId, bottles: 1 | 2 | 3, price: number): Letter => ({ who, potion, bottles, least: 45, price, days: 3, usual: true })
const [FEVER, TONIC, RUST] = ['feverDraught', 'fieldTonic', 'rustRemover'] as const

/** Each person tells one story after the other, in this order. */
const LETTERS = {
  marta1: ask('marta', FEVER, 1, 40, 5, 2),
  marta2: ask('marta', RUST, 2, 45, 6, 3, 'day'),
  marta3: ask('marta', FEVER, 1, 50, 6, 2, 'evening'),
  marta4: ask('marta', TONIC, 1, 45, 5, 3),
  marta5: ask('marta', FEVER, 2, 50, 6, 3, 'dusk'),
  marta6: ask('marta', RUST, 2, 50, 6, 3),
  marta7: ask('marta', TONIC, 2, 50, 6, 4, 'dawn'),
  marta8: ask('marta', FEVER, 2, 60, 7, 2),
  marta9: ask('marta', RUST, 1, 70, 11, 3, 'day'),
  marta10: ask('marta', FEVER, 3, 50, 6, 4),
  marta11: ask('marta', TONIC, 3, 50, 6, 5),
  marta12: ask('marta', RUST, 3, 60, 7, 4, 'day'),
  marta13: ask('marta', FEVER, 2, 65, 8, 2, 'dawn'),
  marta14: ask('marta', TONIC, 2, 70, 9, 4),

  elsa1: ask('elsa', TONIC, 1, 45, 5, 3, 'dawn'),
  elsa2: ask('elsa', FEVER, 1, 50, 6, 2),
  elsa3: ask('elsa', TONIC, 1, 50, 6, 3),
  elsa4: ask('elsa', RUST, 1, 45, 6, 3),
  elsa5: ask('elsa', FEVER, 2, 50, 6, 2, 'evening'),
  elsa6: ask('elsa', TONIC, 1, 60, 9, 3, 'night'),
  elsa7: ask('elsa', TONIC, 2, 50, 6, 4),
  elsa8: ask('elsa', RUST, 2, 50, 6, 3),
  elsa9: ask('elsa', FEVER, 2, 65, 8, 2, 'dusk'),
  elsa10: ask('elsa', TONIC, 1, 76, 13, 3, 'night'),
  elsa11: ask('elsa', FEVER, 3, 55, 6, 4),
  elsa12: ask('elsa', TONIC, 3, 50, 6, 5),
  elsa13: ask('elsa', TONIC, 1, 84, 16, 4, 'night'),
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
  bram11: ask('bram', FEVER, 2, 50, 6, 3, 'evening'),
  bram12: ask('bram', TONIC, 2, 60, 7, 4),
  bram13: ask('bram', RUST, 3, 65, 8, 4),

  tobias1: ask('tobias', RUST, 1, 50, 6, 3, 'day'),
  tobias2: ask('tobias', TONIC, 2, 50, 6, 3),
  tobias3: ask('tobias', FEVER, 1, 50, 6, 2),
  tobias4: ask('tobias', RUST, 1, 65, 10, 3),
  tobias5: ask('tobias', TONIC, 1, 50, 6, 3, 'evening'),
  tobias6: ask('tobias', FEVER, 2, 55, 7, 3),
  tobias7: ask('tobias', RUST, 2, 55, 7, 3),
  tobias8: ask('tobias', FEVER, 1, 60, 8, 2, 'dawn'),
  tobias9: ask('tobias', RUST, 1, 76, 13, 3, 'day'),
  tobias10: ask('tobias', TONIC, 2, 55, 7, 4),
  tobias11: ask('tobias', RUST, 3, 60, 7, 4),
  tobias12: ask('tobias', FEVER, 2, 65, 8, 3),
  tobias13: ask('tobias', RUST, 1, 84, 16, 3, 'day'),

  rowan1: ask('rowan', RUST, 1, 50, 6, 3, 'day'),
  rowan2: ask('rowan', FEVER, 1, 50, 6, 2),
  rowan3: ask('rowan', TONIC, 1, 50, 6, 4),
  rowan4: ask('rowan', RUST, 1, 60, 9, 3),
  rowan5: ask('rowan', TONIC, 2, 55, 7, 4, 'dawn'),
  rowan6: ask('rowan', FEVER, 1, 60, 8, 2, 'evening'),
  rowan7: ask('rowan', RUST, 2, 55, 7, 3),
  rowan8: ask('rowan', TONIC, 1, 65, 10, 3),
  rowan9: ask('rowan', FEVER, 2, 60, 7, 3),
  rowan10: ask('rowan', RUST, 1, 70, 12, 3, 'day'),
  rowan11: ask('rowan', TONIC, 3, 55, 6, 5),
  rowan12: ask('rowan', FEVER, 2, 65, 8, 2, 'dusk'),

  aldous1: ask('aldous', RUST, 1, 50, 7, 4),
  aldous2: ask('aldous', FEVER, 1, 50, 7, 2, 'night'),
  aldous3: ask('aldous', TONIC, 1, 50, 7, 4),
  aldous4: ask('aldous', RUST, 2, 55, 7, 3),
  aldous5: ask('aldous', FEVER, 1, 60, 9, 2, 'dawn'),
  aldous6: ask('aldous', TONIC, 2, 55, 7, 4),
  aldous7: ask('aldous', RUST, 1, 70, 12, 3, 'day'),
  aldous8: ask('aldous', FEVER, 2, 60, 7, 3),
  aldous9: ask('aldous', TONIC, 1, 70, 12, 3, 'dusk'),
  aldous10: ask('aldous', RUST, 3, 60, 7, 4),
  aldous11: ask('aldous', FEVER, 3, 60, 7, 4),
  aldous12: ask('aldous', TONIC, 2, 70, 9, 4),

  lord1: ask('lord', FEVER, 2, 65, 22, 3, 'dawn'),
  lord2: ask('lord', TONIC, 3, 65, 22, 4, 'night'),
  lord3: ask('lord', RUST, 3, 70, 25, 4, 'day'),
  lord4: ask('lord', FEVER, 3, 70, 25, 3, 'dawn'),
  lord5: ask('lord', TONIC, 2, 76, 30, 4, 'dusk'),
  lord6: ask('lord', RUST, 2, 76, 32, 3, 'night'),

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
} as const satisfies Record<string, Letter>

export type LetterId = keyof typeof LETTERS

export const TRADE = {
  levels: {
    last: 20,
    /** Points for the first step up, and how many more each next one takes. */
    first: 100,
    more: 50,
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
    rewards: { 2: 'tobias', 3: 'rowan', 4: 'hat', 5: 'aldous', 6: 'larger', 7: 'lord' } as Readonly<Record<number, RewardId>>,
    masterpieces: [
      { rank: 'journeyman', least: 80, judges: { feverDraught: 'marta', fieldTonic: 'elsa', rustRemover: 'bram' } },
      { rank: 'adept', least: 83, judges: { feverDraught: 'rowan', fieldTonic: 'aldous', rustRemover: 'tobias' } },
      { rank: 'master', least: 87, judges: { feverDraught: 'marta', fieldTonic: 'elsa', rustRemover: 'lord' } },
      { rank: 'grand', least: 90, judges: { feverDraught: 'aldous', fieldTonic: 'elsa', rustRemover: 'bram' } },
    ] as readonly Masterpiece[],
  },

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
    coil: { price: 250, clean: 1.8, dirt: 0.4, full: 0.55 },
    /** Good heat changes this much slower: down at any time, and up in the last few degrees before the brew would spoil. */
    cauldron: { price: 380, changes: 0.35, near: 6 },
  },

  letters: LETTERS as Readonly<Record<LetterId, Letter>>,
} as const

export const PEOPLE: readonly PersonId[] = ['marta', 'elsa', 'bram', 'tobias', 'rowan', 'aldous', 'lord']
export const THINGS = Object.keys(TRADE.things) as ThingId[]
export const LETTER_IDS = Object.keys(LETTERS) as LetterId[]
