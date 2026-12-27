import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../state/settings'
import { flames } from '../art/light'
import { art } from '../art/load'
import { lean, wind } from '../sky/wind'
import { chance } from './Instances'
import { CARD, cloudy } from './noise'
import { HEARTH_FLOOR, POT } from '../layout'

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

/** The hearth: a weak fire is low, but as bright as a strong one. */
const HEARTH = { least: [0.62, 0.28], glow: [1, 1] } as const

/**
 * A wood fire. The shapes were simulated in Blender (art/fire.py): 64 pictures in a loop,
 * shown on a few cards that each run at their own moment. `power()` is 0 when it is out, 1 when it is strong.
 * `drawn` flames stand under a chimney, where the wind reaches them.
 * `sunk` is how deep its foot lies below `at`, `least` how wide and high a very weak fire still is, `glow` how bright it is when weak and when strong.
 */
export function Fire({ at, radius, height, power, count = 6, sunk = 0.17, least = HEARTH.least, glow = HEARTH.glow, drawn = false }: { at: [number, number, number]; radius: number; height: number; power: () => number; count?: number; sunk?: number; least?: readonly [number, number]; glow?: readonly [number, number]; drawn?: boolean }) {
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
      uniforms: { sheet: { value: art().pictures['fire.flame'] }, cloudy: { value: cloudy }, time: { value: 0 }, power: { value: 0 }, size: { value: new THREE.Vector2(radius * 2.3, height) }, sunk: { value: sunk }, push: { value: 0 }, least: { value: new THREE.Vector2(...least) }, glow: { value: new THREE.Vector2(...glow) } },
      vertexShader: /* glsl */ `
        attribute vec3 place; attribute vec4 extra; uniform float power, sunk, push; uniform vec2 size, least; varying vec2 vUv; varying vec4 vExtra;
        ${CARD}
        void main() {
          vUv = uv; vExtra = extra;
          float p = min(power, 1.35);
          vec2 s = size * extra.y * (least + (1.0 - least) * p);
          gl_Position = card(place + vec3(0.0, s.y * 0.46 - sunk, push * 0.22 * s.y * (position.y + 0.5)), position.xy, s, 0.0, true);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D sheet, cloudy; uniform float time, power; uniform vec2 glow; varying vec2 vUv; varying vec4 vExtra;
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
          gl_FragColor = vec4(c * k * mix(1.5, 4.2, smoothstep(0.35, 1.0, bright)) * mix(glow.x, glow.y, min(power, 1.0)), k * 0.6);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    return { geometry: cards(places, extra), material: m }
  }, [at, radius, height, count, sunk, least, glow])

  useFrame((_, dt) => {
    material.uniforms.time!.value += dt * (drawn ? 1 + wind.gust * 0.6 : 1)
    material.uniforms.push!.value = drawn ? wind.push : 0
    material.uniforms.power!.value = power()
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />
}

/** The logs as the flames see them: round bars with a middle (w is their radius, 0 for none) and a direction (w is half their length). */
export const bars = Array.from({ length: 5 }, () => ({ middle: new THREE.Vector4(), along: new THREE.Vector4(1, 0, 0, 0) }))

/** Half the width, the height and half the depth of the space the fire may fill. */
const SPACE = [0.52, 0.48, 0.46] as const

/**
 * The body of the fire under the cauldron: a low, deep bed of flame. The simulated flames are turned into round tongues,
 * and every pixel looks through them step by step, so it is as deep from above as from the front. Fire rises out of it.
 * The pot, the logs and the hearth stop the look where they stand.
 */
export function Blaze({ at, power, steps }: { at: [number, number, number]; power: () => number; steps: number }) {
  const { geometry, material } = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      defines: { STEPS: steps },
      uniforms: { sheet: { value: art().pictures['fire.flame'] }, cloudy: { value: cloudy }, time: { value: 0 }, power: { value: 0 }, push: { value: 0 }, at: { value: new THREE.Vector3(...at) }, space: { value: new THREE.Vector3(...SPACE) }, ground: { value: HEARTH_FLOOR + 0.03 }, pot: { value: new THREE.Vector3(POT.x, 0.795, POT.z) }, middle: { value: bars.map((b) => b.middle) }, along: { value: bars.map((b) => b.along) } },
      vertexShader: 'varying vec3 vPlace; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPlace = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* glsl */ `
        uniform sampler2D sheet, cloudy; uniform float time, power, ground, push; uniform vec3 at, space, pot; uniform vec4 middle[5], along[5]; varying vec3 vPlace;
        vec2 cell(float f, vec2 u) { f = mod(f, 64.0); return texture2D(sheet, (vec2(mod(f, 8.0), floor(f / 8.0)) + clamp(vec2(u.x, 1.0 - u.y), 0.012, 0.988)) / 8.0).rg; }
        void main() {
          vec3 way = normalize(vPlace - cameraPosition);
          // Where the look leaves the space, and what it meets before that.
          vec3 low = at - vec3(space.x, 0.12, space.z), high = at + space;
          vec3 b = max((low - cameraPosition) / way, (high - cameraPosition) / way);
          float near = distance(vPlace, cameraPosition), far = min(b.x, min(b.y, b.z));
          if (way.y < 0.0) far = min(far, (ground - cameraPosition.y) / way.y);
          vec3 size = vec3(0.432, 0.232, 0.432), o = (cameraPosition - pot) / size, d = way / size;
          float qa = dot(d, d), qb = dot(o, d), qc = dot(o, o) - 1.0, root = qb * qb - qa * qc;
          if (root > 0.0) { float hit = (-qb - sqrt(root)) / qa; if (hit > 0.0) far = min(far, hit); }
          for (int i = 0; i < 5; i++) {
            if (middle[i].w <= 0.0) continue;
            vec3 m = cameraPosition - middle[i].xyz, axis = along[i].xyz;
            float ends = along[i].w, turned = dot(axis, way), start = dot(axis, m);
            float wa = 1.0 - turned * turned, wb = dot(m, way) - start * turned, wc = dot(m, m) - start * start - middle[i].w * middle[i].w, w = wb * wb - wa * wc;
            if (w < 0.0) continue;
            w = sqrt(w);
            float hit = (-wb - w) / max(wa, 1e-5), side = start + hit * turned;
            if (abs(side) > ends) { hit = (sign(side) * ends - start) / turned; if (abs(wb + wa * hit) > w) continue; }
            if (hit > 0.0) far = min(far, hit);
          }
          if (far <= near) discard;
          float p = min(power, 1.35), tall = 0.17 + 0.25 * min(p, 1.2);
          float stride = (far - near) / float(STEPS), t = near + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(floor(time * 60.0), 64.0), vec2(0.06711056, 0.00583715))));
          float f = time * 23.0;
          vec3 light = vec3(0.0); float through = 1.0;
          for (int i = 0; i < STEPS; i++, t += stride) {
            vec3 q = cameraPosition + way * t - at;
            float y = (q.y + 0.10) / tall;
            if (y < 0.0 || y > 1.0) continue;
            // Hot air sways.
            vec2 wind = vec2(texture2D(cloudy, vec2(0.13, q.y * 0.42 - time * 0.42)).r, texture2D(cloudy, vec2(0.71, q.y * 0.42 - time * 0.37)).g) - 0.5;
            vec2 lick = vec2(texture2D(cloudy, vec2(q.x * 0.9 + 0.3, q.y * 0.8 - time * 0.95)).b, texture2D(cloudy, vec2(q.z * 0.9 + 0.8, q.y * 0.8 - time * 0.85)).b) - 0.5;
            vec2 g = q.xz - (wind * (0.16 + abs(push) * 0.22) + lick * 0.26 + vec2(push * 0.05, push * 0.15)) * y;
            // Five tongues, each at its own moment: a simulated flame, turned round its own axis, so it is round from above.
            float dense = 0.0, hot = 0.0;
            for (int k = 0; k < 5; k++) {
              float s = float(k), a = s * 2.4 + 0.5;
              vec2 c = g - vec2(sin(a) * 0.205, cos(a) * 0.16) * (k == 0 ? 0.15 : 1.0);
              float up = y * (1.0 + 0.17 * mod(s * 1.7, 2.0)), l = length(c);
              // Never a clean round edge: the air tears at it.
              float r = l / (0.205 - 0.012 * s) * (0.86 + 0.62 * texture2D(cloudy, vec2(atan(c.y, c.x) * 0.159 + s * 0.23, y * 0.55 - time * 0.62 + s * 0.31)).g * (0.35 + y));
              if (r > 1.0 || up > 1.0) continue;
              // Its left and its right half are different. Round the axis one becomes the other.
              float when = floor(f + s * 13.0);
              vec2 q1 = cell(when, vec2(0.5 + r * 0.47, up)), q2 = cell(when, vec2(0.5 - r * 0.47, up));
              vec2 one = mix(q2, q1, smoothstep(0.1, 0.9, 0.5 + 0.5 * c.x / max(l, 0.001)));
              // Low down the simulated flame is thin inside. There the fire is a full, soft body.
              float full = (1.0 - r * r) * (0.55 + 0.45 * one.r);
              dense += mix(full * 0.62, smoothstep(0.10, 0.95, one.r), smoothstep(0.10, 0.42, up)) * smoothstep(1.0, 0.62, r) * smoothstep(1.0, 0.80, up); hot = max(hot, one.g * (1.0 - r * 0.6));
            }
            dense *= smoothstep(0.0, 0.06, y) * smoothstep(0.02, 0.2, power);
            if (dense < 0.004) continue;
            float bright = clamp(dense * 0.9, 0.0, 1.0);
            // Thin flame is deep orange, thick flame goes to pale yellow. Close to the wood there is a trace of blue.
            vec3 c = mix(vec3(1.0, 0.11, 0.008), vec3(1.0, 0.34, 0.035), smoothstep(0.02, 0.40, bright));
            c = mix(c, vec3(1.0, 0.66, 0.20), smoothstep(0.42, 1.0, bright * (0.6 + hot * 0.7)));
            c += vec3(0.05, 0.12, 0.5) * smoothstep(0.14, 0.02, y) * 0.5;
            float k = 1.0 - exp(-dense * stride * 10.0);
            light += c * k * through * mix(1.3, 3.9, smoothstep(0.35, 1.1, bright));
            through *= 1.0 - k * 0.55;
          }
          gl_FragColor = vec4(light, 1.0 - through);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    const g = new THREE.BoxGeometry(SPACE[0] * 2, SPACE[1] + 0.12, SPACE[2] * 2).translate(at[0], at[1] + (SPACE[1] - 0.12) / 2, at[2])
    return { geometry: g, material: m }
  }, [at, steps])
  useFrame((_, dt) => {
    material.uniforms.time!.value += dt * (1 + wind.gust * 0.6)
    material.uniforms.push!.value = wind.push
    material.uniforms.power!.value = power()
  })
  return <mesh geometry={geometry} material={material} renderOrder={4} />
}

