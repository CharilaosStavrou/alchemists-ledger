/**
 * The clothes themselves. What he had from the beginning comes with him in person.glb. Every other piece is a small file of its own, and is
 * fetched when somebody looks at it for the first time. All of them hang on one skeleton, in metres, so that they can be laid over each other.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { ClothesId } from '../../data/clothes'
import type { Worn } from '../../trade/clothes'
import { art, widen } from '../art/load'
import { opened } from '../art/opened'
import { meshesOf } from '../art/Room'
import { deep, goAlong, hiddenBelow, type Hold, joined, lay, newCover, seenOf, ways } from './covered'
import { fitted, hasBib, type Kind } from './fit'

/** One mesh of a garment: `red/fur`. */
export interface Part {
  name: string
  /** The points as they were cut, and which of them belong to a sleeve or a hand. */
  was: Float32Array
  arms: Uint8Array
  /** For Medium and High, and for Low and the shadows. They share their points. */
  fine: THREE.BufferGeometry
  plain: THREE.BufferGeometry
  /** The bones that move each point, as it was sewn. */
  sewn: Hold
  /** The corners of all their triangles, also of those that are covered at the moment. */
  all: { fine: Uint16Array | Uint32Array; plain: Uint16Array | Uint32Array }
}
type Garment = readonly Part[]

/** His skeleton as he was modelled, before anything has moved it. */
interface Rest {
  bones: THREE.Bone[]
  order: Map<string, number>
  skeleton: THREE.Skeleton
}
export function restOf(scene: THREE.Object3D): Rest {
  return (scene.userData.rest ??= (() => {
    scene.updateMatrixWorld(true)
    const inside = scene.matrixWorld.clone().invert()
    const bones: THREE.Bone[] = []
    scene.traverse((o) => void ((o as THREE.Bone).isBone && bones.push(o as THREE.Bone)))
    return { bones, order: new Map(bones.map((b, i) => [b.name, i])), skeleton: new THREE.Skeleton(bones, bones.map((b) => inside.clone().multiply(b.matrixWorld).invert())) }
  })()) as Rest
}

const ARM = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/
/** Takes a packed mesh out of its own numbers and into metres, on his bones. */
function cut(name: string, scene: THREE.Object3D, fine: THREE.SkinnedMesh, plain: THREE.SkinnedMesh | undefined, { order }: Rest): Part {
  const { bones, boneInverses } = fine.skeleton
  const toMetres = scene.matrixWorld.clone().invert().multiply(bones[0]!.matrixWorld).multiply(boneInverses[0]!).multiply(fine.bindMatrix)
  const g = fine.geometry
  const place = g.getAttribute('position')
  const [was, up] = [new Float32Array(place.count * 3), new Float32Array(place.count * 3)]
  const [p, n, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix3().getNormalMatrix(toMetres)]
  const facing = g.getAttribute('normal')
  const [who, much] = [g.getAttribute('skinIndex'), g.getAttribute('skinWeight')]
  const index = new Uint8Array(place.count * 4)
  const weight = new Float32Array(place.count * 4)
  const arms = new Uint8Array(place.count)
  const mine = bones.map((b) => order.get(b.name)!)
  const isArm = bones.map((b) => ARM.test(b.name))
  for (let i = 0; i < place.count; i++) {
    p.fromBufferAttribute(place, i).applyMatrix4(toMetres).toArray(was, i * 3)
    n.fromBufferAttribute(facing, i).applyMatrix3(turn).normalize().toArray(up, i * 3)
    let arm = 0
    for (let k = 0; k < 4; k++) {
      const b = who.getComponent(i, k)
      index[i * 4 + k] = mine[b]!
      weight[i * 4 + k] = much.getComponent(i, k)
      if (isArm[b]) arm += weight[i * 4 + k]!
    }
    arms[i] = arm > 0.5 ? 1 : 0
  }
  const shared = { position: new THREE.BufferAttribute(was.slice(), 3), normal: new THREE.BufferAttribute(up, 3), skinIndex: new THREE.BufferAttribute(index, 4), skinWeight: new THREE.BufferAttribute(weight, 4), color: g.getAttribute('color'), uv: g.getAttribute('uv') }
  const made = (from: THREE.BufferGeometry) => {
    const out = new THREE.BufferGeometry()
    for (const [key, a] of Object.entries(shared)) out.setAttribute(key, a)
    const corners = from.index!.array as Uint16Array | Uint32Array
    out.setIndex(new THREE.BufferAttribute(corners.slice(), 1))
    return { geometry: out, corners }
  }
  const [rich, simple] = [made(g), made((plain ?? fine).geometry)]
  return { name, was, arms, sewn: { bones: index.slice(), much: weight.slice() }, fine: rich.geometry, plain: simple.geometry, all: { fine: rich.corners, plain: simple.corners } }
}

const cache = new Map<string, Garment>()
const coming = new Map<string, Promise<Garment>>()

