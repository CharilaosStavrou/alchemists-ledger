/**
 * Compresses meshes and textures for the game.
 * usage: node art/pack.mjs mesh <in.glb> <out.glb>
 *        node art/pack.mjs textures <folder with pngs> <out folder> [name.kind ...]
 * The square is cut into larger chunks than the room, because one sees farther there. People keep their skeleton and are never cut.
 * Textures need `toktx` from KTX-Software 4.4 on the path, or in TOKTX.
 */
import { execFile } from 'node:child_process'
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import os from 'node:os'
import { promisify } from 'node:util'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const [what, from, to, ...rest] = process.argv.slice(2)
const isPerson = /person|smith|elsa|marta/.test(from.split('/').at(-1))
const isVillage = /village/.test(from)
const kB = (file) => `${Math.round(statSync(file).size / 1000)} kB`

/**
 * Splits triangles into those of long, thin pieces (rails, stakes, ropes) and all others, each with how far it may move, in metres.
 * Two centimetres are nothing on a wall, but a rail of four would vanish in them, and leave its end hanging in the air.
 */
function byThickness(corners, points, metre, error) {
  const at = (i) => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]
  const place = new Map()
  const parent = []
  const root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  const spot = Array.from(corners, (i) => {
    const key = at(i).map((v) => Math.round((v / metre) * 5000)).join()
    if (!place.has(key)) parent.push(place.size), place.set(key, place.size)
    return place.get(key)
  })
  for (let t = 0; t < spot.length; t += 3) for (const k of [1, 2]) parent[root(spot[t + k])] = root(spot[t])
  const pieces = new Map()
  for (let t = 0; t < spot.length; t += 3) {
    const r = root(spot[t])
    if (!pieces.has(r)) pieces.set(r, { list: [], from: at(corners[t]), low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9], volume: 0, area: 0 })
    const p = pieces.get(r)
    const [a, b, c] = [0, 1, 2].map((k) => at(corners[t + k]).map((v, i) => { p.low[i] = Math.min(p.low[i], v); p.high[i] = Math.max(p.high[i], v); return (v - p.from[i]) / metre }))
    const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    p.area += Math.hypot(...n) / 2
    p.volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6
    p.list.push(corners[t], corners[t + 1], corners[t + 2])
  }
  const groups = new Map()
  for (const p of pieces.values()) {
    // Of a stick this is just how thick it is.
    const thick = (4 * Math.abs(p.volume)) / Math.max(p.area, 1e-9)
    const long = Math.hypot(...p.high.map((v, i) => v - p.low[i])) / metre
    const may = long > 0.35 && thick > 0.015 && thick < 0.06 ? (thick < 0.03 ? 0.005 : 0.010) : error
    if (!groups.has(may)) groups.set(may, [])
    groups.get(may).push(p.list)
  }
  return [...groups].map(([may, lists]) => [may, new Uint32Array(lists.flat())])
}

