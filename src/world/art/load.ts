/**
 * Fetches the models and pictures. What is needed to play comes first, with real progress.
 * Finer versions of the largest pictures follow once the game is running, and take their place one by one.
 */
import * as THREE from 'three'
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useSettings } from '../../state/settings'
import files from './files.json'
import { opened } from './opened'
import { useLoading } from './progress'

export interface Art {
  room: GLTF
  person: GLTF
  cat: GLTF
  /** By name and kind: `stone.colour`, `stone.normal`, `stone.surface`. */
  pictures: Record<string, THREE.Texture>
  /** The room as seen from the hearth, for reflections: red fire, green window, blue candles. */
  probe: THREE.Texture
}

/** The square, and the people in it. Fetched while one is still in the workshop. */
export interface Village {
  scene: THREE.Object3D
  smith: GLTF
  elsa: GLTF
  marta: GLTF
  tobias: GLTF
  rowan: GLTF
  /** The square seen from its middle, for puddles: red forge, green sky, blue lamps, and alpha where there is no sky. */
  round: THREE.Texture
  /** Names of the pictures that only the square needs. */
  own: string[]
}

const FIRST: Record<string, number> = files.first
const LATER: Record<string, number> = files.later
const OUTSIDE: Record<string, number> = files.village
export const VILLAGE_BYTES = Object.values(OUTSIDE).reduce((a, b) => a + b, 0)
export const DOWNLOAD_BYTES = Object.values(FIRST).reduce((a, b) => a + b, 0)

/** Surfaces repeat over walls and floors. Sheets, where each thing has its own corner, do not. */
const SHEETS = new Set(['props', 'props2', 'furniture', 'herbs', 'paper', 'skin', 'hair', 'eye', 'robe', 'room', 'fire', 'web', 'stain', 'dusk', 'sawn', 'rug', 'apron', 'ledger', 'page', 'fur', 'greens', 'sign', 'smithskin', 'smithhair', 'smithhide', 'smitheye', 'elsaskin', 'elsaeye', 'martaskin', 'martaeye', 'tobiasskin', 'tobiaseye', 'rowanskin', 'rowaneye', 'womanhair', 'village'])

async function fetchAll(list: Record<string, number>, report: (share: number) => void): Promise<Map<string, ArrayBuffer>> {
  let arrived = 0
  const all = Object.values(list).reduce((a, b) => a + b, 0)
  const out = new Map<string, ArrayBuffer>()
  await Promise.all(
    Object.keys(list).map(async (name) => {
      const answer = await fetch(`${import.meta.env.BASE_URL}art/${name}`)
      if (!answer.ok || !answer.body) throw new Error(`${name}: ${answer.status}`)
      const parts: Uint8Array[] = []
      const reader = answer.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        parts.push(value)
        arrived += value.length
        report(Math.min(1, arrived / all))
      }
      const whole = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
      let at = 0
      for (const p of parts) {
        whole.set(p, at)
        at += p.length
      }
      out.set(name, whole.buffer)
    }),
  )
  return out
}

/** Every mesh that uses these corners. The set for Low shares them. */
function meshesWith(scene: THREE.Object3D, uv: THREE.BufferAttribute): THREE.Mesh[] {
  const out: THREE.Mesh[] = []
  scene.traverse((o) => void ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('uv') === uv && out.push(o as THREE.Mesh)))
  return out
}

const loaderOf = (gl: THREE.WebGLRenderer) => new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(gl)
/** `tex/stone.normal.ktx2` is `stone.normal`. */
const nameOf = (file: string) => /(\w+\.\w+)\.ktx2$/.exec(file)![1]!

const GROUND = new Set(['cobble', 'mud', 'turf', 'sand'])

function dress(t: THREE.Texture, name: string, gl: THREE.WebGLRenderer): THREE.Texture {
  // Sharp floors at a low angle cost a weak machine a lot.
  const plain = useSettings.getState().quality === 'low'
  const [set, kind] = name.split('.') as [string, string]
  if (!SHEETS.has(set)) t.wrapS = t.wrapT = THREE.RepeatWrapping
  // The ground outside mixes four kinds of stone and earth, and fills half the picture: there half as sharp is sharp enough.
  const sharp = GROUND.has(set) ? (kind === 'colour' ? 4 : 2) : 8
  t.anisotropy = !plain && (kind === 'colour' || kind === 'normal') ? Math.min(sharp, gl.capabilities.getMaxAnisotropy()) : 1
  if (plain && t.mipmaps.length > 1) t.minFilter = THREE.LinearMipmapNearestFilter
  t.name = name
  return t
}