/** All candle flames of the workshop in one draw call: a blue foot, a dark wick, a bright body. */
export function CandleFlames() {
  const { geometry, material } = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      defines: { COUNT: flames.length },
      uniforms: { time: { value: 0 }, cloudy: { value: cloudy }, burns: { value: flames.map(() => new THREE.Vector2(1, 0)) } },
      vertexShader: /* glsl */ `
        attribute vec3 place; attribute vec4 extra; uniform vec2 burns[COUNT]; varying vec2 vUv, vBurns; varying float vSeed;
        ${CARD}
        void main() { vUv = uv; vSeed = extra.x; vBurns = burns[int(extra.y + 0.5)]; gl_Position = card(place + vec3(0.0, 0.026, 0.0), position.xy, vec2(0.066, 0.085), 0.0, true); }`,
      fragmentShader: /* glsl */ `
        uniform float time; uniform sampler2D cloudy; varying vec2 vUv, vBurns; varying float vSeed;
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * 2.64, vUv.y);
          // The tip leans with the draught, and shivers a little on its own.
          p.x += vBurns.y * p.y * p.y + (texture2D(cloudy, vec2(p.y * 0.4 - time * 0.9, vSeed)).b - 0.5) * 0.16 * p.y;
          float tall = clamp(0.84 * (0.42 + 0.58 * vBurns.x) + (vBurns.x - 1.0) * 0.35, 0.36, 0.99);
          float y = clamp((p.y - 0.10) / (tall - 0.10), 0.0, 1.0);
          float wide = 0.34 * pow(y, 0.42) * pow(1.0 - y, 0.72) * 1.75;
          float body = smoothstep(wide, wide * 0.35, abs(p.x)) * step(0.10, p.y) * step(p.y, tall);
          vec3 c = mix(vec3(1.0, 0.50, 0.12), vec3(1.0, 0.86, 0.55), smoothstep(0.12, 0.45, y));
          c = mix(vec3(0.10, 0.22, 0.9) * 0.5, c, smoothstep(0.02, 0.24, y));
          float halo = exp(-dot(vec2(p.x * 1.2, (p.y - 0.45) * 1.9), vec2(p.x * 1.2, (p.y - 0.45) * 1.9)) * 5.0) * smoothstep(1.0, 0.7, length(vec2(p.x, (p.y - 0.5) * 2.0)));
          gl_FragColor = vec4(c * body * 5.5 * (0.55 + 0.45 * vBurns.x) + vec3(1.0, 0.48, 0.14) * halo * 0.28 * vBurns.x, body * 0.6);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    return { geometry: cards(flames.map(({ at }) => [...at]), flames.map((_, i) => [i * 1.71, i, 0, 0])), material: m }
  }, [])
  useFrame(({ clock }) => {
    const calm = useSettings.getState().reducedMotion
    material.uniforms.time!.value = clock.elapsedTime
    flames.forEach((f, i) => (material.uniforms.burns!.value[i] as THREE.Vector2).set(f.burns, lean(clock.elapsedTime, i, wind.gust, calm ? 0.2 : 1)))
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
}
