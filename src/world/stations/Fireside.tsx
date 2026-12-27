import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from '../../state/game'
import { art } from '../art/load'
import { loose, meshesOf } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { chance, Instances } from '../fx/Instances'
import { SoftPuffs } from '../fx/SoftPuffs'
import { CHAIN, HEARTH_FLOOR, STOOL } from '../layout'
import { useLevel } from '../quality'
import { since } from '../runtime'
import { wind } from '../sky/wind'

/** Where the stool stands under the desk, in the model of the room. */
const TWIN = { x: -2.98, z: 1.98, wide: 0.37, high: 0.6 } as const

/** There is one stool in the room, under the desk. This cuts it out of the furniture, so that a second one can stand by the fire. */
function secondStool(): THREE.BufferGeometry {
  const at: number[] = []
  const no: number[] = []
  const uv: number[] = []
  const v = new THREE.Vector3()
  for (const { name, mesh } of meshesOf(art().room.scene, 'high')) {
    if (!name.startsWith('props2@w')) continue
    const g = mesh.geometry
    const [p, n, t] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv')]
    const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
    const inside = (i: number) => {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
      return Math.abs(v.x - TWIN.x) < TWIN.wide && Math.abs(v.z - TWIN.z) < TWIN.wide && v.y < TWIN.high
    }
    const index = g.index!
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k))
      if (!corners.every(inside)) continue
      for (const c of corners) {
        v.fromBufferAttribute(p, c).applyMatrix4(mesh.matrixWorld)
        at.push(v.x - TWIN.x, v.y, v.z - TWIN.z)
        v.fromBufferAttribute(n, c).applyMatrix3(turn).normalize()
        no.push(v.x, v.y, v.z)
        uv.push(t.getX(c), t.getY(c))
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(at.length).fill(1), 3))
  return g
}

/** On the slab, close to the embers: two side by side and one on top. */
const STACK = { x: -0.83, z: -1.42 } as const
/** The chain comes out of the dark below the mantel: how many links, how far apart, and how long it all is. */
const [LINKS, LINK] = [19, 0.0285]
const HANGS = 0.05 + LINKS * LINK + 0.036
const RACK: readonly (readonly [number, number])[] = [[-0.075, 0], [0.075, 0], [0.0, 0.125]]

/** The stool by the fire, the logs that dry beside it, and the chain that turns the damper. */
export function Fireside() {
  const level = useLevel()
  const stool = useMemo(secondStool, [])
  const wood = useMemo(() => movingMaterial('props2', level), [level])
  const brass = useMemo(() => movingMaterial('copper', level, { color: '#f0cf8a' }), [level])
  const wool = useMemo(() => movingMaterial('wool', level, { color: '#ff5a48' }), [level])
  const logs = useMemo(() => loose('log'), [])
  const looks = useMemo(() => logs.map((p) => movingMaterial(p.name, level, p.name === 'sawn' ? { roughness: 0.9 } : {})), [logs, level])
  const chain = useRef<THREE.Group>(null!)
  const [metal, tassel] = useMemo(() => {
    const white = (g: THREE.BufferGeometry) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
    // A knot of red wool below the ring, so that a hand finds it in the smoke.
    const wool = new THREE.LatheGeometry([[0.001, 0], [0.008, -0.004], [0.013, -0.016], [0.007, -0.026], [0.012, -0.036], [0.019, -0.085], [0.017, -0.102], [0.001, -0.100]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 14)
    const link = new THREE.TorusGeometry(0.019, 0.0052, 7, 16).scale(0.7, 1, 1)
    const metal = Array.from({ length: LINKS }, (_, i) => link.clone().rotateY(i % 2 ? Math.PI / 2 : 0.3).translate(0, -0.05 - i * LINK, 0))
    return [white(mergeGeometries([...metal, new THREE.TorusGeometry(0.043, 0.0085, 10, 32).rotateY(0.35).translate(0, -HANGS, 0)])), white(wool)]
  }, [])
  useFrame(({ clock }, dt) => {
    const { damper } = useGame.getState().brewery.cauldron
    const pulled = damper ? -0.10 : 0
    const c = chain.current
    c.position.y = THREE.MathUtils.damp(c.position.y, CHAIN[1] + HANGS + pulled, 9, dt)
    // It swings a little after it was pulled.
    const t = since('damper')
    c.rotation.x = Math.sin(t * 7) * 0.16 * Math.exp(-t * 1.1)
    // And the draught in the chimney moves it.
    c.rotation.z = Math.sin(clock.elapsedTime * 2.3) * (0.008 + wind.gust * 0.05)
  })
  return (
    <>
      <mesh geometry={stool} material={wood} position={[STOOL.x, 0, STOOL.z]} rotation={[0, STOOL.yaw + 0.5, 0]} castShadow receiveShadow />
      {logs.map((p, k) => (
        <Instances
          key={p.name}
          count={RACK.length}
          geometry={p.geometry}
          material={looks[k]!}
          castShadow
          place={({ at: o }, i) => {
            const { drying } = useGame.getState().brewery
            if (!drying || i >= drying.logs) return false
            const [x, y] = RACK[i]!
            o.position.set(STACK.x + x, HEARTH_FLOOR + 0.075 + y + Math.max(0, 0.22 - Math.max(0, since('stack') - i * 0.21)) * 1.6, STACK.z)
            // Rolled round its own length first, then laid across the slab.
            o.rotation.set(i * 1.9, Math.PI / 2 + (chance(i, 3) - 0.5) * 0.16, 0, 'YXZ')
            o.scale.set(0.82, 1, 1)
            return true
          }}
        />
      ))}
      {/* As long as they are damp, they steam. */}
      <SoftPuffs
        count={level === 'low' ? 4 : 9}
        colour="#c9ccd0"
        place={(p, i, time) => {
          const { drying, cauldron } = useGame.getState().brewery
          if (!drying || drying.damp <= 0) return false
          const life = (time * (0.16 + cauldron.fire * 0.10) + i / 9) % 1
          p.at.set(STACK.x + (chance(i, 1) - 0.5) * 0.2, HEARTH_FLOOR + 0.2 + life * 0.55, STACK.z + (chance(i, 2) - 0.5) * 0.36 - life * life * 0.2)
          p.size = 0.09 + life * 0.26
          p.alpha = 0.22 * drying.damp * Math.sin(Math.PI * life)
          return true
        }}
      />
      <group ref={chain} position={[CHAIN[0], CHAIN[1] + HANGS, CHAIN[2]]}>
        <mesh geometry={metal} material={brass} castShadow />
        <mesh geometry={tassel} material={wool} position={[0, -HANGS - 0.045, 0]} castShadow />
      </group>
    </>
  )
}
