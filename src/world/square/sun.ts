/**
 * Sun and moon in the open. What stands still throws its shadow into one large map, which is drawn again only when the sun has
 * turned a little: about three times a second while the clock runs. Whoever walks has a small, sharp map that follows him.
 */
import * as THREE from 'three'
import type { Light } from '../sky/hours'
import { BLOCKS } from '../sky/beam'
import { houseOf } from './plan'

/** The part of the square that throws and receives shadows, in metres round its middle. */
const MIDDLE = new THREE.Vector3(2.5, 0, 10.5)
const HALF = 22
const AWAY = 55
/** The same for the small map, round the alchemist. */
const NEAR = 3.4
const TURN = Math.cos((0.14 * Math.PI) / 180)

const mapOf = (size: number) => {
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.magFilter = depth.minFilter = THREE.LinearFilter
  return new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, generateMipmaps: false })
}
const eyeOf = (half: number) => new THREE.OrthographicCamera(-half, half, half, -half, 0, AWAY * 2)
const HALVE = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

/** Indoors both maps shrink to nearly nothing. They must exist, because the clothes of whoever goes in and out always name them. */
const TINY = 4
const FOLK = 1024
const world = { target: mapOf(TINY), eye: eyeOf(HALF), drawn: new THREE.Vector3(), size: 2048 }
const folk = { target: mapOf(TINY), eye: eyeOf(NEAR) }
folk.eye.layers.set(BLOCKS)
const plain = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })

/** The air between the eye and whatever is far: how thick the mist lies, how hard it rains, and its colour. People stand in it as houses do. */
export const haze = { mist: { value: 0 }, raining: { value: 0 }, mistColour: { value: new THREE.Color() }, /** 1 while the camera is under the roof of the smithy. */ underRoof: { value: 0 } }
const ROOF = houseOf('smithy')
const SHOPS = [houseOf('glassblower'), houseOf('tailor')]
const f = (n: number) => n.toFixed(2)
export const HAZE = /* glsl */ `
uniform float mist, raining, underRoof; uniform vec3 mistColour;
/** How much of something this far away the air has taken. */
float airBefore(float far, vec3 at) {
  float y = at.y;
  // Under the roof of the smithy the air is dry. Whoever looks in from outside has the rain before it, whoever stands inside has nothing.
  vec2 in_ = smoothstep(vec2(${f(ROOF.x0 - 0.6)}, ${f(ROOF.z0 - 0.3)}), vec2(${f(ROOF.x0)}, ${f(ROOF.z0 + 0.5)}), at.xz) * smoothstep(vec2(${f(ROOF.x1 + 0.3)}, ${f(ROOF.z1 + 0.4)}), vec2(${f(ROOF.x1 - 0.5)}, ${f(ROOF.z1)}), at.xz);
  far *= 1.0 - in_.x * in_.y * mix(0.45, 1.0, underRoof);
  // Into the open fronts of Tobias and Rowan no fog comes either. Only what lies between their walls counts, not the walls, nor what stands behind the house.
  if (at.y < 3.0) far *= 1.0 - 0.6 * max(${SHOPS.map((h) => `smoothstep(${f(h.x0 + 0.05)}, ${f(h.x0 + 0.5)}, at.x) * step(at.x, ${f(h.x1 - 0.4)}) * step(${f(h.z0 + 0.3)}, at.z) * step(at.z, ${f(h.z1 - 0.3)})`).join(', ')});
  // What is near stays clear, in every weather: rain and mist gather only behind it.
  float thick = raining * 0.013 * smoothstep(0.0, 1.0, (far - 9.0) / 16.0) + mist * mist * 0.030 * smoothstep(1.0, 9.0, far) * exp(-max(y, 0.0) * 0.16);
  return 1.0 - exp(-far * (0.0009 + thick));
}`

export const sunNow = {
  /** What falls on a surface that faces the sun, and where it comes from. */
  sunLight: { value: new THREE.Color(0, 0, 0) },
  sunFrom: { value: new THREE.Vector3(0, 1, 0) },
  sunMap: { value: world.target.depthTexture as THREE.Texture },
  sunView: { value: new THREE.Matrix4() },
  folkMap: { value: folk.target.depthTexture as THREE.Texture },
  folkView: { value: new THREE.Matrix4() },
}

/** Low gets by with a quarter of the points. */
export function setSunDetail(size: number): void {
  if (size === world.size) return
  world.size = size
  world.drawn.set(0, 0, 0)
}
/** Gives the memory of both maps back. They are drawn again when somebody goes out. */
export function forgetSun(gl: THREE.WebGLRenderer): void {
  for (const { target } of [world, folk]) {
    target.setSize(TINY, TINY)
    gl.initRenderTarget(target)
  }
  world.drawn.set(0, 0, 0)
}
/** Colour and depth, four bytes each. */
export const sunBytes = (): number => (world.target.width ** 2 + folk.target.width ** 2) * 8

