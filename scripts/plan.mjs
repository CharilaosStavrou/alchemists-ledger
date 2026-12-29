// Draws the village square from above, out of the same numbers the game walks by.
// Usage: node scripts/plan.mjs [out.png], or node scripts/plan.mjs --json plan.json to give Blender the same numbers.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import * as plan from '../src/world/square/plan.ts'

if (process.argv[2] === '--json') {
  writeFileSync(process.argv[3], JSON.stringify(plan, null, 1))
  process.exit()
}
const { HOUSES, ROPES, SQUARE, STREETS, TOWER, TREES, WELL } = plan

const out = process.argv[2] ?? 'docs/village-plan.png'
const [X0, X1, Z0, Z1, K] = [-19, 29, -9.5, 39.5, 30]
const [W, H] = [(X1 - X0) * K, (Z1 - Z0) * K]
const px = (x) => (x - X0) * K
const py = (z) => (z - Z0) * K
let seed = 5
const r = (a = 0, b = 1) => ((seed = (seed * 16807) % 2147483647), a + (b - a) * (seed / 2147483647))
const font = readFileSync(new URL('../node_modules/@fontsource/uncial-antiqua/files/uncial-antiqua-latin-400-normal.woff2', import.meta.url)).toString('base64')

const NAMES = {
  home: ['Your workshop', ''], smithy: ['Bram', 'blacksmith'], herbalist: ['Elsa', 'herbalist'], glassblower: ['Tobias', 'glassblower'],
  tailor: ['Rowan', 'tailor'], inn: ['Marta', 'innkeeper'], library: ['Brother Aldous', 'librarian'], church: ['Church', ''],
}
const ROOF = { thatch: ['#c9a865', '#a8874b'], shingle: ['#8f7f6c', '#6f6153'], tile: ['#b56e4e', '#8e5139'] }

/** A line as if drawn by hand. */
const wobbly = (points, by = 1.6, step = 26) => {
  let d = ''
  points.forEach(([x, y], i) => {
    if (i === 0) return void (d += `M${x} ${y}`)
    const [a, b] = points[i - 1]
    const n = Math.max(1, Math.round(Math.hypot(x - a, y - b) / step))
    for (let k = 1; k <= n; k++) d += ` L${(a + ((x - a) * k) / n + (k < n ? r(-by, by) : 0)).toFixed(1)} ${(b + ((y - b) * k) / n + (k < n ? r(-by, by) : 0)).toFixed(1)}`
  })
  return d
}
const box = (x0, z0, x1, z1) => [[px(x0), py(z0)], [px(x1), py(z0)], [px(x1), py(z1)], [px(x0), py(z1)], [px(x0), py(z0)]]

const street = STREETS.map((s) => `<polyline points="${s.line.map(([x, z]) => `${px(x)},${py(z)}`).join(' ')}" stroke-width="${s.wide * K}"/>`).join('')
const cobbles = Array.from({ length: 1500 }, () => {
  const [x, z] = [r(SQUARE.x0 - 1, SQUARE.x1), r(SQUARE.z0, SQUARE.z1)]
  return `<ellipse cx="${px(x)}" cy="${py(z)}" rx="${r(2.5, 5)}" ry="${r(2, 4)}" transform="rotate(${r(0, 90)} ${px(x)} ${py(z)})"/>`
}).join('')

const house = (h) => {
  const [lit, dark] = ROOF[h.roof]
  const o = 0.35
  const [a, b, c, d] = [h.x0 - o, h.z0 - o, h.x1 + o, h.z1 + o]
  const mid = h.along === 'x' ? (b + d) / 2 : (a + c) / 2
  const halves = h.along === 'x' ? [[a, b, c, mid, dark], [a, mid, c, d, lit]] : [[a, b, mid, d, lit], [mid, b, c, d, dark]]
  let s = `<rect x="${px(a) + 12}" y="${py(b) + 14}" width="${(c - a) * K}" height="${(d - b) * K}" fill="#2a1d10" opacity=".28" filter="url(#soft)"/>`
  for (const [x0, z0, x1, z1, colour] of halves) s += `<path d="${wobbly(box(x0, z0, x1, z1))}" fill="${colour}"/>`
  // Rows of straw, shingles or tiles.
  for (let v = 0.35; v < (h.along === 'x' ? d - b : c - a); v += h.roof === 'thatch' ? 0.42 : 0.32) {
    const line = h.along === 'x' ? [[px(a), py(b + v)], [px(c), py(b + v)]] : [[px(a + v), py(b)], [px(a + v), py(d)]]
    s += `<path d="${wobbly(line, h.roof === 'thatch' ? 2.4 : 1, 14)}" stroke="#2c1e10" stroke-opacity=".28" stroke-width="1.3" fill="none"/>`
  }
  s += `<path d="${wobbly(h.along === 'x' ? [[px(a), py(mid)], [px(c), py(mid)]] : [[px(mid), py(b)], [px(mid), py(d)]])}" stroke="#2c1e10" stroke-width="3.4" fill="none"/>`
  s += `<path d="${wobbly(box(a, b, c, d))}" stroke="#2c1e10" stroke-width="2.6" fill="none"/>`
  if (h.id !== 'church') {
    const { x, z } = h.door
    const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[h.front]
    const [cx, cy] = [px(x + dx * 0.75), py(z + dz * 0.75)]
    s += `<path d="M0 -11 L10 8 L-10 8 Z" transform="translate(${cx} ${cy}) rotate(${{ n: 180, s: 0, e: 270, w: 90 }[h.front]})" fill="#7a1f14" stroke="#2c1e10" stroke-width="1.5"/>`
  }
  return s
}
const label = (x, z, [name, role], size = 27) =>
  `<g text-anchor="middle" paint-order="stroke" stroke="#f0e0b8" stroke-width="7" stroke-linejoin="round" fill="#2a1a0c"><text x="${px(x)}" y="${py(z)}" font-size="${size}">${name}</text>${role ? `<text x="${px(x)}" y="${py(z) + size * 0.95}" font-size="${size * 0.72}">${role}</text>` : ''}</g>`
