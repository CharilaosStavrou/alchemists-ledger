/**
 * What happens between the 3D room and the screen: contact shade, a slight glow round flames,
 * filmic tones and a little colour. Written for this game, as few passes as possible.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { glow } from './art/light'
import { DETAIL, useLevel } from './quality'

/**
 * A result that is not a number would spread through the glow into a white patch. Such a pixel is left out.
 * max comes first on purpose: graphics cards then answer with the other value.
 */
const SOUND = 'vec3 sound(vec3 c) { return isnan(c.r + c.g + c.b) ? vec3(0.0) : min(max(c, vec3(0.0)), vec3(60.0)); }'
const VERTEX = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const BLOOM_STEPS = 5

/** Darkens where things meet, by asking how much of the near surroundings stands in front of each point. */
const SHADE = /* glsl */ `
uniform highp sampler2D depth; uniform mat4 back; uniform vec2 pixel; uniform float reach; varying vec2 v;
// Always the middle of a pixel. On the border between two, rounding decides, and draws stripes at some window sizes.
vec2 middle(vec2 u) { return (floor(u / pixel + 0.02) + 0.5) * pixel; }
vec3 at(vec2 w) { vec2 u = middle(w); vec4 p = back * vec4(u * 2.0 - 1.0, texture2D(depth, u).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  vec2 here = middle(v);
  vec3 p = at(here);
  if (p.z < -14.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 r = at(here + vec2(pixel.x, 0.0)) - p, l = p - at(here - vec2(pixel.x, 0.0)), u = at(here + vec2(0.0, pixel.y)) - p, d = p - at(here - vec2(0.0, pixel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float size = reach / -p.z, dark = 0.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + 0.5) / 10.0, a = turn + float(i) * 2.399963;
    vec3 q = at(here + vec2(cos(a), sin(a) * pixel.y / pixel.x) * size * k) - p;
    float far = dot(q, q);
    dark += max(0.0, dot(q, n) - 0.008 + p.z * 0.0045) / (far + 0.0012) * smoothstep(0.06, 0.0, far) * 0.032;
  }
  gl_FragColor = vec4(clamp(1.0 - dark * 1.5, 0.25, 1.0), clamp(-p.z / 14.0, 0.0, 1.0), 0.0, 1.0);
}`

const SMOOTH = /* glsl */ `
uniform sampler2D from; uniform vec2 pixel; varying vec2 v;
void main() {
  vec2 mid = texture2D(from, v).rg; float sum = 0.0, all = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 s = texture2D(from, v + (vec2(float(x), float(y)) + 0.5) * pixel).rg;
    float k = max(0.0, 1.0 - abs(s.g - mid.g) * 260.0) + 0.001;
    sum += s.r * k; all += k;
  }
  gl_FragColor = vec4(sum / all, mid.g, 0.0, 1.0);
}`

/** Halves the picture. The first time, it keeps only what is brighter than the paper-white of the room. */
const SHRINK = /* glsl */ `
${SOUND}
uniform sampler2D from; uniform vec2 pixel; uniform float first; varying vec2 v;
vec3 take(vec2 o) { vec3 c = min(sound(texture2D(from, v + o * pixel).rgb), vec3(14.0)); if (first > 0.5) { float b = max(c.r, max(c.g, c.b)); c *= max(0.0, b - 1.15) / max(b, 0.001); } return c; }
void main() { gl_FragColor = vec4(take(vec2(0.0)) * 0.5 + (take(vec2(-1.0)) + take(vec2(1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, 1.0))) * 0.125, 1.0); }`

const GROW = /* glsl */ `
uniform sampler2D from; uniform vec2 pixel; varying vec2 v;
void main() {
  vec3 c = texture2D(from, v).rgb * 4.0;
  for (int i = 0; i < 4; i++) { float s = i < 2 ? -1.0 : 1.0; bool h = i == 0 || i == 2; c += texture2D(from, v + (h ? vec2(s, 0.0) : vec2(0.0, s)) * pixel).rgb * 2.0; }
  c += texture2D(from, v + pixel).rgb + texture2D(from, v - pixel).rgb + texture2D(from, v + vec2(pixel.x, -pixel.y)).rgb + texture2D(from, v + vec2(-pixel.x, pixel.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`