/** What he came with. */
function own(): Garment {
  const { scene } = art().person
  let made = cache.get('own')
  if (!made) {
    const rest = restOf(scene)
    const plain = new Map(meshesOf<THREE.SkinnedMesh>(scene, 'low').map((m) => [m.name, m.mesh]))
    made = meshesOf<THREE.SkinnedMesh>(scene, 'high').filter(({ name }) => /^(outfit|hat|gloves)\//.test(name)).map(({ name, mesh }) => cut(name, scene, mesh, plain.get(name), rest))
    cache.set('own', made)
  }
  return made
}

async function fetched(file: string): Promise<Garment> {
  const answer = await fetch(`${import.meta.env.BASE_URL}art/wear/${file}.glb.gz`)
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await opened(await answer.arrayBuffer()), '')
  widen(scene)
  scene.updateMatrixWorld(true)
  const rest = restOf(art().person.scene)
  const plain = new Map(meshesOf<THREE.SkinnedMesh>(scene, 'low').map((m) => [m.name, m.mesh]))
  return meshesOf<THREE.SkinnedMesh>(scene, 'high').map(({ name, mesh }) => cut(name, scene, mesh, plain.get(name), rest))
}
function garment(file: string): Promise<Garment> {
  const there = coming.get(file)
  if (there) return there
  const made = fetched(file).then((g) => {
    cache.set(file, g)
    return g
  })
  coming.set(file, made)
  // After a failure it can be asked for again.
  made.catch(() => coming.delete(file))
  return made
}

/** In whose file a piece lies. What he came with, and the hat of the Journeyman (hat.ts), have none. */
const OWN: ReadonlySet<ClothesId> = new Set(['cap', 'journeyman', 'robe', 'leather', 'gloves'])
/** Short coats, with long hose below them. */
const SHORT: ReadonlySet<ClothesId> = new Set(['red', 'yellow'])
/** Finer robes, with nothing hanging from the belt. */
const PLAIN: ReadonlySet<ClothesId> = new Set(['blue', 'master'])
/** The straps of the leather apron end below his hood. Over anything else it needs longer ones, and they lie in a file of their own. */
const longStraps = ({ robe, apron }: Worn): boolean => apron === 'leather' && robe !== 'robe'
const filesFor = (look: Worn): string[] => [...(Object.values(look) as (ClothesId | null)[]).filter((id): id is ClothesId => id !== null && !OWN.has(id)), ...(longStraps(look) || (look.apron === 'leather' && look.cloak) ? ['leather'] : [])]

/** Fetches what is still missing for this look. */
export const fetchFor = (look: Worn): Promise<unknown> => Promise.all(filesFor(look).map(garment))
export const isThere = (look: Worn): boolean => filesFor(look).every((f) => cache.has(f))

