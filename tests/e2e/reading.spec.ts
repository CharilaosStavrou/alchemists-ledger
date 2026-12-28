import { expect, test, type Page } from '@playwright/test'
import { Player } from './player'

type Ledger = { useGame: { setState(change: unknown): void; getState(): Record<string, unknown> } }
const setGame = (page: Page, change: Record<string, unknown>) => page.evaluate((c) => (window as unknown as { ledger: Ledger }).ledger.useGame.setState(c), change)

const brew = { vessel: 'cauldron', ingredient: 'willowBark', measures: 3, water: 4, fineness: 0.8, extracted: 0.92, bitter: 0.02, scorched: 0, cloud: 0, carried: 0, collected: 1, record: { seconds: 40, hotSeconds: 0, peak: 86, heatSum: 3200 } }
const report = { potion: 'feverDraught', ingredient: 'willowBark', quality: 67, strength: 92, purity: 44, proportions: 100, notes: [{ about: 'strength', good: true, reason: 'right' }, { about: 'purity', good: false, reason: 'hot' }, { about: 'proportions', good: true, reason: 'right' }] }
const quiet = { phase: 'play', station: null, near: null, ledger: null, settingsOpen: false, result: null, reply: null, answer: null, closing: 'no', hand: null, talk: null, notice: null, rising: null, risen: null, lapse: null }
/** Somebody who has been at it for a few days. */
const order = (id: string, wants: number, sent: number[] = [], more: object = {}) => ({ id, day: 5, wants, sent, ...more })
const trade = {
  seed: 1, day: 5, points: 620, made: 1, coins: 147, owned: ['mortar', 'rack', 'marks'], chosen: 'tobias4', past: ['marta1', 'elsa1'], gone: ['bram2'], wrote: {}, unread: false,
  open: [order('marta5', 2, [81]), order('tobias4', 1), order('lord1', 2, [], { whims: 1 })],
  work: { good: ['feverDraught'], waits: { fieldTonic: 88 }, tries: 1 },
  book: [{ day: 5, what: 'elsa3', pennies: 8 }, { day: 4, what: 'mortar', pennies: -18 }, { day: 0, what: 'feverDraught', pennies: 7 }],
}
const working = { ...trade, points: 900, made: 1 }
/** And somebody who knows all three recipes of Elsa, with something of everything in the house. */
const learned = { ...working, knows: ['comfreyBalm', 'sleepCordial', 'ironGallInk'], stock: { comfreyRoot: 9, beeswax: 6, chamomile: 6, valerian: 2, honey: 4, oakGalls: 6, ironVitriol: 12, gum: 2 }, book: [{ day: 5, what: 'comfreyRoot', pennies: -6 }, { day: 5, what: 'comfreyBalm', pennies: -8 }, ...working.book] }
const nothing = { cauldron: { water: 0, charge: null, fuel: 0, air: 0, fire: 0, ironTemp: 18, temp: 18, extracted: 0, bitter: 0, scorched: 0, cloud: 0, record: brew.record }, alembic: { water: 0, charge: null, flame: 0, heat: 0, temp: 18, vapour: 0, collected: 0, impurity: 0, record: brew.record }, mortar: null }
const craft = { added: {}, melted: 0, set: 0, lumps: 0, lost: 0, bitten: 0, froth: 0, clots: 0 }
const ink = { ...nothing, cauldron: { ...nothing.cauldron, water: 3, charge: { ingredient: 'oakGalls', measures: 3, fineness: 0.6 }, fuel: 2, fire: 0.5, temp: 88, ironTemp: 100, extracted: 0.93, craft: { ...craft, added: { ironVitriol: 3 }, bitten: 2.9 } } }
const herbs = { ...nothing, cauldron: { ...nothing.cauldron, water: 4, charge: { ingredient: 'chamomile', measures: 3, fineness: 0 }, fuel: 2, fire: 0.5, temp: 62, ironTemp: 80, extracted: 0.3 } }
const settling = { ...nothing, jar: { brew: { ...brew, ingredient: 'chamomile', craft: { ...craft, added: { valerian: 1, honey: 2 } } }, settled: 0.97, tilt: 0.3, poured: 0.4, drawn: 0 } }
const fulfilled = { requests: Object.fromEntries(['feverDraught', 'fieldTonic', 'rustRemover'].map((id) => [id, { read: true, fulfilled: true, sent: 88 }])), notes: Object.fromEntries(['feverDraught', 'fieldTonic', 'rustRemover', 'comfreyBalm', 'sleepCordial', 'ironGallInk'].map((id) => [id, { best: 88, brewed: 0 }])) }
const thanks = { kind: 'done', id: 'marta5', sent: [81, 93], points: 93, lateDays: 1, kept: true, bill: { bottles: 12, better: 4, wish: 4, late: -3, total: 17 } }
const judged = { kind: 'judged', rank: 'journeyman', points: 90, accepted: false, verdicts: [{ who: 'marta', potion: 'feverDraught', quality: 88, good: true }, { who: 'elsa', potion: 'fieldTonic', quality: 71, good: false }, { who: 'bram', potion: 'rustRemover', quality: 90, good: true }] }
const screens: Record<string, Record<string, unknown>> = {
  title: { phase: 'title' },
  intro: { phase: 'intro' },
  walking: { near: 'desk', hand: { kind: 'brew', brew } },
  door: { near: 'door', notice: 'brewLeft' },
  talk: { talk: { who: 'bram', lines: ['first', 'rustHidden', 'bye'], at: 1 } },
  fireside: { station: 'fireside' },
  shelf: { station: 'shelf' },
  mortar: { station: 'mortar', hand: { kind: 'ingredient', portion: { ingredient: 'willowBark', measures: 3, fineness: 0 } } },
  cauldron: { station: 'cauldron', hand: { kind: 'ingredient', portion: { ingredient: 'willowBark', measures: 3, fineness: 0.8 } } },
  alembic: { station: 'alembic', hand: { kind: 'ingredient', portion: { ingredient: 'vinegar', measures: 4, fineness: 0 } } },
  bottling: { station: 'bottling', hand: { kind: 'brew', brew } },
  delivery: { station: 'delivery', hand: { kind: 'bottle', brew, report } },
  recipes: { ledger: 'recipes' },
  requests: { ledger: 'requests' },
  notes: { ledger: 'notes' },
  settings: { settingsOpen: true },
  result: { result: { best: true, report } },
  reply: { reply: { potion: 'feverDraught', grade: 'fine', quality: 88, accepted: true, extra: false } },
  closing: { closing: 'showing' },
  orders: { ledger: 'requests', trade: working },
  'no orders': { ledger: 'requests', trade: { ...trade, open: [], work: null } },
  purse: { ledger: 'purse', trade },
  rank: { ledger: 'rank', trade },
  'order at the shelf': { station: 'shelf', trade, progress: fulfilled },
  'three bottles': { station: 'bottling', trade, progress: fulfilled, hand: { kind: 'brew', brew: { ...brew, measures: 9, water: 12 } } },
  'three bottles, nearly perfect': { trade, progress: fulfilled, hand: { kind: 'bottle', brew, report, count: 3 }, result: { best: false, report: { ...report, quality: 97, strength: 96, purity: 95, notes: [{ about: 'strength', good: true, reason: 'right', nearly: 'short' }, { about: 'purity', good: true, reason: 'right', nearly: 'long' }, { about: 'proportions', good: true, reason: 'right' }] } } },
  'a lost brew': { trade, progress: fulfilled, hand: { kind: 'bottle', brew, report }, result: { best: false, report: { ...report, quality: 23, strength: 95, purity: 4 } } },
  'the still drips': { station: 'alembic', trade, progress: fulfilled, brewery: { mortar: null, cauldron: { water: 0, charge: null, fuel: 0, air: 0, fire: 0, ironTemp: 18, temp: 18, extracted: 0, bitter: 0, scorched: 0, cloud: 0, record: brew.record }, alembic: { water: 3, charge: { ingredient: 'vinegar', measures: 12, fineness: 0 }, flame: 0.5, heat: 0.5, temp: 96, vapour: 0.7, collected: 0.3, impurity: 0.003, record: brew.record } } },
  'the hours go by': { lapse: { from: 120, until: 123.5, spent: 0, letters: true } },
  'order at the box': { station: 'delivery', trade: working, progress: fulfilled, hand: { kind: 'bottle', brew, report: { ...report, quality: 88 } } },
  thanks: { answer: { answer: thanks, inPerson: false }, trade },
  judges: { answer: { answer: judged, inPerson: false }, trade },
  counter: { talk: { who: 'bram', lines: ['day', 'counter', 'bye'], at: 1, counter: { sold: 'mortar' } }, trade },
  'what Elsa teaches': { talk: { who: 'elsa', lines: ['day', 'lesson', 'bye'], at: 1, counter: { sold: null } }, trade: { ...trade, knows: [] } },
  'the table of Elsa': { talk: { who: 'elsa', lines: ['day', 'lesson', 'bye'], at: 1, counter: { sold: 'comfreyRoot' } }, trade: learned },
  'news from Marta': { talk: { who: 'marta', lines: ['day', 'pie', 'gossip', 'bye'], at: 2, gossip: { weather: 'storm', early: false, late: true, next: 'aldous21' } }, trade: learned },
  'honey and wax': { talk: { who: 'marta', lines: ['day', 'pie', 'gossip', 'bye'], at: 1, counter: { sold: 'honey' } }, trade: learned },
  'at the table of the inn': { station: 'table', place: 'square' },
  'six jars': { station: 'shelf', trade: learned, progress: fulfilled, place: 'workshop' },
  iron: { station: 'cauldron', trade: learned, progress: fulfilled, brewery: ink },
  'the settling jar': { station: 'bottling', trade: learned, progress: fulfilled, brewery: settling },
  'six recipes': { ledger: 'notes', trade: learned, progress: fulfilled },
  'silver and herbs': { ledger: 'purse', trade: learned, progress: fulfilled },
  'a new level': { risen: { from: 1, to: 2 }, trade },
  'a new rank': { risen: { from: 3, to: 5, rank: 'journeyman' }, trade },
}