const FINISH = /* glsl */ `
${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', 'uniform float toneMappingExposure;')}
${SOUND}
uniform sampler2D room, shade, glow; uniform float shaded, time, deep; varying vec2 v;
void main() {
  vec3 c = sound(texture2D(room, v).rgb);
  float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (shaded > 0.5) c *= mix(texture2D(shade, v).r, 1.0, smoothstep(0.5, 1.6, bright));
  c += texture2D(glow, v).rgb * 0.085;
  c = AgXToneMapping(c);
  // Colour: a little more of it than the filmic curve leaves, cool in the shadows, warm in the light.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // By day there is more of both: otherwise so much white light would wash out the wood.
  c = max(mix(vec3(l), c, 1.2 + 0.10 * deep), 0.0);
  c = pow(c, vec3(1.03 + 0.17 * deep)) * (1.06 + 0.08 * deep);
  c = mix(c * vec3(0.93, 0.99, 1.12), c * vec3(1.03, 1.0, 0.96), smoothstep(0.0, 0.30, l));
  vec2 q = v - 0.5;
  c *= 1.0 - dot(q, q) * 0.55;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  // One grain of noise, so that slow gradients in the dark have no steps.
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(time) * 60.0, vec2(0.06711056, 0.00583715)))) - 0.5) / 200.0;
}`

/** Bytes the picture itself needs on the graphics card, for the ?fps display. */
export const picture = { bytes: 0 }

export function Picture() {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const { samples, shade } = DETAIL[useLevel()]

  const kit = useMemo(() => {
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more })
    const main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples })
    main.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    const plain = (type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
    const shades = [plain(THREE.UnsignedByteType), plain(THREE.UnsignedByteType)] as const
    const blooms = Array.from({ length: BLOOM_STEPS }, () => plain(THREE.HalfFloatType))
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
    quad.frustumCulled = false
    return {
      main,
      shades,
      blooms,
      quad,
      stage: new THREE.Scene().add(quad),
      eye: new THREE.Camera(),
      shade: pass(SHADE, { depth: { value: main.depthTexture }, back: { value: new THREE.Matrix4() }, pixel: { value: new THREE.Vector2() }, reach: { value: 0.2 } }),
      smooth: pass(SMOOTH, { from: { value: shades[0].texture }, pixel: { value: new THREE.Vector2() } }),
      shrink: pass(SHRINK, { from: { value: null }, pixel: { value: new THREE.Vector2() }, first: { value: 1 } }),
      grow: pass(GROW, { from: { value: null }, pixel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true }),
      finish: pass(FINISH, { room: { value: main.texture }, shade: { value: shades[1].texture }, glow: { value: blooms[0]!.texture }, shaded: { value: shade ? 1 : 0 }, toneMappingExposure: { value: 1 }, time: { value: 0 }, deep: glow.glowDeep }),
    }
  }, [samples, shade])

  useEffect(() => {
    const [w, h] = [Math.max(2, Math.floor(size.width * dpr)), Math.max(2, Math.floor(size.height * dpr))]
    kit.main.setSize(w, h)
    for (const t of kit.shades) t.setSize(w >> 1, h >> 1)
    kit.blooms.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    picture.bytes = w * h * 12 * (1 + samples) + (shade ? (w * h * 8) / 4 : 0) + w * h * 8 * 0.34
  }, [kit, size, dpr, samples, shade])

  useEffect(() => {
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
      picture.bytes = 0
      for (const t of [kit.main, ...kit.shades, ...kit.blooms]) t.dispose()
      for (const m of [kit.shade, kit.smooth, kit.shrink, kit.grow, kit.finish]) m.dispose()
      kit.quad.geometry.dispose()
    }
  }, [gl, kit])

  useFrame(({ clock }) => {
    gl.info.reset()
    const draw = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) => {
      kit.quad.material = material
      gl.setRenderTarget(to)
      gl.autoClear = clear
      gl.render(kit.stage, kit.eye)
      gl.autoClear = true
    }
    const pixelOf = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => (m.uniforms.pixel!.value as THREE.Vector2).set(1 / t.width, 1 / t.height)
    gl.setRenderTarget(kit.main)
    gl.render(scene, camera)

    if (shade) {
      ;(kit.shade.uniforms.back!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse)
      pixelOf(kit.shade, kit.main)
      kit.shade.uniforms.reach!.value = (0.25 * camera.projectionMatrix.elements[0]!) / 2
      draw(kit.shade, kit.shades[0])
      pixelOf(kit.smooth, kit.shades[0])
      draw(kit.smooth, kit.shades[1])
    }
    let from = kit.main
    kit.blooms.forEach((t, i) => {
      kit.shrink.uniforms.from!.value = from.texture
      kit.shrink.uniforms.first!.value = i === 0 ? 1 : 0
      pixelOf(kit.shrink, from)
      draw(kit.shrink, t)
      from = t
    })
    for (let i = BLOOM_STEPS - 1; i > 0; i--) {
      kit.grow.uniforms.from!.value = kit.blooms[i]!.texture
      pixelOf(kit.grow, kit.blooms[i]!)
      draw(kit.grow, kit.blooms[i - 1]!, false)
    }
    kit.finish.uniforms.toneMappingExposure!.value = gl.toneMappingExposure
    kit.finish.uniforms.time!.value = clock.elapsedTime
    draw(kit.finish, null)
  }, 1)
  return null
}
