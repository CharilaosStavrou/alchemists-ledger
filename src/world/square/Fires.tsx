/** Small flames in the lanterns, the light round them in the damp air, and smoke over the chimneys. All of it moved by the graphics card. */
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../state/game'
import { CARD, cloudy } from '../fx/noise'
import { wind } from '../sky/wind'
import { airNow } from './air'
import { openAir } from './outdoor'
import { CHIMNEYS, GLASS, LANTERNS, SMITHY } from './plan'

const card = new THREE.PlaneGeometry(1, 1)
function many(places: readonly (readonly number[])[], extra: readonly (readonly number[])[]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry()
  g.index = card.index
  g.setAttribute('position', card.getAttribute('position'))
  g.setAttribute('uv', card.getAttribute('uv'))
  g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(places.flat()), 3))
  g.setAttribute('extra', new THREE.InstancedBufferAttribute(new Float32Array(extra.flat()), 4))
  g.instanceCount = places.length
  return g
}

/** One card for each lantern: the flame in the middle, and round it a glow that grows in mist and rain. The last two are the forge and the furnace. */
export function Lamps() {
  const { geometry, material } = useMemo(() => {
    const at = [...LANTERNS.map(([x, y, z]) => [x, y - 0.02, z]), [SMITHY.coals.x + 0.1, SMITHY.coals.y + 0.16, SMITHY.coals.z], [GLASS.furnace.mouth.x - 0.05, GLASS.furnace.mouth.y, GLASS.furnace.mouth.z]]
    return {
      geometry: many(at, at.map((_, i) => (i === at.length - 1 ? [2.6, 1, i, 1] : i === at.length - 2 ? [3.4, 1, i, 0] : [1.7, 0, i, 0]))),
      material: new THREE.ShaderMaterial({
        uniforms: { power: { value: 0 }, forge: { value: 0 }, furnace: { value: 0 }, damp: { value: 0 }, time: { value: 0 } },
        vertexShader: `attribute vec3 place; attribute vec4 extra; varying vec2 v; varying vec4 vExtra; ${CARD}
          void main() { v = uv - 0.5; vExtra = extra; gl_Position = card(place, position.xy, vec2(extra.x), 0.0, false); gl_Position.z -= 0.0006 * gl_Position.w; }`,
        fragmentShader: /* glsl */ `
          uniform float power, forge, furnace, damp, time; varying vec2 v; varying vec4 vExtra;
          void main() {
            float own = vExtra.z * 7.0, breath = 1.0 + 0.10 * sin(time * 7.0 + own) + 0.06 * sin(time * 16.0 + own * 2.0), r = length(v) * 2.0, soft = max(1.0 - r, 0.0);
            float halo = soft * soft * soft * (0.030 + damp * 0.16);
            // A candle flame: narrow, drawn upward, and never quite straight.
            vec2 f = v * vExtra.x; f.x += sin(time * 3.0 + own) * 0.006 * smoothstep(0.0, 0.06, f.y);
            float flame = smoothstep(1.0, 0.25, length(vec2(f.x / 0.011, (f.y + 0.004) / (f.y > 0.0 ? 0.034 : 0.012)))) * (1.0 - vExtra.y);
            vec3 c = mix(vec3(1.0, 0.50, 0.18), vec3(1.0, 0.27, 0.05), vExtra.y) * halo * breath * (vExtra.w > 0.5 ? furnace * 1.3 : vExtra.y > 0.5 ? forge * 1.5 : power) + vec3(1.0, 0.62, 0.25) * flame * 7.0 * power * breath;
            gl_FragColor = vec4(c, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    }
  }, [])
  useFrame(({ clock }) => {
    const u = material.uniforms
    u.power!.value = airNow.lamps
    u.forge!.value = airNow.forge
    u.furnace!.value = airNow.furnace
    u.damp!.value = Math.min(1, openAir.mist.value * 0.8 + openAir.raining.value * 0.6)
    u.time!.value = clock.elapsedTime
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={7} />
}

/** How hard each chimney smokes: his own with his own fire, Bram's with the forge, the others as people cook. */
function strength(i: number, hour: number): number {
  const { of } = CHIMNEYS[i]!
  if (of === 'home') return Math.min(1, 0.22 + useGame.getState().brewery.cauldron.fire * 0.7)
  if (of === 'smithy') return 0.15 + airNow.forge * 0.85
  // His furnace burns day and night.
  if (of === 'glassblower') return 0.2 + airNow.furnace * 0.6
  const meal = Math.exp(-(((hour - 7.5) / 1.6) ** 2)) + Math.exp(-(((hour - 12.5) / 1.5) ** 2)) + Math.exp(-(((hour - 18.8) / 2) ** 2))
  return Math.min(1, 0.16 + meal * 0.7)
}

export function Smoke({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const [at, extra]: [number[][], number[][]] = [[], []]
    CHIMNEYS.forEach((c, k) => {
      for (let i = 0; i < count; i++) {
        at.push([c.x, c.y, c.z])
        extra.push([(i + 0.5 * ((k * 7) % 3)) / count, k, i * 1.7 + k, 0])
      }
    })
    return {
      geometry: many(at, extra),
      material: new THREE.ShaderMaterial({
        uniforms: { ...openAir, cloudy: { value: cloudy }, power: { value: CHIMNEYS.map(() => 0) }, blow: { value: 0 }, drawn: { value: new THREE.Vector2() } },
        vertexShader: /* glsl */ `
          attribute vec3 place; attribute vec4 extra; uniform float airTime, power[${CHIMNEYS.length}], blow; uniform vec2 drawn; varying vec2 v; varying float vThick, vSeed, vLife;
          ${CARD}
          void main() {
            float k = power[int(extra.y + 0.5)], life = fract(extra.x + airTime * 0.055), up = life * (5.4 - blow * 3.2), away = life * life * (1.4 + blow * 13.0);
            vec3 p = place + vec3(away + sin(life * 7.0 + extra.z + airTime * 0.3) * 0.28 * life, up, away * 0.35 + cos(life * 6.0 + extra.z) * 0.22 * life);
            v = uv; vSeed = extra.z; vLife = life; vThick = k * smoothstep(0.0, 0.07, life) * (1.0 - smoothstep(0.35, 1.0, life)) * (1.0 - blow * 0.35);
            gl_Position = card(p, position.xy, vec2(0.55 + life * (2.4 + blow * 1.6)), extra.z * 2.0 + life * 1.3, false);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D cloudy; uniform vec3 skyTop, skySide, sunLight, mistColour; uniform float airTime, mist; varying vec2 v; varying float vThick, vSeed, vLife;
          void main() {
            float far = length(v - 0.5) * 2.0; vec2 u = v * 0.40 + vec2(vSeed * 0.37, vSeed * 0.61);
            float n = texture2D(cloudy, u + vec2(0.0, airTime * 0.010)).r * 0.6 + texture2D(cloudy, u * 2.1 - vec2(airTime * 0.015, 0.0)).b * 0.4;
            float body = smoothstep(0.28, 0.80, n + (1.0 - far) * 0.55 - 0.30) * smoothstep(1.0, 0.30, far);
            vec3 c = vec3(0.42, 0.41, 0.40) * (skyTop * 0.7 + skySide * 0.5 + sunLight * 0.32);
            gl_FragColor = vec4(mix(c, mistColour, 0.15 + mist * 0.5), body * vThick * 0.50);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
      }),
    }
  }, [count])
  useFrame(() => {
    const hour = openAir.hour.value
    const power = material.uniforms.power!.value as number[]
    CHIMNEYS.forEach((_, i) => (power[i] = strength(i, hour)))
    material.uniforms.blow!.value += (Math.min(1, wind.strong * 0.55 + wind.gust * 0.45) - material.uniforms.blow!.value) * 0.03
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />
}
