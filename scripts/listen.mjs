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
  // The square, with its real distances. `out` is where the ears are, 0 inside and 1 outside.
  const forge = (blown) => loop('fire', 0.85 + blown * 1.1, { ...at(-8.72, 0.86, 12.4, 1.7), side: 'out', rate: 0.74 + blown * 0.14, dull: 1500 + blown * 2600 })
  const blows = (delay = 1.5) => [0, 1, 2, 3, 4, 5].map((i) => ({ name: i % 2 ? 'anvil-soft' : 'anvil-near', gain: i % 2 ? 0.8 : 0.75, delay: delay + i * 0.62, side: 'out', ...at(-6.2, 0.84, 12.3, 3) }))
  const cobbles = (n = 0.8) => [0, 1, 2, 3, 4, 5].map((i) => ({ name: `step-stone-${(i % 3) + 1}`, gain: n, delay: 2 + i * 0.5, side: 'out', ...at(0, 0.05, 7, 2.7) }))
  const mud = [0, 1, 2, 3, 4, 5].map((i) => ({ name: `step-mud-${(i % 3) + 1}`, gain: 0.55, delay: 2 + i * 0.5, side: 'out', dull: 1700, ...at(0, 0.05, 7, 2.7) }))
  const birds = [loop('birds', 2.2, { ...at(8.6, 5, 17.4, 3), side: 'out' }), loop('birds', 1, { ...at(-13.6, 5, 12.6, 5), side: 'out', rate: 0.93 })]
  const leaves = (n) => loop('leaves', n, { bus: 'weather', side: 'out', ...at(8.6, 5, 17.4, 6) })
  const wet = (rain) => [loop('rain-stone', rain ** 0.9, { bus: 'weather', side: 'out' }), loop('eaves', rain * 0.9, { bus: 'weather', side: 'out', ...at(-1.2, 0.1, 4.5, 1.5) }), loop('eaves', rain * 0.9, { bus: 'weather', side: 'out', ...at(-2.7, 0.1, 12.4, 1.5) })]
  const tempest = [...wet(1), loop('wind', 1, { bus: 'weather' }), leaves(1.3)]
  const square = { out: 1, from: { x: 0.3, y: 1.7, z: 4.6 }, toward: { x: -0.2, y: -0.1, z: 0.97 } }
  const bySmith = { out: 1, from: { x: -3.4, y: 1.7, z: 12.2 }, toward: { x: -1, y: -0.1, z: 0 } }
  const scenes = {
    'OUTSIDE at the door, noon': [[...birds, leaves(0.15), loop('voices', 3, at(-17, 0, 16, 3)), ...blows(), ...cobbles()], usual, square],
    'birds and leaves alone': [[...birds, leaves(0.15)], usual, square],
    'crickets on a summer night': [[loop('crickets', 3.6, at(-13.6, 2, 8.6, 3))], usual, square],
    'steps on cobbles alone': [cobbles(), usual, square],
    'steps in mud alone': [mud, usual, square],
    'hammer from the door': [blows(), usual, square],
    'hammer beside Bram': [[forge(0.3), ...blows()], usual, bySmith],
    'forge at rest, beside it': [[forge(0)], usual, bySmith],
    'bellows, beside them': [[forge(1), { name: 'bellows-big', gain: 0.75, delay: 1.5, side: 'out', ...at(-8.9, 1.1, 14.45, 2.4) }], usual, bySmith],
    'quenching': [[{ name: 'quench', gain: 0.8, delay: 1.5, side: 'out', ...at(-7.5, 0.6, 10.15, 2.6) }], usual, bySmith],
    'a drop in the well, two steps away': [[0, 1, 2].map((i) => ({ name: `well-${(i % 2) + 1}`, gain: 0.6, delay: 1.5 + i * 3, side: 'out', ...at(4.4, 0.4, 12.6, 1.3) })), usual, { ...square, from: { x: 2.6, y: 1.7, z: 11.4 } }],
    'the bell from the square': [[{ name: 'bell', gain: 0.8, delay: 1.2, ...at(2.5, 13.4, 26.6, 15) }], usual, square],
    'rain on the stones': [wet(1), usual, square],
    'OUTSIDE in the loudest storm': [[...tempest, { ...thunder, dull: 11000 }, forge(1), ...blows()], usual, square],
    'the same, everything turned up': [[...tempest, { ...thunder, dull: 11000 }, forge(1), ...blows()], full, square],
    'inside, heard from outside: fire, boil': [[{ ...fire, side: 'in' }, { ...boil, side: 'in' }], usual, square],
    'INSIDE from here on. Hammer': [[0, 1, 2, 3].map((i) => ({ name: 'anvil', gain: i % 2 ? 0.18 : 0.3, delay: 1.5 + i * 0.62, ...at(-5.2, 1.9, 1.97, 3) })), usual],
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
  for (const [title, [sounds, volumes, ears]] of Object.entries(scenes)) {
    const ctx = new OfflineAudioContext(2, 44100 * SECONDS, 44100)
    const desk = mixer.makeDesk(ctx)
    mixer.setVolumes(desk, volumes, true)
    mixer.setOutside(desk, ears?.out ?? 0, true)
    mixer.listenFrom(desk, ears?.from ?? { x: 0.9, y: 1.7, z: 1.4 }, ears?.toward ?? { x: -0.35, y: -0.15, z: -0.92 })
    for (const s of sounds) await mixer.load(s.name, ctx)
    for (const s of sounds) {
      if (s.loop) new mixer.Loop(s.name, s).set(desk, 1, 0, { rate: s.rate })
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
