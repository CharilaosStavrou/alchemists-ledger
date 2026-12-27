// What does each material cost? Takes them away one by one and measures the frame again.
// Usage, with a running preview on port 4173: node scripts/cost.mjs [low|medium|high] [door|smithy|...] [time] [weather]
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'

const own = '/opt/pw-browsers/chromium'
const [q = 'low', place = 'door', time = 'noon', weather = 'clear'] = process.argv.slice(2)
const browser = await chromium.launch({ ...(existsSync(own) ? { executablePath: own } : {}), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.addInitScript((q) => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: q, muted: true, reducedMotion: true })), q)
await page.goto(`http://localhost:4173/?debug&fps&place=${place}&time=${time}&weather=${weather}`)
await page.waitForFunction(() => window.ledger?.useGame.getState().squareReady, null, { timeout: 100000 })
await page.waitForTimeout(q === 'low' ? 9000 : 3000)
const n = q === 'low' ? 25 : 5
const time_ = (label) => page.evaluate(async ([label, n]) => { const f = () => new Promise((r) => requestAnimationFrame(r)); await f(); await f(); const t = performance.now(); for (let i = 0; i < n; i++) await f(); return `${label.padEnd(12)} ${((performance.now() - t) / n).toFixed(0)} ms` }, [label, n])
console.log(await time_('all'))
const names = await page.evaluate(() => { const s = window.ledgerScene; const m = new Map(); s.traverse((o) => { if (!o.isMesh || !o.visible) return; const k = o.material.name || o.material.type; (m.get(k) ?? m.set(k, []).get(k)).push(o) }); window.sets = m; return [...m.keys()] })
for (const k of names) { await page.evaluate((k) => window.sets.get(k).forEach((o) => { o.was = o.visible; o.visible = false }), k); console.log(await time_(k)); await page.evaluate((k) => window.sets.get(k).forEach((o) => (o.visible = o.was)), k) }
await browser.close()
