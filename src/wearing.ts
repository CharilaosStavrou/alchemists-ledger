/**
 * Looks for cloth that comes through other cloth. Only loaded with ?wearing in the address, by scripts/clothes.mjs. He is drawn in every
 * look and in several poses, from all round, with every piece in a colour of its own. A small island of something that belongs below, in
 * the middle of one single piece that belongs above it, is a fault, and is counted in pixels of four millimetres.
 */
import * as THREE from 'three'
import type { Worn } from './trade/clothes'
import { art } from './world/art/load'
import { dress, fetchFor, restOf, showsHands } from './world/character/closet'
import { hasBib } from './world/character/fit'
import { bodyOf } from './world/character/wardrobe'

const [W, H] = [224, 480]
const TALL = 1.92
const VIEWS = 8
/** An island larger than this is not a fault, but something that shows as it should: a chest between two straps. */
const ISLAND = 260
const POSES = { stand: ['idle', 0.3], walk: ['walk', 0.1], step: ['walk', 0.6], stride: ['stride', 0.15], long: ['stride', 0.62], carry: ['walk', 0.35], bent: ['idle', 0.6] } as const
const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/
export type Pose = keyof typeof POSES
/** The order from the skin outward. What lies farther out may cover what lies farther in, and never the other way round. */
const layerOf = (name: string, bib: boolean): number => {
  if (name.startsWith('body/')) return 1
  if (/\/(hose|shirt|trousers|lining)$|^outfit\/(boots|straps)/.test(name)) return 2
  if (/\/(robe|fur|buttons|tunic|edge|border)$/.test(name) && !name.startsWith('acorn')) return 3
  if (/\/(belt|buckle|cord|pouch)$/.test(name)) return bib ? 5 : 4
  if (/\/(apron|studs|tie|straps)$/.test(name)) return 5
  if (/^(cloak|outfit\/hood)/.test(name)) return 6
  return 7
}
/** Sleeves and gloves are in front of everything, whenever he likes. */
const isHand = (name: string): boolean => /^(gloves|thick|fine|mitts|adepts)\//.test(name) || name === 'body/hands'

let kit: { gl: THREE.WebGLRenderer; target: THREE.WebGLRenderTarget; eye: THREE.OrthographicCamera; data: Uint8Array<ArrayBuffer>; mixer: THREE.AnimationMixer } | null = null
const paintOf = (id: number, oneSided: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: { id: { value: id / 255 } },
    vertexShader: '#include <skinning_pars_vertex>\nattribute float arm; varying float vArm; void main() { vArm = arm; vec3 transformed = position; #include <skinbase_vertex>\n#include <skinning_vertex>\n gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0); }'.replace('; #include', ';\n#include'),
    fragmentShader: 'uniform float id; varying float vArm; void main() { gl_FragColor = vec4(id, step(0.5, vArm), 1.0, 1.0); }',
    side: oneSided ? THREE.FrontSide : THREE.DoubleSide,
  })

export interface Fault {
  look: Worn
  pose: Pose
  view: number
  below: string
  above: string
  size: number
  x: number
  y: number
}

