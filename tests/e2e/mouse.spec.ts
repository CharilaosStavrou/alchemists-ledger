import { expect, test } from '@playwright/test'
import { SAVE_VERSION } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newProgress, readRequests } from '../../src/state/progress'
import { Player } from './player'

test('the mouse turns the camera, and drags the pestle around the bowl', async ({ page }) => {
  const save = JSON.stringify({
    version: SAVE_VERSION,
    progress: readRequests(newProgress()),
    hand: null,
    brewery: { ...newBrewery(), mortar: { ingredient: 'willowBark', measures: 3, fineness: 0 } },
    player: { x: -4.1, z: -2.6, yaw: 0 },
  })
  const player = new Player(page)
  await player.open({ save })
  await page.getByRole('button', { name: 'Continue' }).click()
  const yaw = () => page.evaluate(() => (window as unknown as { ledger: { view: { yaw: number } } }).ledger.view.yaw)
  const before = await yaw()
  await page.mouse.move(500, 300)
  await page.mouse.down()
  await page.mouse.move(640, 300, { steps: 6 })
  await page.mouse.up()
  await expect.poll(yaw).toBeLessThan(before - 0.2)

  await page.keyboard.press('e')
  const grains = page.locator('.grains')
  await expect(grains).toHaveAttribute('data-fineness', '0.000')
  // The pointer is free again at a station, so the bowl can be worked with it.
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull()
  await page.waitForTimeout(1500)
  await page.mouse.move(560, 215)
  await page.mouse.down()
  for (let i = 0; i < 60; i++) await page.mouse.move(480 + Math.cos(i * 0.5) * 80, 215 + Math.sin(i * 0.5) * 60)
  await page.mouse.up()
  await expect.poll(async () => Number(await grains.getAttribute('data-fineness'))).toBeGreaterThan(0.02)
})
