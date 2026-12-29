/**
 * What he has bought from Bram and from Tobias, where it stands in the workshop. The tall jar is in ElsasTools.tsx, beside what is poured from it. All of it is made here from a few turned and bent shapes,
 * with the pictures that the room has anyway, so nothing more has to be fetched for it.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ThingId } from '../data/trade'
import { gearOf } from '../sim/gear'
import { headedPot, headedStill } from '../sim/readings'
import { useGame } from '../state/game'
import { movingGlass, turned } from './art/glassware'
import { loose } from './art/Room'
import { glassHead, movingMaterial } from './art/surfaces'
import type { Level } from './quality'
import { Instances } from './fx/Instances'
import { HEARTH_FLOOR, MORTAR, POT, STILL } from './layout'
import { useLevel } from './quality'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Every shape carries colours on its points, because the materials of the room ask for them. */
function plain(g: THREE.BufferGeometry, shade = 1): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 3).fill(shade), 3))
  return out
}
function tinted(g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const out = plain(g)
  const c = new THREE.Color(colour)
  const at = out.getAttribute('color') as THREE.BufferAttribute
  for (let i = 0; i < at.count; i++) at.setXYZ(i, c.r, c.g, c.b)
  return out
}
const joined = (...parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((p) => (p.hasAttribute('color') ? (p.index ? p.toNonIndexed() : p) : plain(p))))
const bar = (from: THREE.Vector3, to: THREE.Vector3, r: number) => new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, r, 8)
const rivet = (x: number, y: number, z: number, r = 0.008) => new THREE.SphereGeometry(r, 6, 4).translate(x, y, z)
const around = (n: number, f: (a: number) => THREE.BufferGeometry) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2))

/** True as soon as it is his. */
const useOwned = (id: ThingId): boolean => useGame((s) => s.trade.owned.includes(id))
const IRON = '#c9c2ba'
const BRASS = '#f0cf8a'
/** Low has no reflections, and there bare metal looks like clay. So it is darker, as in surfaces.ts. */
const ON_LOW = { iron: '#4d4844', copper: '#b98f6c' } as const
function metal(name: keyof typeof ON_LOW, level: Level, color: string): THREE.Material {
  const m = movingMaterial(name, level, { color }) as THREE.MeshStandardMaterial
  if (level === 'low') m.color.set(ON_LOW[name])
  return m
}

/* The heavy mortar: two bands round the bowl. The shoe and the knob of the pestle move with it, see Mortar.tsx. */

function MortarBands() {
  const level = useLevel()
  const iron = useMemo(() => metal('iron', level, IRON), [level])
  const bands = useMemo(() => {
    // The bowl, as mortar_bench() in art/room.py turns it, and a finger's breadth more.
    const low = turned([[0.139, 0.082], [0.152, 0.086], [0.168, 0.118], [0.172, 0.124], [0.166, 0.127], [0.155, 0.118]], 40, 8)
    const high = turned([[0.184, 0.172], [0.193, 0.175], [0.198, 0.203], [0.195, 0.208], [0.186, 0.206]], 40, 8)
    const rivets = [...around(8, (a) => rivet(Math.cos(a) * 0.1965, 0.189, Math.sin(a) * 0.1965)), ...around(8, (a) => rivet(Math.cos(a + 0.4) * 0.163, 0.103, Math.sin(a + 0.4) * 0.163))]
    const rings = [0, Math.PI].map((a) => new THREE.TorusGeometry(0.03, 0.0062, 8, 22).rotateY(Math.PI / 2 + 0.2).translate(Math.cos(a) * 0.208, 0.165, Math.sin(a) * 0.208))
    return joined(low, high, ...rivets, ...rings)
  }, [])
  return <mesh geometry={bands} material={iron} position={MORTAR} castShadow receiveShadow />
}

