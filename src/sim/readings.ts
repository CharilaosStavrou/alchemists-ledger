/** What the player can see of a brew, worked out from the simulation. No graphics here. */
import { BALANCE } from '../data/balance'
import { clamp, ramp, smooth } from './maths'
import type { AlembicState, CauldronState } from './types'

export type HeatZone = 'cold' | 'warm' | 'simmer' | 'boil' | 'fierce'
export const HEAT_ZONES: readonly HeatZone[] = ['cold', 'warm', 'simmer', 'boil', 'fierce']

export function heatZone(temp: number, edges: readonly number[]): HeatZone {
  return HEAT_ZONES[edges.filter((edge) => temp >= edge).length]!
}

export interface BrewLook {
  /** 0 clear water, 1 full recipe colour. */
  tint: number
  /** 0 clean, 1 brown and murky. */
  murk: number
  /** 0 clear, 1 milky with dust. */
  cloud: number
}

export function potLook(s: CauldronState): BrewLook {
  const full = BALANCE.scoring.potStrength[1]
  return { tint: clamp(s.extracted / full), murk: clamp((1 - (1 - s.scorched) * (1 - s.bitter)) * 1.6), cloud: clamp(s.cloud * 1.8) }
}

/** The colour in the receiving flask. */
export function stillLook(s: AlembicState): BrewLook {
  return { tint: 1, murk: s.collected > 0 ? clamp((s.impurity / s.collected - 0.02) * 2.2) : 0, cloud: 0 }
}

/** 0 still, 1 rolling boil. */
export const bubbling = (temp: number): number => smooth(temp, 62, 101)
/** 0 none, 1 thick. */
export const steaming = (temp: number): number => ramp(temp, 45, 101)
