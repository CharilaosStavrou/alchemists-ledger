import { expect, test, type Page } from '@playwright/test'
import { Player } from './player'

type Game = { world: { time: number; weather: string; begun: boolean }; rest: unknown; station: string | null }
type Ledger = { useGame: { setState(change: unknown): void; getState(): Game }; deskNow(): { ctx: { state: string } } | null }
const game = (page: Page) => page.evaluate(() => {
  const { world, rest, station } = (window as unknown as { ledger: Ledger }).ledger.useGame.getState()
  return { ...world, rest: rest !== null, station }
})
const sound = (page: Page) => page.evaluate(() => (window as unknown as { ledger: Ledger }).ledger.deskNow()?.ctx.state ?? 'none')

test('the clock runs while walking, stands still at a station, and a rest by the fire brings the evening', async ({ page }) => {
  const player = new Player(page)
  await player.open()
  await player.newGame()
  const start = await game(page)
  await expect(page.locator('.dial')).toHaveAttribute('aria-label', 'Day, clear sky')
  await expect.poll(async () => (await game(page)).time).toBeGreaterThan(start.time + 0.05)

  await player.goTo('shelf')
  await expect(page.locator('.jars')).toBeVisible()
  await expect(page.locator('.dial')).toHaveCount(0)
  const still = (await game(page)).time
  await page.waitForTimeout(1500)
  expect((await game(page)).time).toBe(still)
  await player.stepBack()

  await player.goTo('fireside')
  await player.tool('Rest until evening').click()
  await expect.poll(async () => (await game(page)).rest).toBe(true)
  await expect.poll(async () => (await game(page)).rest, { timeout: 60_000 }).toBe(false)
  const evening = await game(page)
  expect(evening.time).toBeCloseTo(18, 1)
  // The sky has not turned: no potion has been sent yet.
  expect(evening).toMatchObject({ weather: 'clear', begun: false })
  await expect(page.locator('.dial')).toHaveAttribute('aria-label', 'Evening, clear sky')
  await page.getByRole('button', { name: 'Get up' }).click()

  // It is still evening after the page was closed.
  await page.reload()
  await page.getByRole('button', { name: 'Continue' }).click()
  expect((await game(page)).time).toBeGreaterThan(17.9)
})

test('there is no sound before the first click, and none while the page is hidden', async ({ page }) => {
  const player = new Player(page)
  await player.open()
  expect(await sound(page)).toBe('none')
  await player.newGame()
  await expect.poll(() => sound(page)).toBe('running')
  const hide = (state: 'hidden' | 'visible') => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
  await hide('hidden')
  await expect.poll(() => sound(page)).toBe('suspended')
  await hide('visible')
  await expect.poll(() => sound(page)).toBe('running')
})

test('volumes and flashes are remembered, and Reduce motion turns the flashes off', async ({ page }) => {
  const player = new Player(page)
  await player.open()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Music').fill('0.2')
  await page.getByRole('radiogroup', { name: 'Reduce motion' }).getByRole('radio', { name: 'On' }).click()
  const flashes = page.getByRole('radiogroup', { name: 'Lightning flashes' })
  await expect(flashes.getByRole('radio', { name: 'Off' })).toHaveAttribute('aria-checked', 'true')
  await expect(flashes.getByRole('radio', { name: 'On' })).toBeDisabled()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByLabel('Music')).toHaveValue('0.2')
})

test('in the rain the wood is damp, the game says so, and logs can be set to dry', async ({ page }) => {
  const player = new Player(page)
  await player.open()
  await page.evaluate(() => {
    const { useGame } = (window as unknown as { ledger: Ledger }).ledger
    const { world } = useGame.getState()
    useGame.setState({ phase: 'play', station: 'cauldron', world: { ...world, begun: true, weather: 'rain', before: 'rain', since: 0, until: 1e6, damp: 1 } })
  })
  await expect(page.locator('.hint')).toContainText('Set logs by the hearth to dry')
  await player.key('5')
  await expect(page.locator('.hint')).toContainText('still drying')
  await expect(player.tool('Dry logs')).toBeDisabled()
})
