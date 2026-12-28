/**
 * Models are published packed with gzip. Nothing is lost, the room only weighs little more than half. The game unpacks them itself,
 * because not every server packs such files on the way.
 * usage: node art/shut.mjs <in.glb> <name in public/art, without .gz>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

/** Writes `public/art/<name>.gz`, and says how large it was and is. */
export function shut(bytes, name) {
  const packed = gzipSync(bytes, { level: 9, memLevel: 9 })
  writeFileSync(`public/art/${name}.gz`, packed)
  return [bytes.length, packed.length]
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, name] = process.argv.slice(2)
  console.log(name, ...shut(readFileSync(from), name))
}
