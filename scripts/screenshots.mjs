// Takes the pictures for the README from a running preview (npm run preview -- --port 4173).
// Usage: [SIZE=390x844] [SCALE=2] node scripts/screenshots.mjs <folder> [name ...]
// A SIZE narrower than a laptop is shown as a phone.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [folder = 'docs', ...only] = process.argv.slice(2)
mkdirSync(folder, { recursive: true })

const record = { seconds: 40, hotSeconds: 0, peak: 86, heatSum: 3200 }
const brew = { vessel: 'cauldron', ingredient: 'willowBark', measures: 3, water: 4, fineness: 0.8, extracted: 0.92, bitter: 0.02, scorched: 0, cloud: 0, carried: 0, collected: 1, record }
const report = { potion: 'feverDraught', ingredient: 'willowBark', quality: 67, strength: 92, purity: 44, proportions: 100, notes: [{ about: 'strength', good: true, reason: 'right' }, { about: 'purity', good: false, reason: 'hot' }, { about: 'proportions', good: true, reason: 'right' }] }
const pot = (over) => ({ cauldron: { water: 4, charge: { ingredient: 'willowBark', measures: 3, fineness: 0.8 }, fuel: 3, air: 0, fire: 0.75, temp: 82, ironTemp: 112, extracted: 0.6, bitter: 0, scorched: 0, cloud: 0, record, ...over } })
const still = (over) => ({ alembic: { water: 1, charge: { ingredient: 'vinegar', measures: 4, fineness: 0 }, flame: 0.5, heat: 0.5, temp: 97, vapour: 0.8, collected: 0.4, impurity: 0.004, record, ...over } })
const ledger = { station: null, ledger: 'recipes' }

const outside = (hour, weather) => ({ time: 24 + hour, weather, before: weather, begun: true, since: 0, until: 1e6, damp: weather === 'rain' || weather === 'storm' ? 1 : 0 })

/** Somebody who has been at it for a few days. */
const order = (id, wants, sent = [], more = {}) => ({ id, day: 5, wants, sent, ...more })
const all = ['mortar', 'rack', 'marks', 'bellows', 'coil', 'cauldron', 'lens', 'tall', 'head']
const trade = { seed: 1, day: 5, points: 620, made: 1, coins: 147, owned: ['mortar', 'rack'], open: [order('marta5', 2, [81]), order('tobias4', 1), order('elsa10', 1)], chosen: 'tobias4', past: ['marta1'], gone: [], wrote: {}, unread: false, work: null, book: [{ day: 5, what: 'elsa3', pennies: 8 }, { day: 4, what: 'rack', pennies: -40 }, { day: 4, what: 'marta2', pennies: 9 }, { day: 3, what: 'bram3', pennies: 17 }, { day: 2, what: 'mortar', pennies: -18 }] }

const done = { requests: Object.fromEntries(['feverDraught', 'fieldTonic', 'rustRemover'].map((id) => [id, { read: true, fulfilled: true, sent: 88 }])) }

