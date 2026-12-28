import { BALANCE, type ExtraId, type IngredientId, isTaught, type PotionId } from '../data/balance'
import type { Brewery } from '../sim/brewery'
import { BARE, gearOf } from '../sim/gear'
import { cleanRate, contents, RUSHED } from '../sim/alembic'
import { ironLoose, ironShare, mustSettle } from '../sim/craft'
import { partOf } from '../sim/day'
import type { World } from '../sim/weather'
import { stockOf, type Trade } from '../trade/trade'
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
  | 'addWax'
  | 'meltWax'
  | 'letItCool'
  | 'stirNow'
  | 'tooFast'
  | 'balmReady'
  | 'addHerbs'
  | 'lidOn'
  | 'cordialReady'
  | 'toTheJar'
  | 'letItSettle'
  | 'pourOff'
  | 'addIron'
  | 'waitForIron'
  | 'inkReady'
  | 'addGum'
  | 'tooMuchIron'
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

/** What is worth a warning to everybody, however long he has been brewing: something is about to be lost, or lost already. */
export const WARNINGS: readonly HintId[] = ['potTooHot', 'potSpoiled', 'stillTooFast', 'stillSpoiled', 'wrongVessel', 'tooMuchIron']

type Pot = Brewery['cauldron']
/** So much cooler every second is more than wax likes, and he can still do something about it. */
const coolsFast = (pot: Pot): boolean => pot.temp < BALANCE.balm.sets[0] && pot.fuel < 0.3 && pot.temp - pot.ironTemp > 1

/** The recipes of Elsa, step by step, for whoever makes one for the first time. `null` when only the fire matters now. */
function craftHint(pot: Pot, trade: Trade | undefined): HintId | null {
  const { craft, charge } = pot
  if (!craft || !charge) return null
  const { potion } = BALANCE.ingredients[charge.ingredient]
  const drawn = pot.extracted >= BALANCE.scoring.potReady
  const recipe = BALANCE.potions[potion]
  const warm = pot.temp >= recipe.idealTemp[0]
  const bottles = Math.max(1, Math.round(charge.measures / recipe.measures))
  /** There is less of it in the pot than the recipe says. When the shelf is empty, he hears no more of it than that it was needed. */
  const short = (id: ExtraId): boolean => {
    const added = craft.added[id] ?? 0
    return added < (recipe.extras?.[id] ?? 0) * bottles && (added === 0 || !trade || stockOf(trade, id) > 0)
  }
  if (potion === 'comfreyBalm') {
    if (short('beeswax')) return warm || craft.added.beeswax ? 'addWax' : null
    if (craft.set > 0.96) return 'balmReady'
    if (pot.temp < BALANCE.balm.sets[0] + 1 && craft.melted > 0.9) return (pot.stir ?? 0) > 0.5 && coolsFast(pot) ? 'tooFast' : 'stirNow'
    if (drawn) return craft.melted < 0.97 ? 'meltWax' : 'letItCool'
    return null
  }
  if (potion === 'sleepCordial') {
    if (short('valerian') || short('honey')) return 'addHerbs'
    if (!pot.lid) return 'lidOn'
    return drawn ? 'cordialReady' : null
  }
  if (!drawn) return null
  const share = ironShare(pot)
  if (share > BALANCE.ink.harsh + 0.12) return 'tooMuchIron'
  if (ironLoose(craft) > 0.35) return 'waitForIron'
  if (share < BALANCE.ink.black) return 'addIron'
  return short('gum') ? 'addGum' : 'inkReady'
}