function look(eye: THREE.OrthographicCamera, at: THREE.Vector3, from: THREE.Vector3, into: THREE.Matrix4): void {
  eye.position.copy(at).addScaledVector(from, AWAY)
  eye.lookAt(at)
  eye.updateMatrixWorld()
  into.copy(HALVE).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
}

const at = new THREE.Vector3()
/** `still` holds everything that stands still, `scene` the people. */
export function drawSun(gl: THREE.WebGLRenderer, scene: THREE.Scene, still: THREE.Scene, { beam, from }: Light, who: { x: number; z: number }, people: boolean): void {
  const strong = Math.max(beam.r, beam.g, beam.b)
  sunNow.sunFrom.value.copy(from)
  // Close to the horizon its light is gone before its shadows are longer than the square.
  sunNow.sunLight.value.copy(beam).multiplyScalar(0.105 * THREE.MathUtils.smoothstep(from.y, 0.01, 0.09))
  if (strong < 0.02) return void sunNow.sunLight.value.setRGB(0, 0, 0)
  const before = { target: gl.getRenderTarget(), material: scene.overrideMaterial, background: scene.background, environment: scene.environment, shadows: gl.shadowMap.autoUpdate }
  gl.shadowMap.autoUpdate = false
  if (world.target.width !== world.size) {
    world.target.setSize(world.size, world.size)
    folk.target.setSize(people ? FOLK : TINY, people ? FOLK : TINY)
    world.drawn.set(0, 0, 0)
  }
  if (world.drawn.dot(from) < TURN) {
    world.drawn.copy(from)
    look(world.eye, MIDDLE, from, sunNow.sunView.value)
    gl.setRenderTarget(world.target)
    gl.clear()
    gl.render(still, world.eye)
  }
  if (people) {
    look(folk.eye, at.set(who.x, 0.9, who.z), from, sunNow.folkView.value)
    scene.overrideMaterial = plain
    scene.background = null
    gl.setRenderTarget(folk.target)
    gl.clear()
    gl.render(scene, folk.eye)
  }
  scene.overrideMaterial = before.material
  scene.background = before.background
  gl.shadowMap.autoUpdate = before.shadows
  gl.setRenderTarget(before.target)
}

/** Points spread evenly over a disc. They are turned by another angle for every pixel, all of them at once: a sine and a cosine for each point would cost more than looking them up. */
const disc = (n: number, wide: number): string => `vec2[${n}](${Array.from({ length: n }, (_, i) => { const [r, a] = [Math.sqrt((i + 0.5) / n) * wide, i * 2.399963]; return `vec2(${(Math.cos(a) * r).toFixed(7)}, ${(Math.sin(a) * r).toFixed(7)})` }).join(', ')})`

/** How much of the sun arrives at a place, for every shader outdoors. Its disc makes the edge of a shadow softer than one point of the map. */
export const SUNSHINE = /* glsl */ `
uniform vec3 sunLight, sunFrom; uniform mat4 sunView, folkView;
uniform highp sampler2DShadow sunMap, folkMap;
#ifndef PLAIN
  const vec2 SUN_DISC[7] = ${disc(7, 0.05 / HALF)};
  const vec2 FOLK_DISC[5] = ${disc(5, 0.014 / NEAR)};
#endif
float sunAtPlace(vec3 at) {
  vec3 p = (sunView * vec4(at, 1.0)).xyz;
  vec2 rim = abs(p.xy - 0.5);
  if (max(rim.x, rim.y) > 0.499) return 1.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, s = 0.0;
  #ifdef PLAIN
    return texture(sunMap, vec3(p.xy, p.z - 0.0009));
  #else
    float c_ = cos(turn), s_ = sin(turn); mat2 spin = mat2(c_, s_, -s_, c_);
    // From fourteen metres on the soft edge is narrower than two pixels, and every second point is enough.
    vec3 off = at - cameraPosition; int step_ = dot(off, off) > 196.0 ? 2 : 1;
    // The three outermost first. Where they agree, as nearly everywhere, the others would say the same.
    for (int i = 4; i < 7; i++) s += texture(sunMap, vec3(p.xy + spin * SUN_DISC[i], p.z - 0.00055));
    if (s > 0.001 && s < 2.999 && step_ == 1) { for (int i = 0; i < 4; i++) s += texture(sunMap, vec3(p.xy + spin * SUN_DISC[i], p.z - 0.00055)); s /= 7.0; } else s /= 3.0;
    vec3 q = (folkView * vec4(at, 1.0)).xyz;
    rim = abs(q.xy - 0.5);
    if (s > 0.0 && max(rim.x, rim.y) < 0.49) {
      float f = 0.0;
      for (int i = 2; i < 5; i++) f += texture(folkMap, vec3(q.xy + spin * FOLK_DISC[i], q.z - 0.00012));
      if (f > 0.001 && f < 2.999) { for (int i = 0; i < 2; i++) f += texture(folkMap, vec3(q.xy + spin * FOLK_DISC[i], q.z - 0.00012)); f /= 5.0; } else f /= 3.0;
      s *= f;
    }
    return s;
  #endif
}`
