/** The square: everything that stands there, the sky over it, and what moves by itself. Drawn only while somebody is outside. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hourOf } from '../../sim/day'
import { useGame } from '../../state/game'
import { loose, meshesOf, nameOf } from '../art/Room'
import { useLoading } from '../art/progress'
import { type Level, useLevel } from '../quality'
import { DOOR } from '../layout'
import { player } from '../runtime'
import { SKY, skyNow } from '../sky/sky'
import { mirrorOf, domeNow } from './air'
import { Bram } from './Bram'
import { FrontDoors } from './FrontDoors'
import { Lamps, Smoke } from './Fires'
import { bakeOf, openAir, outdoorMaterial } from './outdoor'
import { Rain } from './Rain'
import { cellAt, inSight, numberOf } from './sight'
import { Smithy } from './Smithy'
import { Neighbour } from './Neighbour'
import { NEIGHBOURS } from './neighbours'
import { Shops } from './Shops'

const base = (name: string) => name.split(/[@#]/)[0]!
/**
 * What one stands close to comes first and hides the rest, so that nothing behind it is painted for nothing. Every piece tells three.js
 * how far away it is, because all of them stand at the same place in the file. The ground comes last, and after it only the sky.
 */
const LAST: Record<string, number> = { ground: 2, groundfar: 3, greens: 3 }
const orderAt = (last: number, away: number): number => last + Math.min(0.9, away / 90)
/** Throws no shadow worth drawing. */
const FLAT = new Set(['ground', 'groundfar', 'panes', 'water', 'coal', 'dark'])

/** What throws the shadows of the sun: the simple version of every piece. */
export const still = new THREE.Scene()

/** From so many metres on, a piece is drawn in its simple version, also on High. It comes back a little sooner than it goes, so that nothing flickers between the two. */
const FAR = { goes: 11, comes: 9.8 } as const

function sphereOf(mesh: THREE.Mesh): void {
  const ball = mesh.userData.ball as [number, number, number, number] | undefined
  if (ball) mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(ball[0], ball[1], ball[2]), ball[3])
}

function useShadows(root: THREE.Object3D): void {
  useEffect(() => {
    const plain = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
    const leaves = outdoorShadow()
    for (const { name, mesh } of meshesOf(root, 'low')) {
      const kind = base(name)
      if (FLAT.has(kind) || name.startsWith('loose/')) continue
      const m = new THREE.Mesh(mesh.geometry, kind === 'greens' ? leaves : plain)
      m.matrixAutoUpdate = false
      m.matrix.copy(mesh.matrixWorld)
      m.matrixWorld.copy(mesh.matrixWorld)
      still.add(m)
    }
    return () => {
      still.clear()
      plain.dispose()
      leaves.dispose()
    }
  }, [root])
}
/** Leaves are holes with a rim: their shadow needs the picture. */
const outdoorShadow = (): THREE.Material => new THREE.MeshBasicMaterial({ map: outdoorMaterial('greens', 'low').uniforms.map!.value as THREE.Texture, alphaTest: 0.5, colorWrite: false, side: THREE.DoubleSide })

const whole = new THREE.Sphere()

