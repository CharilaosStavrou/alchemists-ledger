/**
 * What moves in the shops of Tobias and Rowan besides the two of them: the shutters, the fire in the mouth of the furnace, the colours
 * that the sun throws through his glass, the bird in his window, and the cloth on her line.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../state/game'
import { Fire } from '../fx/Flames'
import { airNow } from './air'
import shown from './glass.json'
import { openAir } from './outdoor'
import { CLOTH, GLASS } from './plan'
import { tailor } from './rowan/mind'
import { still, useLoose } from './Square'
import { HAZE, SUNSHINE } from './sun'
import { closed } from './hours'

const UNDER = [0.10, 0.22, 0.10] as const
const FRONT = [0.05, 0.55, 0.12] as const
const SILL = [0.10, 0.42, 0.12] as const
const STREET = [0.0, 0.62, 0.05] as const

/** The upper board is a roof by day, the lower one hangs down in front. At night they meet in the middle. */
const SHOPS = [
  { name: 'glass', who: 'tobias', x: 13.46, z: (GLASS.opening.z0 + GLASS.opening.z1) / 2, top: GLASS.opening.top - 0.04, sill: GLASS.opening.sill - 0.08 },
  { name: 'cloth', who: 'rowan', x: 13.46, z: (CLOTH.opening.z0 + CLOTH.opening.z1) / 2, top: CLOTH.opening.top - 0.04, sill: CLOTH.opening.sill - 0.06 },
] as const
const [UP, DOWN] = [-1.45, 3.05]

function Shutters({ name, who, x, z, top, sill }: (typeof SHOPS)[number]) {
  const [up, low] = [useLoose(`shutter_${name}_up`, UNDER), useLoose(`shutter_${name}_low`, FRONT)]
  const hinges = useRef<(THREE.Group | null)[]>([])
  const shut = useRef(-1)
  useFrame((_, dt) => {
    const goal = closed(who, openAir.hour.value) ? 1 : 0
    // Whoever stands inside pulls them shut, one after the other. Nobody saw it while he was away.
    shut.current = shut.current < 0 ? goal : Math.max(shut.current - dt * 0.3, Math.min(shut.current + dt * 0.3, goal))
    const [first, then] = [THREE.MathUtils.smoothstep(shut.current, 0, 0.55), THREE.MathUtils.smoothstep(shut.current, 0.45, 1)]
    hinges.current[0]!.rotation.z = UP * (1 - then)
    hinges.current[1]!.rotation.z = DOWN * (1 - first)
  })
  return (
    <>
      {[up, low].map(({ parts }, i) => (
        <group key={i} ref={(g) => void (hinges.current[i] = g)} position={[i ? x - 0.02 : x, i ? sill : top, z]}>
          {parts.map((p) => (
            <mesh key={p.name} geometry={p.geometry} material={p.material} />
          ))}
        </group>
      ))}
    </>
  )
}

