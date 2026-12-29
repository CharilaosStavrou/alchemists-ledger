/** What the hour and the weather make of the square: sky light from above and from the side, sun, lamps, wet stone, mist, and how far the eye opens. */
import * as THREE from 'three'
import { hourOf } from '../../sim/day'
import { clamp, smooth } from '../../sim/maths'
import type { World } from '../../sim/weather'
import { flicker, glow as glow_ } from '../art/light'
import { art } from '../art/load'
import { useLoading } from '../art/progress'
import { beamNow } from '../sky/beam'
import type { Light } from '../sky/hours'
import { SKY, skyNow } from '../sky/sky'
import { wind } from '../sky/wind'
import baked from './light.json'
import { openAir } from './outdoor'
import { forgeAt } from './bram/mind'
import { inSmithy } from './underfoot'

const a = new THREE.Color()
const b = new THREE.Color()
const FORGE = new THREE.Color(1, 0.42, 0.15)
const LAMP = new THREE.Color(1, 0.56, 0.24)
const FLASH = new THREE.Color(0.55, 0.68, 1)
/** Nobody can play in the dark. A night outdoors is blue, and never less than this. */
const NIGHT = new THREE.Color(0.0200, 0.0320, 0.0600)
const lum = (c: THREE.Color): number => c.r * 0.3 + c.g * 0.5 + c.b * 0.2

/** `shade` is how far the eye has got used to the dark under the roof of the smithy, 0 to 1. */
export const airNow = { exposure: 1, forge: 0, furnace: 0, lamps: 0, shade: 0 }
/** How bright the sky is drawn: a clear one shines, and a storm hangs low. */
export const domeNow = { value: 1.12 }

/** Whoever steps under a roof on a bright day sees little at first, and then more. At night there is nothing to get used to. */
export function getUsedTo(x: number, z: number, dt: number): void {
  const goal = inSmithy(x, z)
  openAir.underRoof.value = goal
  airNow.shade += (goal - airNow.shade) * (1 - Math.exp(-1.6 * dt))
}

