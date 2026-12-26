/**
 * Compresses meshes and textures for the game.
 * usage: node art/pack.mjs mesh <in.glb> <out.glb>
 *        node art/pack.mjs textures <folder with pngs> <out folder> [name.kind ...]
 * Textures need `toktx` from KTX-Software 4.4 on the path, or in TOKTX.
 */
import { execFile } from 'node:child_process'
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import os from 'node:os'
import { promisify } from 'node:util'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [what, from, to, ...rest] = process.argv.slice(2)
const kB = (file) => `${Math.round(statSync(file).size / 1000)} kB`

if (what === 'mesh') {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  const doc = await io.read(from)
  let triangles = 0
  // Colours and baked light need one byte each. Blender writes four.
  const bytes = new Map()
  const toBytes = (a) => {
    if (bytes.has(a)) return bytes.get(a)
    const n = a.getCount()
    const out = new Uint8Array(n * 4)
    const el = []
    for (let i = 0; i < n; i++) {
      a.getElement(i, el)
      for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(Math.min(1, Math.max(0, el[k] ?? 1)) * 255)
    }
    const b = doc.createAccessor().setType('VEC4').setArray(out).setNormalized(true).setBuffer(a.getBuffer())
    bytes.set(a, b)
    return b
  }
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      triangles += p.getIndices().getCount() / 3
      for (const name of ['COLOR_0', '_LIGHT']) {
        const a = p.getAttribute(name)
        if (a) p.setAttribute(name, toBytes(a))
      }
    }
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8 }))
  await io.write(to, doc)
  console.log(`${to}: ${Math.round(triangles)} triangles, ${kB(from)} -> ${kB(to)}`)
} else {
  mkdirSync(to, { recursive: true })
  const run = promisify(execFile)
  const jobs = readdirSync(from).filter((f) => f.endsWith('.png') && (!rest.length || rest.includes(f.slice(0, -4))))
  const one = async (file) => {
    const [name, kind] = file.split('.')
    const out = `${to}/${name}.${kind}.ktx2`
    const colour = kind === 'colour' || kind === 'alpha'
    const small = ['--encode', 'etc1s', '--clevel', '4', '--qlevel', '210']
    const sharp = (loss) => ['--encode', 'uastc', '--uastc_quality', '2', '--uastc_rdo_l', loss, '--zcmp', '19']
    const how = kind === 'normal' ? sharp('2.2') : kind === 'light' ? sharp('.5') : small
    await run(process.env.TOKTX ?? 'toktx', ['--t2', ...how, ...(kind === 'light' ? [] : ['--genmipmap']), '--assign_oetf', colour ? 'srgb' : 'linear', out, `${from}/${file}`])
    console.log(out, kB(out))
  }
  await Promise.all(Array.from({ length: os.cpus().length }, async () => { while (jobs.length) await one(jobs.shift()) }))
}
