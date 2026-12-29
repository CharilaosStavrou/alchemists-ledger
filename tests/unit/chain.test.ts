import { beforeEach, describe, expect, it } from 'vitest'
import { BALANCE } from '../../src/data/balance'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld, type Weather } from '../../src/sim/weather'
import { advanceBrewery, pointsToChain, potTurnDamper, useGame } from '../../src/state/game'

/** A fire is burning, and the weather is this. */
function under(weather: Weather, station: 'cauldron' | null, fire = 0.7): void {
  const brewery = newBrewery()
  const world = { ...newWorld(30), weather, before: weather, begun: true, since: 0, until: 1e6 }
  useGame.setState({ phase: 'play', station, ledger: null, settingsOpen: false, result: null, reply: null, closing: 'no', rest: null, hand: null, world, brewery: { ...brewery, cauldron: { ...brewery.cauldron, water: 4, fuel: 3, fire, temp: 80 } } })
}
const points = () => pointsToChain(useGame.getState())

describe('the chain of the damper', () => {
  beforeEach(() => under('wind', 'cauldron'))

  it('is pointed out when the wind gets at a burning fire, there and from across the room', () => {
    expect(points()).toBe(true)
    under('storm', null)
    expect(points()).toBe(true)
  })

  it('is left alone when there is no wind, or no fire', () => {
    for (const calm of ['clear', 'cloudy', 'mist', 'rain'] as const) {
      under(calm, 'cauldron')
      expect(points(), calm).toBe(false)
    }
    under('wind', 'cauldron', 0)
    expect(points()).toBe(false)
  })

  it('is never pointed out again once it was pulled', () => {
    potTurnDamper()
    expect(useGame.getState().brewery.cauldron.damper).toBe(true)
    expect(points()).toBe(false)
    potTurnDamper()
    expect(useGame.getState().brewery.cauldron.damper).toBeUndefined()
    expect(points()).toBe(false)
  })

  it('is not pointed out for ever to someone who looks at it and does not want it', () => {
    let shown = 0
    for (; points() && shown < 500; shown += BALANCE.clock.step) advanceBrewery(1, {})
    expect(shown).toBeGreaterThan(BALANCE.weather.chainSeconds * 0.8)
    expect(shown).toBeLessThan(BALANCE.weather.chainSeconds * 1.2)
  })

  it('waits for someone who was busy elsewhere', () => {
    under('wind', null)
    for (let t = 0; t < BALANCE.weather.chainSeconds * 2; t += BALANCE.clock.step) advanceBrewery(1, {})
    expect(useGame.getState().world.chain ?? 0).toBe(0)
  })
})
