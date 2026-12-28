import { expect, test } from '@playwright/test'
import { type Busy, PLACE_OF, SPOTS } from '../../src/world/square/bram/mind'

type Sides = Record<'l' | 'r', number | null>
interface Ledger {
  useGame: { getState(): { squareReady: boolean }; setState(change: (s: { world: object }) => object): void }
  held: { speed: number }
  smith: { mind: Record<string, unknown>; miss: Sides; bend: Sides }
  pose?: () => void
}

/** Each step of his work, the hands that must hold something in it, where it stands in his round, and the moments at which to look, in seconds. */
const WORK: readonly { busy: Busy; hands: readonly ('l' | 'r')[]; hour: number; step: number; at: readonly number[] }[] = [
  { busy: 'heat', hands: ['l', 'r'], hour: 11, step: 0, at: [1.5, 3, 4.5] },
  { busy: 'pump', hands: ['r'], hour: 11, step: 1, at: [1, 1.4, 1.85, 2.3] },
  { busy: 'hammer', hands: ['l', 'r'], hour: 11, step: 3, at: [1, 1.08, 1.2, 1.35, 1.5, 1.62] },
  { busy: 'cool', hands: ['l'], hour: 11, step: 6, at: [1.5, 2.5, 3.5] },
  { busy: 'sit', hands: ['l', 'r'], hour: 19, step: 0, at: [2, 5] },
]

test('in every step of his work the hands of Bram lie on what they hold, and no wrist is bent like a broken one', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 140 })
  await page.addInitScript(() => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'low', muted: true })))
  await page.goto('/?debug&place=smithy&time=11')
  await page.waitForFunction(() => (window as unknown as { ledger?: Ledger }).ledger?.useGame.getState().squareReady, null, { timeout: 100_000 })
  await page.waitForTimeout(1000)
  for (const { busy, hands, hour, step, at } of WORK) {
    const place = PLACE_OF[busy]
    for (const since of at) {
      const { miss, bend } = await page.evaluate(
        async ([busy, place, spot, hour, step, since]) => {
          const { useGame, held, smith } = (window as unknown as { ledger: Ledger }).ledger
          useGame.setState((s) => ({ world: { ...s.world, time: 24 + hour } }))
          held.speed = 0
          // Held at one moment until his arms have come to rest there.
          for (let i = 0; i < 40; i++) {
            Object.assign(smith.mind, { ...spot, busy, at: place, going: false, indoors: false, way: [], since, step, iron: 1, blown: 0.8 })
            await new Promise((r) => requestAnimationFrame(r))
          }
          return { miss: { ...smith.miss }, bend: { ...smith.bend } }
        },
        [busy, place, { ...SPOTS[place], yaw: SPOTS[place].yaw ?? 0 }, hour, step, since] as const,
      )
      for (const hand of hands) {
        const where = `${busy}, ${since} s, ${hand === 'l' ? 'left' : 'right'} hand`
        expect(miss[hand], where).not.toBeNull()
        expect(miss[hand]!, `${where}: metres from palm to tool`).toBeLessThan(0.025)
        expect(bend[hand]!, `${where}: bend of the wrist, in radians`).toBeLessThan(1)
      }
    }
  }
})
