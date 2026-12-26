/** Fetches every model and picture once, before the first frame, and reports how far it is. */
import * as THREE from 'three'
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useSettings } from '../../state/settings'
import files from './files.json'
import { useLoading } from './progress'

export interface Art {
  corner: GLTF
  person: GLTF
  /** By name and kind: `stone.colour`, `stone.normal`, `stone.surface`. */
  pictures: Record<string, THREE.Texture>
  /** The room as seen from the hearth, for reflections: red fire, green window, blue candles. */
  probe: THREE.Texture
}

export const DOWNLOAD_BYTES = Object.values(files).reduce((a, b) => a + b, 0)

/** Surfaces repeat over walls and floors. Sheets, where each thing has its own corner, do not. */
const SHEETS = new Set(['props', 'herbs', 'paper', 'skin', 'hair', 'eye', 'robe', 'corner', 'fire', 'web', 'dusk', 'sawn'])

async function fetchAll(report: (share: number) => void): Promise<Map<string, ArrayBuffer>> {
  let arrived = 0
  const out = new Map<string, ArrayBuffer>()
  await Promise.all(
    Object.keys(files).map(async (name) => {
      const answer = await fetch(`${import.meta.env.BASE_URL}art/${name}`)
      if (!answer.ok || !answer.body) throw new Error(`${name}: ${answer.status}`)
      const parts: Uint8Array[] = []
      const reader = answer.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        parts.push(value)
        arrived += value.length
        report(Math.min(1, arrived / DOWNLOAD_BYTES))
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

async function load(gl: THREE.WebGLRenderer): Promise<Art> {
  // The last tenth is unpacking, which the bar should show too.
  const data = await fetchAll((share) => useLoading.setState({ share: share * 0.9 }))
  const ktx = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(gl)
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  // Sharp floors at a low angle cost a weak machine a lot.
  const plain = useSettings.getState().quality === 'low'
  const sharpness = plain ? 1 : Math.min(8, gl.capabilities.getMaxAnisotropy())
  const pictures: Record<string, THREE.Texture> = {}
  const textures = [...data.keys()].filter((n) => n.endsWith('.ktx2'))
  let ready = 0
  await Promise.all(
    textures.map(async (name) => {
      const t = await new Promise<THREE.Texture>((done, failed) => ktx.parse(data.get(name)!, done, failed))
      const [, set, kind] = /(\w+)\.(\w+)\.ktx2$/.exec(name)!
      if (!SHEETS.has(set!)) t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = kind === 'colour' || kind === 'normal' ? sharpness : 1
      if (plain && t.mipmaps.length > 1) t.minFilter = THREE.LinearMipmapNearestFilter
      t.name = `${set}.${kind}`
      pictures[t.name] = t
      useLoading.setState({ share: 0.9 + (0.1 * ++ready) / textures.length })
    }),
  )
  ktx.dispose()
  const [corner, person] = await Promise.all(['corner.glb', 'person.glb'].map((n) => gltf.parseAsync(data.get(n)!, '')))
  const image = await createImageBitmap(new Blob([data.get('probe.png')!]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const probe = new THREE.Texture(image)
  probe.needsUpdate = true
  return { corner: corner!, person: person!, pictures, probe }
}

let started: Promise<void> | null = null

/** Starts once. React asks twice while developing. */
export function startLoading(gl: THREE.WebGLRenderer): Promise<void> {
  started ??= load(gl).then((art) => useLoading.setState({ art, share: 1 }))
  return started
}

export const art = (): Art => useLoading.getState().art!