const tree = ({ x, z, r: size }) => {
  let s = `<circle cx="${px(x) + 9}" cy="${py(z) + 11}" r="${size * K}" fill="#2a1d10" opacity=".22" filter="url(#soft)"/>`
  for (let i = 0; i < 46; i++) {
    const [a, far] = [r(0, 6.283), Math.sqrt(r()) * size * 0.82]
    s += `<circle cx="${px(x + Math.cos(a) * far)}" cy="${py(z + Math.sin(a) * far)}" r="${size * K * r(0.16, 0.3)}" fill="${['#6d7a3a', '#7f8a45', '#5d6b34', '#8d944e'][i % 4]}" stroke="#2c1e10" stroke-opacity=".25"/>`
  }
  return s
}
const note = (x, z, words, tx, tz) => `<path d="${wobbly([[px(x), py(z)], [px(tx), py(tz)]], 1)}" stroke="#7a1f14" stroke-width="2" fill="none"/><circle cx="${px(tx)}" cy="${py(tz)}" r="4.5" fill="#7a1f14"/><g font-size="19" fill="#7a1f14" text-anchor="middle" paint-order="stroke" stroke="#f0e0b8" stroke-width="6" stroke-linejoin="round">${words.map((w, i) => `<text x="${px(x)}" y="${py(z) - 8 - (words.length - 1 - i) * 21}">${w}</text>`).join('')}</g>`

/** What is open: along the houses, under the cloth in the lane, and along the ropes of the paviours. */
const paving = ROPES.find((rope) => rope.why === 'paving').line
const open = [[-9.4, 3.5], [7.0, 3.5], [13.35, 3.4], [13.35, 11.1], [15.9, 11.1], [15.9, 14.1], [13.35, 14.1], [13.35, 22], [6, 22], ...paving, [-3.4, 16.6], [-10.9, 16.6], [-10.9, 8.8], [-9.4, 8.4]]
const outline = `M${open.map(([x, z]) => `${px(x)} ${py(z)}`).join(' L')} Z`

const home = HOUSES[0].door
const far = (h) => Math.hypot(h.door.x - home.x, h.door.z - home.z)
const walks = HOUSES.filter((h) => h.id !== 'home' && h.id !== 'church').map((h) => `${NAMES[h.id][0].replace('Brother ', '')} ${(far(h) / 2.7).toFixed(0)} s`)

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Uncial">
<defs>
  <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="5" seed="4"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .12  .55 0 0 0 -.12"/></filter>
  <linearGradient id="hill" x1="0" x2="1"><stop offset="0" stop-color="#93a070"/><stop offset="1" stop-color="#93a070" stop-opacity="0"/></linearGradient>
  <clipPath id="corner"><path d="${outline}"/></clipPath>