const scenes = {
  title: { phase: 'title' },
  intro: { phase: 'intro' },
  workshop: { brewery: { ...pot({ temp: 90, fire: 0.9 }), ...still() } },
  // The hours and the weather. `at` looks from one place to another, with an angle in degrees.
  dawn: { world: outside(6.4, 'mist'), at: [[3.2, 2.2, 2.3], [-1.6, 0.8, -1], 62] },
  noon: { world: outside(12.5, 'clear'), at: [[3.2, 2.2, 2.3], [-1.6, 0.8, -1], 62] },
  evening: { world: outside(18.4, 'clear'), at: [[3.2, 2.2, 2.3], [-1.6, 0.8, -1], 62] },
  storm: { world: outside(23.5, 'storm'), at: [[3.2, 2.2, 2.3], [-1.6, 0.8, -1], 62] },
  rain: { world: outside(17, 'rain'), at: [[-3.05, 1.8, 1.9], [-3.99, 1.88, 1.95], 42] },
  cat: { world: outside(20.4, 'clear'), at: [[-0.95, 0.8, 0.35], [-1.95, 0.12, -0.55], 32] },
  fireside: { station: 'fireside', world: outside(19.5, 'clear') },
  shelf: { station: 'shelf', trade: { ...trade, chosen: 'marta5' }, progress: done, world: outside(9.6, 'clear') },
  mortar: { station: 'mortar', brewery: { mortar: { ingredient: 'willowBark', measures: 3, fineness: 0.3 } } },
  cauldron: { station: 'cauldron', brewery: pot({}) },
  boiling: { station: 'cauldron', brewery: pot({ water: 3, charge: { ingredient: 'woodAsh', measures: 4, fineness: 0.3 }, fuel: 4.4, fire: 1.05, temp: 101, ironTemp: 170, extracted: 0.7 }) },
  spoiled: { station: 'cauldron', brewery: pot({ fuel: 4.6, fire: 1.1, temp: 99, ironTemp: 170, scorched: 0.42, extracted: 0.95, bitter: 0.12 }) },
  alembic: { station: 'alembic', brewery: still({}) },
  rushed: { station: 'alembic', brewery: still({ flame: 1, heat: 1, temp: 105, vapour: 4, impurity: 0.22 }) },
  bottling: { station: 'bottling', hand: { kind: 'brew', brew } },
  delivery: { station: 'delivery', hand: { kind: 'bottle', brew, report } },
  result: { result: { best: true, report } },
  letter: { reply: { potion: 'feverDraught', grade: 'fine', quality: 88, accepted: true, extra: false } },
  recipes: ledger,
  requests: { ...ledger, ledger: 'requests' },
  notes: { ...ledger, ledger: 'notes', progress: { notes: { feverDraught: { best: 91, brewed: 2 }, fieldTonic: { best: 54, brewed: 1 }, rustRemover: { best: 0, brewed: 0 } } } },
  // The square. `stand` is where he stands and looks.
  square: { place: 'square', stand: { x: -0.5, z: 5.9, yaw: Math.PI - 0.02 }, world: outside(15.6, 'clear') },
  'square-noon': { place: 'square', stand: { x: 0.2, z: 5.9, yaw: Math.PI - 0.3 }, world: outside(12.5, 'clear') },
  valley: { place: 'square', stand: { x: -7.6, z: 6.6, yaw: Math.PI / 2 }, world: outside(10, 'clear'), at: [[-7.9, 1.9, 5.7], [-20, 1.0, 5], 58] },
  bram: { place: 'square', stand: { x: -2.3, z: 14.6, yaw: 1.2 }, world: outside(10.4, 'clear'), work: ['anvil', 'hammer', 3, 1.45], at: [[-4.75, 1.56, 13.35], [-6.45, 1.12, 12.3], 44] },
  talk: { place: 'square', near: 1.2, world: outside(9.4, 'rain'), talk: { who: 'bram', lines: ['rainRoof', 'rustWaits', 'bye'], at: 0 } },
  bench: { place: 'square', stand: { x: -5.2, z: 6.4, yaw: 1.9 }, world: outside(18.9, 'clear'), at: [[-6.95, 1.35, 6.75], [-8.45, 0.86, 8.4], 46] },
  'square-storm': { place: 'square', stand: { x: 1.2, z: 6.2, yaw: Math.PI + 0.12 }, world: outside(14, 'storm') },
  'square-night': { place: 'square', stand: { x: 0.6, z: 8.6, yaw: Math.PI / 2 + 0.75 }, world: outside(21.6, 'clear') },
  orders: { ...ledger, ledger: 'requests', trade },
  purse: { ...ledger, ledger: 'purse', trade },
  rank: { ledger: 'rank', trade },
  thanks: { trade, answer: { inPerson: false, answer: { kind: 'done', id: 'marta5', sent: [81, 93], points: 93, lateDays: 0, kept: true, bill: { bottles: 12, better: 4, wish: 4, late: 0, total: 20 } } } },
  things: { trade: { ...trade, owned: all }, brewery: { ...pot({ temp: 88, fire: 0.9 }), ...still() }, stand: { x: 2.4, z: 1.9, yaw: 0 }, world: outside(16.5, 'clear'), at: [[0.75, 1.62, 1.05], [-0.1, 0.72, -1.7], 62] },
  journeyman: { trade, risen: { from: 3, to: 4, rank: 'journeyman' }, stand: { x: 0.83, z: 1.82, yaw: 0.4 }, world: outside(16.5, 'clear') },
  counter: { place: 'square', near: 1.2, world: outside(10.4, 'clear'), trade, talk: { who: 'bram', lines: ['clear', 'counter', 'bye'], at: 1, counter: { sold: null } } },
  // Elsa, Marta and the three recipes. `her` holds one of them at one moment of what she does.
  elsa: { place: 'square', stand: { x: 3, z: 12, yaw: 0 }, world: outside(10.6, 'clear'), her: ['elsa', 'table', 'sort', 3.4], at: [[10.35, 1.62, 6.55], [11.75, 1.18, 3.9], 44] },
  marta: { place: 'square', stand: { x: 3, z: 12, yaw: 0 }, world: outside(9.2, 'clear'), her: ['marta', 'near', 'wipe', 3.2], at: [[11.9, 1.62, 17.95], [10.1, 1.0, 20.2], 46] },
  garden: { place: 'square', stand: { x: 3, z: 12, yaw: 0 }, world: outside(9.2, 'clear'), her: ['elsa', 'path', 'water', 3.4], at: [[9.7, 1.75, 8.3], [7.9, 0.75, 5.2], 50] },
  lesson: { place: 'square', near: 1.2, world: outside(11.2, 'clear'), trade: { ...trade, knows: ['comfreyBalm'], stock: { comfreyRoot: 3 } }, talk: { who: 'elsa', lines: ['clear', 'lesson', 'bye'], at: 1, counter: { sold: null } } },
  balm: { station: 'cauldron', trade: { ...trade, knows: ['comfreyBalm'], stock: { comfreyRoot: 3, beeswax: 2 } }, progress: done, world: outside(15.4, 'clear'), brewery: pot({ charge: { ingredient: 'comfreyRoot', measures: 3, fineness: 0.34 }, fuel: 1, fire: 0.3, temp: 57, ironTemp: 60, extracted: 0.94, stir: 1, craft: { added: { beeswax: 2 }, melted: 1, set: 0.45, lumps: 0.02, lost: 0, bitten: 0, froth: 0, clots: 0 } }) },
  jar: { station: 'bottling', trade: { ...trade, knows: ['comfreyBalm', 'sleepCordial'] }, progress: done, world: outside(16.2, 'clear'), brewery: { jar: { brew: { ...brew, ingredient: 'chamomile', cloud: 0.6, craft: { added: { valerian: 1, honey: 2 }, melted: 0, set: 0, lumps: 0, lost: 0.05, bitten: 0, froth: 0, clots: 0 } }, settled: 0.96, tilt: 0.5, poured: 0.42, drawn: 0 } } },
  // Tobias and Rowan, and what he can wear.
  tobias: { place: 'square', stand: { x: 3, z: 12, yaw: 0 }, world: outside(11, 'clear'), her: ['tobias', 'middle', 'blow', 4, 'gather'], at: [[13.42, 1.62, 9.45], [14.78, 1.3, 9.01], 44] },
  rowan: { place: 'square', stand: { x: 3, z: 12, yaw: 0 }, world: outside(11, 'clear'), her: ['rowan', 'seat', 'sew', 1.3, 'cut'], at: [[11.99, 1.35, 18.2], [13.12, 0.85, 19.13], 42] },
  east: { place: 'square', stand: { x: 10.4, z: 12.9, yaw: -Math.PI / 2 }, world: outside(12, 'clear'), her: ['rowan', 'table', 'cut', 3.3, 'sew'], at: [[6.6, 2.0, 13.4], [14.5, 1.75, 12.6], 50] },
  fitting: { place: 'square', stand: { x: 12.3, z: 15.86, yaw: Math.PI / 2 }, world: outside(11, 'clear'), trade, her: ['rowan', 'table', 'serve', 3, 'cut'], fitting: { slot: 'robe', held: 'red', turns: 0 }, talk: { who: 'rowan', lines: ['clear'], at: 0, counter: { sold: null } } },
  'inn-evening': { place: 'square', stand: { x: 3, z: 9, yaw: 0 }, world: outside(19.6, 'clear'), at: [[7.3, 1.8, 15.2], [10.6, 1.9, 22.4], 58] },
  // One batch for three bottles, and the hours that a brew takes. Those would go by while the picture is taken, so they have not begun yet.
  batch: { station: 'bottling', trade, progress: done, hand: { kind: 'brew', brew: { ...brew, measures: 9, water: 12 } }, pour: 0.62 },
  crate: { trade, hand: { kind: 'bottle', count: 3, brew, report }, stand: { x: 0.2, z: 0.6, yaw: 0 }, world: outside(15.4, 'clear'), at: [[1.05, 1.72, -1.15], [0.2, 1.24, 0.6], 40] },
  hours: { world: outside(16.4, 'clear'), lapse: { from: 40.4, until: 42.4, spent: -4200, letters: false }, at: [[1.45, 1.9, -0.86], [-2.5, 0.78, 1.95], 58] },
  closing: { closing: 'showing', brewery: pot({ temp: 60, fire: 0.6 }) },
}