/** On the pestle: an iron shoe below, and a brass knob for the hand above. */
export function PestleShoe() {
  const owned = useOwned('mortar')
  const level = useLevel()
  const [iron, brass] = useMemo(() => [metal('iron', level, IRON), metal('copper', level, BRASS)], [level])
  const [shoe, knob] = useMemo(() => [turned([[0, -0.006], [0.03, -0.004], [0.046, 0.012], [0.0475, 0.04], [0.044, 0.062], [0.047, 0.068], [0.045, 0.074], [0.036, 0.074]], 32, 20), turned([[0.025, 0.322], [0.031, 0.326], [0.029, 0.336], [0.041, 0.352], [0.043, 0.37], [0.031, 0.387], [0, 0.391]], 28, 18)], [])
  return owned ? (
    <>
      <mesh geometry={shoe} material={iron} castShadow />
      <mesh geometry={knob} material={brass} castShadow />
    </>
  ) : null
}

/* The drying rack: iron, on the slab in front of the hearth, with logs that never get wet. */

const RACK = { x: -0.93, z: -1.45, wide: 0.42, deep: 0.36, high: 0.6 } as const
const SHELVES = [0.1, 0.36] as const

function DryingRack() {
  const level = useLevel()
  const iron = useMemo(() => metal('iron', level, '#a8a19a'), [level])
  const frame = useMemo(() => {
    const { wide, deep, high } = RACK
    const [x, z] = [wide / 2, deep / 2]
    const parts: THREE.BufferGeometry[] = []
    for (const s of [-1, 1]) {
      for (const d of [-1, 1]) parts.push(bar(V(s * x, 0, d * z), V(s * x, high, d * z), 0.011), new THREE.SphereGeometry(0.019, 12, 8).translate(s * x, high + 0.008, d * z), new THREE.SphereGeometry(0.016, 10, 6).translate(s * x, 0.006, d * z))
      parts.push(bar(V(s * x, high - 0.05, -z), V(s * x, high - 0.05, z), 0.008))
    }
    for (const y of SHELVES) {
      for (const d of [-1, 1]) parts.push(bar(V(-x, y, d * z), V(x, y, d * z), 0.009))
      for (const s of [-1, 1]) parts.push(bar(V(s * x, y, -z), V(s * x, y, z), 0.009))
    }
    return joined(...parts.map((p) => plain(p)))
  }, [])
  const logs = useMemo(() => loose('log'), [])
  const looks = useMemo(() => logs.map((p) => movingMaterial(p.name, level, p.name === 'sawn' ? { roughness: 0.9 } : {})), [logs, level])
  // Three below, two on them, and three on the upper shelf.
  const lie = useMemo(() => ([[-0.125, 0, 0], [0, 0, 1], [0.125, 0, 2], [-0.12, 0, 5], [0.004, 0, 6], [0.126, 0, 7], [-0.062, 0.098, 3], [0.064, 0.098, 4]] as const).slice(0, level === 'low' ? 6 : 8), [level])
  return (
    <group position={[RACK.x, HEARTH_FLOOR + 0.012, RACK.z]} rotation={[0, 0.1, 0]}>
      <mesh geometry={frame} material={iron} castShadow receiveShadow />
      {logs.map((p, k) => (
        <Instances
          key={p.name}
          count={lie.length}
          geometry={p.geometry}
          material={looks[k]!}
          castShadow
          place={({ at }, i) => {
            const [x, y, n] = lie[i]!
            at.position.set(x, SHELVES[n < 5 ? 0 : 1] + 0.064 + y, ((n * 7) % 5) * 0.012 - 0.02)
            at.rotation.set(n * 1.7, Math.PI / 2 + (((n * 3) % 4) - 1.5) * 0.03, 0, 'YXZ')
            at.scale.set(0.86, 1, 1)
            return true
          }}
        />
      ))}
    </group>
  )
}

/* The second hand: a thermometer on a board, with a brass pointer that runs ahead of it. One at the hearth and one by the still. */

const GLASS = { low: -0.13, high: 0.165 } as const
const heightAt = (temp: number) => THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(temp, 15, 112), 15, 112, GLASS.low, GLASS.high)

