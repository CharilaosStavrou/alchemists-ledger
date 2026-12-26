import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { chance } from './Instances'
import { cloudy } from './noise'

export interface BrewState {
  /** Height of the liquid in the room, or null for an empty pot. */
  level: number | null
  /** How wide the pot is at that height. */
  radius: number
  colour: THREE.Color
  /** 0 still, 1 a rolling boil. */
  boil: number
  /** 0 nothing, 1 just poured. */
  splash: number
  /** How much of the fire's glow reaches it, 0 to 1. */
  fire: number
}

const disc = (() => {
  const [rings, spokes] = [26, 72]
  const p: number[] = [0, 0, 0]
  const index: number[] = []
  for (let i = 1; i <= rings; i++)
    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * Math.PI * 2
      p.push(Math.cos(a) * (i / rings), 0, Math.sin(a) * (i / rings))
    }
  const at = (i: number, s: number) => (i === 0 ? 0 : 1 + (i - 1) * spokes + (s % spokes))
  for (let i = 0; i < rings; i++)
    for (let s = 0; s < spokes; s++) {
      if (i > 0) index.push(at(i, s), at(i, s + 1), at(i + 1, s))
      index.push(at(i, s + 1), at(i + 1, s + 1), at(i + 1, s))
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setIndex(index)
  return g
})()

const SURFACE = /* glsl */ `
uniform float time, boil, splash, radius; uniform sampler2D cloudy;
/** Slow turning, slower at the wall, as if it had just been stirred. */
vec2 stirred(vec2 p) { float a = time * (0.05 + boil * 0.10) / (0.35 + length(p)); return mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
float heightAt(vec2 p) {
  vec2 q = stirred(p);
  float h = (texture2D(cloudy, q * 0.55 + vec2(time * 0.022, 0.0)).r - 0.5) * (0.35 + splash) + (texture2D(cloudy, q * 0.9 - vec2(0.0, time * 0.05)).g - 0.5) * boil * 1.5;
  h += (texture2D(cloudy, p * 1.5 + vec2(time * 0.16, -time * 0.11)).b - 0.5) * boil * 1.0;
  h += sin(length(p) * 26.0 - time * 13.0) * splash * 0.22;
  return h * 0.026 + smoothstep(0.93, 1.0, length(p)) * 0.010;
}`

