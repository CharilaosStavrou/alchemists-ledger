/** Rain in the open: drops that fall and catch the light, small crowns where they land, and lines of drips from every eave. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { chance } from '../fx/Instances'
import type { Level } from '../quality'
import { wind } from '../sky/wind'
import { openAir } from './outdoor'
import { HERBS } from './plan'

const COUNT: Record<Level, { falls: number; lands: number; drips: number }> = { low: { falls: 420, lands: 0, drips: 96 }, medium: { falls: 1700, lands: 160, drips: 240 }, high: { falls: 3600, lands: 420, drips: 416 } }
/** A box of rain that travels with the eye. */
const BOX = { wide: 17, high: 9 }
/** Where water runs off a roof: from, to, how high, and how low it falls. */
const EAVES: readonly (readonly [number, number, number, number, number])[] = [
  [-4.6, 4.42, 4.6, 4.42, 4.62],
  [-2.72, 8.5, -2.72, 16.6, 2.42],
  [-1.8, 4.56, 0.7, 4.56, 2.66],
  [3.05, 11.62, 5.75, 11.62, 2.24],
  [3.05, 13.58, 5.75, 13.58, 2.24],
  // Elsa's straw, her porch, and the tiles of the inn.
  [7.0, 3.92, 9.9, 3.92, 3.8],
  [HERBS.porch.x0, HERBS.porch.z1 + 0.1, HERBS.porch.x1, HERBS.porch.z1 + 0.1, HERBS.porch.low - 0.02],
  [5.9, 21.12, 15.5, 21.12, 5.2],
]
/** Each drop belongs to one of them. The longer ones, and those one stands before, come more than once. */
const RUNS = [0, 1, 2, 3, 4, 0, 1, 1, 5, 6, 6, 7, 7] as const