/** Red and blue and green on the board below every glass, as long as the sun gets there. */
function Colours() {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry()
    const card = new THREE.PlaneGeometry(1, 1)
    g.index = card.index
    g.setAttribute('position', card.getAttribute('position'))
    g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(shown.flatMap(([x, y, z, r]) => [x!, y!, z!, r!])), 4))
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(shown.flatMap(([, , , , h, a, b, c]) => [a!, b!, c!, h!])), 4))
    g.instanceCount = shown.length
    const { x, d } = GLASS.counter
    const m = new THREE.ShaderMaterial({
      uniforms: openAir,
      vertexShader: /* glsl */ `
        attribute vec4 place, tint; uniform vec3 sunFrom; varying vec3 vTint, vGlass, vPlace; varying vec2 v; varying float vEnds;
        void main() {
          // From its foot away from the sun, as long as its shadow would be, and a little wider at the far end.
          vec2 way = -normalize(sunFrom.xz + 1e-4); float high = max(sunFrom.y, 0.05), long_ = min(tint.w * length(sunFrom.xz) / high, 0.62) + place.w;
          float along = uv.y; vec2 side = vec2(-way.y, way.x) * position.x * place.w * (2.0 + 0.5 * along);
          vec3 p = vec3(place.x, place.y + 0.0035, place.z); p.xz += way * (along * long_ - place.w * 0.6) + side;
          v = vec2(position.x * 2.0, along); vTint = tint.rgb; vGlass = vec3(place.x, place.y + tint.w * 0.55, place.z); vPlace = p;
          vEnds = place.y < ${(GLASS.counter.top + 0.05).toFixed(2)} ? ${(x - d).toFixed(3)} : ${(GLASS.rack.x - 0.08).toFixed(3)};
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${HAZE}
        ${SUNSHINE}
        varying vec3 vTint, vGlass, vPlace; varying vec2 v; varying float vEnds;
        void main() {
          // Only on the board, and only where the sun reaches the glass.
          if (vPlace.x < vEnds || vPlace.x > vEnds + ${(d * 2).toFixed(3)} || sunLight.r < 0.01) discard;
          float rim = abs(v.x), shape = smoothstep(1.0, 0.55, rim) * smoothstep(0.0, 0.12, v.y) * smoothstep(1.0, 0.72, v.y);
          // The wall of a glass gathers the light: brighter along both edges, and in one bright line down the middle.
          float gathers = 0.45 + 0.9 * smoothstep(0.45, 0.8, rim) * smoothstep(0.98, 0.8, rim) + 1.5 * smoothstep(0.16, 0.0, abs(v.x + 0.12 * sin(v.y * 5.0)));
          vec3 c = vTint * vTint * sunLight * sunAtPlace(vGlass) * shape * gathers * 0.34;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return { geometry: g, material: m }
  }, [])
  useFrame(() => void (material.visible = openAir.sunLight.value.r > 0.01 && openAir.sunFrom.value.x < 0.1))
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />
}

/** At first the bird that nearly is one. Once the letter came in which he succeeds, the swan. */
function Bird() {
  const done = useGame((s) => s.trade.past.includes('tobias13'))
  const { parts } = useLoose(done ? 'swan' : 'almost', SILL)
  const { z, y0 } = GLASS.swan
  return (
    <group position={[13.70, y0 + 0.002, z]} rotation={[0, Math.PI / 2 + 0.25, 0]}>
      {parts.map((p) => (
        <mesh key={p.name} geometry={p.geometry} material={p.material} renderOrder={5} />
      ))}
    </group>
  )
}

/** Cloth on the line. Two pieces hang there all day, the third is the one that she has just hung up. */
function Line() {
  const [old, fresh] = [useLoose('drying', STREET), useLoose('drying_new', STREET)]
  const third = useRef<THREE.Group>(null!)
  const { x, z0, z1, y } = CLOTH.line
  const at: [number, number, number] = [x, y, (z0 + z1) / 2]
  // They throw a shadow on the street, as everything does.
  useEffect(() => {
    const m = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
    const shades = [...old.parts, ...fresh.parts].filter((p) => p.name === 'flutter').map((p) => {
      const mesh = new THREE.Mesh(p.geometry, m)
      mesh.position.set(x, y, (z0 + z1) / 2)
      still.add(mesh)
      return mesh
    })
    return () => {
      for (const s of shades) s.removeFromParent()
      m.dispose()
    }
  }, [old.parts, fresh.parts, x, y, z0, z1])
  useFrame(() => void (third.current.visible = tailor.hung))
  return (
    <>
      <group position={at}>
        {old.parts.map((p) => (
          <mesh key={p.name} geometry={p.geometry} material={p.material} />
        ))}
      </group>
      <group ref={third} position={at}>
        {fresh.parts.map((p) => (
          <mesh key={p.name} geometry={p.geometry} material={p.material} />
        ))}
      </group>
    </>
  )
}

const { mouth } = GLASS.furnace
const MOUTH: [number, number, number] = [mouth.x + 0.24, mouth.y - 0.12, mouth.z]
const LOW = [0.6, 0.4] as const
const PALE = [0.35, 0.5] as const

export function Shops() {
  return (
    <>
      {SHOPS.map((s) => (
        <Shutters key={s.name} {...s} />
      ))}
      <Fire at={MOUTH} radius={0.13} height={0.34} power={() => airNow.furnace * 0.7} count={3} least={LOW} glow={PALE} />
      <Colours />
      <Bird />
      <Line />
    </>
  )
}