const own = '/opt/pw-browsers/chromium'
const browser = await chromium.launch({ ...(existsSync(own) ? { executablePath: own } : {}), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number)
const phone = width < 1000
const page = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: Number(process.env.SCALE ?? 1) })
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.addInitScript(() => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'high', sensitivity: 1, textSize: 'normal', reducedMotion: true, muted: true })))
await page.goto('http://localhost:4173/?debug')
await page.locator('.loading.is-done').waitFor({ state: 'attached', timeout: 120_000 })
// The finer pictures arrive after the start, one for each frame. In a small window that takes seconds, not minutes.
const { later } = JSON.parse(readFileSync(new URL('../src/world/art/files.json', import.meta.url), 'utf8'))
await page.setViewportSize({ width: Math.round(width / 4), height: Math.round(height / 4) })
await page.waitForFunction((n) => performance.getEntriesByType('resource').filter((e) => e.name.includes('/art/fine/')).length >= n, Object.keys(later).length, { timeout: 180_000 })
await page.waitForTimeout(2000)
await page.waitForFunction(() => window.ledger.useGame.getState().squareReady, null, { timeout: 120_000 })
await page.setViewportSize({ width, height })
const start = await page.evaluate(() => JSON.stringify(window.ledger.useGame.getState()))
for (const [name, scene] of Object.entries(scenes)) {
  if (only.length && !only.includes(name)) continue
  await page.evaluate(
    ([start, scene]) => {
      const { useGame, player, view, closeUp, STATIONS } = window.ledger
      const { at, stand, near: _near, work: _work, her: _her, pour, trade, ...shown } = scene
      if (pour) window.ledger.pouring.share = pour
      closeUp.at = at ? { eye: at[0], to: at[1], fov: at[2] } : null
      const clean = JSON.parse(start)
      for (const r of Object.values(clean.progress.requests)) r.read = true
      const s = stand ? stand : scene.station ? STATIONS[scene.station].stand : { x: 0.25, z: 0.95, yaw: 0.62 }
      Object.assign(player, s)
      Object.assign(view, { yaw: s.yaw, pitch: 0.24, sinceLook: 0 })
      useGame.setState({ ...clean, phase: 'play', ...shown, world: { ...clean.world, ...scene.world }, brewery: { ...clean.brewery, ...scene.brewery }, progress: { ...clean.progress, ...scene.progress }, trade: { ...clean.trade, ...trade } })
    },
    [start, scene],
  )
  if (scene.near) {
    // Up to them first, wherever their work has taken them, and only then they talk.
    await page.evaluate(() => window.ledger.useGame.setState({ talk: null }))
    await page.waitForTimeout(1500)
    await page.evaluate(([away, talk]) => {
      const { people, player, useGame } = window.ledger
      const who = people[talk.who]
      Object.assign(player, talk.who === 'bram' ? { x: who.x + away, z: who.z + 0.4 } : { x: who.x - 0.3, z: who.z + (talk.who === 'elsa' ? 1.6 : -1.4) })
      useGame.setState({ talk })
    }, [scene.near, scene.talk])
  }
  // In the square nothing but the square, and time for the dark of the door to pass.
  if (scene.place && !scene.talk) await page.addStyleTag({ content: '.whisper, .hint { display: none !important }' })
  if (scene.place) await page.waitForFunction(() => Number(document.querySelector('.passage').style.opacity) < 0.01, null, { timeout: 90_000 })
  // `work` holds Bram at one moment of what he does, and `her` one of the others.
  await page.evaluate(([work, her]) => {
    const { smith, SPOTS, neighbours, HERS } = window.ledger
    cancelAnimationFrame(window.holding)
    if (her) {
      const [who, at, busy, since, before = null] = her
      const hold = () => {
        Object.assign(neighbours[who].mind, HERS[who][at], { at, busy, since, before, going: false, way: [], indoors: false, speed: 0 })
        window.holding = requestAnimationFrame(hold)
      }
      return hold()
    }
    if (!work) return
    const [at, busy, step, since] = work
    const hold = () => {
      Object.assign(smith.mind, SPOTS[at], { at, busy, step, since, going: false, way: [], iron: 1 })
      window.holding = requestAnimationFrame(hold)
    }
    hold()
  }, [scene.work, scene.her])
  // Without a graphics card a frame can take seconds, and the camera needs a few.
  await page.waitForTimeout(name === 'closing' ? 9000 : 4500 * Number(process.env.SCALE ?? 1))
  await page.screenshot({ path: `${folder}/${name}.jpg`, type: 'jpeg', quality: 86 })
}
await browser.close()
