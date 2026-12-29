/** What the recipes of Elsa need besides the old stations: a lid for the pot, a stirring stick, and a jar in which things settle. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BALANCE } from '../../data/balance'
import { brewRgb, sedimentRgb } from '../../data/look'
import { flowOf } from '../../sim/craft'
import { flaskLook } from '../../sim/readings'
import { useGame } from '../../state/game'
import { knows } from '../../trade/trade'
import { movingGlass, turned } from '../art/glassware'
import { movingMaterial } from '../art/surfaces'
import { BENCH_TOP, HEARTH_FLOOR, POT } from '../layout'
import { useLevel } from '../quality'
import { since } from '../runtime'

const { damp, lerp, smoothstep } = THREE.MathUtils
const white = (g: THREE.BufferGeometry) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
const shaded = (g: THREE.BufferGeometry, k: number) => {
  const c = white(g).getAttribute('color') as THREE.BufferAttribute
  for (let i = 0; i < c.count; i++) c.setXYZ(i, k, k, k)
  return g
}

/** Boards side by side, two battens across them, and a handle on top. */
const lidWood = (() => {
  const parts: THREE.BufferGeometry[] = []
  const R = POT.radius + 0.022
  for (let i = 0; i < 5; i++) {
    const [x0, x1] = [-R + (i * 2 * R) / 5 + 0.002, -R + ((i + 1) * 2 * R) / 5 - 0.002]
    const shape = new THREE.Shape()
    const at = (x: number) => Math.sqrt(Math.max(0, R * R - x * x))
    for (let k = 0; k <= 8; k++) shape[k ? 'lineTo' : 'moveTo'](lerp(x0, x1, k / 8), at(lerp(x0, x1, k / 8)))
    for (let k = 8; k >= 0; k--) shape.lineTo(lerp(x0, x1, k / 8), -at(lerp(x0, x1, k / 8)))
    parts.push(shaded(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.003, bevelSegments: 2 }).rotateX(-Math.PI / 2), 0.74 + 0.13 * ((i * 7) % 3)))
  }
  for (const z of [-0.17, 0.17]) parts.push(shaded(new THREE.BoxGeometry(0.62, 0.02, 0.05, 6, 1, 1).toNonIndexed().translate(0, 0.036, z), 0.7))
  const bow = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.075, 0.03, 0], [-0.07, 0.075, 0], [0, 0.088, 0], [0.07, 0.075, 0], [0.075, 0.03, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number])))), 24, 0.012, 9)
  parts.push(shaded(bow.toNonIndexed(), 0.62))
  const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p))
  for (const p of flat) for (const name of Object.keys(p.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) p.deleteAttribute(name)
  return mergeGeometries(flat)
})()

/** A long spoon of beech, worn thin where hands have held it. Its blade is at 0, and it stands along y. */
const stickWood = (() => {
  const shaft = new THREE.CylinderGeometry(0.0115, 0.0135, 0.78, 10, 14).translate(0, 0.47, 0)
  const p = shaft.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 5) * 0.006)
  const blade = new THREE.SphereGeometry(1, 16, 12).scale(0.038, 0.085, 0.011).translate(0, 0.05, 0)
  const g = mergeGeometries([shaded(shaft, 0.86), shaded(blade, 0.6)])
  g.computeVertexNormals()
  return g
})()

/** Where his hand holds the stick, which way its upper end points, and whether he has it in his hand. */
export const stickNow = { grip: new THREE.Vector3(), way: new THREE.Vector3(0, 1, 0), held: 0 }

/** Beside the hearth, where the lid leans as long as nobody needs it. */
const LEANS = { at: [-1.13, HEARTH_FLOOR + 0.40, -1.36], turn: [1.36, 0, 0.35] } as const
const UP = new THREE.Vector3(0, 1, 0)