function Pointer({ at, turn, read }: { at: [number, number, number]; turn: number; read: () => [now: number, soon: number] }) {
  const level = useLevel()
  const looks = useMemo(
    () => ({
      wood: movingMaterial('table', level, { color: '#c79a6c' }),
      brass: metal('copper', level, BRASS),
      // The glass and the bulb are one piece. Which is which is painted on its points.
      glass: new THREE.MeshStandardMaterial({ roughness: 0.25, vertexColors: true }),
      spirit: new THREE.MeshStandardMaterial({ color: '#b3261c', roughness: 0.3, vertexColors: true }),
    }),
    [level],
  )
  const shapes = useMemo(() => {
    const board = plain(new THREE.BoxGeometry(0.135, 0.44, 0.022))
    const marks = Array.from({ length: 11 }, (_, i) => new THREE.BoxGeometry(i % 5 === 0 ? 0.034 : 0.02, 0.0032, 0.003).translate(-0.04 + (i % 5 === 0 ? 0 : 0.007), GLASS.low + (i / 10) * (GLASS.high - GLASS.low), 0.0125))
    const brass = joined(...marks, ...[-0.2, 0.2].map((y) => new THREE.TorusGeometry(0.013, 0.004, 6, 16).translate(0, y, 0.014)), bar(V(0.036, GLASS.low - 0.01, 0.02), V(0.036, GLASS.high + 0.01, 0.02), 0.003))
    const tube = joined(tinted(new THREE.CapsuleGeometry(0.0085, 0.325, 3, 10).translate(0, 0.012, 0.018), '#e9e2d0'), tinted(new THREE.SphereGeometry(0.016, 12, 8).translate(0, -0.158, 0.02), '#e9e2d0'), tinted(new THREE.SphereGeometry(0.0125, 12, 8).translate(0, -0.158, 0.026), '#b3261c'))
    const thread = plain(new THREE.CylinderGeometry(0.0052, 0.0052, 1, 10).translate(0, 0.5, 0))
    const hand = joined(new THREE.ConeGeometry(0.014, 0.046, 4).rotateZ(Math.PI / 2).translate(0.03, 0, 0), new THREE.BoxGeometry(0.016, 0.018, 0.012).translate(0.052, 0, 0))
    return { board, brass, tube, thread, hand }
  }, [])
  const thread = useRef<THREE.Mesh>(null!)
  const hand = useRef<THREE.Mesh>(null!)
  const seen = useRef({ wait: 0, now: 18, soon: 18 })
  useFrame((_, dt) => {
    const s = seen.current
    // Ten times in a second is more than an eye asks for.
    if ((s.wait -= dt) < 0) {
      s.wait = 0.1
      ;[s.now, s.soon] = read()
    }
    thread.current.scale.y = heightAt(s.now) + 0.158
    hand.current.position.y = THREE.MathUtils.damp(hand.current.position.y, heightAt(s.soon), 7, dt)
  })
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <mesh geometry={shapes.board} material={looks.wood} castShadow receiveShadow />
      <mesh geometry={shapes.brass} material={looks.brass} />
      <mesh geometry={shapes.tube} material={looks.glass} />
      <mesh ref={thread} geometry={shapes.thread} material={looks.spirit} position={[0, -0.158, 0.0245]} />
      <mesh ref={hand} geometry={shapes.hand} material={looks.brass} position={[0, 0, 0.026]} />
    </group>
  )
}
const readPot = (): [number, number] => {
  const { brewery, trade } = useGame.getState()
  return [brewery.cauldron.temp, headedPot(brewery.cauldron, gearOf(trade.owned))]
}
const readStill = (): [number, number] => {
  const { brewery, trade } = useGame.getState()
  return [brewery.alembic.temp, headedStill(brewery.alembic, gearOf(trade.owned))]
}

/* The long coil: eleven turns of thin copper round the beak of the still. */

