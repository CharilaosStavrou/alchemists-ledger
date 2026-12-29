import { expect, test, type Page } from '@playwright/test'
import { POTION_IDS } from '../../src/data/balance'
import { CLOTHES } from '../../src/data/clothes'
import { TRADE, type LetterId } from '../../src/data/trade'
import { SAVE_VERSION } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld } from '../../src/sim/weather'
import { newProgress } from '../../src/state/progress'
import { pointsFor } from '../../src/trade/levels'
import { newTrade, type Trade } from '../../src/trade/trade'
import { carefulFever } from '../unit/helpers'
import { Player } from './player'

type Game = { trade: Trade; hand: { kind: string; glass?: string } | null; notice: string | null; fitting: { slot: string; held: string | null } | null; squareReady: boolean }
interface Ledger {
  useGame: { getState(): Game; setState(change: (s: { world: object }) => object): void }
  neighbours: Record<string, { mind: Record<string, unknown>; miss: Record<'l' | 'r', number | null>; bend: Record<'l' | 'r', number | null> }>
  HERS: Record<string, Record<string, { x: number; z: number; yaw?: number }>>
  closeUp: { at: object | null }
  held: { speed: number | null }
}
const game = (page: Page) => page.evaluate(() => (window as unknown as { ledger: Ledger }).ledger.useGame.getState())
const progress = { ...newProgress(), requests: Object.fromEntries(POTION_IDS.map((id) => [id, { read: true, fulfilled: true, sent: 85 }])) }
const met = { talks: 2, heard: ['first', 'firstMore'] }
const saved = (trade: Partial<Trade>, at: number, more: object = {}) =>
  JSON.stringify({ version: SAVE_VERSION, progress, hand: null, brewery: newBrewery(), player: { x: 0.6, z: 1.0, yaw: 0.6 }, world: { ...newWorld(24 + at, 7), begun: true, until: 24 + at + 40 }, trade: { ...newTrade(4), day: 1, ...trade }, folk: { bram: met, elsa: met, marta: met, tobias: met, rowan: met }, ...more })
const outside = (x: number, z: number) => ({ player: { x, z, yaw: -Math.PI / 2, place: 'square' } })

async function resume(page: Page, save: string): Promise<Player> {
  const player = new Player(page)
  await player.open({ save })
  await page.getByRole('button', { name: 'Continue' }).click()
  if (JSON.parse(save).player.place === 'square') await page.waitForFunction(() => (window as unknown as { ledger: Ledger }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
  return player
}

test('buys clear bottles and a lens from Tobias, tries on what Rowan has, keeps some of it, and still wears it the next time', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  const player = await resume(page, saved({ points: pointsFor(3), coins: 100 }, 11, outside(10.8, 10.4)))
  let coins = 100

  await test.step('Tobias', async () => {
    await player.toCounter('tobias')
    await expect(page.locator('.prompt')).toContainText('Talk to Tobias')
    await page.keyboard.press('e')
    await expect(page.locator('.talk')).toHaveAttribute('data-who', 'tobias')
    await page.getByRole('button', { name: 'Look at the glass' }).click()
    const shelf = page.getByRole('dialog', { name: 'On the shelves of Tobias' })
    await expect(shelf.locator('.ware')).toHaveCount(5)
    await shelf.locator('[data-thing="clearGlass"]').click()
    await page.keyboard.press('e')
    coins -= TRADE.glass.clearGlass.price
    await expect(shelf.locator('[data-coins]')).toHaveText(String(coins))
    // Bottles are used up, so there is always more of them. A lens he needs only once.
    await page.keyboard.press('e')
    coins -= TRADE.glass.clearGlass.price
    await expect(shelf.locator('[data-coins]')).toHaveText(String(coins))
    await shelf.locator('[data-thing="lens"]').click()
    await page.keyboard.press('e')
    coins -= TRADE.things.lens.price
    await expect(shelf.locator('[data-coins]')).toHaveText(String(coins))
    await page.keyboard.press('e')
    await expect(shelf.locator('[data-coins]')).toHaveText(String(coins))
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.locator('.talk')).toHaveCount(0)
    expect((await game(page)).trade).toMatchObject({ glass: { clearGlass: 2 * TRADE.glass.clearGlass.count }, owned: ['lens'] })
  })

  await test.step('Rowan', async () => {
    await player.along([11.4, 12], [11.4, 15.4])
    await player.toCounter('rowan')
    await page.keyboard.press('e')
    await page.getByRole('button', { name: 'Try something on' }).click()
    const shop = page.getByRole('dialog', { name: "Rowan's shop" })
    await expect(shop).toHaveAttribute('data-slot', 'robe')
    // Whatever he only tries on costs nothing.
    await shop.locator('[data-cloth="blue"]').click()
    await expect(shop).toHaveAttribute('data-held', 'blue')
    await expect(shop.getByRole('button', { name: `Buy it for ${CLOTHES.blue.price}` })).toBeDisabled()
    await shop.locator('[data-cloth="yellow"]').click()
    await page.keyboard.press('r')
    await page.keyboard.press('e')
    coins -= CLOTHES.yellow.price!
    await expect(shop.locator('[data-coins]')).toHaveText(String(coins))
    await shop.getByRole('tab', { name: 'Hats' }).click()
    await shop.locator('[data-cloth="straw"]').click()
    await page.keyboard.press('e')
    coins -= CLOTHES.straw.price!
    await expect(shop.locator('[data-coins]')).toHaveText(String(coins))
    // Another hat is only tried on. When he leaves, he has his own on again.
    await shop.locator('[data-cloth="chaperon"]').click()
    await page.keyboard.press('Escape')
    await expect(shop).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('.talk')).toHaveCount(0)
    expect((await game(page)).trade).toMatchObject({ coins, clothes: ['yellow', 'straw'], wears: { robe: 'yellow', hat: 'straw' } })
  })

  await test.step('comes back later, and changes at the pegs', async () => {
    await page.reload()
    await expect(page.locator('.loading')).toHaveClass(/is-done/, { timeout: 60_000 })
    await page.getByRole('button', { name: 'Continue' }).click()
    expect((await game(page)).trade).toMatchObject({ coins, wears: { robe: 'yellow', hat: 'straw' } })
    await player.along([9, 9], [3, 6.4])
    await player.through('in')
    await player.goTo('pegs')
    const pegs = page.getByRole('dialog', { name: 'My pegs by the door' })
    await expect(pegs).toHaveAttribute('data-slot', 'hat')
    await expect(pegs.locator('.ware')).toHaveCount(3)
    await pegs.locator('[data-cloth="cap"]').click()
    await page.keyboard.press('ArrowDown')
    await expect(pegs).toHaveAttribute('data-slot', 'robe')
    await pegs.locator('[data-cloth="robe"]').click()
    await page.keyboard.press('Escape')
    await expect(pegs).toHaveCount(0)
    expect((await game(page)).trade).toMatchObject({ coins, wears: { robe: 'robe', hat: 'cap' } })
  })
  expect(problems).toEqual([])
})

