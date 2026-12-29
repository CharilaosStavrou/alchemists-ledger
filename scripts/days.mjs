// Plays thirty days with three kinds of player, and prints what became of them.
// Usage: npm run days [-- weak|average|good]
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' })
const { live } = await server.ssrLoadModule('/tests/play/days.ts')
const { SKILLS } = await server.ssrLoadModule('/tests/play/hands.ts')
const NAMES = { mortar: 'heavy mortar', rack: 'drying rack', marks: 'second hand', bellows: 'great bellows', coil: 'long coil', cauldron: 'thick cauldron', lens: 'lens', tall: 'tall jar', head: 'glass head' }
const asked = process.argv.slice(2)
const sum = (list, f) => list.reduce((n, d) => n + f(d), 0)
for (const [key, skill] of Object.entries(SKILLS)) {
  if (asked.length && !asked.includes(key)) continue
  const { days, reached, letters, together } = live(skill, Number(process.env.SEED ?? 7))
  console.log(`\n${skill.name.toUpperCase()}: level 4 after ${(reached[4] ?? NaN).toFixed(0)} minutes. ${days.at(-1).minutes.toFixed(0)} minutes in all, ${letters.length} letters, ${new Set(letters).size} of them different. Rowan wears her spectacles after day ${together ?? '-'}. For things ${sum(days, (d) => d.bought.length)}, clothes ${sum(days, (d) => d.clothes.length)}, finer bottles ${sum(days, (d) => d.glass)}.`)
  console.log('day  minutes  level  points  coins  brews  bottles  quality   done by  orders  wishes  late  chapel  bought')
  for (const d of days)
    console.log([String(d.day).padStart(3), d.minutes.toFixed(0).padStart(8), String(d.level).padStart(6), String(d.points).padStart(7), String(d.coins).padStart(6), String(d.brews).padStart(6), String(d.bottles).padStart(8), `${d.worst}-${d.best}`.padStart(8), (d.until ? `${Math.floor(d.until)} h` : '').padStart(8), String(d.orders).padStart(8), String(d.wishes).padStart(7), String(d.late).padStart(5), String(d.chapel).padStart(7), '  ' + [...d.bought.map((b) => NAMES[b]), ...d.clothes.map((c) => `(${c})`), ...(d.glass ? [`${d.glass} bottles`] : [])].join(', ')].join(' '))
}
await server.close()
