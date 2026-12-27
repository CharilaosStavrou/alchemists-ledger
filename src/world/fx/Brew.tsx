import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { chance } from './Instances'
import { bubbly, cloudy } from './noise'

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
  /** 0 a clean brew, 1 a spoiled one: burnt, bitter, not to be drunk. */
  foul: number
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
uniform float time, boil, splash, radius, foul; uniform sampler2D cloudy;
/** It turns as a whole, slowly. No spiral: a brew is stirred by its own heat, not by a spoon. */
vec2 turned(vec2 p) { float a = time * 0.035; return mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
float heightAt(vec2 p) {
  vec2 q = turned(p);
  // Hot liquid wells up in a few places and sinks between them.
  float swell = texture2D(cloudy, q * 0.42 + vec2(time * 0.017, -time * 0.012)).r + texture2D(cloudy, q * 0.61 - vec2(time * 0.021, time * 0.009)).g - 1.0;
  float h = swell * (0.30 + splash + boil * 0.9);
  h += (texture2D(cloudy, p * 1.5 + vec2(time * 0.10, -time * 0.08)).b - 0.5) * boil * boil * 1.3;
  h += sin(length(p) * 26.0 - time * 13.0) * splash * 0.22;
  return h * 0.026 + smoothstep(0.93, 1.0, length(p)) * 0.010;
}`

/** The brew: a surface that swells and foams, clear at its edge and deep in the middle. */
export function BrewSurface({ at, state, mirror, plain }: { at: readonly [number, number]; state: () => BrewState; mirror: THREE.Texture; plain: boolean }) {
  const mesh = useRef<THREE.Mesh>(null!)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        defines: plain ? { PLAIN: '' } : {},
        uniforms: { time: { value: 0 }, boil: { value: 0 }, splash: { value: 0 }, radius: { value: 0.36 }, fire: { value: 0 }, foul: { value: 0 }, colour: { value: new THREE.Color() }, cloudy: { value: cloudy }, bubbly: { value: bubbly }, mirror: { value: mirror } },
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
          uniform float fire; uniform vec3 colour; uniform sampler2D mirror, bubbly; varying vec2 vAt; varying vec3 vPlace;
          vec3 seen(vec3 d, float blur) { return textureLod(mirror, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5), blur).rgb; }
          void main() {
            float e = 0.022, r = length(vAt);
            float h = heightAt(vAt), hx = heightAt(vAt + vec2(e, 0.0)), hz = heightAt(vAt + vec2(0.0, e));
            vec2 slope = vec2(hx - h, hz - h) / e * 1.2;
            vec2 q = turned(vAt);
            // Where foam lies: torn islands that drift, and an uneven rim along the iron. Two layers move against each other, so the islands change shape.
            float wide = texture2D(cloudy, q * 0.33 + vec2(time * 0.006, 0.31)).r, torn = texture2D(cloudy, q * 0.95 - vec2(0.17, time * 0.011)).b, edgy = texture2D(cloudy, q * 2.3 + vec2(time * 0.013, 0.0)).a;
            float lumps = wide * 0.50 + torn * 0.34 + edgy * 0.16;
            float rim = smoothstep(0.70, 1.0, r) * (0.05 + 0.24 * texture2D(cloudy, vec2(atan(q.y, q.x) * 0.6366, 0.2 + time * 0.004)).g);
            float reach = rim + boil * 0.035 + max(0.0, boil - 0.86) * 1.1;
            float froth = smoothstep(0.575, 0.675, lumps + reach);
            #ifdef PLAIN
              float high = 0.62, wall = 0.12, own = 0.5;
            #else
              // Bubbles of many sizes. They are smaller where the foam is thin.
              vec4 big = texture2D(bubbly, q * 0.85 + 0.13), fine = texture2D(bubbly, q * 2.1 + vec2(0.4, 0.7));
              float large = smoothstep(0.45, 0.62, wide + 0.12 * boil);
              float high = mix(fine.r, max(big.r, fine.r * 0.5), large), wall = mix(fine.g, max(big.g, fine.g * 0.4), large), own = big.b;
              slope += (vec2(texture2D(bubbly, q * 0.85 + vec2(0.134, 0.13)).r, texture2D(bubbly, q * 0.85 + vec2(0.13, 0.134)).r) - big.r) * froth * large * 0.55;
            #endif
            vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), v = normalize(cameraPosition - vPlace);
            // Depth: more liquid under the middle, less at the wall and on the back of a wave.
            float deep = smoothstep(1.05, 0.2, r) * 0.75 + 0.25, drift = texture2D(cloudy, q * 0.52 + vec2(time * 0.009, -time * 0.007)).r;
            vec3 thin = colour * 1.25 + 0.02, thick = colour * colour * 0.55 + colour * 0.24;
            vec3 body = mix(thin, thick, deep * (0.72 + 0.28 * drift)) * (0.84 + 0.32 * drift + (hx - h) / e * 0.6);
            // Foam is the brew with air in it: its own colour, only paler. Never cream.
            float lightness = dot(colour, vec3(0.3, 0.5, 0.2));
            vec3 pale = mix(colour * (0.34 / max(lightness, 0.05)), vec3(0.60, 0.55, 0.46), 0.20);
            vec3 foam = pale * (0.42 + 0.62 * high) + wall * 0.07 * pale - (own - 0.5) * 0.06;
            // Spoiled: a tarry skin that tears, grey-green scum in clots, and black flakes. Nobody would drink this.
            float skin = smoothstep(0.42, 0.60, texture2D(cloudy, q * 0.62 + vec2(time * 0.004, 0.55)).b * 0.6 + drift * 0.4);
            float clots = smoothstep(0.50, 0.58, texture2D(cloudy, q * 1.55 + vec2(0.2, time * 0.003)).r * 0.55 + edgy * 0.45);
            float flakes = smoothstep(0.71, 0.76, texture2D(cloudy, q * 3.4 + 0.5).b);
            vec3 tar = mix(vec3(0.012, 0.010, 0.007), vec3(0.052, 0.044, 0.018), skin);
            vec3 scum = mix(vec3(0.150, 0.160, 0.075), vec3(0.30, 0.29, 0.17), high * 0.8) * (0.55 + 0.6 * torn);
            body = mix(body, tar, foul * 0.88);
            foam = mix(foam, mix(scum, vec3(0.030, 0.026, 0.016), clots * 0.75), foul);
            froth = mix(froth, max(froth * 0.8, smoothstep(0.50, 0.56, lumps + rim * 0.7)), foul);
            vec3 base = mix(body, foam, froth * 0.92) * (1.0 - flakes * foul * 0.85);
            // Light in the pot: cool from the room above, warm from the fire behind it.
            vec3 light = vec3(0.60, 0.62, 0.66) + vec3(0.75, 0.42, 0.20) * fire * (0.35 + 0.65 * smoothstep(0.6, -1.0, vAt.y));
            vec3 col = base * light * 0.86;
            float f = 0.022 + 0.6 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), wet = (1.0 - froth * 0.75) * (1.0 - foul * 0.45);
            vec3 d = reflect(-v, n);
            col += seen(d, 1.0 + froth * 3.0 + foul * 2.0) * 1.7 * f * wet * smoothstep(1.0, 0.93, r + 0.02);
            col += pow(max(dot(d, normalize(vec3(0.55, 0.62, -0.56))), 0.0), 220.0) * vec3(0.5, 0.7, 1.0) * 1.2 * wet;
            col += pow(max(dot(d, normalize(vec3(0.1, 0.55, 0.83))), 0.0), 120.0) * vec3(1.0, 0.68, 0.36) * 0.7 * wet;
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
    u.foul!.value = s.foul
    ;(u.colour!.value as THREE.Color).copy(s.colour)
  })
  return <mesh ref={mesh} geometry={disc} material={material} position={[at[0], 0, at[1]]} />
}

const dome = new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2)

/** Single bubbles that swell, hold for a moment and burst. */
export function Bubbles({ at, count, state, mirror }: { at: readonly [number, number]; count: number; state: () => BrewState; mirror: THREE.Texture }) {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const spot = useMemo(() => new THREE.Object3D(), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { colour: { value: new THREE.Color() }, foul: { value: 0 }, mirror: { value: mirror } },
        vertexShader: 'varying vec3 vN, vPlace; void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vPlace = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          uniform vec3 colour; uniform float foul; uniform sampler2D mirror; varying vec3 vN, vPlace;
          void main() {
            vec3 n = normalize(vN), v = normalize(cameraPosition - vPlace), d = reflect(-v, n);
            float rim = pow(1.0 - max(dot(n, v), 0.0), 2.2);
            vec3 room = textureLod(mirror, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5), 1.0).rgb;
            vec3 film = mix(mix(colour, vec3(0.80, 0.74, 0.64), 0.34), vec3(0.16, 0.16, 0.08), foul), under = mix(colour * 0.75, vec3(0.020, 0.018, 0.010), foul);
            vec3 col = mix(under, film, rim) * 0.85 + room * (0.06 + rim * 0.5);
            col += pow(max(dot(d, normalize(vec3(0.55, 0.62, -0.56))), 0.0), 60.0) * vec3(0.7, 0.85, 1.0) * 1.6;
            gl_FragColor = vec4(col, mix(0.30, 0.72, foul) + rim * mix(0.62, 0.28, foul));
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
        const pace = (0.35 + chance(i, 1) * 0.5 + s.boil * 0.75) * (1 - s.foul * 0.45)
        const turn = Math.floor(time * pace + chance(i, 2))
        const life = (time * pace + chance(i, 2)) % 1
        if (life > 0.93) continue
        const a = chance(i + turn * 57, 3) * Math.PI * 2
        const r = Math.sqrt(chance(i + turn * 57, 4)) * s.radius * 0.86
        const size = (0.006 + chance(i + turn * 31, 5) ** 2.4 * (0.022 + s.boil * 0.010 + s.foul * 0.020)) * Math.sqrt(Math.min(1, life / 0.7))
        spot.position.set(at[0] + Math.cos(a) * r, s.level + 0.001, at[1] + Math.sin(a) * r)
        spot.scale.set(size, size * 0.82, size)
        spot.updateMatrix()
        mesh.current.setMatrixAt(shown++, spot.matrix)
      }
    mesh.current.count = shown
    mesh.current.visible = shown > 0
    mesh.current.instanceMatrix.needsUpdate = true
    ;(material.uniforms.colour!.value as THREE.Color).copy(s.colour)
    material.uniforms.foul!.value = s.foul
  })
  return <instancedMesh ref={mesh} args={[dome, material, count]} frustumCulled={false} renderOrder={1} />
}
