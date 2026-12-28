import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { POTION_IDS } from '../../src/data/balance'
import { TRADE, type LetterId } from '../../src/data/trade'
import { SAVE_VERSION } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld } from '../../src/sim/weather'
import { newProgress } from '../../src/state/progress'
import { pointsFor } from '../../src/trade/levels'
import { newTrade, type Trade } from '../../src/trade/trade'
import { carefulFever, carefulRust } from '../unit/helpers'
import { Player } from './player'

type Game = { trade: Trade; place: string; hand: unknown; risen: { to: number } | null; world: { time: number } }
const game = (page: Page) => page.evaluate(() => (window as unknown as { ledger: { useGame: { getState(): Game } } }).ledger.useGame.getState())

const progress = { ...newProgress(), requests: Object.fromEntries(POTION_IDS.map((id) => [id, { read: true, fulfilled: true, sent: 85 }])) }
const order = (id: LetterId, sent: number[] = []) => ({ id, day: 1, wants: Math.min(2, TRADE.letters[id].bottles), sent })
const saved = (trade: Partial<Trade>, hour: number, more: object = {}) =>
  JSON.stringify({ version: SAVE_VERSION, progress, hand: null, brewery: newBrewery(), player: { x: 0.6, z: 1.0, yaw: 0.6 }, world: { ...newWorld(24 + hour, 7), begun: true, until: 24 + hour + 40 }, trade: { ...newTrade(4), ...trade }, folk: { bram: { talks: 2, heard: ['first', 'firstMore'] } }, ...more })

async function resume(page: Page, save: string): Promise<Player> {
  const player = new Player(page)
  await player.open({ save })
  await page.getByRole('button', { name: 'Continue' }).click()
  return player
}

