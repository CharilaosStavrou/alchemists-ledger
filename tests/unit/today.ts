/** Whole brews, played by rule. Their results in still, dry air were written down before there was any weather, in tests/unit/today.json. */
import { addWater, emptyCauldron, pumpBellows, removeLog, takeBrew } from '../../src/sim/cauldron'
import { newBrewery, stepBrewery, type Brewery } from '../../src/sim/brewery'
import { stepAlembic, takeBrew as takeStill } from '../../src/sim/alembic'
import { scoreBrew } from '../../src/sim/scoring'
import { portion, potWith, runPot, runStill, STEP, stillWith, tendPot, tendStill } from './helpers'

/** By the clock, as they were brewed then. What counts as careful has changed since, but the pot has not. The still runs a little quicker. */
const fever = (fineness = 0.78) => takeBrew(runPot(potWith(portion('willowBark', 3, fineness), 4), 60, tendPot(78, 86))).brew!
const tonic = (fineness = 0.32) => takeBrew(runPot(potWith(portion('woodAsh', 4, fineness), 3), 75, tendPot(99, 101.5))).brew!
function rust() {
  let s = stillWith(portion('vinegar', 4), 1)
  for (let t = 0; t < 200 && s.collected < 0.68; t += STEP) s = stepAlembic(tendStill(s, t), STEP)
  return takeStill(s).brew!
}

export function playToday() {
  const pumped = runPot(pumpBellows(potWith(portion('woodAsh', 4, 0.3), 3, 5)), 47)
  const cooled = runPot(addWater(removeLog(runPot(potWith(portion('willowBark', 3, 0.7), 4, 4), 33))), 41)
  let whole: Brewery = { ...newBrewery(), mortar: portion('willowBark', 3), cauldron: potWith(portion('willowBark', 2, 0.5), 3, 3), alembic: stillWith(portion('vinegar', 4), 1, 0.7) }
  for (let i = 0; i < 1500; i++) whole = stepBrewery(whole, i % 90 < 45 ? { pestle: 1 } : {}, STEP)
  const brews = [fever(), fever(0.5), tonic(), tonic(0.7), rust(), takeBrew(pumped).brew!]
  return {
    empty: runPot(emptyCauldron(), 10),
    pumped,
    cooled,
    tended: runPot(potWith(portion('woodAsh', 4, 0.3), 3), 90, tendPot(99, 101.5)),
    still: runStill(stillWith(portion('vinegar', 4), 1), 80, tendStill),
    whole,
    brews,
    scores: brews.map(scoreBrew),
  }
}
