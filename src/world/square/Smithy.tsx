/** What moves in the smithy besides Bram: the fire, the bellows and their lever, the shutters, and the sparks of every blow. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../state/settings'
import { Fire } from '../fx/Flames'
import { chance } from '../fx/Instances'
import { Sparks } from '../fx/Sparks'
import { player, since } from '../runtime'
import { airNow } from './air'
import { shutAt } from './bram/mind'
import { smith } from './bram/smith'
import { openAir } from './outdoor'
import { SMITHY } from './plan'
import { useLoose } from './Square'

const { coals, bellows, shutters, anvil } = SMITHY
const HANGING = [0.03, 0.16, 0.05] as const
const BESIDE = [0.35, 0.10, 0.25] as const
/** Turned round the post at the back, so that its handle comes to where he stands. */
const LEVER = { x: bellows.x, y: 2.24, z: bellows.z + 0.62, turn: -0.755, reach: -0.57 } as const
const FIRE_AT: [number, number, number] = [coals.x, coals.y + 0.12, coals.z]
const LOW_FIRE = [0.5, 0.2] as const
const PALE = [0.5, 0.8] as const

const inSmithy = (x: number, z: number): boolean => x < -3.35 && z > 9 && z < 16.2

const DARK = [0.10, 0.12, 0.15] as const
/** The door to his stair. It opens for him, and for nobody else. */
function StairDoor() {
  const { parts } = useLoose('stair_door', DARK)
  const hinge = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    const m = smith.mind
    const near = m !== null && !m.indoors && m.at === 'stair' && !(m.busy === 'away' && m.since > 0.75) && m.busy !== 'cool'
    const open = near && (m.busy === 'away' || Math.hypot(m.x - SMITHY.stair.x, m.z - SMITHY.stair.z) < 1.1) ? 1.7 : 0
    hinge.current.rotation.y = THREE.MathUtils.damp(hinge.current.rotation.y, -open, 5, dt)
  })
  return (
    <group ref={hinge} position={[SMITHY.stair.x + 0.03, 0.03, SMITHY.stair.z + 0.31]}>
      {parts.map((p) => (
        <mesh key={p.name} geometry={p.geometry} material={p.material} />
      ))}
    </group>
  )
}

/** Two boards side by side close one opening. */
function Shutter({ name, at, width, turn }: { name: string; at: [number, number, number]; width: number; turn: number }) {
  const { parts } = useLoose(name, HANGING)
  const hinge = useRef<THREE.Group>(null!)
  useFrame(() => void (hinge.current.rotation.x = -(1 - smith.shut) * 1.49))
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <group ref={hinge}>
        {parts.flatMap((p) => [-1, 1].map((side) => <mesh key={`${p.name}${side}`} position-x={(side * width) / 4} geometry={p.geometry} material={p.material} />))}
      </group>
    </group>
  )
}

/** Glowing scale that flies off the iron. Each blow starts it anew. */
function Blows() {
  const { geometry, material } = useMemo(() => {
    const n = 90
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => chance(i, 21)), 3))
    g.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => i / n), 1))
    const m = new THREE.ShaderMaterial({
      uniforms: { age: { value: 9 }, hard: { value: 1 }, turn: { value: 0 }, scale: { value: 1 }, from: { value: new THREE.Vector3(anvil.x, anvil.top + 0.03, anvil.z) } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float age, hard, turn, scale; uniform vec3 from; varying float vHeat;
        void main() {
          float a = (position.x + turn) * 6.2831853, up = 0.5 + position.y * 2.3, out_ = (0.7 + position.z * 2.4) * (0.6 + 0.4 * hard), lasts = 0.28 + position.y * 0.55;
          float slow = (1.0 - exp(-age * 1.6)) / 1.6; vec3 p = from + vec3(cos(a) * out_, up, sin(a) * out_) * slow; p.y -= 4.4 * age * age;
          // What reaches the floor hops once and goes out.
          if (p.y < 0.02) p.y = 0.02 + abs(p.y) * 0.18;
          vHeat = seed < hard * 0.95 && age < lasts ? 1.0 - age / lasts : 0.0;
          vec4 view = viewMatrix * vec4(p, 1.0); gl_PointSize = max(1.3, 0.0065 * scale / -view.z) * step(0.001, vHeat); gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: 'varying float vHeat; void main() { if (vHeat <= 0.0) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.20, 0.03), vec3(1.0, 0.72, 0.32), vHeat) * 7.0 * vHeat * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0); }',
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [])
  const mesh = useRef<THREE.Points>(null!)
  useFrame(({ gl, camera }) => {
    const [hard, soft] = [since('blow'), since('blowSoft')]
    const age = Math.min(hard, soft)
    const u = material.uniforms
    if (age < u.age!.value) u.turn!.value = Math.random()
    u.age!.value = age
    u.hard!.value = hard < soft ? 1 : 0.4
    u.scale!.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
    mesh.current.visible = age < 1 && !useSettings.getState().reducedMotion
  })
  return <points ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={7} />
}

export function Smithy({ shown }: { shown: boolean }) {
  const hide = useLoose('bellows', BESIDE)
  const bar = useLoose('lever', BESIDE)
  const skin = useRef<THREE.Group>(null!)
  const lever = useRef<THREE.Group>(null!)
  const grip = useMemo(() => new THREE.Vector3(0, -0.62, LEVER.reach * 1.08 - 0.95), [])

  useFrame((_, dt) => {
    if (!shown) return
    // Nobody is locked in: as long as he stands inside, the shutters wait.
    const wanted = inSmithy(player.x, player.z) ? Math.min(smith.shut, shutAt(openAir.hour.value)) : shutAt(openAir.hour.value)
    const gap = wanted - smith.shut
    smith.shut += Math.abs(gap) > 0.6 && smith.fresh ? gap : Math.max(-0.4 * dt, Math.min(0.4 * dt, gap))
    // Down goes the lever, up goes the skin, and as it sinks back it blows.
    lever.current.rotation.x = 0.10 - smith.pump * 0.30
    skin.current.scale.y = 0.42 + 0.58 * smith.full
    lever.current.updateWorldMatrix(true, false)
    smith.handle.copy(grip).applyMatrix4(lever.current.matrixWorld)
  })
  const power = () => airNow.forge * (0.10 + smith.blown * 0.85)
  const { east, north, y } = shutters
  return (
    <>
      <Shutter name="shutter_east" at={[east.x, y, (east.z0 + east.z1) / 2]} width={east.z1 - east.z0} turn={-Math.PI / 2} />
      <Shutter name="shutter_north" at={[(north.x0 + north.x1) / 2, y, north.z]} width={north.x1 - north.x0} turn={0} />
      <StairDoor />
      <group ref={skin} position={[bellows.x, 0.8, bellows.z + 0.1]}>
        {hide.parts.map((p) => (
          <mesh key={p.name} geometry={p.geometry} material={p.material} />
        ))}
      </group>
      <group position={[LEVER.x, LEVER.y, LEVER.z]} rotation={[0, LEVER.turn, 0]}>
        <group ref={lever}>
          <group position={[0, 0, LEVER.reach]} scale={[1, 1, 1.08]}>
            {bar.parts.map((p) => (
              <mesh key={p.name} geometry={p.geometry} material={p.material} />
            ))}
          </group>
        </group>
      </group>
      <Fire at={FIRE_AT} radius={0.24} height={0.62} power={power} count={4} least={LOW_FIRE} glow={PALE} />
      <Sparks at={FIRE_AT} count={40} power={power} rush={() => smith.blown * 0.5} burst={() => since('smithPump')} />
      <Blows />
    </>
  )
}