export function PotTools() {
  const level = useLevel()
  const wood = useMemo(() => movingMaterial('table', level), [level])
  const learned = { lid: useGame((s) => knows(s.trade, 'sleepCordial')), stick: useGame((s) => knows(s.trade, 'comfreyBalm')) }
  const lid = useRef<THREE.Mesh>(null!)
  const stick = useRef<THREE.Mesh>(null!)
  const now = useMemo(() => ({ on: 0, turn: 0, foot: new THREE.Vector3(), top: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler() }), [])

  useFrame((_, frame) => {
    const dt = Math.min(frame, 0.1)
    const { cauldron: s } = useGame.getState().brewery
    if (lid.current) {
      // It goes over in a bow, and comes down with a little hop.
      now.on = damp(now.on, s.lid ? 1 : 0, 9, dt)
      const k = smoothstep(now.on, 0, 1)
      const over = Math.sin(k * Math.PI) * 0.35
      const hop = s.lid ? Math.max(0, 0.32 - since('lid')) * 0.05 : 0
      // Steam lifts it now and then, once it is hot under there.
      const rattles = s.lid && s.temp > 88 ? Math.max(0, Math.sin(performance.now() / 47)) * 0.004 * smoothstep(s.temp, 88, 98) : 0
      lid.current.position.set(lerp(LEANS.at[0], POT.x, k), lerp(LEANS.at[1], POT.y + 0.006, k) + over + hop + rattles, lerp(LEANS.at[2], POT.z, k))
      lid.current.quaternion.setFromEuler(now.e.set(...LEANS.turn)).slerp(now.q.setFromEuler(now.e.set(rattles * 3, 0.5, 0)), k)
    }
    const inPot = s.craft?.added.beeswax !== undefined && !s.lid
    const work = s.stir ?? 0
    stickNow.held = inPot ? work : 0
    if (!stick.current) return
    stick.current.visible = inPot
    if (!inPot) return
    now.turn += dt * 4.6 * work
    // The blade goes round near the bottom, and his hand in a smaller circle above the rim.
    const wide = lerp(0.24, 0.17, work)
    now.foot.set(POT.x + Math.cos(now.turn) * wide, 0.70, POT.z + Math.sin(now.turn) * wide)
    now.top.set(POT.x - 0.30 + Math.cos(now.turn) * 0.07 * work, 1.46, POT.z + 0.36 + Math.sin(now.turn) * 0.07 * work)
    stick.current.position.copy(now.foot)
    stickNow.way.subVectors(now.top, now.foot).normalize()
    stick.current.quaternion.setFromUnitVectors(UP, stickNow.way)
    stickNow.grip.copy(now.foot).addScaledVector(stickNow.way, 0.74)
  })
  return (
    <>
      {learned.lid && <mesh ref={lid} geometry={lidWood} material={wood} castShadow receiveShadow />}
      {learned.stick && <mesh ref={stick} geometry={stickWood} material={wood} castShadow visible={false} />}
    </>
  )
}

/** The jar: straight walls, a foot, and a lip to pour over. The one of Tobias is taller and slimmer, and has a blue thread laid round it. */
const jarOf = (high: number, wide: number) => ({
  high,
  wide,
  glass: turned([[0, 0.008], [wide - 0.012, 0.004], [wide, 0.02], [wide, 0.05], [wide - 0.001, high * 0.5], [wide, high * 0.9], [wide + 0.004, high - 0.008], [wide + 0.011, high], [wide + 0.004, high + 0.003], [wide - 0.004, high - 0.008]], 40, 40),
  full: turned([[0, 0.012], [wide - 0.014, 0.012], [wide - 0.006, 0.024], [wide - 0.006, high * 0.5], [wide - 0.006, high * 0.85], [0, high * 0.853]], 36, 30),
  threads: mergeGeometries([high * 0.9, high * 0.93, 0.03].map((y, i) => new THREE.TorusGeometry(wide + 0.0012, i === 1 ? 0.0016 : 0.0026, 6, 44).rotateX(Math.PI / 2).translate(0, y, 0))),
})
const [OLD_JAR, TALL_JAR] = [jarOf(0.3, 0.077), jarOf(0.43, 0.066)]
/** The clean flask beside it. */
const cleanGlass = turned([[0, 0.006], [0.05, 0], [0.082, 0.01], [0.1, 0.05], [0.094, 0.096], [0.06, 0.142], [0.036, 0.165], [0.034, 0.2], [0.047, 0.212]], 40, 36)
const cleanFull = turned([[0, 0.004], [0.046, 0.005], [0.076, 0.014], [0.094, 0.052], [0.088, 0.094], [0.058, 0.132], [0, 0.134]], 34, 30)
const thread = turned([[0, 0], [0.002, 0], [0.0026, 0.4], [0.0042, 1], [0, 1]], 12, 10)
const JAR = [2.9, BENCH_TOP, 0.4] as const
const CLEAN = [2.9, BENCH_TOP, 0.16] as const

/** A liquid that lies level however its vessel is held, clear above and murky below. */
function layered(): THREE.MeshStandardMaterial & { layers: Record<'level' | 'line' | 'mix', { value: number }> & { murky: { value: THREE.Color } } } {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.1, envMapIntensity: 0.7, side: THREE.DoubleSide }) as ReturnType<typeof layered>
  m.layers = { level: { value: 9 }, line: { value: 0 }, mix: { value: 0 }, murky: { value: new THREE.Color() } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { levelAt: m.layers.level, lineAt: m.layers.line, cloudy: m.layers.mix, murky: m.layers.murky })
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vHigh;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vHigh = (modelMatrix * vec4(transformed, 1.0)).y;')
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'varying float vHigh; uniform float levelAt, lineAt, cloudy; uniform vec3 murky;\nvoid main() {\n if (vHigh > levelAt) discard;')
      .replace('#include <color_fragment>', 'float low_ = smoothstep(lineAt + 0.006, lineAt - 0.004, vHigh); diffuseColor.rgb = mix(diffuseColor.rgb, murky, max(low_, cloudy));')
      // What one sees of its far wall is its surface.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (gl_FrontFacing ? 0.05 + 0.14 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 1.5) : 0.16);')
  }
  m.customProgramCacheKey = () => 'layered'
  return m
}