/** Everything on the page that holds words, with its real size on screen and its typeface. */
const texts = (page: Page) =>
  page.evaluate(() => {
    const out: { text: string; size: number; font: string }[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent!.trim()
      const box = walker.currentNode.parentElement!
      if (!text || box.closest('script, style, .unseen, .loading, #fps') || !box.checkVisibility()) continue
      const style = getComputedStyle(box)
      const svg = (box as unknown as SVGElement).ownerSVGElement
      const scale = svg ? svg.getBoundingClientRect().width / svg.viewBox.baseVal.width : 1
      out.push({ text: text.slice(0, 40), size: Math.round(parseFloat(style.fontSize) * scale * 10) / 10, font: style.fontFamily })
    }
    return out
  })

const sizes = [
  ['laptop', { width: 1280, height: 720 }],
  ['phone, upright', { width: 390, height: 844 }],
  ['phone, on its side', { width: 844, height: 390 }],
] as const

for (const [name, viewport] of sizes) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: name !== 'laptop', isMobile: name !== 'laptop' })

    test('all words are Uncial Antiqua, 20 px or larger, even with the smallest text setting', async ({ page }) => {
      const player = new Player(page)
      await player.open({ settings: { textSize: 'small', reducedMotion: true } })
      await expect.poll(() => page.evaluate(() => document.fonts.check('20px "Uncial Antiqua"', 'Ledger') && document.fonts.check('20px "Ledger Numerals"', '10'))).toBe(true)
      for (const [screen, state] of Object.entries(screens)) {
        await setGame(page, { ...quiet, ...state })
        await page.waitForTimeout(250)
        const found = await texts(page)
        expect(found.length, screen).toBeGreaterThan(0)
        for (const { text, size, font } of found) {
          expect(size, `${screen}: "${text}"`).toBeGreaterThanOrEqual(20)
          expect(font, `${screen}: "${text}"`).toMatch(/^"?Ledger Numerals"?, "?Uncial Antiqua"?/)
        }
      }
    })

    test('the Ledger shows every line, and nothing covers its tabs', async ({ page }) => {
      const player = new Player(page)
      await player.open({ settings: { textSize: 'huge', reducedMotion: true } })
      await setGame(page, quiet)
      const close = page.getByRole('button', { name: 'Close the Ledger' })
      // First the book of a new game, and then the same one with everything that came with the orders.
      for (const [tab, tabs] of [...['Recipes', 'Requests', 'Notes'].map((t) => [t, 3] as const), ...['Recipes', 'Requests', 'Notes', 'Purse', 'Rank'].map((t) => [t, 5] as const)]) {
        if (tabs === 5) await setGame(page, { trade: learned })
        await setGame(page, { ledger: tab.toLowerCase() })
        await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
        await expect(page.getByRole('tab')).toHaveCount(tabs)
        const bar = await page.evaluate(() => {
          const box = (e: Element) => e.getBoundingClientRect()
          const parts = [...document.querySelectorAll('.ribbon, .tome-close')].map(box)
          return {
            overlaps: parts.some((a, i) => parts.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)),
            inside: parts.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0),
            cut: [...document.querySelectorAll('.page')].some((p) => p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1),
          }
        })
        expect(bar, tab).toEqual({ overlaps: false, inside: true, cut: false })

        // Scroll to the very end: the last line must come fully into view, with the tabs still in reach.
        await page.locator('.tome-veil').evaluate((v) => v.scrollTo(0, v.scrollHeight))
        const last = await page.evaluate(() => {
          const lines = [...document.querySelectorAll('.page p, .page li, .page h3, .page button')].map((e) => e.getBoundingClientRect())
          return Math.max(...lines.map((r) => r.bottom)) <= innerHeight
        })
        expect(last, `${tab}: last line`).toBe(true)
        await expect(close).toBeInViewport({ ratio: 1 })
        for (const t of ['Recipes', 'Requests', 'Notes', 'Purse', 'Rank'].slice(0, tabs)) await expect(page.getByRole('tab', { name: t })).toBeInViewport({ ratio: 1 })
        await page.locator('.tome-veil').evaluate((v) => v.scrollTo(0, 0))
      }
      await page.getByRole('tab', { name: 'Notes' }).click()
      await close.click()
      await expect(page.locator('.tome')).toHaveCount(0)
    })
  })
}

