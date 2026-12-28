// Packs the cat for the game. usage: node art/cat_pack.mjs <folder from cat.py> <toktx, or none to keep the coat>
// Writes public/art/cat.glb.gz and public/art/tex/fur.colour.ktx2, then run publish.mjs or correct the sizes in files.json.
import { shut } from './shut.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { asleep, REACH } from './cat_sleep.mjs'

const [folder, toktx = 'toktx'] = process.argv.slice(2)
const cat = JSON.parse(readFileSync(`${folder}/cat.json`))
await MeshoptEncoder.ready
const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene('cat')
const make = (name, type, array) => doc.createAccessor(name).setType(type).setArray(array).setBuffer(buffer)

const bones = new Map()
for (const { name, at, parent } of cat.bones) {
  const from = parent ? cat.bones.find((b) => b.name === parent).at : [0, 0, 0]
  const node = doc.createNode(name).setTranslation(at.map((v, i) => v - from[i]))
  bones.set(name, node)
  ;(parent ? bones.get(parent) : scene).addChild(node)
}
const inverse = new Float32Array(cat.bones.length * 16)
cat.bones.forEach(({ at }, i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -at[0], -at[1], -at[2], 1], i * 16))
const skin = doc.createSkin('cat').setInverseBindMatrices(make('bind', 'MAT4', inverse))
for (const node of bones.values()) skin.addJoint(node)

// How long the fur is, and which way it lies, travel as a colour.
const n = cat.position.length / 3
const fur = new Uint8Array(n * 4)
for (let i = 0; i < n; i++) {
  for (let k = 0; k < 3; k++) fur[i * 4 + k] = Math.round((cat.fur[i * 3 + k] / Math.max(cat.long[i], 1e-4)) * 127 + 128)
  fur[i * 4 + 3] = Math.round(cat.long[i] * 255)
}
const weights = new Uint8Array(cat.weights.map((w) => Math.round(w * 255)))
for (let i = 0; i < n; i++) weights[i * 4] += 255 - (weights[i * 4] + weights[i * 4 + 1] + weights[i * 4 + 2] + weights[i * 4 + 3])
// Where every point lies while it sleeps, how much it belongs to that shape, and which way skin and fur look there.
const sleep = asleep(cat)
const [lies, faces, combed] = [new Int16Array(n * 4), new Int8Array(n * 4), new Int8Array(n * 4)]
for (let i = 0; i < n; i++) {
  for (let k = 0; k < 3; k++) {
    lies[i * 4 + k] = Math.round((sleep.place[i * 3 + k] / REACH) * 32767)
    faces[i * 4 + k] = Math.round(sleep.normals[i * 3 + k] * 127)
    combed[i * 4 + k] = Math.round(sleep.comb[i * 3 + k] * 127)
  }
  lies[i * 4 + 3] = Math.round(Math.max(0, sleep.share[i]) * 32767)
}
const skinned = doc.createPrimitive()
  .setIndices(make('index', 'SCALAR', new Uint16Array(cat.index)))
  .setAttribute('POSITION', make('position', 'VEC3', new Float32Array(cat.position)))
  .setAttribute('NORMAL', make('normal', 'VEC3', new Float32Array(cat.normal)))
  .setAttribute('TEXCOORD_0', make('uv', 'VEC2', new Float32Array(cat.uv)))
  .setAttribute('COLOR_0', make('fur', 'VEC4', fur).setNormalized(true))
  .setAttribute('JOINTS_0', make('joints', 'VEC4', new Uint8Array(cat.joints)))
  .setAttribute('WEIGHTS_0', make('weights', 'VEC4', weights).setNormalized(true))
  .setAttribute('_LIES', make('lies', 'VEC4', lies).setNormalized(true))
  .setAttribute('_FACES', make('faces', 'VEC4', faces).setNormalized(true))
  .setAttribute('_COMBED', make('combed', 'VEC4', combed).setNormalized(true))
scene.addChild(doc.createNode('coat').setMesh(doc.createMesh('coat').addPrimitive(skinned)).setSkin(skin).setExtras({ eyes: cat.eyes, eye: cat.eye, turn: cat.turn, tailEnd: cat.tailEnd, reach: REACH }))

await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
void EXTMeshoptCompression
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
shut(await io.writeBinary(doc), 'cat.glb')
// The coat is painted only when there is a painter.
if (toktx !== 'none') execFileSync(toktx, ['--t2', '--encode', 'etc1s', '--clevel', '4', '--qlevel', '220', '--genmipmap', '--assign_oetf', 'srgb', 'public/art/tex/fur.colour.ktx2', `${folder}/fur.colour.png`])
for (const f of ['cat.glb.gz', 'tex/fur.colour.ktx2']) console.log(f, statSync(`public/art/${f}`).size)
void writeFileSync
