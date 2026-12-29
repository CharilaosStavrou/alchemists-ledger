/**
 * Straight light through the big window: a low sun in the evening, the moon late at night. It falls on the floor in the
 * shape of the window, and everything in its way throws a shadow, down to the lead between the panes.
 * Only what lies inside this one narrow beam is drawn into its map, and only while there is a beam.
 */
import * as THREE from 'three'
import type { Light } from './hours'

/** The opening of the big window: middle, and half its width and height, in metres. */
export const WINDOW = { x: -3.93, y: 1.86, z: 1.97, w: 0.545, h: 0.462 } as const
/** Things on this layer stop the light. */
export const BLOCKS = 1
/**
 * The simple bodies that throw the shadows are not seen themselves. three.js would draw them in the picture all the same, only
 * without colour. Here they lose all their corners for exactly that moment.
 */
export function onlyForShadows(mesh: THREE.Mesh): void {
  mesh.onBeforeRender = (_gl, _scene, camera, geometry) => {
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) geometry.drawRange.count = 0
  }
  mesh.onAfterRender = (_gl, _scene, _camera, geometry) => {
    geometry.drawRange.count = Infinity
  }
}
const SIZE = 1024
const HALF = 0.78
const LONG = 12

const eye = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0, LONG)
eye.layers.set(BLOCKS)
const depth = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType)
depth.compareFunction = THREE.LessEqualCompare
depth.magFilter = depth.minFilter = THREE.LinearFilter
const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: depth, generateMipmaps: false })
const plain = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
const HALVE = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

export const beamNow = {
  beamLight: { value: new THREE.Color(0, 0, 0) },
  beamFrom: { value: new THREE.Vector3(-1, 0.3, 0) },
  beamMap: { value: depth as THREE.Texture },
  beamView: { value: new THREE.Matrix4() },
}

/** A beam that comes in at the window at all: from the west, and from above. */
export const comesIn = (from: THREE.Vector3): number => THREE.MathUtils.smoothstep(-from.x, 0.25, 0.5) * THREE.MathUtils.smoothstep(from.y, 0.02, 0.09)

/** The map has to exist before the first material reads it, even if there is no beam yet. */
export const prepareBeam = (gl: THREE.WebGLRenderer): void => gl.initRenderTarget(target)

export function drawBeam(gl: THREE.WebGLRenderer, scene: THREE.Scene, { beam, from }: Light): void {
  const k = comesIn(from)
  beamNow.beamLight.value.copy(beam).multiplyScalar(k)
  if (k * Math.max(beam.r, beam.b) < 0.01) return void beamNow.beamLight.value.setRGB(0, 0, 0)
  beamNow.beamFrom.value.copy(from)
  eye.position.set(WINDOW.x, WINDOW.y, WINDOW.z).addScaledVector(from, 0.6)
  eye.lookAt(WINDOW.x, WINDOW.y, WINDOW.z)
  eye.updateMatrixWorld()
  beamNow.beamView.value.copy(HALVE).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
  const before = { target: gl.getRenderTarget(), material: scene.overrideMaterial, background: scene.background, shadows: gl.shadowMap.autoUpdate }
  scene.overrideMaterial = plain
  scene.background = null
  gl.shadowMap.autoUpdate = false
  gl.setRenderTarget(target)
  gl.clear()
  gl.render(scene, eye)
  gl.setRenderTarget(before.target)
  gl.shadowMap.autoUpdate = before.shadows
  scene.overrideMaterial = before.material
  scene.background = before.background
}

/** For the shader of every surface: how much of the beam arrives at a place in the room. Costs one comparison when there is none. */
export const BEAM = /* glsl */ `
uniform vec3 beamLight, beamFrom; uniform mat4 beamView;
#ifndef PLAIN_BEAM
  uniform highp sampler2DShadow beamMap;
#endif
float beamAt(vec3 at) {
  if (beamLight.r + beamLight.b <= 0.0) return 0.0;
  // Back along the light to the wall: did it come through the window?
  float back = (${WINDOW.x.toFixed(3)} - at.x) / min(beamFrom.x, -0.05);
  vec2 hit = abs((at + beamFrom * back).zy - vec2(${WINDOW.z.toFixed(3)}, ${WINDOW.y.toFixed(3)}));
  // The sun is a disc, so its edge blurs the farther the light has come.
  float soft = 0.004 + back * 0.0065;
  vec2 k = smoothstep(vec2(${WINDOW.w.toFixed(3)}, ${WINDOW.h.toFixed(3)}) + soft, vec2(${WINDOW.w.toFixed(3)}, ${WINDOW.h.toFixed(3)}) - soft, hit);
  float open = k.x * k.y;
  if (open <= 0.0 || back < 0.05) return 0.0;
  #ifdef PLAIN_BEAM
    vec2 lead = abs(fract(vec2(hit.x * 6.9 + hit.y * 6.9, hit.x * 6.9 - hit.y * 6.9)) - 0.5);
    float bars = smoothstep(0.0, 0.05 + back * 0.012, min(lead.x, lead.y));
    // The desk is the one large thing in the way.
    vec3 onDesk = at + beamFrom * ((0.80 - at.y) / max(beamFrom.y, 0.02));
    float desk = at.y < 0.78 && onDesk.x < -2.62 && onDesk.x > -3.75 && onDesk.z > 0.98 && onDesk.z < 2.96 ? 0.0 : 1.0;
    return open * mix(0.6, 1.0, bars) * desk;
  #else
    vec3 p = (beamView * vec4(at, 1.0)).xyz;
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, s = 0.0;
    for (int i = 0; i < 9; i++) {
      float r = sqrt((float(i) + 0.5) / 9.0), a = turn + float(i) * 2.399963;
      s += texture(beamMap, vec3(p.xy + vec2(cos(a), sin(a)) * r * soft * ${(0.62 / HALF).toFixed(3)}, p.z - 0.0016));
    }
    return open * s / 9.0;
  #endif
}`
