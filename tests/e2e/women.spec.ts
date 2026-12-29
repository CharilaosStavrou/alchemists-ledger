import { expect, test, type Page } from '@playwright/test'
import { BALANCE, POTION_IDS, TAUGHT, type TaughtId } from '../../src/data/balance'
import { TRADE, type LetterId } from '../../src/data/trade'
import { SAVE_VERSION } from '../../src/save/save'
import { newBrewery } from '../../src/sim/brewery'
import { newWorld } from '../../src/sim/weather'
import { newProgress } from '../../src/state/progress'
import { pointsFor } from '../../src/trade/levels'
import { newTrade, type Trade } from '../../src/trade/trade'
import { carefulFever } from '../unit/helpers'
import { Player } from './player'

type Game = { trade: Trade; hand: { kind: string } | null; world: { time: number }; place: string; brewery: { jar?: object }; squareReady: boolean }
const game = (page: Page) => page.evaluate(() => (window as unknown as { ledger: { useGame: { getState(): Game } } }).ledger.useGame.getState())
const hour = async (page: Page) => (await game(page)).world.time % 24

const progress = { ...newProgress(), requests: Object.fromEntries(POTION_IDS.map((id) => [id, { read: true, fulfilled: true, sent: 85 }])) }
const order = (id: LetterId) => ({ id, day: 1, wants: Math.min(2, TRADE.letters[id].bottles), sent: [] })
const met = (talks = 2) => ({ talks, heard: ['first', 'firstMore'] })
const saved = (trade: Partial<Trade>, at: number, more: object = {}) =>
  JSON.stringify({ version: SAVE_VERSION, progress, hand: null, brewery: newBrewery(), player: { x: 0.6, z: 1.0, yaw: 0.6 }, world: { ...newWorld(24 + at, 7), begun: true, until: 24 + at + 40 }, trade: { ...newTrade(4), day: 1, ...trade }, folk: { bram: met(), elsa: met(), marta: met() }, ...more })
const outside = (x: number, z: number) => ({ player: { x, z, yaw: Math.PI, place: 'square' } })