for (const [name, viewport, textSize] of [
  ['laptop', { width: 1280, height: 720 }, 'normal'],
  ['laptop, largest text', { width: 1280, height: 720 }, 'huge'],
  ['small window', { width: 1000, height: 600 }, 'normal'],
  ['phone, upright', { width: 390, height: 844 }, 'normal'],
  ['small phone, upright', { width: 360, height: 640 }, 'small'],
  ['phone, on its side', { width: 844, height: 390 }, 'normal'],
] as const) {
  test.describe(`${name}, at the stations`, () => {
    test.use({ viewport, hasTouch: viewport.width < 1000, isMobile: viewport.width < 1000 })

    test('the panels never cover one another', async ({ page }) => {
      const player = new Player(page)
      await player.open({ settings: { textSize, reducedMotion: true } })
      const brewing = await page.evaluate(() => {
        const { brewery } = (window as unknown as { ledger: Ledger }).ledger.useGame.getState() as { brewery: { cauldron: object; alembic: object } }
        return {
          mortar: { ingredient: 'willowBark', measures: 3, fineness: 0.3 },
          cauldron: { ...brewery.cauldron, water: 4, charge: { ingredient: 'willowBark', measures: 3, fineness: 0.8 }, fuel: 3, fire: 0.7, temp: 82, extracted: 0.5 },
          alembic: { ...brewery.alembic, water: 1, charge: { ingredient: 'vinegar', measures: 4, fineness: 0 }, flame: 0.5, heat: 0.5, temp: 95, collected: 0.4 },
        }
      })
      const read = (r: { read: boolean; fulfilled: boolean }) => ({ ...r, read: true })
      const progress = { requests: { feverDraught: read({ read: true, fulfilled: false }), fieldTonic: read({ read: true, fulfilled: false }), rustRemover: read({ read: true, fulfilled: false }) }, notes: { feverDraught: { best: 0, brewed: 0 }, fieldTonic: { best: 0, brewed: 0 }, rustRemover: { best: 0, brewed: 0 } } }
      const world = await page.evaluate(() => (window as unknown as { ledger: Ledger }).ledger.useGame.getState().world as Record<string, unknown>)
      // In a storm there are two more tools at the hearth, and one more thing to read.
      const storm = { ...world, begun: true, weather: 'storm', before: 'storm', since: 0, until: 1e6, damp: 1 }
      // Wind alone brings one more tool, and the chain of the damper is pointed out.
      const wind = { ...world, begun: true, weather: 'wind', before: 'wind', since: 0, until: 1e6, damp: 0 }
      const drying = { ...brewing, drying: { logs: 2, damp: 0.5 } }
      // With the recipes of Elsa there are more jars, more to tip in, and one more vessel.
      const of = { progress: fulfilled, trade: { ...learned, owned: [] } }
      for (const [station, more] of [['shelf', {}], ['mortar', {}], ['cauldron', {}], ['cauldron', { world: wind }], ['cauldron', { world: storm }], ['cauldron', { world: storm, brewery: drying }], ['alembic', {}], ['fireside', { world, brewery: { ...brewing, cauldron: { ...brewing.cauldron, charge: null }, alembic: { ...brewing.alembic, charge: null } } }], ['shelf', of], ['cauldron', { ...of, brewery: herbs }], ['cauldron', { ...of, brewery: ink }], ['cauldron', { ...of, brewery: ink, world: storm }], ['bottling', { ...of, brewery: settling }]] as const) {
        await setGame(page, { ...quiet, progress, world, brewery: brewing, station, ...more })
        await page.waitForTimeout(400)
        const clashes = await page.evaluate(() => {
          const parts = [...document.querySelectorAll('.hint, .corner, .dial, .reading, .slip, .says, .gauge, .grains, .jars, .tools')]
            .map((e) => ({ name: e.className, box: e.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 0 && box.height > 0)
          const out: string[] = []
          parts.forEach((a, i) => {
            if (a.box.left < -1 || a.box.right > innerWidth + 1 || a.box.top < -1 || a.box.bottom > innerHeight + 1) out.push(`${a.name} leaves the screen`)
            parts.slice(i + 1).forEach((b) => {
              if (b.name === 'dial' && a.name === 'corner') return
              const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
              const tall = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
              if (wide > 2 && tall > 2) out.push(`${a.name} and ${b.name} by ${Math.round(wide)} x ${Math.round(tall)}`)
            })
          })
          return out
        })
        expect(clashes, station).toEqual([])
      }
    })
  })
}

test('the intro and the closing can never share the screen, even if the game says both', async ({ page }) => {
  const player = new Player(page)
  await player.open({ settings: { reducedMotion: true } })
  await setGame(page, { ...quiet, phase: 'intro', closing: 'showing' })
  await expect(page.locator('.words')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Turn the page' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Keep brewing' })).toHaveCount(0)

  await setGame(page, { ...quiet, phase: 'play', closing: 'showing' })
  await expect(page.locator('.words')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Keep brewing' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Turn the page' })).toHaveCount(0)
})