test('a fine bottle is picked at the funnel, and Tobias pays more for it', async ({ page }) => {
  const asked = (Object.keys(TRADE.letters) as LetterId[]).find((l) => TRADE.letters[l].who === 'tobias' && TRADE.letters[l].potion === 'feverDraught')!
  const player = await resume(page, saved({ points: pointsFor(3), glass: { clearGlass: 3 }, open: [{ id: asked, day: 1, wants: 1, sent: [] }] }, 11, { hand: { kind: 'brew', brew: carefulFever() } }))
  await player.goTo('bottling')
  await page.getByRole('radio', { name: /Clear bottles/ }).click()
  await expect(page.getByRole('radio', { name: /Clear bottles/ })).toBeChecked()
  await page.keyboard.down('e')
  await page.locator('[data-quality]').waitFor({ timeout: 60_000 })
  await page.keyboard.up('e')
  await page.getByRole('button', { name: 'Keep the bottle' }).click()
  await expect(page.locator('.lapse')).toContainText('gone by')
  await expect(page.locator('.lapse')).toHaveCount(0, { timeout: 60_000 })
  const { hand, trade } = await game(page)
  expect(hand).toMatchObject({ kind: 'bottle', glass: 'clearGlass' })
  expect(trade.glass).toEqual({ clearGlass: 2 })
  await player.through('out')
  await player.along([3, 6.4], [9, 8.6], [11.4, 9.4])
  await player.toCounter('tobias')
  await page.keyboard.press('e')
  await page.getByRole('button', { name: 'Give the bottle' }).click()
  const sheet = page.getByRole('dialog', { name: 'Tobias, glassblower' })
  await expect(sheet).toContainText('For the glass')
  await expect(sheet.locator('[data-total]')).toBeVisible()
})

test('the last letter brings the two together: Rowan wears the spectacles, and they sit on one bench', async ({ page }) => {
  await resume(page, saved({ points: pointsFor(9), made: 2, past: [...TRADE.tale.last], served: { tobias: 9, rowan: 9 } }, 19.4, outside(10.4, 15)))
  // He was an Adept before there was anything to wear for one. So he is told, and has it on already.
  await expect(page.getByText('Rowan has sent what belongs to my rank')).toBeVisible()
  expect((await game(page)).trade.made).toBe(2)
  const busy = () => page.evaluate(() => {
    const { neighbours } = (window as unknown as { ledger: Ledger }).ledger
    return [neighbours.tobias!.mind.busy, neighbours.rowan!.mind.busy]
  })
  await expect.poll(busy, { timeout: 30_000 }).toEqual(['wool', 'wind'])
})