async function resume(page: Page, save: string): Promise<Player> {
  const player = new Player(page)
  await player.open({ save })
  await page.getByRole('button', { name: 'Continue' }).click()
  if (JSON.parse(save).player.place === 'square') await page.waitForFunction(() => (window as unknown as { ledger: { useGame: { getState(): Game } } }).ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
  return player
}

test('learns a recipe from Elsa, buys wax from Marta, hears the news, and sits at her table until evening', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  const player = await resume(page, saved({ points: pointsFor(3), coins: 30, open: [order('marta6'), order('bram5')] }, 11, outside(6.5, 9)))

  await test.step('Elsa teaches him the balm', async () => {
    await player.toWoman('elsa')
    await expect(page.locator('.prompt')).toContainText('Talk to Elsa')
    await page.keyboard.press('e')
    const talk = page.locator('.talk')
    await expect(talk).toHaveAttribute('data-who', 'elsa')
    await expect(talk.locator('.line')).not.toBeEmpty()
    await page.getByRole('button', { name: 'Look at the table' }).click()
    const table = page.getByRole('dialog', { name: 'On the table of Elsa' })
    // Nothing that he could not learn or use yet lies there.
    await expect(table.locator('.ware')).toHaveCount(1)
    await expect(table.locator('.ware-text')).toContainText('Comfrey Balm')
    expect((await table.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height / 2)
    await page.keyboard.press('e')
    await expect(table.locator('[data-coins]')).toHaveText(String(30 - TRADE.lessons[0]!.price))
    // Now the root lies there as well.
    await expect(table.locator('[data-thing="comfreyRoot"]')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(talk).toHaveCount(0)
    const { trade } = await game(page)
    expect(trade).toMatchObject({ knows: ['comfreyBalm'], points: pointsFor(3) + 150, stock: { comfreyRoot: TRADE.wares.comfreyRoot.portion, beeswax: TRADE.wares.beeswax.portion } })
  })

  await test.step('Marta tells him about tomorrow, and sells him wax', async () => {
    await player.along([7.2, 8.6], [6.4, 13], [8.4, 17.6])
    await player.toWoman('marta')
    await page.keyboard.press('e')
    const line = page.locator('.talk .line')
    for (let i = 0; i < 3 && (await line.getAttribute('data-line')) !== 'gossip'; i++) await page.keyboard.press('e')
    await expect(line).toHaveAttribute('data-line', 'gossip')
    await expect(line).toContainText(/[Tt]omorrow/)
    await page.keyboard.press('c')
    const wares = page.getByRole('dialog', { name: 'By the door of the inn' })
    await expect(wares.locator('.ware')).toHaveCount(1)
    await page.keyboard.press('e')
    await expect(wares.locator('.ware-text')).toContainText('home')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.locator('.talk')).toHaveCount(0)
    const { trade } = await game(page)
    expect(trade.stock?.beeswax).toBe(2 * TRADE.wares.beeswax.portion)
    expect(trade.rumour).toBeTruthy()
  })

  await test.step('sits down until evening', async () => {
    await player.toTable()
    await expect(page.locator('.bench .says')).toContainText('Marta')
    await player.tool('Rest until evening').click()
    await expect.poll(() => hour(page), { timeout: 60_000 }).toBeGreaterThan(BALANCE.day.dayEnd - 0.3)
    await player.stepBack()
  })

  // The new page is in the Ledger, and what he bought stands in the purse.
  await page.keyboard.press('Tab')
  await page.getByRole('tab', { name: 'Recipes' }).click()
  const ledger = page.getByRole('dialog', { name: 'The Ledger' })
  await expect(ledger).toContainText('Comfrey Balm')
  await expect(ledger).toContainText('I learned this from Elsa')
  await page.getByRole('tab', { name: 'Purse' }).click()
  await expect(page.locator('.book').first()).toContainText('Learned from Elsa')
  await expect(page.locator('.stock')).toContainText('Beeswax')
  expect(problems).toEqual([])
})

for (const [who, id, name] of [['elsa', 'elsa8', 'Elsa, herbalist'], ['marta', 'marta1', 'Marta, innkeeper']] as const)
  test(`${name} gets her bottle from hand to hand`, async ({ page }) => {
    // Any letter of hers that asks for the draught he carries.
    const asked = (Object.keys(TRADE.letters) as LetterId[]).find((l) => TRADE.letters[l].who === who && TRADE.letters[l].potion === 'feverDraught') ?? id
    const player = await resume(page, saved({ points: pointsFor(3), open: [{ ...order(asked), wants: 1 }] }, 11, { hand: { kind: 'bottle', brew: carefulFever() }, ...(who === 'elsa' ? outside(7, 9) : outside(8.6, 17)) }))
    await player.toWoman(who)
    await page.keyboard.press('e')
    await page.getByRole('button', { name: 'Give the bottle' }).click()
    await expect(page.getByRole('dialog', { name }).locator('[data-total]')).toBeVisible()
    await page.getByRole('button', { name: 'Put the letter away' }).click()
    await expect(page.locator('.talk')).toHaveCount(0)
    const { trade, hand } = await game(page)
    expect(hand).toBeNull()
    expect(trade.past).toContain(asked)
    expect(trade.coins).toBeGreaterThan(0)
  })

const portions = (id: TaughtId) => Object.fromEntries(Object.entries(TRADE.wares).filter(([, w]) => w.recipe === id).map(([ware, w]) => [ware, w.portion * 2]))
const learned = (id: TaughtId) => saved({ points: pointsFor(6), made: 1, coins: 20, knows: TAUGHT.slice(0, TAUGHT.indexOf(id) + 1), stock: portions(id), open: [order('marta6')] }, 9)

test('makes a Comfrey Balm for the first time, step by step as he is told', async ({ page }) => {
  const player = await resume(page, learned('comfreyBalm'))
  await player.take(4, 3)
  await player.grindTo(0.3)
  const said = await player.follow(4, [67, 76, 1.8, 3], {
    'Now the wax': () => player.key('2'),
    'Everything is drawn out': player.coolDown,
    'It begins to set': player.stir,
    'It cools too fast': async () => {
      await player.key('3')
      await player.stir()
    },
  })
  expect(said).toEqual(expect.arrayContaining(['Now the wax', 'Everything is drawn out', 'It begins to set']))
  // Whoever only does what he is told makes a good one the first time. A better one takes practice.
  expect(await player.bottle(), player.label).toBeGreaterThanOrEqual(75)
  console.log(player.label)
})

test('makes a Sleep Cordial for the first time, under a lid and through the settling jar', async ({ page }) => {
  const player = await resume(page, learned('sleepCordial'))
  await player.take(4, 3)
  const said = await player.follow(4, [60, 67, 1.1, 2], {
    'Add 1 root of valerian': async () => {
      await player.key('2')
      await page.waitForTimeout(200)
    },
    'Put the lid on': () => player.key('Space'),
  })
  expect(said).toEqual(['Add 1 root of valerian', 'Put the lid on'])
  await expect(page.locator('.hint')).toContainText('settling jar')
  await player.settle()
  expect(await player.bottle(), player.label).toBeGreaterThanOrEqual(62)
  console.log(player.label)
})

test('makes an Iron Gall Ink for the first time, pinch by pinch', async ({ page }) => {
  const player = await resume(page, learned('ironGallInk'))
  await player.take(4, 3)
  await player.grindTo(0.56)
  const said = await player.follow(3, [84, 92, 2.6], {
    'Now the iron': async () => {
      await player.key('Space')
      await page.waitForTimeout(400)
    },
    'A lump of gum': () => player.key('2'),
  })
  expect(said[0]).toBe('Now the iron')
  expect(await player.bottle(), player.label).toBeGreaterThanOrEqual(62)
  console.log(player.label)
})

test('at night the inn is open longer than the house of Elsa', async ({ page }) => {
  await resume(page, saved({ points: 300 }, 22.4, outside(6, 11)))
  const people = () => page.evaluate(() => {
    const { people } = (window as unknown as { ledger: { people: Record<string, { indoors: boolean }> } }).ledger
    return [people.elsa!.indoors]
  })
  await expect.poll(people).toEqual([true])
  expect(await page.evaluate(() => (window as unknown as { ledger: { neighbours: Record<string, { mind: { busy: string } }> } }).ledger.neighbours.marta!.mind.busy)).not.toBe('away')
})

type Sides = Record<'l' | 'r', number | null>
interface Ledger {
  useGame: { getState(): { squareReady: boolean }; setState(change: (s: { world: object }) => object): void }
  neighbours: Record<string, { mind: Record<string, unknown>; miss: Sides; bend: Sides }>
  HERS: Record<string, Record<string, { x: number; z: number; yaw?: number }>>
}
/** What each of them does with her hands, where, and the moments at which to look, in seconds. */
const WORK: readonly { who: 'elsa' | 'marta'; busy: string; spot: string; hour: number; hands: readonly ('l' | 'r')[]; at: readonly number[]; before?: string }[] = [
  { who: 'elsa', busy: 'sort', spot: 'table', hour: 11, hands: ['l', 'r'], at: [2, 3.5, 5, 7] },
  { who: 'elsa', busy: 'hang', spot: 'rack', hour: 11, hands: ['l', 'r'], at: [2.5, 4, 6] },
  { who: 'elsa', busy: 'water', spot: 'path', hour: 11, hands: ['r'], at: [2.5, 4] },
  { who: 'marta', busy: 'sweep', spot: 'floor', hour: 8, hands: ['l', 'r'], at: [2, 3, 4.5, 6] },
  { who: 'marta', busy: 'wipe', spot: 'near', hour: 8, hands: ['l', 'r'], at: [2.5, 4, 5.5] },
]
test('the hands of Elsa and Marta lie on what they hold, and no wrist is bent like a broken one', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 140 })
  await page.addInitScript(() => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'low', muted: true })))
  await page.goto('/?debug&place=elsa&time=11')
  await page.waitForFunction(() => (window as unknown as { ledger?: Ledger }).ledger?.useGame.getState().squareReady, null, { timeout: 100_000 })
  await page.waitForTimeout(1000)
  for (const { who, busy, spot, hour, hands, at, before = null } of WORK)
    for (const since of at) {
      const { miss, bend } = await page.evaluate(
        async ([who, busy, spot, hour, since, before]) => {
          const { useGame, neighbours, HERS } = (window as unknown as { ledger: Ledger }).ledger
          useGame.setState((s) => ({ world: { ...s.world, time: 24 + hour } }))
          const { closeUp } = (window as unknown as { ledger: { closeUp: { at: object } } }).ledger
          const p = HERS[who]![spot]!
          closeUp.at = { eye: [p.x + 1.6, 1.5, p.z + (who === 'elsa' ? 1.8 : -1.8)], to: [p.x, 1, p.z], fov: 50 }
          for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r))
          // Held at one moment until her arms have come to rest there.
          for (let i = 0; i < 40; i++) {
            Object.assign(neighbours[who]!.mind, { x: p.x, z: p.z, yaw: p.yaw ?? 0, busy, at: spot, going: false, indoors: false, way: [], since, before })
            await new Promise((r) => requestAnimationFrame(r))
          }
          return { miss: { ...neighbours[who]!.miss }, bend: { ...neighbours[who]!.bend } }
        },
        [who, busy, spot, hour, since, before] as const,
      )
      for (const hand of hands) {
        const where = `${who}, ${busy}, ${since} s, ${hand === 'l' ? 'left' : 'right'} hand`
        expect(miss[hand], where).not.toBeNull()
        expect(miss[hand]!, `${where}: metres from palm to tool`).toBeLessThan(0.03)
        expect(bend[hand]!, `${where}: bend of the wrist, in radians`).toBeLessThan(1.25)
      }
    }
})