test('a full day: letters in the morning, an order chosen, brewed and sent, silver, a new level, and something from the counter of Bram', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  // The first three are behind him, and it is still dark.
  const player = await resume(page, saved({ points: 60, coins: 14, wrote: { elsa: 0, bram: 0 } }, 4))

  await test.step('rests until the letters come', async () => {
    expect((await game(page)).trade.open).toHaveLength(0)
    await player.goTo('fireside')
    await player.tool('Rest until morning').click()
    await expect.poll(async () => (await game(page)).trade.open.length, { timeout: 60_000 }).toBe(3)
    await player.stepBack()
    await expect(page.locator('.hint')).toContainText('New letters have come')
  })

  await test.step('chooses the one from Marta', async () => {
    await player.chooseOrder('marta1')
    await expect(page.locator('.hint')).toHaveCount(0)
    await player.goTo('shelf')
    await expect(page.locator('.bench .says')).toContainText('For Marta: Fever Draught, 40 or better')
    await player.stepBack()
  })

  await test.step('brews it', async () => {
    await player.take(1, 3)
    await player.grindTo(0.74)
    await player.simmer(4, 78, 88)
  })
  const quality = await player.bottle()
  expect(quality).toBeGreaterThanOrEqual(80)

  await test.step('sends it, is paid, and has learned something', async () => {
    const pennies = await player.sendTo('Marta')
    expect(pennies).toBeGreaterThan(TRADE.letters.marta1.price)
    await expect(page.locator('.rise')).toContainText('Level 2')
    await expect(page.locator('.rise')).toContainText('Tobias')
    // It does not stand in his way, and goes by itself.
    await expect(page.locator('.rise')).toHaveCount(0, { timeout: 15_000 })
    const { trade } = await game(page)
    expect(trade).toMatchObject({ coins: 14 + pennies, points: 60 + quality + (quality === 100 ? 50 : 0), past: ['marta1'] })
  })

  await test.step('buys the heavy mortar', async () => {
    const { coins } = (await game(page)).trade
    await player.through('out')
    await player.along([0.2, 8], [-1.9, 11.2])
    await player.toBram()
    await page.keyboard.press('e')
    await page.getByRole('button', { name: 'See the counter' }).click()
    const counter = page.getByRole('dialog', { name: 'On the counter of Bram' })
    await expect(counter.locator('.ware')).toHaveCount(6)
    // The strip lies low: the upper half of the screen belongs to Bram.
    expect((await counter.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height / 2)
    await page.keyboard.press('6')
    await expect(counter.getByRole('button', { name: `Buy for ${TRADE.things.cauldron.price}` })).toBeDisabled()
    await page.keyboard.press('1')
    await expect(counter.locator('.ware-text')).toContainText('Heavy mortar')
    await page.keyboard.press('e')
    await expect(counter.locator('.choices')).toContainText('Yours')
    await expect(counter.locator('[data-coins]')).toHaveText(String(coins - TRADE.things.mortar.price))
    await page.keyboard.press('Escape')
    await expect(page.locator('.talk .line')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.talk')).toHaveCount(0)
    await player.along([-4.9, 11.6], [-1.9, 11.2], [-0.5, 7])
    await player.through('in')
  })

  // All of it is written down, also after the page was closed.
  await page.reload()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Purse' }).click()
  await expect(page.locator('.book')).toContainText('Bram, a heavy mortar')
  await expect(page.locator('.book')).toContainText('Marta, Fever Draught')
  await expect(page.locator('.mine')).toContainText('Heavy mortar')
  await page.getByRole('tab', { name: 'Rank' }).click()
  await expect(page.locator('.level')).toHaveText('Level 2')
  expect(problems).toEqual([])
})

test('one batch fills two bottles, and the hours go by', async ({ page }) => {
  const player = await resume(page, saved({ day: 1, points: 260, chosen: 'marta8', open: [order('marta8')] }, 10, { player: { x: -1.6, z: 0.6, yaw: 0.6 } }))
  const { time } = (await game(page)).world

  await test.step('is told how long it takes before he begins', async () => {
    await player.goTo('shelf')
    const plan = page.locator('.plan')
    await expect(plan).toContainText('until about noon')
    await page.keyboard.press('3')
    await page.keyboard.press('b')
    await expect(plan).toHaveAttribute('data-hours', '4')
    await page.keyboard.press('1')
    await expect(plan).toContainText('About two and a half hours')
    await expect(player.tool('Take 6 handfuls')).toBeVisible()
    await page.keyboard.press('e')
    await player.stepBack()
  })
  await player.grindTo(0.76)
  await test.step('brews it with twice the water', async () => {
    await player.simmer(4, 76, 86)
    expect((await game(page)).hand).toMatchObject({ kind: 'brew', brew: { measures: 6, water: 8 } })
  })
  await player.bottle()
  await test.step('finds that it is afternoon now, with two bottles in his hands', async () => {
    const now = await game(page)
    expect(now.hand).toMatchObject({ kind: 'bottle', count: 2 })
    expect(now.world.time - time).toBeGreaterThan(2.5)
    await expect(page.locator('.holding')).toContainText('2 bottles of Fever Draught')
    // Both hands are at the crate, and not only near it.
    await expect.poll(() => page.evaluate(() => Object.values((window as unknown as { ledger: { figure: { off: { l: number; r: number } } } }).ledger.figure.off).every((off) => off < 0.015)), { timeout: 20_000 }).toBe(true)
  })
  await player.sendTo('Marta')
  const { trade, hand } = await game(page)
  expect(hand).toBeNull()
  expect(trade.past).toEqual(['marta8'])
})

test('Bram gets his bottle from hand to hand', async ({ page }) => {
  const player = await resume(page, saved({ day: 1, points: 160, open: [order('bram1'), order('elsa1')] }, 10, { hand: { kind: 'bottle', brew: carefulRust() }, player: { x: -1.9, z: 11.2, yaw: 1.4, place: 'square' } }))
  await page.waitForFunction(() => (window as unknown as { ledger: { useGame: { getState(): { squareReady: boolean } } } }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
  await player.toBram()
  await page.keyboard.press('e')
  await expect(page.locator('.talk')).toBeVisible()
  await page.getByRole('button', { name: 'Give the bottle' }).click()
  const letter = page.getByRole('dialog', { name: 'Bram, blacksmith' })
  await expect(letter.locator('[data-total]')).toBeVisible()
  await page.getByRole('button', { name: 'Put the letter away' }).click()
  await expect(page.locator('.talk')).toHaveCount(0)
  const { trade, hand } = await game(page)
  expect(hand).toBeNull()
  expect(trade.open.map((o) => o.id)).toEqual(['elsa1'])
  expect(trade.coins).toBeGreaterThan(0)
})

test('the masterpiece makes him a Journeyman, with a hat', async ({ page }) => {
  const player = await resume(page, saved({ day: 1, points: pointsFor(4) + 10, open: [order('elsa1')], work: { good: [], waits: { fieldTonic: 90, rustRemover: 84 }, tries: 0 } }, 10, { hand: { kind: 'bottle', brew: carefulFever() } }))
  await player.goTo('delivery')
  await player.tool('For the masterpiece').click()
  const judges = page.getByRole('dialog', { name: 'The judges have spoken' })
  await expect(judges.locator('.is-done')).toHaveCount(3)
  await page.getByRole('button', { name: 'Put the letter away' }).click()
  const rise = page.locator('.rise.is-rank')
  await expect(rise).toContainText('Journeyman')
  await expect(rise).toContainText('hat')
  await rise.getByRole('button', { name: 'Go on' }).click()
  await expect(rise).toHaveCount(0)
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Rank' }).click()
  await expect(page.locator('.page h2')).toHaveText('Journeyman')
  await expect(page.locator('.remarks')).toContainText('I wear the hat of a Journeyman')
})

test('a save from before there were orders opens with fair points, and with letters on the desk', async ({ page }) => {
  await resume(page, readFileSync(new URL('../saves/phase2-three-delivered.json', import.meta.url), 'utf8'))
  await expect(page.locator('.hint')).toContainText('New letters have come')
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Rank' }).click()
  await expect(page.locator('.level')).toHaveText('Level 3')
  await page.getByRole('tab', { name: 'Requests' }).click()
  await expect(page.locator('.order')).toHaveCount(3)
  await page.getByRole('tab', { name: 'Notes' }).click()
  await expect(page.locator('.jotting b').first()).toHaveText('91')
})