async function load(gl: THREE.WebGLRenderer): Promise<Art> {
  // The last tenth is unpacking, which the bar should show too.
  const data = await fetchAll(FIRST, (share) => useLoading.setState({ share: share * 0.9 }))
  const ktx = loaderOf(gl)
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const pictures: Record<string, THREE.Texture> = {}
  const textures = [...data.keys()].filter((n) => n.endsWith('.ktx2'))
  let ready = 0
  await Promise.all(
    textures.map(async (file) => {
      const t = await new Promise<THREE.Texture>((done, failed) => ktx.parse(data.get(file)!, done, failed))
      pictures[nameOf(file)] = dress(t, nameOf(file), gl)
      useLoading.setState({ share: 0.9 + (0.1 * ++ready) / textures.length })
    }),
  )
  ktx.dispose()
  const [room, person, cat] = await Promise.all(['room.glb.gz', 'person.glb.gz', 'cat.glb.gz'].map(async (n) => gltf.parseAsync(await opened(data.get(n)!), '')))
  for (const { scene } of [room!, person!]) widen(scene)
  const image = await createImageBitmap(new Blob([data.get('probe.png')!]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const probe = new THREE.Texture(image)
  probe.needsUpdate = true
  return { room: room!, person: person!, cat: cat!, pictures, probe }
}

/** Corners of pictures that repeat are stored as fractions of the largest, see art/pack.mjs. Here they get their size back. */
export function widen(scene: THREE.Object3D): void {
  const done = new Set<THREE.BufferAttribute>()
  scene.traverse((o) => {
    const tile = o.userData.tile as number | undefined
    const uv = (o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).geometry.getAttribute('uv') as THREE.BufferAttribute) : null
    if (!tile || !uv || done.has(uv)) return
    done.add(uv)
    // Stored as fractions of the largest, see art/pack.mjs.
    const wide = new Float32Array(uv.count * 2)
    for (let i = 0; i < uv.count; i++) {
      wide[i * 2] = uv.getX(i) * tile
      wide[i * 2 + 1] = uv.getY(i) * tile
    }
    const plain = new THREE.BufferAttribute(wide, 2)
    done.add(plain)
    for (const m of meshesWith(scene, uv)) m.geometry.setAttribute('uv', plain)
  })
}

/** Everybody who lives there, each in a file of their own. */
const PEOPLE = ['smith', 'elsa', 'marta', 'tobias', 'rowan'] as const
let village: Promise<void> | null = null

/** Fetches the square. It is unpacked piece by piece, so that the game goes on smoothly meanwhile. Can be asked again after a failure. */
export function loadVillage(gl: THREE.WebGLRenderer): Promise<void> {
  village ??= (async () => {
    const data = await fetchAll(OUTSIDE, (outside) => useLoading.setState({ outside }))
    const ktx = loaderOf(gl)
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const frame = () => new Promise((next) => requestAnimationFrame(next))
    const own: string[] = []
    for (const [file, bytes] of data) {
      if (!file.endsWith('.ktx2')) continue
      const t = await new Promise<THREE.Texture>((done, failed) => ktx.parse(bytes, done, failed))
      const name = nameOf(file)
      art().pictures[name] = dress(t, name, gl)
      own.push(name)
      await frame()
    }
    ktx.dispose()
    const square = await gltf.parseAsync(await opened(data.get('village/village.glb.gz')!), '')
    await frame()
    const people = {} as Record<(typeof PEOPLE)[number], GLTF>
    for (const who of PEOPLE) {
      people[who] = await gltf.parseAsync(await opened(data.get(`village/${who}.glb.gz`)!), '')
      await frame()
    }
    for (const { scene } of [square, ...Object.values(people)]) widen(scene)
    square.scene.updateMatrixWorld(true)
    const image = await createImageBitmap(new Blob([data.get('village/round.png')!]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' })
    const round = new THREE.Texture(image)
    round.flipY = false
    round.wrapS = THREE.RepeatWrapping
    round.needsUpdate = true
    useLoading.setState({ village: { scene: square.scene, ...people, round, own } })
  })().catch((e: unknown) => {
    village = null
    throw e
  })
  return village
}

let started: Promise<void> | null = null

/** Starts once. React asks twice while developing. */
export function startLoading(gl: THREE.WebGLRenderer): Promise<void> {
  started ??= load(gl).then((art) => useLoading.setState({ art, share: 1 }))
  return started
}

export const art = (): Art => useLoading.getState().art!

let refined: Promise<void> | null = null

/** After the game has started: the finer pictures, one after another, so that no frame has to wait for them. */
export function refine(gl: THREE.WebGLRenderer): Promise<void> {
  refined ??= (async () => {
    const ktx = loaderOf(gl)
    let share = 0
    for (const [file, bytes] of Object.entries(LATER)) {
      try {
        const answer = await fetch(`${import.meta.env.BASE_URL}art/${file}`)
        if (!answer.ok) continue
        const fine = await new Promise<THREE.CompressedTexture>((done, failed) => void answer.arrayBuffer().then((b) => ktx.parse(b, (t) => done(t as THREE.CompressedTexture), failed), failed))
        await new Promise((next) => requestAnimationFrame(next))
        // The same picture object gets the finer data, so every material that uses it follows.
        const t = art().pictures[nameOf(file)] as THREE.CompressedTexture
        t.dispose()
        t.source = fine.source
        t.mipmaps = fine.mipmaps
        t.format = fine.format
        t.needsUpdate = true
      } catch {
        // The first version stays. Nothing is missing, it is only less fine.
      }
      share += bytes
      useLoading.setState({ later: share })
    }
    ktx.dispose()
  })()
  return refined
}

export const LATER_BYTES = Object.values(LATER).reduce((a, b) => a + b, 0)
