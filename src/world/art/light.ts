/**
 * The light of the room. Three kinds, each from something you can see: the fire, the dusk in the windows, the candles.
 * What does not move has its light baked (art/bake.py), one channel for each kind, so all of it can still flicker.
 */
import * as THREE from 'three'
import baked from './light.json'
import { art } from './load'

/** Colour and strength of each kind, on top of what was baked. */
const FIRE = new THREE.Color(1, 0.44, 0.15).multiplyScalar(0.55)
const WINDOW = new THREE.Color(0.40, 0.58, 1).multiplyScalar(3.4)
const CANDLES = new THREE.Color(1, 0.62, 0.3).multiplyScalar(3.6)

export const EXPOSURE = 1.7

/** Where the three kinds of light come from, for highlights and for the relief of stone and wood. */
export const FIRE_AT = new THREE.Vector3(0, 0.46, -1.35)
/** The small window beside the hearth, and the big one over the desk. */
export const WINDOWS_AT = [new THREE.Vector3(2.12, 1.8, -3.2), new THREE.Vector3(-3.95, 1.9, 1.97)]
const wicks = baked.candles as unknown as Record<string, [number, number, number][]>
/** Tips of all candles, for their flames. */
export const WICKS = Object.values(wicks).flat()
const middle = (at: [number, number, number][]) => at.reduce((v, [x, y, z]) => v.add(new THREE.Vector3(x, y + 0.03, z).divideScalar(at.length)), new THREE.Vector3())
/** One place for each group of candles, and how many burn there. */
export const CANDLES_AT = {
  lamp: middle(wicks.lamp!),
  mantel: middle(wicks.mantel!),
  bench: middle([wicks.bench![1]!]),
  table: middle([wicks.bench![0]!]),
  desk: middle(wicks.desk!),
  bottles: middle(wicks.bottles!),
}
const LAMP_CANDLES = wicks.lamp!.length

/** The numbers every surface reads. One object, shared by all materials. */
export const glow = {
  bakeTop: { value: new THREE.Vector3(baked.top.fire, baked.top.window, baked.top.candles) },
  glowFire: { value: FIRE.clone() },
  glowWindow: { value: WINDOW.clone() },
  glowCandles: { value: CANDLES.clone() },
  fireAt: { value: FIRE_AT },
  windowAt: { value: WINDOWS_AT },
  // The chandelier comes first: the shader gives it the weight of all its candles.
  candleAt: { value: Object.values(CANDLES_AT) },
}

export const flicker = (t: number, seed: number) => 1 + Math.sin(t * 8.3 + seed) * 0.045 + Math.sin(t * 19.7 + seed * 3) * 0.03 + Math.sin(t * 3.1 + seed) * 0.04

/** Sets the strength of the fire (0 to about 1.3) for this moment. */
export function setGlow(fire: number, t: number, calm: boolean): void {
  const k = calm ? 0 : 1
  glow.glowFire.value.copy(FIRE).multiplyScalar(fire * (1 + (flicker(t, 0) - 1) * k))
  glow.glowCandles.value.copy(CANDLES).multiplyScalar(1 + (flicker(t * 0.8, 7) - 1) * 0.5 * k)
}

/** Lights for what moves, in the same strength as the baked ones: watts in Blender to candela here. */
export const LAMP = {
  fire: { colour: FIRE, power: 174 / (4 * Math.PI) },
  window: { colour: WINDOW, power: 46 / Math.PI },
  candle: { colour: CANDLES, power: 3.4 / (4 * Math.PI) },
  /** All candles of the chandelier together. */
  lamp: { colour: CANDLES, power: (5 * LAMP_CANDLES) / (4 * Math.PI) },
}

/** What all the light in the room comes to once it has gone from wall to wall, as the bake measured it. */
export const AVERAGE = (() => {
  const [a, b, c] = baked.average
  const colour = FIRE.clone().multiplyScalar(a!).add(WINDOW.clone().multiplyScalar(b!)).add(CANDLES.clone().multiplyScalar(c!))
  const strength = Math.max(colour.r, colour.g, colour.b)
  return { colour: colour.multiplyScalar(1 / strength), strength: strength * Math.PI }
})()

let made: { environment: THREE.Texture; mirror: THREE.Texture } | null = null
/** The room as metal, glass and liquid see it. Made once. */
export const roomSeen = (gl: THREE.WebGLRenderer) => (made ??= reflections(gl, art().probe))

/** Turns the three-channel view of the room into a real one, and that into reflections. */
function reflections(gl: THREE.WebGLRenderer, probe: THREE.Texture): { environment: THREE.Texture; mirror: THREE.Texture } {
  const target = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false })
  target.texture.wrapS = THREE.RepeatWrapping
  target.texture.mapping = THREE.EquirectangularReflectionMapping
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { probe: { value: probe }, top: { value: new THREE.Vector3(baked.probe.fire, baked.probe.window, baked.probe.candles) }, a: { value: FIRE.clone().multiplyScalar(0.85) }, b: { value: WINDOW }, c: { value: CANDLES } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D probe; uniform vec3 top, a, b, c; varying vec2 v; void main() { vec3 k = texture2D(probe, v).rgb; k = k * k * k * top; gl_FragColor = vec4(k.r * a + k.g * b + k.b * c, 1.0); }',
      depthTest: false,
      toneMapped: false,
    }),
  )
  const scene = new THREE.Scene().add(quad)
  quad.frustumCulled = false
  const before = gl.getRenderTarget()
  gl.setRenderTarget(target)
  gl.render(scene, new THREE.Camera())
  gl.setRenderTarget(before)
  const maker = new THREE.PMREMGenerator(gl)
  const environment = maker.fromEquirectangular(target.texture).texture
  maker.dispose()
  quad.material.dispose()
  quad.geometry.dispose()
  return { environment, mirror: target.texture }
}