/** The brew: a surface that turns, swells and foams, clear at its edge and deep in the middle. */
export function BrewSurface({ at, state, mirror, plain }: { at: readonly [number, number]; state: () => BrewState; mirror: THREE.Texture; plain: boolean }) {
  const mesh = useRef<THREE.Mesh>(null!)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        defines: plain ? { PLAIN: '' } : {},
        uniforms: { time: { value: 0 }, boil: { value: 0 }, splash: { value: 0 }, radius: { value: 0.36 }, fire: { value: 0 }, colour: { value: new THREE.Color() }, cloudy: { value: cloudy }, mirror: { value: mirror } },
        vertexShader: /* glsl */ `
          ${SURFACE}
          varying vec2 vAt; varying vec3 vPlace;
          void main() {
            vAt = position.xz;
            vec3 p = vec3(position.x * radius, heightAt(position.xz) * radius * 2.0, position.z * radius);
            vec4 w = modelMatrix * vec4(p, 1.0); vPlace = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${SURFACE}
          uniform float fire; uniform vec3 colour; uniform sampler2D mirror; varying vec2 vAt; varying vec3 vPlace;
          vec3 seen(vec3 d, float blur) { return textureLod(mirror, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5), blur).rgb; }
          /** Round cells: x is the distance to the nearest middle, y to the second. */
          vec3 cells(vec2 p) {
            vec2 i = floor(p), f = fract(p); vec3 best = vec3(8.0);
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y)); vec2 h = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5453);
              float d = length(g + 0.5 + (h - 0.5) * 0.75 - f) / (0.72 + h.x * 0.6);
              if (d < best.x) best = vec3(d, best.x, h.y); else if (d < best.y) best.y = d;
            }
            return best;
          }
          void main() {
            float e = 0.022;
            float h = heightAt(vAt), hx = heightAt(vAt + vec2(e, 0.0)), hz = heightAt(vAt + vec2(0.0, e));
            vec3 n = normalize(vec3(-(hx - h) / e * 1.2, 1.0, -(hz - h) / e * 1.2));
            vec3 v = normalize(cameraPosition - vPlace);
            float r = length(vAt);
            vec2 q = stirred(vAt);
            // Foam gathers at the wall first, and closes over the middle as it boils.
            float lumps = texture2D(cloudy, q * 0.5 + 0.3, 1.5).g * 0.6 + texture2D(cloudy, q * 1.3, 2.0).b * 0.4;
            float reach = smoothstep(0.6, 1.0, r) * 0.16 + max(0.0, boil - 0.25) * 0.26;
            float froth = smoothstep(0.66, 0.78, lumps + reach - 0.06 * (1.0 - boil));
            #ifdef PLAIN
              float domes = 0.75, walls = 0.0;
            #else
              vec3 c1 = cells(q * 17.0), c2 = cells(q * 41.0 + 3.0);
              float domes = max(sqrt(max(0.0, 1.0 - c1.x * c1.x)), sqrt(max(0.0, 1.0 - c2.x * c2.x)) * 0.8);
              float walls = smoothstep(0.10, 0.0, c2.y - c2.x) * 0.5 + smoothstep(0.09, 0.0, c1.y - c1.x) * 0.5;
            #endif
            // Depth: more liquid under the middle, less at the wall and on the back of a wave.
            float deep = smoothstep(1.05, 0.2, r) * 0.75 + 0.25;
            float drift = texture2D(cloudy, q * 0.7 + time * 0.006).r;
            vec3 thin = colour * 1.25 + 0.02, thick = colour * colour * 0.55 + colour * 0.24;
            vec3 body = mix(thin, thick, deep * (0.72 + 0.28 * drift));
            body *= 0.86 + 0.3 * drift + (hx - h) / e * 0.6;
            vec3 white = mix(colour, vec3(0.95, 0.90, 0.80), 0.32) * (0.55 + 0.5 * domes) + walls * 0.05;
            vec3 base = mix(body, white, froth * 0.88);
            // Light in the pot: cool from the room above, warm from the fire behind it.
            vec3 light = vec3(0.60, 0.62, 0.66) + vec3(0.75, 0.42, 0.20) * fire * (0.35 + 0.65 * smoothstep(0.6, -1.0, vAt.y));
            vec3 col = base * light;
            float f = 0.022 + 0.6 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
            vec3 d = reflect(-v, n);
            col += (seen(d, 1.0 + froth * 3.0) * 1.5 + seen(d, 4.0) * 0.3) * f * (1.0 - froth * 0.7) * smoothstep(1.0, 0.93, r + 0.02);
            col += pow(max(dot(d, normalize(vec3(0.55, 0.62, -0.56))), 0.0), 220.0) * vec3(0.5, 0.7, 1.0) * 1.3 * (1.0 - froth);
            col += pow(max(dot(d, normalize(vec3(0.1, 0.55, 0.83))), 0.0), 160.0) * vec3(1.0, 0.68, 0.36) * 0.9 * (1.0 - froth * 0.6);
            col *= 0.55 + 0.45 * smoothstep(1.0, 0.86, r);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [mirror, plain],
  )
  useFrame(({ clock }) => {
    const s = state()
    mesh.current.visible = s.level !== null
    if (s.level === null) return
    mesh.current.position.y = s.level
    const u = material.uniforms
    u.time!.value = clock.elapsedTime
    u.boil!.value = s.boil
    u.splash!.value = s.splash
    u.radius!.value = s.radius
    u.fire!.value = s.fire
    ;(u.colour!.value as THREE.Color).copy(s.colour)
  })
  return <mesh ref={mesh} geometry={disc} material={material} position={[at[0], 0, at[1]]} />
}

const dome = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)

/** Single bubbles that swell, hold for a moment and burst. */
export function Bubbles({ at, count, state, mirror }: { at: readonly [number, number]; count: number; state: () => BrewState; mirror: THREE.Texture }) {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const spot = useMemo(() => new THREE.Object3D(), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { colour: { value: new THREE.Color() }, mirror: { value: mirror } },
        vertexShader: 'varying vec3 vN, vPlace; void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vPlace = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform vec3 colour; uniform sampler2D mirror; varying vec3 vN, vPlace;
          void main() {
            vec3 n = normalize(vN), v = normalize(cameraPosition - vPlace), d = reflect(-v, n);
            float rim = pow(1.0 - max(dot(n, v), 0.0), 2.2);
            vec3 room = textureLod(mirror, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5), 1.0).rgb;
            vec3 col = mix(colour * 0.75, mix(colour, vec3(1.0, 0.94, 0.84), 0.45), rim) * 0.85 + room * (0.06 + rim * 0.5);
            col += pow(max(dot(d, normalize(vec3(0.55, 0.62, -0.56))), 0.0), 60.0) * vec3(0.7, 0.85, 1.0) * 1.6;
            gl_FragColor = vec4(col, 0.30 + rim * 0.62);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
      }),
    [mirror],
  )
  useFrame(({ clock }) => {
    const s = state()
    const time = clock.elapsedTime
    let shown = 0
    if (s.level !== null)
      for (let i = 0; i < count * s.boil - 1; i++) {
        const pace = 0.5 + chance(i, 1) * 0.5 + s.boil * 0.8
        const turn = Math.floor(time * pace + chance(i, 2))
        const life = (time * pace + chance(i, 2)) % 1
        if (life > 0.93) continue
        const a = chance(i + turn * 57, 3) * Math.PI * 2
        const r = Math.sqrt(chance(i + turn * 57, 4)) * s.radius * 0.86
        const size = (0.006 + chance(i + turn * 31, 5) ** 2.4 * 0.030 * (0.5 + s.boil * 0.5)) * Math.sqrt(Math.min(1, life / 0.7))
        spot.position.set(at[0] + Math.cos(a) * r, s.level + 0.001, at[1] + Math.sin(a) * r)
        spot.scale.set(size, size * 0.82, size)
        spot.updateMatrix()
        mesh.current.setMatrixAt(shown++, spot.matrix)
      }
    mesh.current.count = shown
    mesh.current.visible = shown > 0
    mesh.current.instanceMatrix.needsUpdate = true
    ;(material.uniforms.colour!.value as THREE.Color).copy(s.colour)
  })
  return <instancedMesh ref={mesh} args={[dome, material, count]} frustumCulled={false} renderOrder={1} />
}