/** Sets every number that the surfaces of the square read. */
export function setAir(light: Light, world: World, flash: number, time: number, dt: number, calm: boolean): void {
  const { high, low, glow, bright, dull, haze, from, numbers } = light
  const { cloud, rain, mist, stars, lamps, thunder } = numbers
  const hour = hourOf(world.time)
  const o = openAir
  o.hour.value = hour
  o.airTime.value = time

  // From above comes the blue of the sky, or the grey of the clouds under it.
  o.skyTop.value.copy(high).multiplyScalar(0.86).add(a.copy(low).multiplyScalar(0.36)).lerp(b.copy(bright).lerp(dull, 0.45), cloud * 0.8)
  o.skySide.value.copy(low).multiplyScalar(0.33).add(a.copy(high).multiplyScalar(0.62)).add(a.copy(glow).multiplyScalar(0.07)).lerp(b.copy(bright).multiplyScalar(0.62), cloud * 0.8)
  // The eye gets used to blue shade and sees white walls white. Part of the colour is taken out here for it.
  for (const c of [o.skyTop.value, o.skySide.value]) c.lerp(b.setRGB(1, 1.02, 1.06).multiplyScalar(lum(c)), 0.42)
  const dark = Math.max(stars, 1 - smooth(lum(high), 0.02, 0.16))
  // Clouds hide the moon, but they also send back what light there is.
  o.skyTop.value.add(a.copy(NIGHT).multiplyScalar(dark * (1 + cloud * 0.35)))
  o.skySide.value.add(a.copy(NIGHT).multiplyScalar(dark * (0.66 + cloud * 0.3)))
  const sunny = o.sunLight.value
  // What the ground sends back up, and with it a little of the sun into the shade.
  o.skyBelow.value.copy(o.skyTop.value).multiplyScalar(0.20).add(a.copy(sunny).multiplyScalar(0.34 * Math.max(0.12, from.y))).multiply(b.setRGB(1, 0.92, 0.8))
  // Sunlit walls and stones send warmth into every shadow: that is why shade by day is never black.
  o.skySide.value.add(a.copy(sunny).multiplyScalar(0.075 + 0.105 * Math.max(0, from.y)))
  o.skyTop.value.add(a.copy(sunny).multiplyScalar(0.05))

  const k = calm ? 0 : 1
  airNow.forge = forgeAt(hour)
  o.coals.value = airNow.forge
  // Beside a bright day the same fire looks weaker.
  const day = smooth(lum(o.skyTop.value), 0.15, 0.9)
  o.forgeLight.value.copy(FORGE).multiplyScalar(1.75 * (1 - 0.68 * day) * airNow.forge * (1 + (flicker(time, 2) - 1) * k * 1.6))
  // The furnace is never let go out. At night it is only fed enough to keep the glass soft.
  airNow.furnace = 0.72 + 0.28 * smooth(hour, 6.8, 8) * (1 - smooth(hour, 18.6, 20.5))
  o.furnace.value = airNow.furnace
  o.furnaceLight.value.copy(FORGE).multiplyScalar(1.9 * (1 - 0.55 * day) * airNow.furnace * (1 + (flicker(time, 4) - 1) * k * 0.9))
  // In a storm by day somebody lights them as well.
  airNow.lamps = Math.max(smooth(hour, 18.9, 19.7), 1 - smooth(hour, 5.6, 6.3), lamps * 0.8 * smooth(rain, 0.5, 0.9))
  o.lampLight.value.copy(LAMP).multiplyScalar(airNow.lamps * 1.15 * (1 + (flicker(time, 7) - 1) * k * (0.7 + wind.gust)))
  o.flashLight.value.copy(FLASH).multiplyScalar(flash * 1.7)

  const [wet, pools] = [Math.max(world.damp, rain * 0.9), Math.max(smooth(world.damp, 0.25, 0.95), 0.16)]
  o.wet.value += (wet - o.wet.value) * (1 - Math.exp(-1.5 * dt))
  o.pools.value += (pools - o.pools.value) * (1 - Math.exp(-0.8 * dt))
  o.raining.value = rain
  o.mist.value = mist
  // Air shows the colour of the sky behind it.
  o.mistColour.value.copy(haze).lerp(a.copy(bright), cloud * 0.35).multiplyScalar(1 - rain * 0.34 - thunder * 0.16).add(a.copy(NIGHT).multiplyScalar(dark * 0.55)).add(a.copy(FLASH).multiplyScalar(flash * 0.3))

  // The pupil. Wide at night, narrow at noon, and it never quite makes up for the difference.
  const amount = lum(o.skyTop.value) * 0.62 + lum(o.skySide.value) * 0.36 + lum(sunny) * 0.42 * Math.max(0.04, from.y)
  airNow.exposure = clamp((1.34 + 0.16 * smooth(lum(sunny), 0.4, 2)) / Math.max(amount + 0.10, 0.05) ** 0.50, 0.6, 3.3) * (1 - rain * 0.08 - thunder * 0.10) * (1 + 0.95 * airNow.shade * smooth(amount, 0.12, 0.7))
  // A dull sky lights everything alike. So that a storm looks like one, its darks are made darker.
  glow_.glowDeep.value = Math.max(0.25 * smooth(lum(sunny), 0.5, 2), smooth(rain, 0.25, 0.9) * 0.95) * (1 - 0.7 * airNow.shade * (1 - dark))

  domeNow.value = 1.12 + 0.34 * smooth(lum(sunny), 0.5, 2) - 0.36 * thunder * (1 - dark)

  // People read the same sun as the stones.
  beamNow.beamLight.value.copy(sunny).multiplyScalar(1 / 0.62)
  beamNow.beamFrom.value.copy(from)
}

