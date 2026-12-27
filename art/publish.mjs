/**
 * Puts the finished files where the game loads them from, and lists them with their sizes,
 * so the loading bar can show real progress.
 * What lies in public/art/fine is a finer version of a picture, and is fetched after the game has started. usage: node art/publish.mjs <bake folder> <person folder>
 */
import { copyFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'

const [bake, person] = process.argv.slice(2)
if (bake) {
  copyFileSync(`${bake}/room.glb`, 'public/art/room.glb')
  copyFileSync(`${bake}/probe.png`, 'public/art/probe.png')
  copyFileSync(`${bake}/light.json`, 'src/world/art/light.json')
}
if (person) {
  copyFileSync(`${person}/person.glb`, 'public/art/person.glb')
  copyFileSync(`${person}/person.json`, 'src/world/art/person.json')
}
const list = (folder) => (existsSync(`public/art/${folder}`) ? readdirSync(`public/art/${folder}`).filter((f) => f.endsWith('.ktx2')).map((f) => `${folder}/${f}`) : [])
const sizes = (files) => Object.fromEntries(files.map((f) => [f, statSync(`public/art/${f}`).size]))
const first = sizes(['room.glb', 'person.glb', 'probe.png', ...list('tex')])
const later = sizes(list('fine'))
writeFileSync('src/world/art/files.json', `${JSON.stringify({ first, later }, null, 1)}\n`)
const MB = (o) => (Object.values(o).reduce((a, b) => a + b, 0) / 1e6).toFixed(2)
console.log(`${Object.keys(first).length} files, ${MB(first)} MB before the start, ${MB(later)} MB after it`)