if (what === 'mesh') {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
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
  // Corners of repeating pictures run past 1. Divided by the largest they fit into two bytes, and the game multiplies them back.
  for (const node of doc.getRoot().listNodes())
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const uv = p.getAttribute('TEXCOORD_0')
      const a = uv?.getArray()
      if (!a) continue
      // Whole turns make no difference to a picture that repeats, so nothing has to lie below zero.
      const low = [0, 0]
      a.forEach((v, i) => (low[i % 2] = Math.min(low[i % 2], Math.floor(v + 1e-5))))
      const most = a.reduce((m, v, i) => Math.max(m, v - low[i % 2]), 0)
      if (most <= 1 && !low[0] && !low[1]) continue
      const tile = Math.max(1, Math.ceil(most - 1e-5))
      uv.setArray(a.map((v, i) => Math.min(1, Math.max(0, (v - low[i % 2]) / tile))))
      node.setExtras({ ...node.getExtras(), tile })
    }
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: isPerson ? 10 : 8, quantizeTexcoord: 15, quantizeColor: 8 }))
  // A face is smoothed in Blender. Where it is flat, on the back of the head, it does not need all those points.
  for (const node of doc.getRoot().listNodes()) {
    if (node.getName() !== 'body/head' || !isPerson) continue
    for (const p of node.getMesh().listPrimitives()) {
      const corners = new Uint32Array(p.getIndices().getArray())
      if (corners.length < 60000) continue
      const place = p.getAttribute('POSITION')
      const points = new Float32Array(place.getCount() * 3)
      for (let i = 0, el = []; i < place.getCount(); i++) points.set(place.getElement(i, el), i * 3)
      const [kept] = MeshoptSimplifier.simplify(corners, points, 3, 15000 * 3, 0.0005 / node.getScale()[0], ['ErrorAbsolute', 'LockBorder'])
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(kept).setBuffer(place.getBuffer()))
      console.log(`${node.getName()}: ${corners.length / 3} -> ${kept.length / 3} triangles`)
    }
  }
  // For the Low setting: the same points, fewer triangles. Only the short lists of corners are new.
  let few = 0
  // Hair is made of single cards, so there is nothing to simplify, and leaving some out leaves gaps. It has to come with a set of its own.
  const own = new Set(doc.getRoot().listNodes().filter((n) => n.getMesh() && n.getName().startsWith('low/')).map((n) => n.getName()))
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    if (own.has(node.getName())) {
      for (const p of mesh.listPrimitives()) few += p.getIndices().getCount() / 3
      continue
    }
    if (node.getName().startsWith('low/') || own.has(`low/${node.getName()}`)) continue
    const light = doc.createMesh(`low/${node.getName()}`)
    for (const p of mesh.listPrimitives()) {
      const corners = new Uint32Array(p.getIndices().getArray())
      const place = p.getAttribute('POSITION')
      const points = new Float32Array(place.getCount() * 3)
      for (let i = 0, el = []; i < place.getCount(); i++) points.set(place.getElement(i, el), i * 3)
      const share = corners.length < 3000 ? 0.6 : 0.14
      const metre = 1 / node.getScale()[0]
      const kept = []
      // The shape may move by a few millimetres, no more. A person needs more care than a wall, and a whole street less than a room.
      for (const [error, some] of isVillage ? byThickness(corners, points, metre, 0.02) : [[node.getSkin() ? 0.0035 : 0.01, corners]]) for (const i of MeshoptSimplifier.simplify(some, points, 3, Math.floor((some.length * share) / 3) * 3, error * metre, ['ErrorAbsolute'])[0]) kept.push(i)
      few += kept.length / 3
      const q = p.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(new (points.length / 3 > 65535 ? Uint32Array : Uint16Array)(kept)).setBuffer(place.getBuffer()))
      light.addPrimitive(q)
    }
    const twin = doc.createNode(`low/${node.getName()}`).setExtras(node.getExtras()).setMesh(light).setSkin(node.getSkin()).setMatrix(node.getMatrix())
    const parent = node.getParentNode()
    if (parent) parent.addChild(twin)
    else doc.getRoot().listScenes()[0].addChild(twin)
  }
  // Medium and High skip what is out of view, chunk by chunk. A chunk is only a list of corners: the points stay shared.
  let chunks = 0
  const far = [0, 0]
  for (const node of doc.getRoot().listNodes()) {
    const name = node.getName()
    const mesh = node.getMesh()
    if (!mesh || name.startsWith('low/') || name.startsWith('far/') || name.startsWith('loose/') || node.getSkin() || isPerson) continue
    const p = mesh.listPrimitives()[0]
    const place = p.getAttribute('POSITION')
    const corners = p.getIndices().getArray()
    const metre = 1 / node.getScale()[0]
    const spot = (i, el = []) => place.getElement(corners[i], el)
    const split = (list) => {
      const low = [1e9, 1e9, 1e9]
      const high = [-1e9, -1e9, -1e9]
      for (const t of list) for (let k = 0; k < 3; k++) { const v = spot(t * 3 + k); for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], v[a]); high[a] = Math.max(high[a], v[a]) } }
      const wide = high.map((v, a) => v - low[a])
      const axis = wide.indexOf(Math.max(...wide))
      if (list.length > (isVillage ? 7000 : 4200) && wide[axis] > (isVillage ? 6 : 1.9) * metre) {
        const mid = (low[axis] + high[axis]) / 2
        const at = (t) => (spot(t * 3)[axis] + spot(t * 3 + 1)[axis] + spot(t * 3 + 2)[axis]) / 3
        const [a, b] = [list.filter((t) => at(t) < mid), list.filter((t) => at(t) >= mid)]
        if (a.length && b.length) return [...split(a), ...split(b)]
      }
      return [{ list, low, high }]
    }
    const parts = split(Array.from({ length: corners.length / 3 }, (_, i) => i))
    parts.forEach(({ list, low, high }, n) => {
      const mine = new corners.constructor(list.length * 3)
      list.forEach((t, i) => mine.set(corners.subarray(t * 3, t * 3 + 3), i * 3))
      const middle = low.map((v, a) => (v + high[a]) / 2)
      const reach = Math.hypot(...high.map((v, a) => v - middle[a]))
      const q = p.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(mine).setBuffer(place.getBuffer()))
      const label = parts.length > 1 ? `${name}#${n}` : name
      const chunk = doc.createNode(label).setMesh(doc.createMesh(label).addPrimitive(q)).setMatrix(node.getMatrix()).setExtras({ ...node.getExtras(), ball: [...middle, reach] })
      doc.getRoot().listScenes()[0].addChild(chunk)
      chunks++
      if (!isVillage || mine.length < 900) return
      // Across the square nobody sees a difference of two centimetres. Its rim stays as it is, so that it closes with its neighbours, whichever version they are in.
      const points = new Float32Array(place.getCount() * 3)
      for (let i = 0, el = []; i < place.getCount(); i++) points.set(place.getElement(i, el), i * 3)
      const kept = []
      for (const [error, some] of byThickness(mine, points, metre, 0.022)) for (const i of MeshoptSimplifier.simplify(some, points, 3, Math.floor(some.length * 0.04) * 3, error * metre, ['LockBorder', 'ErrorAbsolute'])[0]) kept.push(i)
      if (kept.length > mine.length * 0.8) return
      const plain = p.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(new (points.length / 3 > 65535 ? Uint32Array : Uint16Array)(kept)).setBuffer(place.getBuffer()))
      doc.getRoot().listScenes()[0].addChild(doc.createNode(`far/${label}`).setMesh(doc.createMesh(`far/${label}`).addPrimitive(plain)).setMatrix(node.getMatrix()).setExtras({ ...node.getExtras(), ball: [...middle, reach] }))
      far[0] += mine.length / 3
      far[1] += kept.length / 3
    })
    mesh.dispose()
    node.dispose()
  }
  if (chunks) console.log(`${chunks} chunks${far[0] ? `, ${Math.round(far[0] / 1000)}k triangles are ${Math.round(far[1] / 1000)}k from afar` : ''}`)
  await doc.transform(prune({ keepAttributes: true, keepExtras: true }))
  await io.write(to, doc)
  console.log(`${to}: ${Math.round(triangles)} triangles, ${Math.round(few)} on Low, ${kB(from)} -> ${kB(to)}`)
} else {
  mkdirSync(to, { recursive: true })
  const run = promisify(execFile)
  const jobs = readdirSync(from).filter((f) => f.endsWith('.png') && (!rest.length || rest.includes(f.slice(0, -4))))
  // The game starts with these at half their size, and fetches the full ones once it runs.
  const FINE = [
    ...['stone', 'timber', 'plaster', 'table', 'floor', 'props', 'props2', 'furniture', 'skin', 'apron', 'rug', 'ledger', 'robe', 'bark', 'ash', 'wool', 'cloak', 'sackcloth', 'leather', 'linen', 'herbs'].map((n) => `${n}.normal`),
    ...['stone', 'timber', 'plaster', 'table', 'floor', 'props', 'props2', 'furniture'].map((n) => `${n}.surface`),
    ...['furniture.colour', 'props.colour', 'props2.colour', 'room.light'],
  ]
  // The square is fetched while one is still indoors, so there everything comes once, in full. Some of it is seen from afar only.
  const HALF = isVillage || /village/.test(to) ? ['sand.normal', 'turf.normal', 'tile.normal', 'mud.surface', 'sand.surface', 'turf.surface', 'tile.surface', 'thatch.surface', 'shingle.surface', 'smithskin.normal', 'smithhide.surface', 'elsaskin.normal', 'martaskin.normal'] : []
  const outside = /village/.test(to)
  const fine = to.replace(/tex$/, 'fine')
  mkdirSync(fine, { recursive: true })
  const one = async (file) => {
    const [name, kind] = file.split('.')
    if (outside) return encode(`${from}/${file}`, name, kind, `${to}/${name}.${kind}.ktx2`, HALF.includes(`${name}.${kind}`) ? ['--scale', '0.5'] : [])
    if (FINE.includes(`${name}.${kind}`)) await encode(`${from}/${file}`, name, kind, `${fine}/${name}.${kind}.ktx2`, [])
    await encode(`${from}/${file}`, name, kind, `${to}/${name}.${kind}.ktx2`, FINE.includes(`${name}.${kind}`) ? ['--scale', '0.5'] : [])
  }
  const encode = async (source, name, kind, out, scale) => {
    const colour = kind === 'colour' || kind === 'alpha'
    const small = ['--encode', 'etc1s', '--clevel', '4', '--qlevel', '210']
    const sharp = (loss) => ['--encode', 'uastc', '--uastc_quality', '2', '--uastc_rdo_l', loss, '--zcmp', '19']
    // Strands of hair are finer than the blocks of the small format, and would come out as wire.
    const how = kind === 'normal' ? sharp('2.2') : name.endsWith('hair') && outside ? sharp('1.2') : kind === 'light' ? sharp('.5') : small
    await run(process.env.TOKTX ?? 'toktx', ['--t2', ...how, ...(kind === 'light' ? [] : ['--genmipmap']), '--assign_oetf', colour ? 'srgb' : 'linear', ...scale, out, source])
    console.log(out, kB(out))
  }
  await Promise.all(Array.from({ length: os.cpus().length }, async () => { while (jobs.length) await one(jobs.shift()) }))
}
