/** The cat as a thing: skin, layers of fur, eyes and whiskers. Its bones are moved by pose.ts. */
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { sunlit } from '../art/surfaces'
import type { Level } from '../quality'
import { BLOCKS } from '../sky/beam'
import type { Skeleton } from './pose'

/** How many layers the fur has. More layers, softer fur. */
const LAYERS: Record<Level, number> = { low: 1, medium: 6, high: 10 }
/** The longest hair, in metres. Matches art/cat.py. */
const LONGEST = 0.022

/** Which hairs reach which height: one number for each hair, thinner toward the tip. */
const hairs = (() => {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < n; y += 2)
    for (let x = 0; x < n; x += 2) {
      const tall = 60 + next() * 195
      const own = next() * 255
      for (const [dx, dy, k] of [[0, 0, 1], [1, 0, 0.62], [0, 1, 0.62], [1, 1, 0.4]] as const) {
        const at = ((y + dy) * n + x + dx) * 4
        data[at] = tall * k
        data[at + 1] = own
        data[at + 3] = 255
      }
    }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  // Without smaller copies: averaged hairs would all be of middling length, and the coat bald.
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
})()

/** Halves the gaps again and again: 0, the last, the middle, the quarters. */
const spread = (l: number, layers: number): number => {
  if (l === 0) return -2
  if (l === layers - 1) return -1
  let [low, high, turn] = [0, layers - 1, 0]
  for (;;) {
    const middle = (low + high) >> 1
    if (l === middle || high - low < 2) return turn + l / layers
    if (l < middle) high = middle
    else low = middle
    turn++
  }
}

const read = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, into: THREE.Vector3) => into.set(a.getX(i), a.getY(i), a.getZ(i))

/** Copies the skin outward, layer by layer. Hair lies down the way it was combed. Every copy keeps its bones. */
function grown(skin: THREE.BufferGeometry, layers: number, toMetres: THREE.Matrix4): THREE.BufferGeometry {
  const [place, normal, uv, fur, joints, weights] = ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].map((k) => skin.getAttribute(k)) as THREE.BufferAttribute[] as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute]
  const n = place.count
  const all = n * layers
  const [at, no, tex, high] = [new Float32Array(all * 3), new Float32Array(all * 3), new Float32Array(all * 2), new Float32Array(all)]
  const [ji, jw] = [new Uint8Array(all * 4), new Float32Array(all * 4)]
  const [p, q, comb] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const source = skin.index!
  const index = new Uint32Array(source.count * layers)
  for (let l = 0; l < layers; l++) {
    const h = layers === 1 ? 0 : l / (layers - 1)
    for (let i = 0; i < n; i++) {
      read(place, i, p).applyMatrix4(toMetres)
      read(normal, i, q).normalize()
      const long = fur.getW(i) * LONGEST
      comb.set(fur.getX(i) * 2 - 1, fur.getY(i) * 2 - 1, fur.getZ(i) * 2 - 1).projectOnPlane(q).normalize()
      p.addScaledVector(q, long * h * (0.95 - 0.52 * h)).addScaledVector(comb, long * h * h * 0.95)
      q.addScaledVector(comb, h * 0.35).normalize()
      const k = l * n + i
      p.toArray(at, k * 3)
      q.toArray(no, k * 3)
      tex[k * 2] = uv.getX(i)
      tex[k * 2 + 1] = uv.getY(i)
      high[k] = long < 0.0009 && l > 0 ? -1 : h
      for (let c = 0; c < 4; c++) {
        ji[k * 4 + c] = joints.getComponent(i, c)
        jw[k * 4 + c] = weights.getComponent(i, c)
      }
    }
  }
  // Skin first, then the tips, then ever finer between them: so the first few layers alone already make a whole coat.
  const order = Array.from({ length: layers }, (_, l) => l).sort((a, b) => spread(a, layers) - spread(b, layers))
  order.forEach((l, k) => {
    for (let i = 0; i < source.count; i++) index[k * source.count + i] = source.getX(i) + l * n
  })
  const g = new THREE.BufferGeometry()
  const add = (name: string, a: THREE.TypedArray, size: number) => g.setAttribute(name, new THREE.BufferAttribute(a, size))
  add('position', at, 3)
  add('normal', no, 3)
  add('uv', tex, 2)
  add('high', high, 1)
  add('skinIndex', ji, 4)
  add('skinWeight', jw, 4)
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

