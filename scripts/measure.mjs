// Measures the frame rate of a running preview (npm run preview -- --port 4173).
// Usage: node scripts/measure.mjs [low|medium|high ...] ['?place=door&time=noon' ...]
import { existsSync } from 'node:fs'
import os from 'node:os'
import { chromium } from '@playwright/test'

const asked = process.argv.slice(2)
const levels = asked.filter((a) => !a.startsWith('?')).length ? asked.filter((a) => !a.startsWith('?')) : ['low', 'medium', 'high']
/** Without an address: the middle of the workshop with everything lit. */
const addresses = asked.some((a) => a.startsWith('?')) ? asked.filter((a) => a.startsWith('?')) : ['']
const own = '/opt/pw-browsers/chromium'
const browser = await chromium.launch({ ...(existsSync(own) ? { executablePath: own } : {}), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
console.log(`${os.cpus()[0].model}, ${os.cpus().length} threads, ${Math.round(os.totalmem() / 2 ** 30)} GB, ${os.type()}, Chromium ${browser.version()}, page 1280 x 720`)
for (const address of addresses) for (const quality of levels) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript((q) => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: q, sensitivity: 1, textSize: 'normal', reducedMotion: true })), quality)
  await page.goto(`http://localhost:4173/${address ? `${address}&` : '?'}fps&debug`)
  await page.locator('.loading.is-done').waitFor({ state: 'attached', timeout: 60_000 })
  // Standing in the middle of the room with everything lit: the usual view.
  if (address.includes('place=')) await page.waitForFunction(() => window.ledger.useGame.getState().squareReady, null, { timeout: 90_000 })
  if (!address) await page.evaluate(() => {
    const { useGame } = window.ledger
    useGame.setState((g) => ({ phase: 'play', brewery: { ...g.brewery, cauldron: { ...g.brewery.cauldron, water: 4, charge: { ingredient: 'willowBark', measures: 3, fineness: 0.8 }, fuel: 4, fire: 1, temp: 96, ironTemp: 120 }, alembic: { ...g.brewery.alembic, water: 1, charge: { ingredient: 'vinegar', measures: 4, fineness: 0 }, flame: 0.6, heat: 0.6, temp: 97 } } }))
  })
  await page.waitForTimeout(3000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const read = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics')
    const frames = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(window.ledgerFrames))))
    return { script: metrics.find((m) => m.name === 'ScriptDuration').Value ?? metrics.find((m) => m.name === 'ScriptDuration').value, frames }
  }
  const a = await read()
  await page.waitForTimeout(7000)
  const b = await read()
  console.log(`\n${address} ${quality}\n${await page.locator('#fps').textContent()}\nJavaScript per frame: ${(((b.script - a.script) / (b.frames - a.frames)) * 1000).toFixed(2)} ms`)
  await page.close()
}
await browser.close()
