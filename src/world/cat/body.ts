/** The cat as a thing: skin, layers of fur, eyes and whiskers. Its bones are moved by pose.ts. */
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { also, sunlit } from '../art/surfaces'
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

/** While it sleeps, the skin is not only bent by the bones but wrapped round a soft loaf, made by art/cat_sleep.mjs. This says how far, 0 to 1. */
export interface Asleep {
  sleep: THREE.IUniform<number>
  breath: THREE.IUniform<number>
}
/** Moves each point from where the bones have it to where it lies asleep. Head and tail belong to the bones always. */
function sleeps(m: THREE.Material, { sleep, breath }: Asleep): void {
  also(m, 'sleeps', (s) => {
    Object.assign(s.uniforms, { sleep, breath })
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'uniform float sleep, breath; attribute vec4 lies; attribute vec3 faces;\nvoid main() {\n float laid = smoothstep(0.0, 0.35, lies.w) * sleep;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n objectNormal = normalize(mix(objectNormal, faces, laid) + vec3(0.0, 0.0001, 0.0));')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n transformed = mix(transformed, lies.xyz + faces * breath * smoothstep(0.02, 0.10, lies.y), laid);')
  })
}

/** Copies the skin outward, layer by layer. Hair lies down the way it was combed. Every copy keeps its bones. */
function grown(skin: THREE.BufferGeometry, layers: number, toMetres: THREE.Matrix4, reach: number): THREE.BufferGeometry {
  const [place, normal, uv, fur, joints, weights] = ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].map((k) => skin.getAttribute(k)) as THREE.BufferAttribute[] as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute]
  const n = place.count
  const all = n * layers
  const [at, no, tex, high] = [new Float32Array(all * 3), new Float32Array(all * 3), new Float32Array(all * 2), new Float32Array(all)]
  const [ji, jw] = [new Uint8Array(all * 4), new Float32Array(all * 4)]
  const [lying, facing, combed] = ['_lies', '_faces', '_combed'].map((k) => skin.getAttribute(k)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute]
  const [lies, faces] = [new Float32Array(all * 4), new Float32Array(all * 3)]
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
      // The same once more, asleep.
      read(lying, i, p).multiplyScalar(reach)
      read(facing, i, q).normalize()
      read(combed, i, comb)
      p.addScaledVector(q, long * h * (0.95 - 0.52 * h)).addScaledVector(comb, long * h * h * 0.95).toArray(lies, k * 4)
      lies[k * 4 + 3] = lying.getW(i)
      q.addScaledVector(comb, h * 0.35).normalize().toArray(faces, k * 3)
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
  add('lies', lies, 4)
  add('faces', faces, 3)
  add('skinIndex', ji, 4)
  add('skinWeight', jw, 4)
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

