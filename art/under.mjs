/**
 * Takes away what lies deep under something else: the shoulders of the robe under the hood. When he raises his arms they would
 * come through it. Only the lists of corners get shorter, every point stays as it is.
 * usage: node art/under.mjs <in.glb or .glb.gz> <out.glb> <part> <cover> [metres that stay below the edge]
 */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [from, to, part, cover, stays = '0.05'] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const raw = readFileSync(from)
const doc = await io.readBinary(new Uint8Array(from.endsWith('.gz') ? gunzipSync(raw) : raw))
const nodeOf = (name) => doc.getRoot().listNodes().find((n) => n.getName() === name)

const times = (a, b) => { const o = Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o }
/** Every point where it is when he stands as he was modelled, in metres. */
function posed(node) {
  const [p] = node.getMesh().listPrimitives()
  const [place, joints, weights] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((n) => p.getAttribute(n))
  const skin = node.getSkin()
  const bones = skin.listJoints().map((j, i) => times(j.getWorldMatrix(), skin.getInverseBindMatrices().getElement(i, [])))
  const at = [], [v, j, w] = [[], [], []]
  for (let i = 0; i < place.getCount(); i++) {
    place.getElement(i, v); joints.getElement(i, j); weights.getElement(i, w)
    const sum = w[0] + w[1] + w[2] + w[3], o = [0, 0, 0]
    for (let k = 0; k < 4; k++) if (w[k]) { const m = bones[j[k]]; for (let a = 0; a < 3; a++) o[a] += (w[k] / sum) * (m[a] * v[0] + m[4 + a] * v[1] + m[8 + a] * v[2] + m[12 + a]) }
    at.push(o)
  }
  return { at, corners: p.getIndices().getArray(), primitive: p }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

const over = posed(nodeOf(`low/${cover}`))
const faces = []
for (let i = 0; i < over.corners.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => over.at[over.corners[i + k]]); faces.push([a, sub(b, a), sub(c, a)]) }
const covered = (from, way, far) => faces.some(([a, e, f]) => {
  const h = cross(way, f), d = dot(e, h)
  if (Math.abs(d) < 1e-12) return false
  const s = sub(from, a), u = dot(s, h) / d
  if (u < 0 || u > 1) return false
  const q = cross(s, e), v = dot(way, q) / d
  if (v < 0 || u + v > 1) return false
  const t = dot(f, q) / d
  return t > -0.012 && t < far
})

const wide = nodeOf(part)
const { at, corners } = posed(wide)
const normals = at.map(() => [0, 0, 0])
for (let i = 0; i < corners.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => at[corners[i + k]]); const n = cross(sub(b, a), sub(c, a)); for (let k = 0; k < 3; k++) for (let x = 0; x < 3; x++) normals[corners[i + k]][x] += n[x] }
const low = Math.min(...over.at.map((v) => v[1]))
const under = at.map((v, i) => { const n = normals[i], l = Math.hypot(...n) || 1; return v[1] > low && covered(v, n.map((x) => x / l), 0.11) })
const open = at.filter((v, i) => !under[i] && v[1] > low - 0.1)
const deep = under.map((u, i) => u && !open.some((o) => Math.hypot(...sub(o, at[i])) < Number(stays)))
for (const name of [part, `low/${part}`]) {
  const node = nodeOf(name)
  for (const p of node.getMesh().listPrimitives()) {
    const old = p.getIndices(), list = old.getArray()
    // The simple version may have points of its own: they are looked up by where they are.
    const mine = p.getAttribute('POSITION') === wide.getMesh().listPrimitives()[0].getAttribute('POSITION') ? deep : posed(node).at.map((v) => { let best = 0, far = 1e9; at.forEach((q, i) => { const d = Math.hypot(...sub(q, v)); if (d < far) [best, far] = [i, d] }); return deep[best] })
    const kept = []
    for (let i = 0; i < list.length; i += 3) if (![0, 1, 2].every((k) => mine[list[i + k]])) kept.push(list[i], list[i + 1], list[i + 2])
    p.setIndices(old.clone().setArray(new list.constructor(kept)))
    console.log(`${name}: ${list.length / 3} -> ${kept.length / 3} triangles`)
  }
}
await io.write(to, doc)