function LongCoil() {
  const level = useLevel()
  const copper = useMemo(() => metal('copper', level, '#ffd9bd'), [level])
  const coil = useMemo(() => {
    // The beak, as still() in art/room.py bends it.
    const beak = new THREE.CatmullRomCurve3([V(0.01, 0.742, -0.1), V(0.02, 0.77, -0.2), V(0.04, 0.716, -0.34), V(0.075, 0.566, -0.48), V(0.1, 0.4, -0.56)])
    const [from, to, turns] = [0.3, 0.93, 11]
    const steps = turns * 14
    const side = V(1, 0, 0.12).normalize()
    const points: THREE.Vector3[] = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const u = from + (to - from) * t
      const way = beak.getTangent(u)
      const a = t * turns * Math.PI * 2
      const [n, b] = [V(0, 0, 0).crossVectors(way, side).normalize(), V(0, 0, 0)]
      b.crossVectors(way, n)
      // It lies close, a little wider above than below, and swells where it begins and ends.
      const r = 0.047 - 0.012 * t
      points.push(beak.getPoint(u).addScaledVector(n, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r))
    }
    const wound = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, 0.0062, 6)
    // A brass collar holds it at either end.
    const collar = (u: number, r: number) => {
      const g = new THREE.TorusGeometry(r, 0.006, 8, 24)
      return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), beak.getTangent(u))).translate(...(beak.getPoint(u).toArray() as [number, number, number]))
    }
    return joined(wound, collar(from - 0.012, 0.043), collar(to + 0.012, 0.031))
  }, [])
  return <mesh geometry={coil} material={copper} position={STILL} castShadow />
}

/* The thick cauldron: a second coat of iron round the old one. */

function ThickCoat() {
  const level = useLevel()
  const iron = useMemo(() => metal('iron', level, '#8f8a86'), [level])
  const coat = useMemo(() => {
    // The pot, as hearth_things() in art/corner.py turns it, and two fingers more.
    const shell = turned([[0.236, 0.572], [0.3, 0.604], [0.4, 0.68], [0.453, 0.785], [0.448, 0.878], [0.436, 0.902], [0.424, 0.905]], 56, 18)
    const band = (y: number, r: number) => turned([[r - 0.01, y - 0.026], [r + 0.012, y - 0.022], [r + 0.012, y + 0.022], [r - 0.01, y + 0.026]], 56, 6)
    const rivets = [...around(14, (a) => rivet(Math.cos(a) * 0.466, 0.802, Math.sin(a) * 0.466, 0.0115)), ...around(12, (a) => rivet(Math.cos(a + 0.2) * 0.421, 0.688, Math.sin(a + 0.2) * 0.421, 0.0105))]
    return joined(shell, band(0.802, 0.452), band(0.688, 0.405), ...rivets)
  }, [])
  return <mesh geometry={coat} material={iron} position={[POT.x, 0, POT.z]} castShadow receiveShadow />
}

/** The great bellows are the old ones, grown. See Bellows in Cauldron.tsx. */
export const useGreatBellows = () => useOwned('bellows')

/* The lens: a round glass in a brass ring, on an arm that he can bend over the bowl. */

const LENS = { ring: 0.062, foot: V(-0.27, 0, 0.02), over: V(-0.1, 0.44, 0.1) } as const
function Lens() {
  const level = useLevel()
  const brass = useMemo(() => metal('copper', level, BRASS), [level])
  const { stand, glass } = useMemo(() => {
    const { ring, foot, over } = LENS
    // It looks up at whoever bends over the mortar.
    const tilt = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0.12, 0.72, 0.62).normalize())
    const arm = new THREE.CatmullRomCurve3([foot.clone().setY(0.02), foot.clone().add(V(-0.004, 0.2, -0.004)), foot.clone().add(V(0.006, 0.37, 0.012)), foot.clone().lerp(over, 0.45).setY(0.462), over.clone().addScaledVector(V(-1, 0.05, -0.4).normalize(), ring + 0.004)])
    return {
      stand: joined(
        turned([[0, 0], [0.056, 0], [0.06, 0.006], [0.05, 0.014], [0.02, 0.022], [0.0125, 0.04], [0.0095, 0.07]], 32, 24).translate(foot.x, 0, foot.z),
        new THREE.TubeGeometry(arm, 30, 0.0058, 8),
        new THREE.TorusGeometry(ring, 0.0064, 10, 40).applyQuaternion(tilt).translate(over.x, over.y, over.z),
        new THREE.TorusGeometry(ring + 0.007, 0.0022, 6, 40).applyQuaternion(tilt).translate(over.x, over.y, over.z),
        ...[0.2, 0.31].map((y) => new THREE.SphereGeometry(0.0115, 12, 8).translate(foot.x - 0.003, y, foot.z)),
      ),
      glass: new THREE.SphereGeometry(1, 32, 12).scale(ring - 0.002, ring - 0.002, 0.012).applyQuaternion(tilt).translate(over.x, over.y, over.z),
    }
  }, [])
  return (
    <group position={MORTAR}>
      <mesh geometry={stand} material={brass} castShadow />
      <mesh geometry={glass} material={movingGlass(level, 'clearGlass')} renderOrder={3} />
    </group>
  )
}