function coat(map: THREE.Texture, level: Level, asleep: Asleep): THREE.Material {
  if (level === 'low') {
    const plain = new THREE.MeshLambertMaterial({ map })
    sleeps(plain, asleep)
    return plain
  }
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
  sleeps(m, asleep)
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

/**
 * A whisker is a third of a millimetre thick, less than a pixel from nearly everywhere. Drawn a whole pixel wide it would be a
 * white stick. So where it is thinner than a pixel it is as much fainter instead, and from across the room it is not there.
 */
function whiskerMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { screen: { value: new THREE.Vector2(1280, 720) }, light: { value: 0.1 } },
    vertexShader: /* glsl */ `
      attribute vec3 ahead; attribute float edge, tip; uniform vec2 screen; varying float vSeen;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0), a = projectionMatrix * view, b = projectionMatrix * modelViewMatrix * vec4(ahead, 1.0);
        vec2 way = (b.xy / b.w - a.xy / a.w) * screen; way = dot(way, way) > 1e-8 ? normalize(way) : vec2(1.0, 0.0);
        float real = 0.00034 * (1.0 - 0.75 * tip) * projectionMatrix[1][1] * screen.y * 0.5 / max(-view.z, 0.05), drawn = max(real, 1.0);
        vSeen = real / drawn * (1.0 - smoothstep(1.1, 2.4, -view.z)) * (1.0 - tip * 0.6);
        a.xy += vec2(-way.y, way.x) * edge * drawn / screen * a.w;
        gl_Position = a;
      }`,
    fragmentShader: /* glsl */ `
      uniform float light; varying float vSeen;
      void main() {
        gl_FragColor = vec4(vec3(0.92, 0.86, 0.76) * light, vSeen * 0.8);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}

export interface CatBody {
  /** Everything, to be put into the room. */
  object: THREE.Group
  skeleton: Skeleton
  /** Closes the eyes: 0 open, 1 closed. */
  setLids: (k: number) => void
  /** How far it has settled into its sleeping shape, 0 to 1, and how far its flank rises, in metres. */
  setSleep: (k: number, breath: number) => void
  /** From far away a few layers of fur look the same as many. */
  setDistance: (metres: number) => void
  /** How bright the room is, for the whiskers. */
  setLight: (k: number) => void
  /** How wide the pupils are, 0 to 1. */
  wide: THREE.IUniform<number>
  dispose: () => void
}

/** Builds a cat from its file. The file is not changed, so another level of detail can build another. */
export function makeCat(file: GLTF, map: THREE.Texture, level: Level): CatBody {
  const source = file.scene.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh
  const { eyes, eye, turn, reach } = source.userData as { eyes: Record<'l' | 'r', [number, number, number]>; eye: number; turn: [number, number, number]; reach: number }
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
  const asleep: Asleep = { sleep: { value: 0 }, breath: { value: 0 } }
  const fur = new THREE.SkinnedMesh(grown(source.geometry, LAYERS[level], toMetres, reach), coat(map, level, asleep))
  const nothing = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const skin = new THREE.SkinnedMesh(grown(source.geometry, 1, toMetres, reach), nothing)
  for (const m of [fur, skin]) {
    m.bind(skeleton, new THREE.Matrix4())
    m.frustumCulled = false
    object.add(m)
  }
  fur.receiveShadow = true
  // The shadow needs only the skin. Asleep it is one that does not move, and has no bones.
  const lump = new THREE.BufferGeometry().setIndex(skin.geometry.index)
  const lying = skin.geometry.getAttribute('lies')
  lump.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: lying.count * 3 }, (_, i) => lying.getComponent(Math.floor(i / 3), i % 3)), 3))
  const sleeper = new THREE.Mesh(lump, nothing)
  object.add(sleeper)
  for (const m of [skin, sleeper]) {
    m.castShadow = true
    m.layers.enable(BLOCKS)
  }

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
    // The upper one closes over the lower one. On the same ball they would fight for every pixel.
    upper.scale.setScalar(1.035)
    socket.add(new THREE.Mesh(ball, look), upper, lower)
    bones.head!.add(socket)
    return [upper, lower]
  })

  // Whiskers: a few long, thin, drooping hairs on each side.
  const [here, ahead, edge, tip, order] = [[], [], [], [], []] as [number[], number[], number[], number[], number[]]
  for (const k of [1, -1])
    for (const [y, z, up, long] of [[0.2880, 0.2475, 0.10, 0.052], [0.2858, 0.2480, -0.02, 0.056], [0.2835, 0.2465, -0.16, 0.050], [0.2868, 0.2440, 0.03, 0.046]] as const) {
      const along = (t: number) => [k * (0.0125 + long * t), y + up * long * t - 0.010 * t * t, z - 0.012 * t * t].map((v, j) => v - bind.head!.getComponent(j))
      for (let i = 0; i <= 6; i++) {
        const n = here.length / 3
        for (const side of [-1, 1]) {
          here.push(...along(i / 6))
          ahead.push(...along(i / 6 + 0.05))
          edge.push(side)
          tip.push(i / 6)
        }
        if (i < 6) order.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
      }
    }
  const hair = new THREE.BufferGeometry().setIndex(order)
  for (const [name, list, size] of [['position', here, 3], ['ahead', ahead, 3], ['edge', edge, 1], ['tip', tip, 1]] as const) hair.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
  const whiskers = new THREE.Mesh(hair, whiskerMaterial())
  whiskers.frustumCulled = false
  whiskers.renderOrder = 6
  whiskers.onBeforeRender = (gl) => void gl.getDrawingBufferSize(whiskers.material.uniforms.screen!.value as THREE.Vector2)
  bones.head!.add(whiskers)

  const setLids = (k: number) => {
    for (const [upper, lower] of lids) {
      upper.rotation.x = THREE.MathUtils.lerp(-0.78, 0.34, k)
      lower.rotation.x = Math.PI + THREE.MathUtils.lerp(0.86, -0.30, k)
    }
  }
  setLids(0)
  const setSleep = (k: number, breath: number) => {
    asleep.sleep.value = k
    asleep.breath.value = breath
    skin.visible = k < 0.5
    sleeper.visible = k >= 0.5
  }
  setSleep(0, 0)
  return {
    object,
    skeleton: { bones, bind },
    setLids,
    setSleep,
    setDistance: (metres) => {
      const layers = LAYERS[level]
      const shown = Math.min(layers, Math.max(3, Math.round(layers * 1.9 / Math.max(metres, 0.5))))
      fur.geometry.setDrawRange(0, source.geometry.index!.count * shown)
    },
    setLight: (k) => void (whiskers.material.uniforms.light!.value = k),
    wide,
    dispose: () => {
      for (const m of [fur, skin]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
      for (const g of [ball, half, lump, whiskers.geometry]) g.dispose()
      for (const m of [look, lidLook, whiskers.material as THREE.Material]) m.dispose()
      skeleton.dispose()
    },
  }
}
