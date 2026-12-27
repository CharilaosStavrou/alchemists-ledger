// Measures the sound mix without ears: the browser calculates it, and this reads the numbers.
// Usage: npm run dev, then node scripts/listen.mjs [address]
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'

const address = process.argv[2] ?? 'http://localhost:5173'
const own = '/opt/pw-browsers/chromium'
const browser = await chromium.launch(existsSync(own) ? { executablePath: own } : {})
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('page error:', e.message))
// An empty page of the same address: only the sounds are needed, not the workshop.
await page.route('**/listen.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>listen</title>' }))
await page.goto(`${address}/listen.html`)
const rows = await page.evaluate(async () => {
  const mixer = await import('/src/sound/mixer.ts')
  const SECONDS = 12
  const full = { muted: false, volume: 1, music: 1, effects: 1, weather: 1 }
  const usual = { muted: false, volume: 0.8, music: 0.6, effects: 0.8, weather: 0.8 }
  // What Sounds.tsx asks for at its loudest, from where the player usually stands.
  const loop = (name, gain, more = {}) => ({ name, gain, loop: true, ...more })
  const at = (x, y, z, near = 1.4) => ({ at: [x, y, z], near })
  const fire = loop('fire', 1.1, at(0, 0.45, -1.5, 1.7))
  const boil = loop('boil', 1.3, at(0, 0.8, -1.67, 1.6))
  const simmer = loop('simmer', 0.9, at(0, 0.8, -1.67))
  const rain = [loop('rain-glass', 0.9, { bus: 'weather', ...at(-3.9, 1.85, 1.97, 2.2) }), loop('rain-glass', 0.6, { bus: 'weather', ...at(2.12, 1.8, -3.1, 1.5) }), loop('rain-roof', 0.75, { bus: 'weather' })]
  const storm = [...rain, loop('wind', 1.05, { bus: 'weather' })]
  const thunder = { name: 'thunder-near', gain: 1, bus: 'weather', ...at(-3, 3, 0, 6), delay: 3, dull: 4700 }
  const lute = { name: 'lute-ledger', gain: 0.58, bus: 'music' }
  const step = [0, 1, 2, 3, 4, 5].map((i) => ({ name: `step-wood-${(i % 4) + 1}`, gain: 0.8, delay: 2 + i * 0.5, ...at(0.5, 0.05, 0) }))
  const scenes = {
    'fire alone': [[fire], usual],
    'simmer alone': [[simmer], usual],
    'boil alone': [[boil], usual],
    'steps alone': [step, usual],
    'lute alone': [[lute], usual],
    'birds alone': [[loop('birds', 0.7, at(-5.2, 1.9, 1.97, 3))], usual],
    'crickets alone': [[loop('crickets', 0.85, at(-5.2, 1.9, 1.97, 3))], usual],
    'voices alone': [[loop('voices', 0.85, at(-5.2, 1.9, 1.97, 3))], usual],
    'bell alone': [[{ name: 'bell', gain: 0.6, ...at(-5.2, 1.9, 1.97, 3) }], usual],
    'anvil alone': [[0, 1, 2, 3].map((i) => ({ name: 'anvil', gain: 0.3, delay: i * 0.58, ...at(-5.2, 1.9, 1.97, 3) })), usual],
    'purr alone': [[loop('purr', 0.95, at(-0.2, 0.15, 0, 0.8))], usual],
    'drops alone': [[0, 1, 2, 3, 4].map((i) => ({ name: 'drip-1', gain: 0.7, delay: i * 1.2, ...at(3.2, 1, -1.5, 1.1) })), usual],
    'rain alone': [rain, usual],
    'storm without thunder': [storm, usual],
    'thunder alone': [[thunder], usual],
    'a quiet evening': [[fire, simmer, lute], usual],
    'the loudest storm, usual volume': [[fire, boil, ...storm, thunder, lute, ...step, { name: 'poof', gain: 0.9, delay: 4, ...at(0, 0.8, -1.67, 2.5) }], usual],
    'the loudest storm, everything turned up': [[fire, boil, ...storm, thunder, lute, ...step, { name: 'poof', gain: 0.9, delay: 4, ...at(0, 0.8, -1.67, 2.5) }], full],
  }
  const out = []
  for (const [title, [sounds, volumes]] of Object.entries(scenes)) {
    const ctx = new OfflineAudioContext(2, 44100 * SECONDS, 44100)
    const desk = mixer.makeDesk(ctx)
    mixer.setVolumes(desk, volumes, true)
    mixer.listenFrom(desk, { x: 0.9, y: 1.7, z: 1.4 }, { x: -0.35, y: -0.15, z: -0.92 })
    for (const s of sounds) await mixer.load(s.name, ctx)
    for (const s of sounds) {
      if (s.loop) new mixer.Loop(s.name, s).set(desk, 1, 0)
      else mixer.shot(s.name, s, desk)
    }
    const b = await ctx.startRendering()
    let [peak, sum, over, loudest] = [0, 0, 0, 0]
    const [l, r] = [b.getChannelData(0), b.getChannelData(1)]
    const from = 44100
    const part = 44100 * 0.4
    let run = 0
    for (let i = from; i < l.length; i++) {
      const v = Math.max(Math.abs(l[i]), Math.abs(r[i]))
      peak = Math.max(peak, v)
      if (v >= 1) over++
      const e = (l[i] ** 2 + r[i] ** 2) / 2
      sum += e
      run += e
      if ((i - from) % part === part - 1) { loudest = Math.max(loudest, run / part); run = 0 }
    }
    const db = (v) => (20 * Math.log10(Math.max(v, 1e-6))).toFixed(1).padStart(6)
    out.push(`${title.padEnd(42)} mean ${db(Math.sqrt(sum / (l.length - from)))} dB   loudest 0.4 s ${db(Math.sqrt(loudest))} dB   peak ${db(peak)} dB   clipped ${over}`)
  }
  return out
})
console.log(rows.join('\n'))
await browser.close()
