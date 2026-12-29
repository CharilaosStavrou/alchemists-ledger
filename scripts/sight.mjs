// Finds out which pieces of the village can be seen from where, and writes src/world/square/sight.json.
// To be run again after every change to village.glb, with a running preview on port 4173: node scripts/sight.mjs
import { existsSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const own = '/opt/pw-browsers/chromium'
const browser = await chromium.launch({ ...(existsSync(own) ? { executablePath: own } : {}), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 64, height: 36 } })
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.addInitScript(() => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: 'low', muted: true, reducedMotion: true })))
await page.goto('http://localhost:4173/?debug&fps&sight&place=door&time=12.5')
await page.waitForFunction(() => window.ledgerLook && window.ledger?.useGame.getState().squareReady, null, { timeout: 100_000 })
// Nothing else has to be drawn meanwhile.
await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
const corners = new Map()
let [names, of, done, last] = [[], 1, 0, 0]
const start = Date.now()
while (done < of) {
  const answer = await page.evaluate(([from, n]) => window.ledgerLook(window.ledgerGl, from, n), [done, 24])
  ;({ names, of } = answer)
  for (const { key, pieces } of answer.seen) corners.set(key.join(), pieces)
  done += answer.seen.length
  if (Date.now() - last > 20_000) { last = Date.now(); console.log(`${done} of ${of} places, ${Math.round((last - start) / 1000)} s`) }
}
// What one sees from a box is what one sees from its corners. A corner inside a wall sees nothing, so it does not count.
const cells = new Map()
const known = new Map()
for (const key of corners.keys()) {
  const [i, k, h] = key.split(',').map(Number)
  for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]) {
    const cell = `${i - a},${k - b},${h - c}`
    const set = cells.get(cell) ?? cells.set(cell, new Set()).get(cell)
    known.set(cell, (known.get(cell) ?? 0) + 1)
    for (const p of corners.get(key)) set.add(p)
  }
}
// Beside a wall half of the corners are missing. There the boxes round about are asked as well.
const own_ = new Map([...cells].map(([k, v]) => [k, [...v]]))
for (const [cell, n] of known) {
  if (n > 5) continue
  const [i, k, h] = cell.split(',').map(Number)
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const p of own_.get(`${i + a},${k + b},${h}`) ?? []) cells.get(cell).add(p)
}
for (const key of cells.keys()) if (/-/.test(key) || key.endsWith(',3')) cells.delete(key)
const pack = (set) => { const bits = new Uint8Array(Math.ceil(names.length / 8)); for (const i of set) bits[i >> 3] |= 1 << (i & 7); return Buffer.from(bits).toString('base64') }
const sorted = [...cells].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
writeFileSync('src/world/square/sight.json', `${JSON.stringify({ names, cells: Object.fromEntries(sorted.map(([k, v]) => [k, pack(v)])) }, null, 1)}\n`)
const share = sorted.reduce((n, [, v]) => n + v.size, 0) / sorted.length / names.length
console.log(`${names.length} pieces, ${sorted.length} cells, on average ${Math.round(share * 100)} % can be seen, ${Math.round((Date.now() - start) / 1000)} s`)
await browser.close()