export function Rain({ level }: { level: Level }) {
  const n = COUNT[level]
  const group = useRef<THREE.Group>(null!)
  const kit = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1)
    const many = (count: number, seeds: (i: number) => readonly number[]) => {
      const g = new THREE.InstancedBufferGeometry()
      g.index = quad.index
      g.setAttribute('position', quad.getAttribute('position'))
      g.setAttribute('uv', quad.getAttribute('uv'))
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => seeds(i)).flat()), 4))
      g.instanceCount = count
      return g
    }
    const uniforms = { ...openAir, slant: { value: new THREE.Vector2() }, drift: { value: new THREE.Vector2() }, pixel: { value: 0.001 } }
    const LIGHT = 'uniform vec3 skyTop, skySide, lampLight, flashLight; vec3 lit() { return skyTop * 0.55 + skySide * 0.75 + vec3(0.012, 0.014, 0.018) + flashLight * 0.8; }'
    const common = { uniforms, transparent: true, depthWrite: false, toneMapped: true, side: THREE.DoubleSide }
    /** A thin card from one end of a drop's path to the other, turned toward the eye. Never thinner than a pixel and a half, or it would vanish between them; what it gains in width it loses in strength. */
    const STREAK = 'uniform float pixel; vec4 streak(vec3 at, vec3 along, float wide) { vec3 a = (viewMatrix * vec4(at, 1.0)).xyz, d = mat3(viewMatrix) * along; vec3 side = normalize(cross(d, a) + vec3(1e-5)); return projectionMatrix * vec4(a + d * (position.y + 0.5) + side * position.x * max(wide, -a.z * pixel * 1.4), 1.0); }'
    return {
      falls: {
        geometry: many(n.falls, (i) => [chance(i, 1), chance(i, 2), chance(i, 3), chance(i, 4)]),
        material: new THREE.ShaderMaterial({
          ...common,
          vertexShader: /* glsl */ `
            attribute vec4 seed; uniform float airTime, raining; uniform vec2 slant, drift; varying vec2 v; varying float vShown;
            ${STREAK}
            void main() {
              v = uv; float fast = 8.2 + seed.w * 2.4; vec3 box = vec3(${BOX.wide.toFixed(1)}, ${BOX.high.toFixed(1)}, ${BOX.wide.toFixed(1)}), fall = vec3(slant.x, -fast, slant.y);
              vec3 p = seed.xyz * box + vec3(drift.x, -fast * airTime, drift.y), c = cameraPosition - box * vec3(0.5, 0.42, 0.5);
              p = mod(p - c, box) + c;
              // Under a roof it does not rain: in the smithy, close to the front of the houses, below Elsa's porch and below the upper floor of the inn.
              bool dry = (p.x < -2.75 && p.x > -11.2 && p.z > 8.5 && p.z < 16.7) || (p.z < 4.4 && abs(p.x) < 4.7 && p.y < 5.0) || (abs(p.x - 4.4) < 1.35 && abs(p.z - 12.6) < 0.95 && p.y < 3.0) || (abs(p.x - 10.4) < 3.5 && p.z < 3.95 && p.y < 4.3) || (abs(p.x - 11.67) < 1.75 && p.z < 5.65 && p.y < 2.7) || (abs(p.x - 10.7) < 4.9 && p.z > 21.1 && p.y < 5.6) || p.y < 0.0;
              float near = distance(p, cameraPosition);
              vShown = dry ? 0.0 : step(seed.w * 0.96, raining) * smoothstep(0.5, 1.8, near) * smoothstep(9.0, 5.0, near);
              gl_Position = vShown > 0.0 ? streak(p, fall * 0.046, 0.0030) : vec4(2.0, 2.0, 2.0, 1.0);
            }`,
          fragmentShader: `${LIGHT} varying vec2 v; varying float vShown; void main() { float k = smoothstep(0.0, 0.3, v.y) * smoothstep(1.0, 0.6, v.y) * smoothstep(0.5, 0.1, abs(v.x - 0.5)); gl_FragColor = vec4(lit() * 1.7 + lampLight * 0.12, k * 0.34 * vShown);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
        }),
      },
      lands: {
        geometry: many(Math.max(1, n.lands), (i) => [chance(i, 5), chance(i, 6), chance(i, 7), chance(i, 8)]),
        material: new THREE.ShaderMaterial({
          ...common,
          vertexShader: /* glsl */ `
            attribute vec4 seed; uniform float airTime, raining; varying vec2 v; varying float vAge, vShown;
            void main() {
              v = uv - 0.5; float beat = airTime * (2.4 + seed.w) + seed.z * 9.0, turn = floor(beat); vAge = beat - turn;
              vec2 s = fract(seed.xy + vec2(turn * 0.7548, turn * 0.5698)), c = cameraPosition.xz - 5.5; vec3 p = vec3(mod(s * 11.0 - c, 11.0) + c, 0.0).xzy;
              bool dry = (p.x < -2.75 && p.z > 8.5 && p.z < 16.7) || p.z < 4.45 || (abs(p.x - 11.67) < 1.75 && p.z < 5.65) || (p.z > 21.1 && p.x > 5.8);
              vShown = dry ? 0.0 : step(seed.w * 0.95, raining);
              vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); float size = 0.016 + 0.034 * vAge;
              gl_Position = vShown > 0.0 ? projectionMatrix * viewMatrix * vec4(p + right * position.x * size * 1.7 + vec3(0.0, (position.y + 0.5) * size * 1.1 + 0.004, 0.0), 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
            }`,
          fragmentShader: `${LIGHT} varying vec2 v; varying float vAge, vShown; void main() { float low = v.y + 0.5, r = abs(v.x) * 2.0, crown = smoothstep(0.42, 0.0, abs(r - (0.35 + low * 0.5) * (0.5 + vAge * 0.5))) * smoothstep(0.95, 0.2, low / max(1.0 - vAge * 0.4, 0.1)), base = smoothstep(0.22, 0.0, low) * smoothstep(1.0, 0.4, r); gl_FragColor = vec4(lit() * 1.6, (crown * 0.30 + base * 0.34) * (1.0 - vAge) * vShown);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
        }),
      },
      drips: {
        geometry: many(n.drips, (i) => {
          const e = EAVES[RUNS[i % RUNS.length]!]!
          const t = chance(i, 9)
          return [e[0] + (e[2] - e[0]) * t, e[4] - 0.03 * Math.sin(t * 40), e[1] + (e[3] - e[1]) * t, chance(i, 10)]
        }),
        material: new THREE.ShaderMaterial({
          ...common,
          vertexShader: /* glsl */ `
            attribute vec4 seed; uniform float airTime, raining, wet; varying vec2 v; varying float vShown;
            ${STREAK}
            void main() {
              v = uv; float often = mix(0.22, 1.25, raining) * (0.7 + seed.w * 0.7), life = fract(airTime * often + seed.w * 13.0) / often, drop = 4.905 * life * life, low = seed.y - drop;
              vShown = (low > 0.0 ? 1.0 : 0.0) * step(0.04, wet) * step(seed.w * 0.9, raining * 2.0 + wet * 0.35) * smoothstep(1.2, 3.0, distance(vec3(seed.x, low, seed.z), cameraPosition));
              gl_Position = vShown > 0.0 ? streak(vec3(seed.x, low, seed.z), vec3(0.0, -0.03 - life * 0.11, 0.0), 0.0045) : vec4(2.0, 2.0, 2.0, 1.0);
            }`,
          fragmentShader: `${LIGHT} varying vec2 v; varying float vShown; void main() { gl_FragColor = vec4(lit() * 1.5, smoothstep(0.0, 0.25, v.y) * smoothstep(0.5, 0.15, abs(v.x - 0.5)) * 0.36 * vShown);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
        }),
      },
      slant: uniforms.slant.value,
      drift: uniforms.drift.value,
      pixel: uniforms.pixel,
    }
  }, [n])
  useFrame(({ gl, camera }, dt) => {
    const { raining, wet } = openAir
    kit.pixel.value = (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / gl.domElement.height
    kit.slant.set(wind.strong * 2.6, wind.strong * 0.9)
    // How far the wind has carried the rain so far. Were it reckoned from the wind of this moment, every gust would make the whole sky jump.
    kit.drift.addScaledVector(kit.slant, Math.min(dt, 0.1)).set(kit.drift.x % BOX.wide, kit.drift.y % BOX.wide)
    const [falls, lands, drips] = group.current.children as THREE.Mesh[]
    falls!.visible = raining.value > 0.02
    lands!.visible = raining.value > 0.05 && n.lands > 0
    drips!.visible = wet.value > 0.06
  })
  return (
    <group ref={group}>
      {[kit.falls, kit.lands, kit.drips].map((k, i) => (
        <mesh key={i} geometry={k.geometry} material={k.material} frustumCulled={false} renderOrder={8} />
      ))}
    </group>
  )
}
