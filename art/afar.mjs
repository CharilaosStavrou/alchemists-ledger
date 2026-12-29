/**
 * Gives somebody a third body, for whoever sees them across the square: far/..., made of the simple one, with a fifth of its
 * triangles. Only new lists of corners: every point stays as it is, and is shared.
 * usage: node art/afar.mjs <in.glb or .glb.gz> <out.glb>
 */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

/** Smaller than a finger: not drawn at all from there. */
const TRIFLES = /lashes|teeth|lacing|iron|coil|buckle|brass|pins|lenses|rag/
/** Cards of hair cannot be simplified. Every other one is left out instead: from there nobody counts them. */
const HAIR = /hair|beard/

const [from, to] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const raw = readFileSync(from)
const doc = await io.readBinary(new Uint8Array(from.endsWith('.gz') ? gunzipSync(raw) : raw))
let [before, after] = [0, 0]
for (const node of doc.getRoot().listNodes()) {
  const name = node.getName()
  if (name.startsWith('far/')) throw new Error(`${from} has them already`)
  if (!node.getMesh() || !name.startsWith('low/') || TRIFLES.test(name)) continue
  const p = node.getMesh().listPrimitives()[0]
  const place = p.getAttribute('POSITION')
  const corners = new Uint32Array(p.getIndices().getArray())
  const points = new Float32Array(place.getCount() * 3)
  for (let i = 0, el = []; i < place.getCount(); i++) points.set(place.getElement(i, el), i * 3)
  // A metre in the numbers of this piece: how large its bones make it.
  const m = node.getSkin().getInverseBindMatrices().getElement(0, [])
  const metre = 1 / Math.hypot(m[0], m[1], m[2])
  const kept = HAIR.test(name)
    ? corners.filter((_, i) => Math.floor(i / 6) % 2 === 0)
    : MeshoptSimplifier.simplify(corners, points, 3, Math.floor(corners.length * 0.06) * 3, 0.007 * metre, ['ErrorAbsolute'])[0]
  before += corners.length / 3
  after += kept.length / 3
  const plain = p.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(place.getCount() > 65535 ? kept : new Uint16Array(kept)).setBuffer(place.getBuffer()))
  for (const t of plain.listTargets()) plain.removeTarget(t)
  const twin = doc.createNode(name.replace('low/', 'far/')).setExtras(node.getExtras()).setMesh(doc.createMesh(name.replace('low/', 'far/')).addPrimitive(plain)).setSkin(node.getSkin()).setMatrix(node.getMatrix())
  const parent = node.getParentNode()
  if (parent) parent.addChild(twin)
  else doc.getRoot().listScenes()[0].addChild(twin)
}
await io.write(to, doc)
console.log(`${to}: ${before} triangles on Low, ${after} from afar`)
