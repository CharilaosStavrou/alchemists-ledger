import { BALANCE, type IngredientId, type PotionId } from '../data/balance'
import type { Brewery } from '../sim/brewery'
import { BARE, gearOf } from '../sim/gear'
import { cleanRate, contents, RUSHED } from '../sim/alembic'
import { partOf } from '../sim/day'
import type { World } from '../sim/weather'
import type { Trade } from '../trade/trade'
import type { StationId } from '../world/layout'
import type { Hand } from './hand'
import { nextOpenRequest, requestsRead, type Progress } from './progress'

export type HintId =
  | 'readRequests'
  | 'takeIngredient'
  | 'goGrind'
  | 'keepGrinding'
  | 'groundEnough'
  | 'groundTooFine'
  | 'goCauldron'
  | 'addWater'
  | 'lightFire'
  | 'tendPot'
  | 'potTooHot'
  | 'potReady'
  | 'potSpoiled'
  | 'goAlembic'
  | 'stillWater'
  | 'lightFlame'
  | 'tendStill'
  | 'stillTooFast'
  | 'stillReady'
  | 'stillSpoiled'
  | 'wrongVessel'
  | 'goBottle'
  | 'goDeliver'
  | 'readOrders'
  | 'restForLetters'

export interface Hint {
  id: HintId
  station: StationId
  potion: PotionId
}

export interface GuideContext {
  progress: Progress
  hand: Hand
  brewery: Brewery
  trade?: Trade
  world?: World
}

const potionOf = (i: IngredientId): PotionId => BALANCE.ingredients[i].potion

/**
 * After the first three he knows how to brew. Only two things are still said: that letters have come, and that there will be
 * new ones in the morning when everything is done. Nobody is told so while he is still busy with something.
 */
function letterHint({ hand, brewery, trade, world }: GuideContext): Hint | null {
  if (!trade || !world) return null
  const hint = (id: HintId, station: StationId): Hint => ({ id, station, potion: 'feverDraught' })
  if (trade.unread) return hint('readOrders', 'desk')
  const busy = hand !== null || brewery.mortar !== null || brewery.cauldron.charge !== null || brewery.alembic.charge !== null
  if (busy || trade.open.length > 0 || trade.work) return null
  // The closing has just said it. So before the very first letters it is only repeated once the day is nearly over.
  return trade.day !== null || !['dawn', 'day'].includes(partOf(world.time)) ? hint('restForLetters', 'fireside') : null
}

/** The one next useful thing to do, or null when the player no longer needs help. */
export function nextHint(context: GuideContext): Hint | null {
  const { progress, hand, brewery } = context
  const gear = context.trade ? gearOf(context.trade.owned) : BARE
  const open = nextOpenRequest(progress)
  if (!open) return letterHint(context)
  const hint = (id: HintId, station: StationId, potion: PotionId = open): Hint => ({ id, station, potion })

  if (!requestsRead(progress)) return hint('readRequests', 'desk')
  if (hand?.kind === 'bottle') return hint('goDeliver', 'delivery', hand.report.potion)
  if (hand?.kind === 'brew') return hint('goBottle', 'bottling', potionOf(hand.brew.ingredient))

  const { cauldron: pot, alembic: still, mortar } = brewery

  if (pot.charge) {
    const potion = potionOf(pot.charge.ingredient)
    const recipe = BALANCE.potions[potion]
    if (recipe.vessel !== 'cauldron') return hint('wrongVessel', 'cauldron', potion)
    if (1 - (1 - pot.scorched) * (1 - pot.bitter) > BALANCE.scoring.spoiledFrom) return hint('potSpoiled', 'cauldron', potion)
    if (pot.extracted >= BALANCE.scoring.potReady) return hint('potReady', 'cauldron', potion)
    if (pot.water < recipe.water) return hint('addWater', 'cauldron', potion)
    if (pot.temp > BALANCE.ingredients[pot.charge.ingredient].cauldron.spoilAbove) return hint('potTooHot', 'cauldron', potion)
    if (pot.fuel < 0.6 && pot.temp < recipe.idealTemp[0]) return hint('lightFire', 'cauldron', potion)
    return hint('tendPot', 'cauldron', potion)
  }

  if (still.charge) {
    const potion = potionOf(still.charge.ingredient)
    const recipe = BALANCE.potions[potion]
    if (recipe.vessel !== 'alembic') return hint('wrongVessel', 'alembic', potion)
    if (still.impurity > BALANCE.scoring.spoiledFrom * still.collected && still.collected > 0.15) return hint('stillSpoiled', 'alembic', potion)
    if (still.collected >= BALANCE.scoring.stillReady) return hint('stillReady', 'alembic', potion)
    if (still.water < recipe.water && still.collected === 0) return hint('stillWater', 'alembic', potion)
    if (still.vapour > RUSHED * cleanRate(gear, contents(still))) return hint('stillTooFast', 'alembic', potion)
    if (still.flame === 0) return hint('lightFlame', 'alembic', potion)
    return hint('tendStill', 'alembic', potion)
  }

  if (hand?.kind === 'ingredient') {
    const { ingredient, fineness } = hand.portion
    const potion = potionOf(ingredient)
    if (BALANCE.potions[potion].vessel === 'alembic') return hint('goAlembic', 'alembic', potion)
    return fineness < BALANCE.ingredients[ingredient].idealGrind[0] ? hint('goGrind', 'mortar', potion) : hint('goCauldron', 'cauldron', potion)
  }

  if (mortar) {
    const { idealGrind, cloudAbove } = BALANCE.ingredients[mortar.ingredient]
    const potion = potionOf(mortar.ingredient)
    if (mortar.fineness < idealGrind[0]) return hint('keepGrinding', 'mortar', potion)
    return hint(mortar.fineness > cloudAbove ? 'groundTooFine' : 'groundEnough', 'mortar', potion)
  }

  return hint('takeIngredient', 'shelf')
}
