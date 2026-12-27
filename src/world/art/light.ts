/**
 * The light of the room. Three kinds, each from something you can see: the fire, the dusk in the windows, the candles.
 * What does not move has its light baked (art/bake.py), one channel for each kind, so all of it can still flicker.
 */
import * as THREE from 'three'
import { beamNow } from '../sky/beam'
import type { Light } from '../sky/hours'
import { breath, wind } from '../sky/wind'
import baked from './light.json'
import { art } from './load'

/** Colour and strength of each kind, on top of what was baked. The window changes with the hour, see src/world/sky. */
const FIRE = new THREE.Color(1, 0.44, 0.15).multiplyScalar(0.55)
const WINDOW = new THREE.Color(0.40, 0.58, 1).multiplyScalar(3.4)
const CANDLES = new THREE.Color(1, 0.62, 0.3).multiplyScalar(3.6)
/** Lightning in the window: cold, and never brighter than a grey afternoon. */
const FLASH = new THREE.Color(3.9, 4.8, 6.6)

/** Where the three kinds of light come from, for highlights and for the relief of stone and wood. */
export const FIRE_AT = new THREE.Vector3(0, 0.46, -1.35)
/** The small window beside the hearth, and the big one over the desk. */
export const WINDOWS_AT = [new THREE.Vector3(2.12, 1.8, -3.2), new THREE.Vector3(-3.95, 1.9, 1.97)]
const wicks = baked.candles as unknown as Record<string, [number, number, number][]>
/** Tips of all candles, for their flames. */
export const WICKS = Object.values(wicks).flat()
const scratch = new THREE.Vector3()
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
  /** How bright each group of candles burns at this moment, in the same order. */
  candleBreath: { value: Object.values(CANDLES_AT).map(() => 1) },
  /** Full daylight, 0 to 1: then the eye closes, shade is deeper, and places beside a window no longer burn out. */
  glowDeep: { value: 0 },
  ...beamNow,
}

export const flicker = (t: number, seed: number) => 1 + Math.sin(t * 8.3 + seed) * 0.045 + Math.sin(t * 19.7 + seed * 3) * 0.03 + Math.sin(t * 3.1 + seed) * 0.04

/** Each single flame, in the order of WICKS. */
export const flames = WICKS.map((at) => ({ at, burns: 1 }))
/** Which flames make up each group of candles. */
const groups = Object.values(CANDLES_AT).map((middle, _, all) => flames.filter(({ at }) => all.every((other) => middle === other || middle.distanceTo(scratch.set(...at)) <= other.distanceTo(scratch.set(...at)))))

/** Sets the strength of the fire (0 to about 1.3) and of every candle for this moment. */
export function setGlow(fire: number, t: number, calm: boolean): void {
  const k = calm ? 0 : 1
  // A gust makes the fire restless as well.
  glow.glowFire.value.copy(FIRE).multiplyScalar(fire * (1 + (flicker(t, 0) - 1) * k * (1 + wind.gust * 1.4)))
  flames.forEach((f, i) => (f.burns = breath(t, i, wind.gust, calm ? 0.12 : 1)))
  const each = glow.candleBreath.value
  groups.forEach((own, i) => (each[i] = own.length ? own.reduce((sum, f) => sum + f.burns, 0) / own.length : 1))
  // Whatever is far from every candle, and everything on Low, sees the mean of them all.
  glow.glowCandles.value.copy(CANDLES)
}

/** Lights for what moves, in the same strength as the baked ones: watts in Blender to candela here. */
export const LAMP = {
  fire: { colour: FIRE, power: 174 / (4 * Math.PI) },
  window: { colour: WINDOW, power: 46 / Math.PI },
  candle: { colour: CANDLES, power: 3.4 / (4 * Math.PI) },
  /** All candles of the chandelier together. */
  lamp: { colour: CANDLES, power: (5 * LAMP_CANDLES) / (4 * Math.PI) },
}

const sum = new THREE.Color()
/** What all the light in the room comes to once it has gone from wall to wall, as the bake measured it. */
export function average(into: THREE.AmbientLight): void {
  const [a, b, c] = baked.average
  into.color.copy(FIRE).multiplyScalar(a!).add(sum.copy(glow.glowWindow.value).multiplyScalar(b!)).add(sum.copy(CANDLES).multiplyScalar(c!))
  const strength = Math.max(into.color.r, into.color.g, into.color.b)
  into.color.multiplyScalar(1 / strength)
  into.intensity = strength * Math.PI
}

const mirrored = new THREE.Color()
/** Sets the light of the hour for the whole room. */
export function setDaylight(gl: THREE.WebGLRenderer, { room, numbers }: Light, flash: number): void {
  WINDOW.copy(room)
  glow.glowWindow.value.copy(room).add(sum.copy(FLASH).multiplyScalar(flash))
  gl.toneMappingExposure = numbers.eye
  glow.glowDeep.value = THREE.MathUtils.smoothstep(room.r * 0.3 + room.g * 0.5 + room.b * 0.2, 4.5, 11)
  // Reflections are redrawn when the window has changed enough for metal and glass to show it: every few seconds at most.
  const gone = Math.max(Math.abs(mirrored.r - room.r), Math.abs(mirrored.g - room.g), Math.abs(mirrored.b - room.b)) / (Math.max(room.r, room.g, room.b) + 0.2)
  if (!made || gone < 0.05) return
  mirrored.copy(room)
  made.redraw()
}

interface RoomSeen {
  environment: THREE.Texture
  mirror: THREE.Texture
  redraw: () => void
}
let made: RoomSeen | null = null
/** The room as metal, glass and liquid see it. */
export const roomSeen = (gl: THREE.WebGLRenderer): RoomSeen => (made ??= reflections(gl, art().probe))

/** Turns the three-channel view of the room into a real one, and that into reflections. */
function reflections(gl: THREE.WebGLRenderer, probe: THREE.Texture): RoomSeen {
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
  const camera = new THREE.Camera()
  const maker = new THREE.PMREMGenerator(gl)
  let seen: THREE.WebGLRenderTarget | null = null
  const redraw = () => {
    const before = gl.getRenderTarget()
    gl.setRenderTarget(target)
    gl.render(scene, camera)
    seen = maker.fromEquirectangular(target.texture, seen as THREE.WebGLCubeRenderTarget | null)
    gl.setRenderTarget(before)
  }
  redraw()
  return { environment: seen!.texture, mirror: target.texture, redraw }
}