/** The whole sky, behind everything. The far hills and the village in the valley are painted on it. */
function Dome({ level }: { level: Level }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { ...skyNow, strength: domeNow },
        vertexShader: 'varying vec3 vWay; void main() { vWay = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }',
        fragmentShader: `${SKY}\nuniform float strength; varying vec3 vWay; void main() { gl_FragColor = vec4(skyAt(normalize(vWay)) * strength, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  )
  const shape = useMemo(() => new THREE.SphereGeometry(10, level === 'low' ? 24 : 48, 24), [level])
  return <mesh geometry={shape} material={material} frustumCulled={false} renderOrder={5} />
}

/** A part that moves, with the light of the place where it hangs. */
export function useLoose(thing: string, light: readonly [number, number, number]) {
  const village = useLoading((s) => s.village)!
  const level = useLevel()
  const here = useMemo(() => ({ value: bakeOf(...light) }), [light])
  const parts = useMemo(() => loose(thing, village.scene), [thing, village])
  const materials = useMemo(() => parts.map(({ name }) => outdoorMaterial(name, level, { here })), [parts, level, here])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return { here, parts: parts.map((p, i) => ({ ...p, material: materials[i]! })) }
}

const LEAF = [0.02, 0.55, 0.12] as const
/** From the middle of the door to where each leaf hangs. art/village.py makes both leaves with their hinge at 0. */
const HINGE = 0.75
/** The front door. It stands open when he comes out, and falls shut behind him. */
function Leaf() {
  const [left, right] = [useLoose('leaf_left', LEAF), useLoose('leaf_right', LEAF)]
  const hinges = useRef<(THREE.Group | null)[]>([])
  const open = useRef(0)
  useFrame((_, dt) => {
    const { passing } = useGame.getState()
    // He pulls it behind him once he is through.
    const wanted = passing ? 1 : player.z < 5.05 && Math.abs(player.x + 0.55) < 0.5 && open.current > 0.4 ? 0.8 : 0
    open.current = passing === 'square' ? Math.max(open.current, 0.92) : THREE.MathUtils.damp(open.current, wanted, wanted ? 7 : 3.4, dt)
    hinges.current[0]!.rotation.y = open.current * 1.35
    hinges.current[1]!.rotation.y = open.current * -1.1
  })
  return (
    <>
      {[left, right].map(({ parts }, i) => (
        <group key={i} ref={(g) => void (hinges.current[i] = g)} position={[DOOR.x + (i ? HINGE : -HINGE), 0.045, 3.33]}>
          {parts.map((p) => (
            <mesh key={p.name} geometry={p.geometry} material={p.material} />
          ))}
        </group>
      ))}
    </>
  )
}

export function Square({ shown }: { shown: boolean }) {
  const { gl, camera, scene } = useThree()
  const village = useLoading((s) => s.village)!
  const level = useLevel()
  const root = useRef<THREE.Group>(null!)
  const pieces = useMemo(() => {
    const list = meshesOf(village.scene, level).filter(({ name }) => !name.startsWith('loose/'))
    for (const { mesh } of list) sphereOf(mesh)
    if (level === 'low') return list.map((p) => ({ ...p, plain: null }))
    const simple = new Map(meshesOf(village.scene, 'far').map((p) => [p.name, p.mesh]))
    return list.map((p) => {
      const plain = simple.get(p.name) ?? null
      if (plain) sphereOf(plain)
      return { ...p, plain }
    })
  }, [level, village])
  const materials = useMemo(() => {
    const made = new Map<string, THREE.ShaderMaterial>()
    for (const { name, mesh } of pieces) if (!made.has(base(name))) made.set(base(name), outdoorMaterial(base(name), level, { mapped: mesh.geometry.hasAttribute('uv1') }))
    return made
  }, [pieces, level])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  useShadows(village.scene)
  const drawn = useRef<{ fine: THREE.Mesh | null; plain: THREE.Mesh | null; last: number; number: number }[]>([])
  useFrame(() => {
    if (!shown) return
    const cell = cellAt(camera.position.x, camera.position.y, camera.position.z)
    for (const d of drawn.current) {
      if (!d?.fine) continue
      if (!inSight(cell, d.number)) {
        d.fine.visible = false
        if (d.plain) d.plain.visible = false
        continue
      }
      whole.copy(d.fine.geometry.boundingSphere!).applyMatrix4(d.fine.matrixWorld)
      const away = whole.distanceToPoint(camera.position)
      const order = orderAt(d.last, Math.max(0, away + whole.radius * 0.5))
      d.fine.renderOrder = order
      if (!d.plain) {
        d.fine.visible = true
        continue
      }
      d.plain.renderOrder = order
      const near = away < (d.plain.visible ? FAR.comes : FAR.goes)
      d.fine.visible = near
      d.plain.visible = !near
    }
  })

  // While he is still indoors, the shaders are translated in the background. They need to know that they draw into Picture.tsx, or to the screen on Low.
  useEffect(() => {
    openAir.mirror.value = mirrorOf(gl).sharp.texture
    const into = level === 'low' ? null : new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: level === 'high' ? 4 : 2 })
    const before = gl.getRenderTarget()
    gl.setRenderTarget(into)
    void gl
      .compileAsync(root.current, camera, scene)
      .catch(() => {})
      .then(() => {
        into?.dispose()
        useGame.setState({ squareReady: true })
      })
    gl.setRenderTarget(before)
  }, [gl, camera, scene, materials, level])

  return (
    <group ref={root} visible={shown}>
      {pieces.flatMap(({ name, mesh, plain }, i) => {
        const place = (drawn.current[i] ??= { fine: null, plain: null, last: LAST[base(name)] ?? 0, number: numberOf(name) })
        const how = { material: materials.get(base(name))!, matrixAutoUpdate: false, renderOrder: LAST[base(name)] ?? 0 }
        return [
          <mesh key={`${level}-${nameOf(mesh)}`} ref={(m) => void (place.fine = m)} geometry={mesh.geometry} matrix={mesh.matrixWorld} {...how} />,
          plain && <mesh key={`${level}-${nameOf(mesh)}-plain`} ref={(m) => void (place.plain = m)} visible={false} geometry={plain.geometry} matrix={plain.matrixWorld} {...how} />,
        ]
      })}
      <Dome level={level} />
      <Leaf />
      <Smithy shown={shown} />
      <Bram shown={shown} />
      <FrontDoors />
      <Shops />
      {NEIGHBOURS.map((who) => (
        <Neighbour key={who} who={who} shown={shown} />
      ))}
      <Lamps />
      <Smoke count={level === 'low' ? 5 : 11} />
      <Rain level={level} />
    </group>
  )
}

/** The hour on the clock, for everything here that keeps to it. */
export const hourNow = (): number => hourOf(useGame.getState().world.time)
