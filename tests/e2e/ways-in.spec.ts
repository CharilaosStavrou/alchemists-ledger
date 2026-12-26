import { expect, test } from '@playwright/test'
import { SAVE_VERSION } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newProgress, readRequests } from '../../src/state/progress'
import { Player } from './player'

const saved = JSON.stringify({ version: SAVE_VERSION, progress: { ...readRequests(newProgress()), notes: { ...newProgress().notes, feverDraught: { best: 73, brewed: 2 } } }, hand: null, brewery: newBrewery(), player: { x: 0, z: 0.4, yaw: 0 } })

test('New Game asks before writing over a save, and Continue brings it back', async ({ page }) => {
  const player = new Player(page)
  await player.open({ save: saved })
  await page.getByRole('button', { name: 'New game' }).click()
  const question = page.getByRole('dialog', { name: 'Start a new Ledger?' })
  await question.getByRole('button', { name: 'Keep my game' }).click()
  await expect(question).toHaveCount(0)

  await page.getByRole('button', { name: 'Continue' }).click()
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Notes' }).click()
  await expect(page.locator('.jotting').first()).toContainText('73')
})

test('starting again really starts again, and the intro can be skipped', async ({ page }) => {
  const player = new Player(page)
  await player.open({ save: saved })
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Start again' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.locator('.hint')).toContainText('Three letters')
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Notes' }).click()
  await expect(page.locator('.jotting').first()).toContainText('Not brewed yet')
})

test('a damaged save does no harm', async ({ page }) => {
  const player = new Player(page)
  await player.open({ save: '{"version":1,"progress":' })
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0)
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.locator('.game')).toHaveAttribute('data-phase', 'play')
})

test('settings are applied and remembered', async ({ page }) => {
  const player = new Player(page)
  await player.open()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Largest' }).click()
  await page.getByRole('radiogroup', { name: 'Reduce motion' }).getByRole('radio', { name: 'On' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-text', 'huge')
  await expect(page.locator('.settings')).toContainText('not real medical advice')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-text', 'huge')
  await expect(page.locator('html')).toHaveAttribute('data-calm', '')
})

test('Escape and Tab open and close things in the right order', async ({ page }) => {
  const player = new Player(page)
  await player.open({ save: saved })
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.keyboard.press('Tab')
  await expect(page.locator('.tome')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.tome')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.settings')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.settings')).toHaveCount(0)
  await player.goTo('shelf')
  await expect(page.locator('.jars')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.jars')).toHaveCount(0)
})

test('Automatic graphics lowers the detail on a machine that is too slow', async ({ page }) => {
  const player = new Player(page)
  await player.open({ settings: { quality: 'auto' } })
  const context = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')!
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  })
  test.skip(!context.includes('SwiftShader'), 'needs a slow machine to show it')
  const width = () => page.locator('canvas').evaluate((c) => (c as HTMLCanvasElement).width)
  expect(await width()).toBe(1000)
  await expect.poll(width, { timeout: 60_000 }).toBeLessThan(1000)
})

test('low graphics keep drawing fewer pixels after moving through the menus', async ({ page }) => {
  const player = new Player(page)
  await player.open({ save: saved })
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('radio', { name: 'Large', exact: true }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.waitForTimeout(500)
  expect(await page.locator('canvas').evaluate((c) => (c as HTMLCanvasElement).width)).toBe(850)
})