test('whatever he changes, the rest of what he wears stays on him', async ({ page }) => {
  await resume(page, saved({ points: pointsFor(14), made: 3, gifts: 3, clothes: ['blue', 'red', 'straw', 'mitts', 'linen', 'cloak'] }, 11))
  const wear = async (wears: object, quality?: string) => {
    if (quality) {
      await page.getByRole('button', { name: 'Settings' }).click()
      await page.getByRole('radio', { name: quality, exact: true }).or(page.getByRole('button', { name: quality, exact: true })).first().click()
      await page.keyboard.press('Escape')
    }
    await page.evaluate((wears) => {
      const { useGame } = (window as unknown as { ledger: Ledger }).ledger
      ;(useGame as unknown as { setState(change: (s: Game) => object): void }).setState((s) => ({ trade: { ...s.trade, wears } }))
    }, wears)
  }
  const worn = () => page.evaluate(() => (window as unknown as { ledger: { wornBy(): string[] } }).ledger.wornBy().map((n) => n.split('/')[0]))
  const full = { hat: 'journeyman', robe: 'blue', apron: 'linen', gloves: 'adepts', cloak: null }
  for (const [wears, there, quality] of [
    [full, ['journeyman', 'blue', 'linen', 'adepts']],
    // Bare hands and mitts show his own hands, and gloves hide them again.
    [{ ...full, gloves: null }, ['journeyman', 'blue', 'linen']],
    [{ ...full, gloves: 'mitts' }, ['journeyman', 'blue', 'linen', 'mitts']],
    [{ ...full, cloak: 'cloak' }, ['journeyman', 'blue', 'linen', 'adepts', 'cloak']],
    [{ ...full, hat: 'straw', robe: 'red' }, ['straw', 'red', 'linen', 'adepts']],
    [full, ['journeyman', 'blue', 'linen', 'adepts'], 'Medium'],
  ] as [object, string[], string?][]) {
    await wear(wears, quality)
    await expect.poll(async () => (await worn()).filter((n) => n !== 'outfit').filter((n, i, all) => all.indexOf(n) === i).sort(), { timeout: 30_000, message: JSON.stringify(wears) }).toEqual([...there].sort())
  }
})

/** What each of them does, where, with which hands, and the moments at which to look, in seconds. */
const WORK: readonly { who: 'tobias' | 'rowan'; busy: string; spot: string; hands: readonly ('l' | 'r')[]; at: readonly number[]; before: string }[] = [
  { who: 'tobias', busy: 'gather', spot: 'mouth', hands: ['l', 'r'], at: [2, 5], before: 'cool' },
  { who: 'tobias', busy: 'blow', spot: 'middle', hands: ['l', 'r'], at: [1, 4, 8], before: 'gather' },
  { who: 'tobias', busy: 'open', spot: 'middle', hands: ['l', 'r'], at: [0.7, 1.4], before: 'warm' },
  { who: 'rowan', busy: 'cut', spot: 'table', hands: ['l', 'r'], at: [1, 3.3, 6], before: 'sew' },
  { who: 'rowan', busy: 'sew', spot: 'seat', hands: ['l', 'r'], at: [0.9, 1.9], before: 'cut' },
  { who: 'rowan', busy: 'pegs', spot: 'line', hands: ['l'], at: [2, 6.4], before: 'sew' },
]
test('the hands of Tobias and Rowan lie on what they hold, and no wrist is bent like a broken one', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 140 })
  await page.addInitScript(() => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'low', muted: true })))
  await page.goto('/?debug&place=glass&time=11')
  await page.waitForFunction(() => (window as unknown as { ledger?: Ledger }).ledger?.useGame.getState().squareReady, null, { timeout: 100_000 })
  await page.waitForTimeout(1000)
  for (const { who, busy, spot, hands, at, before } of WORK)
    for (const since of at) {
      const { miss, bend } = await page.evaluate(
        async ([who, busy, spot, since, before]) => {
          const { neighbours, HERS, closeUp, held } = (window as unknown as { ledger: Ledger }).ledger
          const p = HERS[who]![spot]!
          const yaw = p.yaw ?? 0
          held.speed = 0
          closeUp.at = { eye: [p.x - Math.sin(yaw) * 1.5 + Math.cos(yaw) * 0.9, 1.5, p.z - Math.cos(yaw) * 1.5 - Math.sin(yaw) * 0.9], to: [p.x, 1, p.z], fov: 50 }
          // Held at one moment until the arms have come to rest there.
          for (let i = 0; i < 40; i++) {
            Object.assign(neighbours[who]!.mind, { x: p.x, z: p.z, yaw, busy, at: spot, going: false, indoors: false, way: [], since, before })
            await new Promise((r) => requestAnimationFrame(r))
          }
          return { miss: { ...neighbours[who]!.miss }, bend: { ...neighbours[who]!.bend } }
        },
        [who, busy, spot, since, before] as const,
      )
      for (const hand of hands) {
        const where = `${who}, ${busy}, ${since} s, ${hand === 'l' ? 'left' : 'right'} hand`
        expect(miss[hand], where).not.toBeNull()
        expect(miss[hand]!, `${where}: metres from palm to tool`).toBeLessThan(0.05)
        expect(bend[hand]!, `${where}: bend of the wrist, in radians`).toBeLessThan(1.25)
      }
    }
})
