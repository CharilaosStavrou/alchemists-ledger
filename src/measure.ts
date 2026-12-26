/**
 * `?corner` opens the game in front of the lit hearth, always at the same spot with the same brew,
 * so that two measurements can be compared. Nothing is saved.
 */
import { useGame } from './state/game'
import { readRequests } from './state/progress'
import { useLoading } from './world/art/progress'
import { placePlayer } from './world/runtime'

// A borrowed evening: the player's own save stays as it is.
Storage.prototype.setItem = () => {}

const record = { seconds: 0, hotSeconds: 0, peak: 0, heatSum: 0 }

function light(): void {
  useGame.setState((s) => ({
    brewery: { ...s.brewery, cauldron: { ...s.brewery.cauldron, water: 4, charge: { ingredient: 'willowBark', measures: 3, fineness: 0.55 }, fuel: 3.4, fire: 0.85, temp: 91, ironTemp: 112, extracted: 0.7, record } },
  }))
}

const stop = useLoading.subscribe(({ art }) => {
  if (!art) return
  stop()
  useGame.setState((s) => ({ phase: 'play', progress: readRequests(s.progress) }))
  placePlayer({ x: 0.55, z: -1.35, yaw: 0.16 })
  light()
  setInterval(light, 15_000)
})
