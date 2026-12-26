import { expect, test } from '@playwright/test'
import { Player } from './player'

test('plays the whole game, from New Game to the third delivery and free brewing', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))

  const player = new Player(page)
  await player.open()
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0)
  const start = Date.now()
  await test.step('newGame', () => player.newGame())
  await test.step('readLetters', () => player.readLetters())

  await test.step('take 1, 3', () => player.take(1, 3))
  await test.step('grindTo 0.74', () => player.grindTo(0.74))
  await test.step('simmer 4, 78, 88', () => player.simmer(4, 78, 88))
  const fever = await player.bottle()
  await test.step('deliver Marta, innkeeper', () => player.deliver('Marta, innkeeper'))
  const first = (Date.now() - start) / 1000

  await test.step('take 2, 4', () => player.take(2, 4))
  await test.step('grindTo 0.26', () => player.grindTo(0.26))
  await test.step('simmer 3, 98, 102', () => player.simmer(3, 98, 102))
  const tonic = await player.bottle()
  await test.step('deliver Elsa, herbalist', () => player.deliver('Elsa, herbalist'))

  await test.step('take 3, 4', () => player.take(3, 4))
  await test.step('distil ', () => player.distil())
  const rust = await player.bottle()
  await test.step('deliver Bram, blacksmith', () => player.deliver('Bram, blacksmith'))

  await page.getByRole('button', { name: 'Keep brewing' }).click({ timeout: 30_000 })
  await expect(page.locator('.hint')).toHaveCount(0)
  console.log(`qualities: fever ${fever}, tonic ${tonic}, rust ${rust}. First potion ${first.toFixed(0)} s, all three ${((Date.now() - start) / 1000).toFixed(0)} s`)
  for (const quality of [fever, tonic, rust]) expect(quality).toBeGreaterThanOrEqual(80)

  // The Ledger remembers it all, also after closing the page.
  await page.reload()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Notes' }).click()
  await expect(page.locator('.jotting b')).toHaveText([fever, tonic, rust].map(String))
  await page.getByRole('tab', { name: 'Requests' }).click()
  await expect(page.locator('.state.is-done')).toHaveCount(3)
  expect(problems).toEqual([])
})
