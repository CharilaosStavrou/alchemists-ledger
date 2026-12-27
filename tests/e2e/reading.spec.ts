import { expect, test, type Page } from '@playwright/test'
import { Player } from './player'

type Ledger = { useGame: { setState(change: unknown): void; getState(): Record<string, unknown> } }
const setGame = (page: Page, change: Record<string, unknown>) => page.evaluate((c) => (window as unknown as { ledger: Ledger }).ledger.useGame.setState(c), change)

const brew = { vessel: 'cauldron', ingredient: 'willowBark', measures: 3, water: 4, fineness: 0.8, extracted: 0.92, bitter: 0.02, scorched: 0, cloud: 0, carried: 0, collected: 1, record: { seconds: 40, hotSeconds: 0, peak: 86, heatSum: 3200 } }
const report = { potion: 'feverDraught', ingredient: 'willowBark', quality: 67, strength: 92, purity: 44, proportions: 100, notes: [{ about: 'strength', good: true, reason: 'right' }, { about: 'purity', good: false, reason: 'hot' }, { about: 'proportions', good: true, reason: 'right' }] }
const quiet = { phase: 'play', station: null, near: null, ledger: null, settingsOpen: false, result: null, reply: null, closing: 'no', hand: null, talk: null, notice: null }
const screens: Record<string, Record<string, unknown>> = {
  title: { phase: 'title' },
  intro: { phase: 'intro' },
  walking: { near: 'desk', hand: { kind: 'brew', brew } },
  door: { near: 'door', notice: 'brewLeft' },
  talk: { talk: { lines: ['first', 'rustHidden', 'bye'], at: 1 } },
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
      for (const tab of ['Recipes', 'Requests', 'Notes']) {
        await setGame(page, { ledger: tab.toLowerCase() })
        await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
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
          const lines = [...document.querySelectorAll('.page p, .page li, .page h3')].map((e) => e.getBoundingClientRect())
          return Math.max(...lines.map((r) => r.bottom)) <= innerHeight
        })
        expect(last, `${tab}: last line`).toBe(true)
        await expect(close).toBeInViewport({ ratio: 1 })
        for (const t of ['Recipes', 'Requests', 'Notes']) await expect(page.getByRole('tab', { name: t })).toBeInViewport({ ratio: 1 })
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
      for (const [station, more] of [['shelf', {}], ['mortar', {}], ['cauldron', {}], ['cauldron', { world: wind }], ['cauldron', { world: storm }], ['cauldron', { world: storm, brewery: drying }], ['alembic', {}], ['fireside', { world, brewery: { ...brewing, cauldron: { ...brewing.cauldron, charge: null }, alembic: { ...brewing.alembic, charge: null } } }]] as const) {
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