</defs>
<rect width="100%" height="100%" fill="#e9d6a6"/>
<rect width="${px(-9)}" height="100%" fill="url(#hill)"/>
${Array.from({ length: 9 }, (_, i) => `<path d="${wobbly([[px(-18.7 + i * 0.75), py(-9)], [px(-18.3 + i * 0.75 + r(-0.4, 0.4)), py(2)]], 7, 40)}" stroke="#3d4a22" stroke-opacity=".3" stroke-width="1.6" fill="none"/><path d="${wobbly([[px(-18.7 + i * 0.75), py(21)], [px(-18.3 + i * 0.75), py(39)]], 7, 40)}" stroke="#3d4a22" stroke-opacity=".3" stroke-width="1.6" fill="none"/>`).join('')}
<g fill="none" stroke="#c4b594" stroke-linecap="round" stroke-linejoin="round">${street}</g>
<path d="${wobbly(box(SQUARE.x0 - 1, SQUARE.z0, SQUARE.x1, SQUARE.z1))}" fill="#c4b594"/>
<g fill="#ab9b7b" opacity=".75">${cobbles}</g>
<g clip-path="url(#corner)"><rect width="100%" height="100%" fill="#d8803a" opacity=".22"/></g>
<path d="${outline}" fill="none" stroke="#7a1f14" stroke-width="4" stroke-dasharray="14 10"/>
<path d="M${px(-9.9)} ${py(-5.5)} L${px(-9.6)} ${py(4.2)} M${px(-9.6)} ${py(8.4)} L${px(-11.4)} ${py(9.4)}" stroke="#6b5f50" stroke-width="9" stroke-linecap="round" fill="none"/>
${TREES.filter((t) => t.z < 25 || t.x < -5).map(tree).join('')}
${HOUSES.map(house).join('')}
<g><path d="${wobbly(box(TOWER.x0, TOWER.z0, TOWER.x1, TOWER.z1))}" fill="#9a8c78" stroke="#2c1e10" stroke-width="3"/><path d="M${px(TOWER.x0)} ${py(TOWER.z0)} L${px(TOWER.x1)} ${py(TOWER.z1)} M${px(TOWER.x1)} ${py(TOWER.z0)} L${px(TOWER.x0)} ${py(TOWER.z1)}" stroke="#2c1e10" stroke-width="2.4"/></g>
${TREES.filter((t) => t.z >= 25 && t.x >= -5).map(tree).join('')}
<circle cx="${px(WELL.x)}" cy="${py(WELL.z)}" r="${WELL.r * K + 5}" fill="#8b7d69" stroke="#2c1e10" stroke-width="3"/><circle cx="${px(WELL.x)}" cy="${py(WELL.z)}" r="${WELL.r * K - 9}" fill="#33464d" stroke="#2c1e10" stroke-width="2"/>
${label(0, -0.2, NAMES.home, 30)}${label(-7, 12.4, NAMES.smithy, 32)}${label(10.4, 0, NAMES.herbalist)}${label(16.8, 7.9, NAMES.glassblower)}${label(16.6, 16.8, NAMES.tailor)}${label(10.7, 25.3, NAMES.inn, 32)}${label(-5.8, 23.3, NAMES.library, 25)}${label(2.5, 36, NAMES.church)}
${label(WELL.x + 0.1, WELL.z + 2.2, ['Well', ''], 25)}
<g font-size="21" fill="#4a3820" text-anchor="middle" opacity=".9"><text transform="translate(${px(-13.4)} ${py(6.1)}) rotate(-10)">to the valley</text><text transform="translate(${px(6)} ${py(-6.2)}) rotate(-86)">North lane</text><text x="${px(23)}" y="${py(12.3)}">East street</text><text transform="translate(${px(-1.7)} ${py(29.6)}) rotate(82)">South street</text></g>
${note(-9.6, -6.2, ['the big window', 'looks into the valley'], -4.1, 1.97)}
${note(2.4, -6.2, ['the small window', 'looks north'], 2.12, -3.4)}
${note(-13.8, 1.4, ['the only door'], -0.75, 3.9)}
<g transform="translate(${px(24)} ${py(-5.2)})" stroke="#2c1e10" fill="#2c1e10"><circle r="46" fill="none" stroke-width="2.5"/><path d="M0 -62 L11 0 L0 62 L-11 0 Z" fill="#f0e0b8" stroke-width="2"/><path d="M0 -62 L11 0 L-11 0 Z"/><text y="-70" text-anchor="middle" font-size="30" stroke="none">N</text></g>
<g transform="translate(${px(17.4)} ${py(35.2)})"><path d="M0 0 H${10 * K} M0 -8 V8 M${5 * K} -6 V6 M${10 * K} -8 V8" stroke="#2c1e10" stroke-width="3"/><text x="${5 * K}" y="32" text-anchor="middle" font-size="22" fill="#2c1e10">10 metres</text></g>
<g transform="translate(${px(16.9)} ${py(24.8)})" fill="#2a1a0c"><rect x="-14" y="-34" width="338"  height="238" fill="#f3e5bf" stroke="#2c1e10" stroke-width="2.5"/><text font-size="22" y="-2">From your door, walking</text>${walks.map((w, i) => `<text font-size="21" x="${(i % 2) * 168}" y="${38 + Math.floor(i / 2) * 31}">${w}</text>`).join('')}<path d="M0 150 h44" stroke="#7a1f14" stroke-width="4" stroke-dasharray="14 10"/><text x="56" y="157" font-size="21">open now</text><text y="188" font-size="19" fill="#5a452a">behind it, new stones are laid</text></g>
<rect width="100%" height="100%" filter="url(#paper)" opacity=".55"/>
<rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="#2c1e10" stroke-width="4"/><rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="#2c1e10" stroke-width="1.5"/>
</svg>`

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' })
const page = await browser.newPage({ viewport: { width: W, height: H } })
await page.setContent(`<style>@font-face{font-family:Uncial;src:url(data:font/woff2;base64,${font})}body{margin:0}</style>${svg}`)
await page.evaluate(() => document.fonts.load('20px Uncial').then(() => document.fonts.ready))
await page.screenshot({ path: out })
await browser.close()
console.log(`${out}: ${W} x ${H}`)