/* The head of glass: the shape of the copper one, which is taken away for it (glassHead in surfaces.ts). One sees the vapour rise in it. */

function GlassHead() {
  const level = useLevel()
  const brass = useMemo(() => metal('copper', level, BRASS), [level])
  const shapes = useMemo(() => {
    const dome = turned([[0.058, 0.585], [0.072, 0.606], [0.094, 0.63], [0.13, 0.668], [0.139, 0.71], [0.131, 0.765], [0.104, 0.812], [0.06, 0.843], [0.024, 0.856], [0.014, 0.868]], 48, 40)
    // A short neck of glass leads into the beak of copper.
    const neck = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.004, 0.722, -0.09), V(0.01, 0.742, -0.118), V(0.0135, 0.757, -0.15)]), 10, 0.034, 20, false)
    const holds = joined(turned([[0.06, 0.572], [0.074, 0.576], [0.077, 0.588], [0.072, 0.6], [0.062, 0.6]], 40, 12), turned([[0.017, 0.86], [0.022, 0.868], [0.012, 0.878], [0.019, 0.893], [0.016, 0.908], [0, 0.913]], 24, 20), new THREE.TorusGeometry(0.0375, 0.0052, 8, 28).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0.0035, 0.42, -0.9).normalize())).translate(0.0125, 0.752, -0.14))
    const inside = turned([[0, 0.6], [0.06, 0.612], [0.118, 0.668], [0.127, 0.71], [0.119, 0.762], [0.09, 0.806], [0.045, 0.835], [0, 0.842]], 36, 24)
    return { dome, neck, holds, inside }
  }, [])
  const cloud = useMemo(() => new THREE.MeshBasicMaterial({ color: '#e9e4d8', transparent: true, opacity: 0, depthWrite: false }), [])
  useEffect(() => {
    glassHead.value = 1
    return () => void (glassHead.value = 0)
  }, [])
  useFrame(({ clock }, dt) => {
    const { charge, vapour, collected } = useGame.getState().brewery.alembic
    const thick = charge && collected < 1 ? Math.min(0.34, vapour * 0.2) * (1 + 0.1 * Math.sin(clock.elapsedTime * 1.7)) : 0
    cloud.opacity = THREE.MathUtils.damp(cloud.opacity, thick, 1.6, dt)
  })
  return (
    <group position={STILL}>
      <mesh geometry={shapes.inside} material={cloud} renderOrder={1} />
      <mesh geometry={shapes.holds} material={brass} castShadow />
      <mesh geometry={shapes.neck} material={movingGlass(level, 'clearGlass')} renderOrder={2} />
      <mesh geometry={shapes.dome} material={movingGlass(level)} renderOrder={2} castShadow />
    </group>
  )
}

export function Things() {
  const owned = useGame((s) => s.trade.owned)
  return (
    <>
      {owned.includes('mortar') && <MortarBands />}
      {owned.includes('rack') && <DryingRack />}
      {owned.includes('marks') && (
        <>
          <Pointer at={[-1.2, 1.32, -1.775]} turn={0} read={readPot} />
          <Pointer at={[3.725, 1.3, -1.87]} turn={-Math.PI / 2} read={readStill} />
        </>
      )}
      {owned.includes('coil') && <LongCoil />}
      {owned.includes('cauldron') && <ThickCoat />}
      {owned.includes('lens') && <Lens />}
      {owned.includes('head') && <GlassHead />}
    </>
  )
}
