// Checks every combination of clothes for cloth that comes through other cloth, with a running preview on port 4173:
// node scripts/clothes.mjs [hats|gloves|aprons] [how many of the worst to print]
// Aprons: every robe with every apron, with and without the cloak. Hats: every hat with every robe, with and without the cloak.
// Gloves: every pair with every robe. Which hat goes with which apron or which gloves makes no difference: they never touch.
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [only, most = 25] = process.argv.slice(2)
const own = '/opt/pw-browsers/chromium'
const browser = await chromium.launch({ ...(existsSync(own) ? { executablePath: own } : {}), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 64, height: 36 } })
page.on('pageerror', (e) => console.log('page error:', e.message))
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 400)))
await page.addInitScript(() => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'low', muted: true, reducedMotion: true })))
await page.goto('http://localhost:4173/?debug&fps&wearing')
await page.locator('.loading.is-done').waitFor({ state: 'attached', timeout: 60_000 })
await page.waitForFunction(() => window.ledgerWear && window.ledgerGl, null, { timeout: 30_000 })
// Nothing else has to be drawn meanwhile.
await page.evaluate(() => { window.requestAnimationFrame = () => 0 })

const ROBES = ['robe', 'yellow', 'red', 'brown', 'blue', 'master']
const APRONS = [null, 'leather', 'linen', 'canvas', 'waxed', 'adept']
const HATS = ['cap', 'coif', 'straw', 'chaperon', 'acorn']
const GLOVES = ['gloves', 'thick', 'fine', 'mitts', 'adepts', null]
const CLOAKS = [null, 'cloak']
const sets = {
  aprons: ROBES.flatMap((robe) => APRONS.flatMap((apron) => CLOAKS.map((cloak) => ({ hat: null, robe, apron, gloves: 'gloves', cloak })))),
  hats: ROBES.flatMap((robe) => HATS.flatMap((hat) => CLOAKS.map((cloak) => ({ hat, robe, apron: null, gloves: 'gloves', cloak })))),
  gloves: ROBES.flatMap((robe) => GLOVES.map((gloves) => ({ hat: null, robe, apron: null, gloves, cloak: null }))),
}
const POSES = { aprons: ['stand', 'walk', 'step', 'stride', 'long', 'carry', 'bent'], hats: ['stand', 'stride', 'bent'], gloves: ['stand', 'walk', 'stride', 'carry'] }
const start = Date.now()
let last = start
for (const [name, looks] of Object.entries(sets)) {
  if (only && only !== name) continue
  const faults = []
  for (let i = 0; i < looks.length; i += 3) {
    faults.push(...(await page.evaluate(([l, p]) => window.ledgerWear(window.ledgerGl, l, p), [looks.slice(i, i + 3), POSES[name]])))
    if (Date.now() - last > 20_000) { last = Date.now(); console.log(`${name}: ${i + 3} of ${looks.length} looks, ${Math.round((last - start) / 1000)} s`) }
  }
  const drawn = POSES[name].length * 8
  const nameOf = (l) => Object.values(l).filter(Boolean).join(' + ')
  const by = new Map()
  for (const f of faults) by.set(nameOf(f.look), (by.get(nameOf(f.look)) ?? 0) + f.size)
  const pairs = new Map()
  for (const f of faults) { const k = `${f.below} through ${f.above}`; const p = pairs.get(k) ?? { size: 0, times: 0, worst: f }; p.size += f.size; p.times++; if (f.size > p.worst.size) p.worst = f; pairs.set(k, p) }
  console.log(`\n${name}: ${looks.length} looks, ${looks.length * drawn} pictures, ${looks.length - by.size} looks without a single fault. Pixels of 4 mm that come through, for each picture:`)
  for (const [look, size] of [...by].sort((a, b) => b[1] - a[1]).slice(0, Number(most))) console.log(`  ${(size / drawn).toFixed(1).padStart(6)}  ${look}`)
  console.log('What comes through what:')
  for (const [k, p] of [...pairs].sort((a, b) => b[1].size - a[1].size).slice(0, Number(most))) console.log(`  ${String(p.size).padStart(6)} in ${String(p.times).padStart(4)} places  ${k}, worst ${p.worst.size}: ${nameOf(p.worst.look)}, ${p.worst.pose}, view ${p.worst.view}, at ${p.worst.x},${p.worst.y}`)
}
console.log(`${Math.round((Date.now() - start) / 1000)} s`)
await browser.close()