export function SettlingJar() {
  const level = useLevel()
  const learned = useGame((s) => knows(s.trade, 'sleepCordial'))
  const tall = useGame((s) => s.trade.owned.includes('tall'))
  const made = tall ? TALL_JAR : OLD_JAR
  const jar = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Mesh>(null!)
  const clean = useRef<THREE.Mesh>(null!)
  const runs = useRef<THREE.Mesh>(null!)
  const looks = useMemo(() => ({ jar: layered(), clean: layered() }), [])
  const lip = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }) => {
    if (!jar.current) return
    const { jar: j } = useGame.getState().brewery
    const [tilt, poured] = j ? [j.tilt, j.poured] : [0, 0]
    // The emptier it gets, the farther it has to lean over.
    const angle = smoothstep(tilt, 0, 1) * 0.75 + (tilt > 0.02 ? poured * 0.62 * smoothstep(tilt, 0, 0.35) : 0)
    const lifts = smoothstep(tilt, 0, 0.3)
    jar.current.rotation.x = -angle
    // Seen from its foot the lip lies at the far side, and must come to lie over the neck of the flask.
    const { high: HIGH, wide: WIDE } = made
    lip.set(0, HIGH, -(WIDE + 0.008)).applyAxisAngle(X, -angle)
    jar.current.position.set(JAR[0], JAR[1] + lifts * (0.24 - Math.min(0, lip.y - HIGH)), lerp(JAR[2], CLEAN[2] + 0.012 - lip.z, lifts))
    body.current.visible = clean.current.visible = runs.current.visible = false
    if (!j) return
    const { brew, settled, drawn } = j
    const [cr, cg, cb] = brewRgb(brew.ingredient, flaskLook(brew, 0))
    const [mr, mg, mb] = sedimentRgb(brew.ingredient, flaskLook(brew, brew.cloud))
    for (const m of [looks.jar, looks.clean]) {
      m.color.setRGB(cr / 255, cg / 255, cb / 255, THREE.SRGBColorSpace)
      m.layers.murky.value.setRGB(mr / 255, mg / 255, mb / 255, THREE.SRGBColorSpace)
    }
    const foot = jar.current.position.y
    const still = foot + 0.014 + HIGH * 0.787 * (1 - poured * 0.94)
    const at = lerp(still, foot + lip.y - 0.002, smoothstep(tilt, 0.12, 0.4))
    const l = looks.jar.layers
    l.level.value = Math.min(foot + HIGH * 0.853, at)
    // The sediment sinks, and stays below as long as nobody hurries.
    l.line.value = lerp(at, foot + 0.05 + 0.03 * Math.min(1, drawn * 3), settled)
    l.mix.value = (1 - settled) * 0.92
    body.current.visible = poured < 0.99
    clean.current.visible = poured > 0.015
    const c = looks.clean.layers
    const high = CLEAN[1] + 0.006 + 0.128 * Math.min(1, poured) ** 0.8
    c.level.value = high
    c.line.value = 0
    c.mix.value = Math.min(1, ((drawn / Math.max(poured, 0.05)) * brew.cloud * settled + brew.cloud * (1 - settled)) * 2.6)
    const flow = poured < 1 ? flowOf(tilt) : 0
    runs.current.visible = flow > 0.004
    if (flow > 0.004) {
      const from = foot + lip.y
      runs.current.position.set(CLEAN[0], high, CLEAN[2] + 0.012)
      const thick = Math.sqrt(Math.min(1.6, flow / BALANCE.jar.clear[0])) * (1 + 0.1 * Math.sin(clock.elapsedTime * 29))
      runs.current.scale.set(thick, Math.max(0.01, from - high), thick)
    }
  })
  if (!learned && !tall) return null
  return (
    <>
      <group ref={jar} position={JAR as unknown as [number, number, number]}>
        <mesh ref={body} geometry={made.full} material={looks.jar} renderOrder={1} visible={false} />
        {tall && <mesh geometry={made.threads} material={blue} />}
        <mesh geometry={made.glass} material={movingGlass(level, tall ? 'clearGlass' : 'old')} renderOrder={2} />
      </group>
      <group position={CLEAN as unknown as [number, number, number]}>
        <mesh ref={clean} geometry={cleanFull} material={looks.clean} renderOrder={1} visible={false} />
        <mesh geometry={cleanGlass} material={movingGlass(level)} renderOrder={2} />
      </group>
      <mesh ref={runs} geometry={thread} material={looks.clean} renderOrder={1} visible={false} />
    </>
  )
}
const blue = new THREE.MeshStandardMaterial({ color: '#234f9e', roughness: 0.15 })
const X = new THREE.Vector3(1, 0, 0)
