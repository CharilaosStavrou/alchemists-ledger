import { expect, test, type Page } from '@playwright/test'
import { SAVE_VERSION } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld } from '../../src/sim/weather'
import { newProgress, readRequests } from '../../src/state/progress'
import { portion, potWith } from '../unit/helpers'
import { Player } from './player'

type Game = { place: string; world: { time: number }; brewery: { cauldron: { temp: number; extracted: number; charge: unknown } }; folk: { bram: { talks: number } }; squareReady: boolean; near: string | null }
type Ledger = { useGame: { getState(): Game }; player: { x: number; z: number }; bram: { x: number; z: number; indoors: boolean }; smith: { mind: { busy: string } | null; shut: number } }
const game = (page: Page) => page.evaluate(() => {
  const { useGame, player, bram, smith } = (window as unknown as { ledger: Ledger }).ledger
  const { place, world, brewery, folk, squareReady } = useGame.getState()
  return { place, time: world.time, temp: brewery.cauldron.temp, extracted: brewery.cauldron.extracted, talks: folk.bram.talks, squareReady, x: player.x, z: player.z, bram: { ...bram }, busy: smith.mind?.busy, shut: smith.shut }
})

const saved = (more: object = {}, hour = 10) =>
  JSON.stringify({ version: SAVE_VERSION, progress: readRequests(newProgress()), hand: null, brewery: newBrewery(), player: { x: -0.4, z: 1.2, yaw: 0 }, world: newWorld(hour, 7), ...more })

const resume = async (page: Page, save: string) => {
  const player = new Player(page)
  await player.open({ save })
  await page.getByRole('button', { name: 'Continue' }).click()
  return player
}

test('out of the door, across the square, a talk with Bram, and home again', async ({ page }) => {
  const player = await resume(page, saved())
  await player.through('out')
  const out = await game(page)
  expect(out.place).toBe('square')
  // The clock goes on out here.
  await expect.poll(async () => (await game(page)).time).toBeGreaterThan(out.time + 0.02)

  // The rope around the new paving stops him, and he says why.
  await player.along([0.5, 9])
  await page.keyboard.down('s')
  await page.waitForTimeout(300)
  await page.keyboard.up('s')
  await player.along([-1.9, 11.2])

  const { bram } = await game(page)
  expect(bram.indoors).toBe(false)
  await player.toBram()
  await expect(page.locator('.prompt')).toContainText('Talk to Bram')
  await page.keyboard.press('e')
  const talk = page.locator('.talk')
  await expect(talk.locator('.line')).toHaveAttribute('data-line', 'first')
  await expect(talk).toContainText('I am Bram')
  const during = (await game(page)).time
  await page.keyboard.press('e')
  await expect(talk.locator('.line')).toHaveAttribute('data-line', 'firstMore')
  await page.keyboard.press('e')
  await expect(talk.locator('.line')).toHaveAttribute('data-line', /^bye/)
  // Nobody loses time by listening.
  expect((await game(page)).time).toBe(during)
  await page.keyboard.press('e')
  await expect(talk).toHaveCount(0)
  expect((await game(page)).talks).toBe(1)

  await player.along([-4.9, 11.6], [-1.9, 11.2], [-0.5, 7])
  await player.through('in')
  expect((await game(page)).place).toBe('workshop')
})

test('a brew waits while he is out, and he is told so', async ({ page }) => {
  const player = await resume(page, saved({ brewery: { ...newBrewery(), cauldron: { ...potWith(portion('woodAsh', 4, 0.3), 3, 4), fire: 0.9, temp: 80, ironTemp: 100 } } }))
  await player.through('out')
  await expect(page.locator('.game')).toContainText('Your brew waits for you')
  const before = await game(page)
  await player.along([1, 8])
  await page.waitForTimeout(1500)
  const after = await game(page)
  expect([after.temp, after.extracted]).toEqual([before.temp, before.extracted])
  expect(after.time).toBeGreaterThan(before.time)
  await player.along([-0.5, 6.5])
  await player.through('in')
  await expect(page.locator('.game')).toContainText('just as you left it')
  await expect.poll(async () => (await game(page)).extracted, { timeout: 30_000 }).toBeGreaterThan(before.extracted)
})

test('a game that was left in the square goes on in the square', async ({ page }) => {
  const player = await resume(page, saved())
  await player.through('out')
  await player.along([1.4, 9.4])
  // Closing the page saves by itself.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Save and return to the title' }).click()
  const left = await game(page)
  await page.reload()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.waitForFunction(() => (window as unknown as { ledger: Ledger }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
  const now = await game(page)
  expect(now.place).toBe('square')
  expect(Math.hypot(now.x - left.x, now.z - left.z)).toBeLessThan(0.05)
  await player.along([1.4, 7])
})

test('at night the smithy is shut and Bram is asleep', async ({ page }) => {
  const player = await resume(page, saved({ player: { x: -0.5, z: 8, yaw: Math.PI, place: 'square' } }, 23))
  await page.waitForFunction(() => (window as unknown as { ledger: Ledger }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
  await expect.poll(async () => (await game(page)).shut).toBe(1)
  expect((await game(page)).bram.indoors).toBe(true)
  // Straight at the shutters, for two seconds. They hold.
  await player.along([-2.6, 11.4])
  await page.evaluate(() => void ((window as unknown as { ledger: { view: { yaw: number } } }).ledger.view.yaw = Math.PI / 2))
  await page.keyboard.down('w')
  await page.waitForTimeout(2000)
  await page.keyboard.up('w')
  expect((await game(page)).x).toBeGreaterThan(-3.65)
})

for (const [address, place] of [['?place=smithy&time=noon', 'square'], ['?place=door&time=night&weather=storm', 'square'], ['?stand=cauldron&time=dawn', 'workshop']] as const)
  test(`${address} opens at once and saves nothing`, async ({ page }) => {
    const broken: string[] = []
    page.on('console', (m) => void (m.type() === 'error' && broken.push(m.text())))
    page.on('pageerror', (e) => broken.push(e.message))
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('prepared')) localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'low', sensitivity: 1, textSize: 'normal', reducedMotion: false }))
      sessionStorage.setItem('prepared', 'yes')
    })
    await page.goto(`/${address}&fps&debug`)
    await expect(page.locator('.loading').first()).toHaveClass(/is-done/, { timeout: 60_000 })
    if (place === 'square') await page.waitForFunction(() => (window as unknown as { ledger: Ledger }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
    expect((await game(page)).place).toBe(place)
    await expect(page.locator('#fps')).toContainText('fps', { timeout: 30_000 })
    expect(await page.evaluate(() => localStorage.getItem('alchemists-ledger/save'))).toBeNull()
    expect(broken).toEqual([])
  })