function coat(map: THREE.Texture, level: Level): THREE.Material {
  if (level === 'low') return new THREE.MeshLambertMaterial({ map })
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.5 })
  m.onBeforeCompile = (s) => {
    s.uniforms.hairs = { value: hairs }
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float high; varying float vHigh;\nvoid main() {\n vHigh = high;')
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform sampler2D hairs; varying float vHigh;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec4 hair = texture2D(hairs, vMapUv * 7.0);
        // From across the room single hairs are finer than a pixel. There the coat is a soft body instead of a glitter.
        vec2 fine = fwidth(vMapUv) * 1792.0; float away = smoothstep(4.0, 14.0, max(fine.x, fine.y)) * 0.85;
        hair = mix(hair, vec4(0.62, 0.5, 0.0, 0.0), away);
        if (vHigh < -0.01 || (vHigh > 0.0 && hair.r < vHigh * 0.90 + 0.06)) discard;
        // Dark at the skin, paler at the tips, and no two hairs alike.
        diffuseColor.rgb *= mix(1.0, (0.50 + 0.66 * vHigh) * (0.84 + 0.32 * hair.g), step(0.0001, vHigh) * 0.9 + 0.1);`,
      )
      // Light runs along the tips of the fur when it comes from behind.
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * vHigh * 0.22 * totalDiffuse;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'cat-coat'
  sunlit(m)
  return m
}

/** Amber eyes with an upright slit that opens in the dark, and shine back at the fire. */
function eyeMaterial(wide: THREE.IUniform<number>): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, envMapIntensity: 1.3 })
  m.onBeforeCompile = (s) => {
    s.uniforms.wide = wide
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vEye;\nvoid main() {\n vEye = position;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float wide; varying vec3 vEye;\nvoid main() {').replace(
      '#include <map_fragment>',
      `vec2 e = vEye.xy; float far = length(e);
      float ring = 0.5 + 0.5 * sin(atan(e.y, e.x) * 46.0) * sin(atan(e.y, e.x) * 17.0 + 1.0);
      vec3 iris = mix(vec3(0.62, 0.52, 0.10), vec3(0.40, 0.50, 0.10), smoothstep(0.72, 0.30, far)) * (0.72 + 0.35 * ring);
      iris = mix(iris, vec3(0.10, 0.07, 0.02), smoothstep(0.74, 0.90, far));
      float slit = length(vec2(e.x / mix(0.11, 0.52, wide), e.y / 0.62));
      diffuseColor.rgb = mix(vec3(0.004), iris, smoothstep(0.90, 1.06, slit));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.015), smoothstep(0.90, 0.97, far));`,
    ).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(0.22, 0.34, 0.10) * smoothstep(0.95, 0.6, slit) * wide * 0.05;')
  }
  m.customProgramCacheKey = () => 'cat-eye'
  return m
}

export interface CatBody {
  /** Everything, to be put into the room. */
  object: THREE.Group
  skeleton: Skeleton
  /** Closes the eyes: 0 open, 1 closed. */
  setLids: (k: number) => void
  /** From far away a few layers of fur look the same as many. */
  setDistance: (metres: number) => void
  /** How wide the pupils are, 0 to 1. */
  wide: THREE.IUniform<number>
  dispose: () => void
}

/** Builds a cat from its file. The file is not changed, so another level of detail can build another. */
export function makeCat(file: GLTF, map: THREE.Texture, level: Level): CatBody {
  const source = file.scene.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh
  const { eyes, eye, turn } = source.userData as { eyes: Record<'l' | 'r', [number, number, number]>; eye: number; turn: [number, number, number] }
  const names = source.skeleton.bones.map((b) => b.name)
  // The file keeps points as whole numbers. The first bind matrix says how large they are.
  const first = source.skeleton.boneInverses[0]!
  const bones: Record<string, THREE.Bone> = {}
  const bind: Record<string, THREE.Vector3> = {}
  source.skeleton.bones.forEach((b) => {
    const copy = new THREE.Bone()
    copy.name = b.name
    copy.position.copy(b.position)
    bones[b.name] = copy
  })
  source.skeleton.bones.forEach((b) => {
    const parent = b.parent && bones[b.parent.name]
    if (parent) parent.add(bones[b.name]!)
  })
  bones.root!.updateMatrixWorld(true)
  for (const n of names) bind[n] = bones[n]!.getWorldPosition(new THREE.Vector3())
  const toMetres = new THREE.Matrix4().makeTranslation(bind[names[0]!]!).multiply(first)

  const object = new THREE.Group()
  object.add(bones.root!)
  const skeleton = new THREE.Skeleton(names.map((n) => bones[n]!), names.map((n) => new THREE.Matrix4().makeTranslation(bind[n]!.clone().negate())))
  const fur = new THREE.SkinnedMesh(grown(source.geometry, LAYERS[level], toMetres), coat(map, level))
  const skin = new THREE.SkinnedMesh(grown(source.geometry, 1, toMetres), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
  for (const m of [fur, skin]) {
    m.bind(skeleton, new THREE.Matrix4())
    m.frustumCulled = false
    object.add(m)
  }
  fur.receiveShadow = true
  // The shadow needs only the skin.
  skin.castShadow = true
  skin.layers.enable(BLOCKS)

  const wide = { value: 0.5 }
  const ball = new THREE.SphereGeometry(1, 28, 20)
  const look = eyeMaterial(wide)
  const lidLook = level === 'low' ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.5 })
  const half = new THREE.SphereGeometry(1.05, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2)
  // The colour of the coat, with dark lashes along the edge. Closed, that is the line of a sleeping eye.
  const [fair, dark, mixed] = [new THREE.Color('#c58a52'), new THREE.Color('#2a150c'), new THREE.Color()]
  const y = half.getAttribute('position')
  half.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: y.count }, (_, i) => mixed.lerpColors(dark, fair, THREE.MathUtils.smoothstep(y.getY(i), 0.06, 0.26)).toArray()).flat(), 3))
  const lids: [THREE.Mesh, THREE.Mesh][] = (['l', 'r'] as const).map((s) => {
    const k = s === 'l' ? 1 : -1
    const socket = new THREE.Group()
    socket.position.set(...eyes[s]).sub(bind.head!)
    socket.rotation.set(turn[0], k * turn[1], k * turn[2], 'YXZ')
    socket.scale.setScalar(eye)
    const [upper, lower] = [new THREE.Mesh(half, lidLook), new THREE.Mesh(half, lidLook)]
    lower.rotation.x = Math.PI
    socket.add(new THREE.Mesh(ball, look), upper, lower)
    bones.head!.add(socket)
    return [upper, lower]
  })

  // Whiskers: a few long, thin, drooping hairs on each side.
  const lines: number[] = []
  for (const k of [1, -1])
    for (const [y, z, up, long] of [[0.2880, 0.2475, 0.10, 0.052], [0.2858, 0.2480, -0.02, 0.056], [0.2835, 0.2465, -0.16, 0.050], [0.2868, 0.2440, 0.03, 0.046]] as const) {
      let [x0, y0, z0]: [number, number, number] = [k * 0.0125, y, z]
      for (let i = 1; i <= 6; i++) {
        const t = i / 6
        const [x1, y1, z1] = [k * (0.0125 + long * t), y + up * long * t - 0.010 * t * t, z - 0.012 * t * t]
        lines.push(...[x0, y0, z0, x1, y1, z1].map((v, j) => v - bind.head!.getComponent(j % 3)))
        ;[x0, y0, z0] = [x1, y1, z1]
      }
    }
  const whiskers = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: '#d8cdbb', transparent: true, opacity: 0.2 }))
  bones.head!.add(whiskers)

  const setLids = (k: number) => {
    for (const [upper, lower] of lids) {
      upper.rotation.x = THREE.MathUtils.lerp(-0.78, 0.34, k)
      lower.rotation.x = Math.PI + THREE.MathUtils.lerp(0.86, -0.30, k)
    }
  }
  setLids(0)
  return {
    object,
    skeleton: { bones, bind },
    setLids,
    setDistance: (metres) => {
      const layers = LAYERS[level]
      const shown = Math.min(layers, Math.max(3, Math.round(layers * 1.9 / Math.max(metres, 0.5))))
      fur.geometry.setDrawRange(0, source.geometry.index!.count * shown)
    },
    wide,
    dispose: () => {
      for (const m of [fur, skin]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
      for (const g of [ball, half, whiskers.geometry]) g.dispose()
      for (const m of [look, lidLook, whiskers.material as THREE.Material]) m.dispose()
      skeleton.dispose()
    },
  }
}