interface Mirror {
  gl: THREE.WebGLRenderer
  /** For puddles and glass, sharp enough to see a roof in. */
  sharp: THREE.WebGLRenderTarget
  /** The same, blurred step by step, for skin, cloth and iron. */
  environment: () => THREE.Texture
  redraw: (light: Light, force?: boolean) => void
  dispose: () => void
  /** Is it on the graphics card right now? */
  held: () => boolean
}
let made: Mirror | null = null
/** The square as shiny things see it: the houses from a baked picture, the sky as it is now. */
export const mirrorOf = (gl: THREE.WebGLRenderer): Mirror => (made ??= makeMirror(gl))
/** What it holds on the graphics card, for the ?fps display. The blurred steps are made by three.js, 768 x 1024 at half precision. */
export const mirrorBytes = (): number => (made?.held() ? (1024 * 512 + 512 * 256) * 8 * 1.33 + 768 * 1024 * 8 : 0)
/** For ?debug: the darkest and brightest value in it, and how many are not numbers. */
export function readMirror(): { least: number; most: number; broken: number } | null {
  if (!made) return null
  const { width, height } = made.sharp
  const data = new Uint16Array(width * height * 4)
  made.gl.readRenderTargetPixels(made.sharp, 0, 0, width, height, data)
  const all = Array.from(data, THREE.DataUtils.fromHalfFloat)
  return { least: Math.min(...all.filter(Number.isFinite).slice(0, 60000)), most: Math.max(...all.filter(Number.isFinite).slice(0, 60000)), broken: all.filter((n) => !Number.isFinite(n)).length }
}

function makeMirror(gl: THREE.WebGLRenderer): Mirror {
  const make = (w: number) => {
    const t = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false })
    t.texture.wrapS = THREE.RepeatWrapping
    t.texture.mapping = THREE.EquirectangularReflectionMapping
    return t
  }
  const [sharp, small] = [make(1024), make(512)]
  const material = new THREE.ShaderMaterial({
    uniforms: { ...skyNow, ...openAir, round: { value: useLoading.getState().village!.round }, top: { value: new THREE.Vector3(baked.probe.forge, baked.probe.sky, baked.probe.lamps) } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      ${SKY}
      uniform sampler2D round; uniform vec3 top, skyTop, skySide, forgeLight, lampLight, sunLight; varying vec2 v;
      void main() {
        float a = (v.x - 0.5) * 6.2831853, h = (v.y - 0.5) * 3.14159265;
        vec3 d = vec3(cos(a) * cos(h), sin(h), sin(a) * cos(h)); vec4 k = texture2D(round, v); k.rgb = k.rgb * k.rgb * k.rgb * top;
        vec3 houses = k.r * forgeLight * 1.6 + k.g * (skyTop * 0.6 + skySide * 0.6 + sunLight * 0.28) + k.b * lampLight;
        gl_FragColor = vec4(mix(skyAt(normalize(vec3(d.x, max(d.y, 0.0), d.z))), houses, k.a), 1.0);
      }`,
    depthTest: false,
    toneMapped: false,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new THREE.Scene().add(quad)
  const camera = new THREE.Camera()
  const maker = new THREE.PMREMGenerator(gl)
  let seen: THREE.WebGLRenderTarget | null = null
  const last = { room: new THREE.Color(), sky: new THREE.Color(), forge: 0 }
  const redraw = (light: Light, force = false) => {
    const { room, low, beam } = light
    const gone = Math.max(Math.abs(last.room.r - room.r), Math.abs(last.room.b - room.b)) / (Math.max(room.r, room.b) + 0.2) + Math.abs(last.sky.r - low.r) / (low.r + 0.05) + Math.abs(last.forge - (beam.r + airNow.lamps * 4)) / (beam.r + 4)
    if (!force && seen && gone < 0.10) return
    last.room.copy(room)
    last.sky.copy(low)
    last.forge = beam.r + airNow.lamps * 4
    const before = gl.getRenderTarget()
    for (const t of [sharp, small]) {
      gl.setRenderTarget(t)
      gl.render(scene, camera)
    }
    seen = maker.fromEquirectangular(small.texture, seen as THREE.WebGLCubeRenderTarget | null)
    gl.setRenderTarget(before)
  }
  return {
    gl,
    sharp,
    environment: () => seen!.texture,
    redraw,
    dispose: () => {
      for (const t of [sharp, small]) t.dispose()
      seen?.dispose()
      seen = null
      useLoading.getState().village?.round.dispose()
    },
    held: () => seen !== null,
  }
}

/** True once everything that the square needs is there. */
export const hasVillage = (): boolean => useLoading.getState().village !== null && art().pictures['cobble.colour'] !== undefined