test('the intro is written on its own solid sheet, over the open book', async ({ page }) => {
  const player = new Player(page)
  await player.open({ settings: { reducedMotion: true } })
  await page.getByRole('button', { name: 'New game' }).click()
  const sheet = page.locator('.words .leaflet')
  await expect(sheet).toContainText('The old alchemist has gone travelling')
  const paper = await sheet.evaluate((e) => getComputedStyle(e).backgroundColor)
  expect(paper).toMatch(/^rgb\(/) // No transparency: nothing behind can show through.
})

for (const [name, viewport] of [['a small window', { width: 1000, height: 600 }], ['a laptop', { width: 1280, height: 720 }], ['a phone, upright', { width: 390, height: 844 }], ['a phone, on its side', { width: 844, height: 390 }]] as const) {
  test.describe(`walking about, in ${name}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 1000, isMobile: viewport.width < 1000 })
    test('nothing at the edge of the screen covers anything else', async ({ page }) => {
      const player = new Player(page)
      await player.open({ settings: { reducedMotion: true } })
      const portion = { ingredient: 'willowBark', measures: 3, fineness: 0.8 }
      for (const hand of [null, { kind: 'ingredient', portion }, { kind: 'brew', brew }]) {
        await setGame(page, { ...quiet, hand })
        await page.waitForTimeout(300)
        const clashes = await page.evaluate(() => {
          const parts = [...document.querySelectorAll('.hint, .corner, .holding, .whisper, .stick, .act')].map((e) => ({ name: e.className, box: e.getBoundingClientRect() }))
          return parts.flatMap((a, i) =>
            parts.slice(i + 1).flatMap((b) => {
              const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
              const tall = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
              return wide > 2 && tall > 2 ? [`${a.name} and ${b.name} by ${Math.round(wide)} x ${Math.round(tall)}`] : []
            }),
          )
        })
        expect(clashes).toEqual([])
      }
    })
  })
}
