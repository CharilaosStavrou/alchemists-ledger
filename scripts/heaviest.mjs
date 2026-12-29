// Looks for the view of the square that costs most, and compares it with the heaviest view of the workshop.
// Usage, with a running preview on port 4173: node scripts/heaviest.mjs [sweep] [high|medium|low] [how many of the heaviest]
// `sweep` walks over the whole square in a tiny window first, and counts what is drawn. Without it the views in WORST are taken.
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const sweep = args.includes('sweep')
const quality = args.find((a) => ['high', 'medium', 'low'].includes(a)) ?? 'high'
const most = Number(args.find((a) => /^\d+$/.test(a)) ?? 8)
/** Where he stands, which way he looks, the hour, the weather. */
const WORST = JSON.parse(process.env.VIEWS ?? 'null') ?? [
  [9.4, 20.2, 0.35, 12.5, 'clear'], [-0.5, 5.9, 3.12, 12.5, 'clear'], [9.2, 18.4, 2.54, 12.5, 'clear'], [1.2, 6.2, 3.4, 14, 'storm'], [1.6, 9.6, 3.86, 18.2, 'clear'], [11.5, 13, 0.4, 12.5, 'clear'],
]
const own = '/opt/pw-browsers/chromium'
const browser = await chromium.launch({ ...(existsSync(own) ? { executablePath: own } : {}), args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.addInitScript((q) => localStorage.setItem('alchemists-ledger/settings', JSON.stringify({ quality: q, sensitivity: 1, textSize: 'normal', reducedMotion: true, muted: true })), quality)
await page.goto('http://localhost:4173/?debug&fps&heavy&time=18.2')
await page.waitForFunction(() => window.ledger?.useGame.getState().squareReady, null, { timeout: 100_000 })
await page.addStyleTag({ content: '#fps { display: none }' })
const frames = (n) => page.evaluate(async (n) => {
  const one = () => new Promise((r) => requestAnimationFrame(r))
  await one(); await one()
  const t = performance.now()
  for (let i = 0; i < n; i++) await one()
  return (performance.now() - t) / n
}, n)
/** How many calls and triangles, read from three.js after the last pass. */
const drawn = () => page.evaluate(() => { const { calls, triangles } = window.ledgerInfo(); return { calls, triangles } })
const go = ([x, z, yaw, hour, weather], settle) => page.evaluate(async ([x, z, yaw, hour, weather, settle]) => {
  const { useGame, player, view } = window.ledger
  Object.assign(player, { x, z, yaw, speed: 0 }); Object.assign(view, { yaw, pitch: 0.16, sinceLook: 0 })
  const s = useGame.getState()
  const wet = weather === 'rain' || weather === 'storm'
  useGame.setState({ place: 'square', phase: 'play', station: null, world: { ...s.world, time: 24 + hour, weather, before: weather, since: 0, until: 1e6, damp: wet ? 1 : 0 } })
  for (let i = 0; i < settle; i++) await new Promise((r) => requestAnimationFrame(r))
}, [x, z, yaw, hour, weather, settle])

await page.setViewportSize({ width: 1280, height: 720 })
await page.waitForTimeout(1500)
const base = { ms: await frames(4), ...(await drawn()) }
console.log(`workshop, heavy       ${base.ms.toFixed(0)} ms  ${base.calls} calls  ${Math.round(base.triangles / 1000)}k`)
let views = WORST
if (sweep) {
  await page.setViewportSize({ width: 160, height: 90 })
  const spots = await page.evaluate(() => { const out = []; for (let x = -8; x <= 13.2; x += 3) for (let z = 4.6; z <= 21; z += 3) if (window.ledger.freeOutside(x, z)) out.push([x, z]); return out })
  const list = []
  for (const [x, z] of spots) for (let k = 0; k < 6; k++) { const v = [x, z, +(k * Math.PI / 3).toFixed(2), 12.5, 'clear']; await go(v, 3); list.push({ v, ...(await drawn()) }) }
  list.sort((a, b) => b.triangles + b.calls * 2500 - a.triangles - a.calls * 2500)
  for (const { v, calls, triangles } of list.slice(0, most)) console.log(`  ${v.join(' ')}  ${calls} calls ${Math.round(triangles / 1000)}k`)
  views = list.slice(0, most).map((l) => l.v)
  await page.setViewportSize({ width: 1280, height: 720 })
}
for (const v of views) {
  await go(v, 4)
  const ms = await frames(3)
  const d = await drawn()
  console.log(`${v.join(' ').padEnd(30)} ${ms.toFixed(0)} ms  ${d.calls} calls  ${Math.round(d.triangles / 1000)}k   = ${((ms / base.ms) * 100).toFixed(0)} % of the time, ${((d.calls / base.calls) * 100).toFixed(0)} % calls, ${((d.triangles / base.triangles) * 100).toFixed(0)} % triangles`)
}
await browser.close()