/** Every piece that makes up this look, and how it has to be fitted. */
export function piecesOf(look: Worn): { part: Part; kind: Kind }[] {
  const robe = look.robe!
  const mine = new Map(own().map((p) => [p.name, p]))
  const out: { part: Part; kind: Kind }[] = []
  const add = (part: Part | undefined, kind: Kind) => void (part && out.push({ part, kind }))
  add(mine.get('outfit/boots'), 'as it is')
  if (!SHORT.has(robe)) for (const name of ['outfit/trousers', 'outfit/straps']) add(mine.get(name), 'legs')
  if (!PLAIN.has(robe)) add(mine.get('outfit/pouch'), 'pouch')
  if (robe === 'robe') {
    add(mine.get('outfit/robe'), 'robe')
    add(mine.get('outfit/cord'), 'cord')
    if (!look.cloak) add(mine.get('outfit/hood'), 'as it is')
  } else for (const part of cache.get(robe) ?? []) add(part, /\/(belt|buckle)$/.test(part.name) ? 'belt' : part.name.endsWith('/hose') ? 'legs' : part.name.endsWith('/shirt') ? 'shirt' : part.name.endsWith('/robe') ? 'robe' : 'trim')
  if (look.apron === 'leather') add(mine.get('outfit/apron'), 'apron')
  // Below the hood of his old robe nobody sees where the straps go.
  const straps = robe !== 'robe' || look.cloak !== null
  if (look.apron) for (const part of cache.get(look.apron) ?? []) if (straps || !part.name.endsWith('/straps')) add(part, part.name.endsWith('/straps') ? 'straps' : 'apron')
  if (look.gloves === 'gloves') add(mine.get('gloves/leather'), 'as it is')
  else if (look.gloves) for (const part of cache.get(look.gloves) ?? []) add(part, 'as it is')
  if (look.hat === 'cap') add(mine.get('hat/cap'), 'as it is')
  else if (look.hat && look.hat !== 'journeyman') for (const part of cache.get(look.hat) ?? []) add(part, 'as it is')
  if (look.cloak) for (const part of cache.get(look.cloak) ?? []) add(part, part.name === 'cloak/cloak' ? 'cloak' : 'as it is')
  return out
}
/** His head and neck, which end somewhere below his collar. */
let neck: { part: Part; meshes: Record<'fine' | 'plain', THREE.BufferGeometry> } | null = null
function neckOf(): NonNullable<typeof neck> {
  if (neck) return neck
  const { scene } = art().person
  const of = (level: 'high' | 'low') => meshesOf<THREE.SkinnedMesh>(scene, level).find(({ name }) => name === 'body/head')!.mesh
  const [fine, plain] = [of('high'), of('low')]
  return (neck = { part: cut('body/head', scene, fine, plain, restOf(scene)), meshes: { fine: fine.geometry, plain: plain.geometry } })
}
/** The edges near which one can still look below something. A cloak is open in front, so one sees far in. A leg swings out below a hem. */
const RIMS = { apron: { aside: 0.07, top: 0.04, bottom: 0.03 }, bib: { aside: 0.2, top: 0.05, bottom: 0.03 }, cloak: { aside: 0.7, top: 0.06, bottom: 0.03 }, robe: { aside: 0.5, top: 0, bottom: 0.18 }, coat: { aside: 0.5, top: 0, bottom: 0.12 }, knees: { aside: 0.1, top: 0.05, bottom: 0.09 } } as const
/** Lays every piece of this look over the ones below it, and leaves out what nobody can see. */
export function dress(look: Worn): Part[] {
  const pieces = piecesOf(look)
  const at = (part: Part) => (part.fine.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
  const over = { apron: newCover(), cloak: newCover(), robe: newCover() }
  for (const { part, kind } of pieces) {
    fitted(kind, part.was, part.arms, look.robe!, look.apron, at(part))
    ;(part.fine.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    if (kind === 'apron' || kind === 'cloak' || kind === 'robe') lay(over[kind], at(part), part.arms)
  }
  // What hangs over the robe goes with it.
  const { part: robe } = pieces.find(({ kind }) => kind === 'robe')!
  const moves = look.apron || look.cloak ? ways(at(robe), robe.arms, robe.sewn) : null
  if (moves)
    for (const { part, kind } of pieces) {
      if (kind !== 'apron' && kind !== 'cloak') continue
      const [bones, much] = [part.fine.getAttribute('skinIndex') as THREE.BufferAttribute, part.fine.getAttribute('skinWeight') as THREE.BufferAttribute]
      goAlong(at(part), part.arms, moves, part.sewn, { bones: bones.array as Uint8Array, much: much.array as Float32Array })
      bones.needsUpdate = much.needsUpdate = true
    }
  // The edges of a bib run aslant, so there one sees farther in than beside his knees.
  const below = { apron: joined(deep(over.apron, RIMS.apron), deep(over.apron, RIMS.bib), (_, y) => y < 1), cloak: deep(over.cloak, RIMS.cloak), robe: deep(over.robe, SHORT.has(look.robe!) ? RIMS.coat : RIMS.robe), knees: deep(over.apron, RIMS.knees) }
  // No skin comes through a collar when he bends his neck.
  const { part: skin, meshes } = neckOf()
  // Behind, a collar stands off when he bends, and one looks farther down.
  const collar = joined(deep(over.robe, { aside: 0, top: 0.02, bottom: 0 }), deep(over.robe, { aside: 0, top: 0.07, bottom: 0 }), (a) => Math.abs(a) < 1.3)
  const covered = hiddenBelow([collar], skin.was, skin.arms)
  for (const which of ['fine', 'plain'] as const) {
    const index = meshes[which].index!
    meshes[which].setDrawRange(0, seenOf(skin.all[which], covered, index.array as Uint16Array | Uint32Array))
    index.needsUpdate = true
  }
  const bib = hasBib(look.apron)
  for (const { part, kind } of pieces) {
    // His belt goes round the bib of an apron, and below one that is only tied round his waist.
    const covers = kind === 'legs' ? [below.robe, below.knees] : kind === 'robe' || kind === 'trim' || kind === 'shirt' || (kind === 'belt' && !bib) ? [below.apron, below.cloak] : kind === 'belt' || kind === 'cord' || kind === 'apron' || kind === 'straps' ? [below.cloak] : []
    const hidden = hiddenBelow(covers, at(part), part.arms, kind === 'cord' || kind === 'apron' || kind === 'belt' ? 1 : 0.03)
    for (const which of ['fine', 'plain'] as const) {
      const index = part[which].index!
      part[which].setDrawRange(0, seenOf(part.all[which], hidden, index.array as Uint16Array | Uint32Array))
      index.needsUpdate = true
    }
  }
  return pieces.map(({ part }) => part)
}
/** Bare hands, or mitts without tips. */
export const showsHands = (look: Worn): boolean => look.gloves === null || look.gloves === 'mitts'
