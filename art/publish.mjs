/**
 * Puts the finished files where the game loads them from, and lists them with their sizes,
 * so the loading bar can show real progress. Models are packed on the way, see shut.mjs.
 * What lies in public/art/fine is a finer version of a picture, and is fetched after the game has started.
 * What lies in public/art/village is the square outside. It is fetched while one is in the workshop.
 * usage: node art/publish.mjs <bake folder> <person folder> [<village bake folder> <smith folder> <elsa folder> <marta folder> <tobias folder> <rowan folder>], with - for what stays as it is
 */
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { shut } from './shut.mjs'

const [bake, person, village, ...people] = process.argv.slice(2).map((f) => (f === '-' ? '' : f))
if (bake) {
  shut(readFileSync(`${bake}/room.glb`), 'room.glb')
  copyFileSync(`${bake}/probe.png`, 'public/art/probe.png')
  copyFileSync(`${bake}/light.json`, 'src/world/art/light.json')
}
if (person) {
  shut(readFileSync(`${person}/person.glb`), 'person.glb')
  copyFileSync(`${person}/person.json`, 'src/world/art/person.json')
}
if (village) {
  shut(readFileSync(`${village}/village.glb`), 'village/village.glb')
  copyFileSync(`${village}/round.png`, 'public/art/village/round.png')
  copyFileSync(`${village}/light.json`, 'src/world/square/light.json')
}
const PEOPLE = ['smith', 'elsa', 'marta', 'tobias', 'rowan']
PEOPLE.forEach((who, i) => {
  if (!people[i]) return
  shut(readFileSync(`${people[i]}/${who}.glb`), `village/${who}.glb`)
  copyFileSync(`${people[i]}/${who}.json`, `src/world/square/${who}.json`)
})
const list = (folder) => (existsSync(`public/art/${folder}`) ? readdirSync(`public/art/${folder}`).filter((f) => f.endsWith('.ktx2')).map((f) => `${folder}/${f}`) : [])
const sizes = (files) => Object.fromEntries(files.map((f) => [f, statSync(`public/art/${f}`).size]))
const first = sizes(['room.glb.gz', 'person.glb.gz', 'cat.glb.gz', 'probe.png', ...list('tex')])
const later = sizes(list('fine'))
const outside = existsSync('public/art/village') ? sizes(['village/village.glb.gz', ...PEOPLE.map((who) => `village/${who}.glb.gz`), 'village/round.png', ...list('village')]) : {}
writeFileSync('src/world/art/files.json', `${JSON.stringify({ first, later, village: outside }, null, 1)}\n`)
const MB = (o) => (Object.values(o).reduce((a, b) => a + b, 0) / 1e6).toFixed(2)
console.log(`${Object.keys(first).length} files, ${MB(first)} MB before the start, ${MB(later)} MB after it, ${MB(outside)} MB for the square`)
