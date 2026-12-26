import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { art } from '../art/load'
import { chance } from './Instances'
import { CARD, cloudy } from './noise'

const card = new THREE.PlaneGeometry(1, 1)

/** Many cards, one draw call. `seeds` holds place and size for each. */
function cards(places: number[][], extra: number[][]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry()
  g.index = card.index
  g.setAttribute('position', card.getAttribute('position'))
  g.setAttribute('uv', card.getAttribute('uv'))
  g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(places.flat()), 3))
  g.setAttribute('extra', new THREE.InstancedBufferAttribute(new Float32Array(extra.flat()), 4))
  g.instanceCount = places.length
  return g
}

/**
 * A wood fire. The shapes were simulated in Blender (art/fire.py): 64 pictures in a loop,
 * shown on a few cards that each run at their own moment. `power()` is 0 when it is out, 1 when it is strong.
 */
export function Fire({ at, radius, height, power, count = 6 }: { at: [number, number, number]; radius: number; height: number; power: () => number; count?: number }) {
  const { geometry, material } = useMemo(() => {
    const places: number[][] = []
    const extra: number[][] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.5
      const r = i === 0 ? 0 : radius * (0.55 + chance(i, 4) * 0.35)
      places.push([at[0] + Math.sin(a) * r, at[1], at[2] + Math.cos(a) * r * 0.8])
      extra.push([Math.floor(chance(i, 1) * 64), 0.72 + chance(i, 2) * 0.5, chance(i, 3) > 0.5 ? 1 : -1, 20 + chance(i, 5) * 8])
    }
    const m = new THREE.ShaderMaterial({
      uniforms: { sheet: { value: art().pictures['fire.flame'] }, cloudy: { value: cloudy }, time: { value: 0 }, power: { value: 0 }, size: { value: new THREE.Vector2(radius * 2.3, height) } },
      vertexShader: /* glsl */ `
        attribute vec3 place; attribute vec4 extra; uniform float power; uniform vec2 size; varying vec2 vUv; varying vec4 vExtra;
        ${CARD}
        void main() {
          vUv = uv; vExtra = extra;
          float p = min(power, 1.35);
          vec2 s = size * extra.y * vec2(0.62 + 0.38 * p, 0.28 + 0.72 * p);
          gl_Position = card(place + vec3(0.0, s.y * 0.46 - 0.17, 0.0), position.xy, s, 0.0, true);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D sheet, cloudy; uniform float time, power; varying vec2 vUv; varying vec4 vExtra;
        vec2 bent;
        vec2 cell(float f) { f = mod(f, 64.0); vec2 at = vec2(mod(f, 8.0), floor(f / 8.0)); vec2 u = vec2(vExtra.z > 0.0 ? bent.x : 1.0 - bent.x, 1.0 - bent.y); return texture2D(sheet, (at + clamp(u, 0.01, 0.99)) / 8.0).rg; }
        void main() {
          // Hot air sways, and more so higher up.
          float slow = texture2D(cloudy, vec2(vExtra.x * 0.137, vUv.y * 0.35 - time * 0.42 + vExtra.x * 0.071)).r - 0.5;
          float quick = texture2D(cloudy, vec2(vUv.x * 0.5 + vExtra.x * 0.31, vUv.y * 0.9 - time * 1.15)).b - 0.5;
          bent = vUv + vec2((slow * 0.62 + quick * 0.16) * vUv.y * 1.1, quick * 0.05);
          float f = time * vExtra.w + vExtra.x;
          vec2 a = mix(cell(floor(f)), cell(floor(f) + 1.0), fract(f));
          float bright = a.r * a.r, hot = a.g;
          // Thin flame is deep orange, thick flame goes to pale yellow. Close to the wood there is a trace of blue.
          vec3 c = mix(vec3(1.0, 0.11, 0.008), vec3(1.0, 0.34, 0.035), smoothstep(0.02, 0.45, bright));
          c = mix(c, vec3(1.0, 0.66, 0.20), smoothstep(0.5, 1.1, bright * (0.6 + hot * 0.6)));
          c += vec3(0.05, 0.12, 0.5) * smoothstep(0.16, 0.02, vUv.y) * a.r * 0.5;
          float k = bright * smoothstep(0.02, 0.2, power) * smoothstep(0.03, 0.15, vUv.y - 0.22 * texture2D(cloudy, vec2(vUv.x * 0.8 + vExtra.x * 0.23, time * 0.35 + vExtra.x)).g) * smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          // Filmic tones turn strong orange pale, so only the hot heart is really bright.
          gl_FragColor = vec4(c * k * mix(1.5, 4.2, smoothstep(0.35, 1.0, bright)), k * 0.6);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    return { geometry: cards(places, extra), material: m }
  }, [at, radius, height, count])

  useFrame(({ clock }) => {
    material.uniforms.time!.value = clock.elapsedTime
    material.uniforms.power!.value = power()
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />
}

/** All candle flames of the workshop in one draw call: a blue foot, a dark wick, a bright body. */
export function CandleFlames({ at }: { at: readonly (readonly [number, number, number])[] }) {
  const { geometry, material } = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, cloudy: { value: cloudy } },
      vertexShader: /* glsl */ `
        attribute vec3 place; attribute vec4 extra; uniform float time; varying vec2 vUv; varying float vSeed;
        ${CARD}
        void main() { vUv = uv; vSeed = extra.x; gl_Position = card(place + vec3(0.0, 0.026, 0.0), position.xy, vec2(0.05, 0.085), 0.0, true); }`,
      fragmentShader: /* glsl */ `
        uniform float time; uniform sampler2D cloudy; varying vec2 vUv; varying float vSeed;
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
          float sway = (texture2D(cloudy, vec2(time * 0.11 + vSeed, vSeed * 0.37)).r - 0.5) * 1.1;
          p.x += sway * p.y * p.y;
          float tall = 0.84 + (texture2D(cloudy, vec2(vSeed * 0.7, time * 0.16 + vSeed)).g - 0.5) * 0.3;
          float y = clamp((p.y - 0.10) / (tall - 0.10), 0.0, 1.0);
          float wide = 0.34 * pow(y, 0.42) * pow(1.0 - y, 0.72) * 1.75;
          float body = smoothstep(wide, wide * 0.35, abs(p.x)) * step(0.10, p.y) * step(p.y, tall);
          vec3 c = mix(vec3(1.0, 0.50, 0.12), vec3(1.0, 0.86, 0.55), smoothstep(0.12, 0.45, y));
          c = mix(vec3(0.10, 0.22, 0.9) * 0.5, c, smoothstep(0.02, 0.24, y));
          float halo = exp(-dot(vec2(p.x * 1.2, (p.y - 0.45) * 1.9), vec2(p.x * 1.2, (p.y - 0.45) * 1.9)) * 5.0) * smoothstep(1.0, 0.7, length(vec2(p.x, (p.y - 0.5) * 2.0)));
          gl_FragColor = vec4(c * body * 5.5 + vec3(1.0, 0.48, 0.14) * halo * 0.28, body * 0.6);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    return { geometry: cards(at.map((p) => [...p]), at.map((_, i) => [i * 1.71, 0, 0, 0])), material: m }
  }, [at])
  useFrame(({ clock }) => void (material.uniforms.time!.value = clock.elapsedTime))
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
}