/** What the brew in the pot or in the still needs now. */
function vesselHint({ brewery: { cauldron: pot, alembic: still }, trade, progress }: GuideContext, first: boolean): Hint | null {
  const gear = trade ? gearOf(trade.owned) : BARE
  const hint = (id: HintId, station: StationId, potion: PotionId): Hint => ({ id, station, potion })
  if (pot.charge) {
    const potion = potionOf(pot.charge.ingredient)
    const recipe = BALANCE.potions[potion]
    // Whatever he makes for the first time he is still learning.
    const learning = first || (isTaught(potion) && progress.notes[potion].brewed === 0)
    if (recipe.vessel !== 'cauldron') return hint('wrongVessel', 'cauldron', potion)
    if (1 - (1 - pot.scorched) * (1 - pot.bitter) > BALANCE.scoring.spoiledFrom) return hint('potSpoiled', 'cauldron', potion)
    const tooHot = pot.temp > BALANCE.ingredients[pot.charge.ingredient].cauldron.spoilAbove
    // Whoever is learning hears that it is ready, and then the heat does not matter any more. Everybody else sees that for himself.
    if (learning && !pot.craft && pot.extracted >= BALANCE.scoring.potReady) return hint('potReady', 'cauldron', potion)
    if (learning && pot.water < recipe.water) return hint('addWater', 'cauldron', potion)
    if (tooHot) return hint('potTooHot', 'cauldron', potion)
    if (pot.craft && ironShare(pot) > BALANCE.ink.harsh + 0.12) return hint('tooMuchIron', 'cauldron', potion)
    const step = learning ? craftHint(pot, trade) : null
    if (step) return hint(step, 'cauldron', potion)
    if (pot.fuel < 0.6 && pot.temp < recipe.idealTemp[0]) return hint('lightFire', 'cauldron', potion)
    return hint('tendPot', 'cauldron', potion)
  }
  if (still.charge) {
    const potion = potionOf(still.charge.ingredient)
    const recipe = BALANCE.potions[potion]
    const learning = first
    if (recipe.vessel !== 'alembic') return hint('wrongVessel', 'alembic', potion)
    if (still.impurity > BALANCE.scoring.spoiledFrom * still.collected && still.collected > 0.15) return hint('stillSpoiled', 'alembic', potion)
    if (learning && still.collected >= BALANCE.scoring.stillReady) return hint('stillReady', 'alembic', potion)
    if (still.water < recipe.water && still.collected === 0) return hint('stillWater', 'alembic', potion)
    if (still.vapour > RUSHED * cleanRate(gear, contents(still))) return hint('stillTooFast', 'alembic', potion)
    if (still.flame === 0) return hint('lightFlame', 'alembic', potion)
    return hint('tendStill', 'alembic', potion)
  }
  return null
}

/** Along the way of a recipe that he makes for the first time, from the shelf to the cork. */
function lessonHint({ progress, hand, brewery }: GuideContext, vessel: Hint | null): Hint | null {
  const fresh = (i: IngredientId): PotionId | null => (isTaught(potionOf(i)) && progress.notes[potionOf(i)].brewed === 0 ? potionOf(i) : null)
  if (hand?.kind === 'brew') {
    const potion = fresh(hand.brew.ingredient)
    return potion && { id: mustSettle(hand.brew) ? 'toTheJar' : 'goBottle', station: 'bottling', potion }
  }
  if (hand?.kind === 'ingredient') {
    const { ingredient, fineness } = hand.portion
    const potion = fresh(ingredient)
    if (!potion) return null
    return fineness < BALANCE.ingredients[ingredient].idealGrind[0] ? { id: 'goGrind', station: 'mortar', potion } : { id: 'goCauldron', station: 'cauldron', potion }
  }
  if (brewery.mortar) {
    const { idealGrind, cloudAbove } = BALANCE.ingredients[brewery.mortar.ingredient]
    const potion = fresh(brewery.mortar.ingredient)
    if (potion) return { id: brewery.mortar.fineness < idealGrind[0] ? 'keepGrinding' : brewery.mortar.fineness > cloudAbove ? 'groundTooFine' : 'groundEnough', station: 'mortar', potion }
  }
  if (vessel && isTaught(vessel.potion)) return progress.notes[vessel.potion].brewed === 0 ? vessel : null
  if (!brewery.jar) return null
  const potion = fresh(brewery.jar.brew.ingredient)
  return potion && { id: brewery.jar.settled > 0.93 ? 'pourOff' : 'letItSettle', station: 'bottling', potion }
}

/** The one next useful thing to do, or null when the player no longer needs help. */
export function nextHint(context: GuideContext): Hint | null {
  const { progress, hand, brewery } = context
  const open = nextOpenRequest(progress)
  const vessel = vesselHint(context, open !== null)
  if (!open) return vessel && WARNINGS.includes(vessel.id) ? vessel : (lessonHint(context, vessel) ?? letterHint(context))
  const hint = (id: HintId, station: StationId, potion: PotionId = open): Hint => ({ id, station, potion })

  if (!requestsRead(progress)) return hint('readRequests', 'desk')
  if (hand?.kind === 'bottle') return hint('goDeliver', 'delivery', hand.report.potion)
  if (hand?.kind === 'brew') return hint('goBottle', 'bottling', potionOf(hand.brew.ingredient))
  if (vessel) return vessel
  const { mortar } = brewery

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
