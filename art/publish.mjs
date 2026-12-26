/**
 * Puts the finished files where the game loads them from, and lists them with their sizes,
 * so the loading bar can show real progress. usage: node art/publish.mjs <bake folder> <person folder>
 */
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'

const [bake, person] = process.argv.slice(2)
if (bake) {
  copyFileSync(`${bake}/corner.glb`, 'public/art/corner.glb')
  copyFileSync(`${bake}/probe.png`, 'public/art/probe.png')
  copyFileSync(`${bake}/light.json`, 'src/world/art/light.json')
}
if (person) {
  copyFileSync(`${person}/person.glb`, 'public/art/person.glb')
  copyFileSync(`${person}/person.json`, 'src/world/art/person.json')
}
const files = ['corner.glb', 'person.glb', 'probe.png', ...readdirSync('public/art/tex').filter((f) => f.endsWith('.ktx2')).map((f) => `tex/${f}`)]
const sizes = Object.fromEntries(files.map((f) => [f, statSync(`public/art/${f}`).size]))
writeFileSync('src/world/art/files.json', `${JSON.stringify(sizes, null, 1)}\n`)
console.log(`${files.length} files, ${(Object.values(sizes).reduce((a, b) => a + b, 0) / 1e6).toFixed(2)} MB`)