/** Dresses him, moves him through every pose, and says where something comes through. */
async function wear(gl: THREE.WebGLRenderer, looks: Worn[], poses: Pose[], keep?: { view: number; pictures: { names: string[]; data: number[]; w: number; h: number }[] }): Promise<Fault[]> {
  const scene = art().person.scene
  if (!kit) {
    const target = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    kit = { gl, target, eye: new THREE.OrthographicCamera((-TALL * W) / H / 2, (TALL * W) / H / 2, TALL / 2, -TALL / 2, 0.1, 10), data: new Uint8Array(W * H * 4), mixer: new THREE.AnimationMixer(scene) }
  }
  const { target, eye, data, mixer } = kit
  const { skeleton, bones } = restOf(scene)
  const world = new THREE.Scene()
  // His bones hang in a figure of their own, so that nothing else of the game is drawn.
  const parent = scene.parent
  const holder = new THREE.Group()
  world.add(holder)
  scene.removeFromParent()
  holder.add(scene)
  const hidden: THREE.Object3D[] = []
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible) hidden.push(o) })
  for (const o of hidden) o.visible = false
  const out: Fault[] = []
  const skin = bodyOf('high').filter(({ name }) => !/lashes|brows|lenses|eyes|spectacles/.test(name))
  for (const look of looks) {
    await fetchFor(look)
    const names: string[] = ['nothing']
    const made: THREE.SkinnedMesh[] = []
    const hang = (name: string, geometry: THREE.BufferGeometry, bind: THREE.SkinnedMesh | null, arms: Uint8Array | null) => {
      names.push(name)
      const g = geometry.clone()
      g.setAttribute('arm', new THREE.BufferAttribute(arms ? new Uint8Array(arms) : new Uint8Array(g.getAttribute('position').count), 1))
      const mesh = new THREE.SkinnedMesh(g, paintOf(names.length - 1, name.endsWith('/lining')))
      if (bind) {
        mesh.bind(bind.skeleton, bind.bindMatrix)
        mesh.position.copy(bind.position)
        mesh.quaternion.copy(bind.quaternion)
        mesh.scale.copy(bind.scale)
        bind.parent!.add(mesh)
      } else {
        mesh.bind(skeleton, new THREE.Matrix4())
        scene.add(mesh)
      }
      mesh.frustumCulled = false
      made.push(mesh)
    }
    const worn = dress(look)
    for (const { name, mesh } of skin) if (name !== 'body/hands' || showsHands(look)) hang(name, mesh.geometry, mesh, null)
    for (const part of worn) hang(part.name, part.fine, null, part.arms)
    for (const pose of poses) {
      const [clip, at] = POSES[pose]
      mixer.stopAllAction()
      const clipOf = (name: string, keep: (bone: string) => boolean): THREE.AnimationAction => {
        const whole = art().person.animations.find((c) => c.name === name)!
        const a = mixer.clipAction(new THREE.AnimationClip(`${name}-part`, whole.duration, whole.tracks.filter((t) => keep(t.name)))).play()
        a.time = whole.duration * at
        return a
      }
      // Whoever carries something walks as always, and only his arms are held in front of him.
      const acts = pose === 'carry' ? [clipOf(clip, (b) => !ARM.test(b)), clipOf('carry', (b) => ARM.test(b))] : [clipOf(clip, () => true)]
      mixer.update(0)
      if (pose === 'bent') for (const [bone, by] of [['spine_01', 0.23], ['spine_02', 0.23], ['neck_01', 0.14], ['head', 0.2]] as const) bones.find((b) => b.name === bone)!.rotateX(by)
      world.updateMatrixWorld(true)
      for (let view = 0; view < VIEWS; view++) {
        const turn = (view / VIEWS) * Math.PI * 2
        eye.position.set(Math.sin(turn) * 4, 1.55, Math.cos(turn) * 4)
        eye.lookAt(0, 0.92, 0)
        gl.setRenderTarget(target)
        gl.setClearColor(0x000000, 0)
        gl.clear()
        gl.render(world, eye)
        gl.readRenderTargetPixels(target, 0, 0, W, H, data)
        for (const f of islands(data, names, hasBib(look.apron))) out.push({ look, pose, view, ...f })
        if (keep?.view === view) keep.pictures.push({ names, w: W, h: H, data: Array.from({ length: W * H }, (_, i) => data[i * 4]! * 2 + (data[i * 4 + 1]! > 127 ? 1 : 0)) })
      }
      for (const a of acts) mixer.uncacheClip(a.getClip())
    }
    for (const m of made) {
      m.removeFromParent()
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
  }
  gl.setRenderTarget(null)
  for (const o of hidden) o.visible = true
  scene.removeFromParent()
  parent?.add(scene)
  return out
}

/** Every island of one piece that lies inside one single other piece that belongs above it. */
function islands(data: Uint8Array, names: string[], bib: boolean): Omit<Fault, 'look' | 'pose' | 'view'>[] {
  const seen = new Uint8Array(W * H)
  const out: Omit<Fault, 'look' | 'pose' | 'view'>[] = []
  // A sleeve counts as another piece than the rest of its robe.
  const at = (i: number): number => data[i * 4]! * 2 + (data[i * 4 + 1]! > 127 ? 1 : 0)
  const todo = new Int32Array(W * H)
  for (let start = 0; start < W * H; start++) {
    if (seen[start]) continue
    const id = at(start)
    seen[start] = 1
    let [n, size, sx, sy] = [0, 0, 0, 0]
    todo[n++] = start
    const border = new Map<number, number>()
    while (n) {
      const i = todo[--n]!
      size++
      sx += i % W
      sy += (i / W) | 0
      const x = i % W
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= W * H) continue
        const other = at(j)
        if (other === id) {
          if (!seen[j]) {
            seen[j] = 1
            todo[n++] = j
          }
        } else border.set(other, (border.get(other) ?? 0) + 1)
      }
    }
    if (id < 2 || size < 3 || size > ISLAND) continue
    const [most, times] = [...border].sort((a, b) => b[1] - a[1])[0]!
    const all = [...border.values()].reduce((a, b) => a + b, 0)
    if (times < all * 0.9 || most < 2) continue
    const [below, above] = [names[id >> 1]!, names[most >> 1]!]
    // An arm may be seen in front of anything. What comes through a sleeve or a glove is only what lies in it.
    if ((id & 1 || isHand(below)) && !(most & 1 || isHand(above))) continue
    if (!(id & 1) && most & 1 && layerOf(below, bib) >= 3) continue
    if (layerOf(below, bib) >= layerOf(above, bib)) continue
    // Fingers come out of mitts one by one, an open hand lies before a sleeve, and into a wide sleeve one can look.
    if (below === 'body/hands' || below.endsWith('/lining')) continue
    out.push({ below, above, size, x: Math.round(sx / size), y: Math.round(H - sy / size) })
  }
  return out
}

Object.assign(window, { ledgerWear: wear })
