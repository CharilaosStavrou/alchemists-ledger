/** Real materials: colour, relief, roughness and shade from pictures, and light that was baked in Blender. */
import * as THREE from 'three'
import type { Level } from '../quality'
import { BEAM } from '../sky/beam'
import { STILL } from '../layout'
import { SWAY, windNow } from '../sky/wind'
import { HAZE, haze, SUNSHINE, sunNow } from '../square/sun'
import { glow } from './light'
import { art } from './load'

interface Look {
  /** Which set of pictures to use, when it is not the name itself. */
  set?: string
  /** Whose weave it has, when only the colour is its own. */
  weave?: string
  rough?: number
  relief?: number
  shine?: number
}

const LOOKS: Record<string, Look> = {
  stone: { relief: 1.1 },
  mortar: { set: 'plaster' },
  floor: { rough: 0.86, relief: 0.8 },
  table: { rough: 0.82 },
  timber: { relief: 1.2 },
  iron: { rough: 0.95 },
  wax: { set: 'clay', rough: 0.9, relief: 0.5 },
  bark: { relief: 1.5 },
  leather: { rough: 0.8 },
  sackcloth: { relief: 0.4 },
  apron: { rough: 1, relief: 0.9 },
  cloak: { rough: 1, relief: 0.7 },
  rug: { relief: 0.8 },
  ledger: { relief: 0.9 },
  liquid: { rough: 0.1 },
  skin: { relief: 0.45 },
  smithskin: { relief: 0.8 },
  smithhide: { relief: 1 },
  elsaskin: { relief: 0.7 },
  martaskin: { relief: 0.8 },
  bleached: { weave: 'linen' },
  robe: { relief: 0.8 },
}

const pictures = (name: string) => {
  const p = art().pictures
  const set = LOOKS[name]?.set ?? name
  const weave = LOOKS[name]?.weave ?? set
  return { map: p[`${set}.colour`] ?? p[`${set}.alpha`] ?? null, normalMap: p[`${weave}.normal`] ?? null, surface: p[`${weave}.surface`] ?? null }
}

const METAL_ON_LOW: Record<string, string> = { iron: '#7d7672', copper: '#b98f7c' }

/** Pictures with holes: leaves are cut out, webs and stains lie over what is behind them. */
const CLEAR = ['web', 'stain']
const cut = (name: string) => name === 'herbs' || CLEAR.includes(name)

/** Where the light of the windows and of the candles mostly comes from. Blended, so that no line shows where one takes over from another. */
const NEAREST = /* glsl */ `
uniform vec3 windowAt[2], candleAt[6];
vec3 nearestWindow(vec3 at) {
  vec3 a = windowAt[0] - at, b = windowAt[1] - at;
  // The big window reaches further.
  float p = 1.0 / (dot(a, a) * 1.7), q = 1.0 / dot(b, b);
  return a * p * p * sqrt(p) + b * q * q * sqrt(q);
}
uniform float candleBreath[6];
/** xyz is the way to the candles that count here, w how bright they burn at this moment. */
vec4 nearestCandle(vec3 at) {
  vec3 c = candleAt[0] - at;
  // The first is the chandelier: six candles in one.
  float w = 1.0 / (dot(c, c) * 0.14 + 0.002), all = w * w, burn = all * candleBreath[0];
  vec3 sum = c * w * w * sqrt(w);
  for (int i = 1; i < 6; i++) { c = candleAt[i] - at; w = 1.0 / (dot(c, c) + 0.002); sum += c * w * w * sqrt(w); all += w * w; burn += w * w * candleBreath[i]; }
  return vec4(sum, burn / all);
}`

const BAKED_VERTEX = /* glsl */ `
#ifdef LIGHT_MAP
  attribute vec2 uv1;
  centroid varying vec2 vBake;
#else
  attribute vec4 _light;
  centroid varying vec3 vBake;
#endif
varying vec3 vPlace;
// Where window light and candle light come from is worked out for each point, and is smooth between them.
#ifdef STANDARD
  varying vec3 vWindow;
  varying vec4 vCandle;
#endif
${NEAREST}`

const PLACED = /* glsl */ `#include <project_vertex>
  vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #ifdef SWAYS
    vPlace += swayOf(vPlace); mvPosition = viewMatrix * vec4(vPlace, 1.0); gl_Position = projectionMatrix * mvPosition;
  #endif
  #ifdef STANDARD
    vWindow = normalize(nearestWindow(vPlace)); vCandle = nearestCandle(vPlace); vCandle.xyz = normalize(vCandle.xyz);
  #endif`

/** What hangs, and moves in the wind. */
const SWAYS: Record<string, Record<string, ''>> = { herbs: { SWAYS: '' }, wool: { SWAYS: '', CLOAK: '' } }

const BAKED_PARS = /* glsl */ `
#ifdef LIGHT_MAP
  centroid varying vec2 vBake;
  uniform sampler2D bakeMap;
#else
  centroid varying vec3 vBake;
#endif
varying vec3 vPlace;
uniform vec3 bakeTop, glowFire, glowWindow, glowCandles, fireAt; uniform float glowDeep;
#ifdef STANDARD
  varying vec3 vWindow;
  varying vec4 vCandle;
#endif
#ifdef WAX
  uniform vec3 candleAt[6];
#endif
${BEAM}
vec3 bakedLight() {
  #ifdef LIGHT_MAP
    vec3 k = texture2D(bakeMap, vBake).rgb;
  #else
    vec3 k = clamp(vBake, 0.0, 1.0);
  #endif
  k = k * k * k * bakeTop;
  // Right beside a window the eye would adapt. Here the light is held back instead.
  k /= 1.0 + k * vec3(0.05, 0.55, 0.12);
  // By day the light falls off more steeply into the room, and is held back more where it is strongest.
  float far = k.g / 0.075;
  k.g *= pow(max(far, 0.0001), glowDeep * mix(0.30, -0.30, smoothstep(0.25, 2.6, far)));
  return k;
}`

/** Highlights and relief for one baked light. The bake knows how much light arrives, this knows from where. */
const BAKED_LIGHT = /* glsl */ `
float reliefOf(vec3 n, vec3 flat_, vec3 l) {
  float straight = dot(flat_, l);
  float k = saturate(straight * 2.0 + 0.25);
  return mix(1.0 + dot(n - flat_, l) * 0.6, max(dot(n, l) + 0.3, 0.0) / max(straight + 0.3, 0.4), k * 0.8);
}
vec3 shineOf(vec3 n, vec3 flat_, vec3 v, vec3 l, float arrives, vec3 f0, float rough) {
  vec3 h = normalize(l + v);
  float nl = saturate(dot(n, l)), nv = saturate(dot(n, v)) + 0.02, nh = saturate(dot(n, h)), a = rough * rough;
  float d = nh * nh * (a * a - 1.0) + 1.0;
  float spread = a * a / (d * d);
  float mask = 0.25 / (mix(nl, 1.0, a * 0.5) * mix(nv, 1.0, a * 0.5));
  return (f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - saturate(dot(v, h)), 5.0)) * min(spread * mask, 40.0) * nl * arrives / max(dot(flat_, l), 0.3);
}`

const SHADE = /* glsl */ `
#if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
  /**
   * Sixteen soft samples of what stands in the light: only things that move are in this map.
   * Nearly everywhere nothing does. The four outermost samples find that out, and the other twelve are saved.
   */
  float shadeOf(sampler2DShadow map, vec4 at, float size, float wide) {
    vec3 p = at.xyz / at.w;
    if (at.w <= 0.0 || p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    float s = 0.0;
    for (int i = 15; i >= 0; i--) {
      if (i == 11 && s > 3.99) return 1.0;
      float r = sqrt((float(i) + 0.5) / 16.0), a = float(i) * 2.399963;
      s += texture(map, vec3(p.xy + vec2(cos(a), sin(a)) * r * wide / size, p.z - 0.0012));
    }
    return s / 16.0;
  }
#endif`

const BAKED_BODY = /* glsl */ `
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = normalize(vViewPosition);
vec3 geometryClearcoatNormal = vec3(0.0);
vec3 lit = bakedLight();
// Each pool of candlelight flickers with its own flame.
lit.b *= vCandle.w;
#ifdef SURFACE_MAP
  float ao = mix(1.0, surfaceTexel.r, 0.6);
  lit *= ao;
#endif
#if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
  if (receiveShadow) {
    lit.r *= mix(0.3, 1.0, shadeOf(spotShadowMap[0], vSpotLightCoord[0], 1024.0, 9.0));
    #if NUM_SPOT_LIGHT_SHADOWS > 1
      lit.g *= mix(0.45, 1.0, shadeOf(spotShadowMap[1], vSpotLightCoord[1], 512.0, 7.0));
    #endif
  }
#endif
vec3 nW = inverseTransformDirection(normal, viewMatrix), nF = inverseTransformDirection(nonPerturbedNormal, viewMatrix), vW = normalize(cameraPosition - vPlace);
vec3 toFire = normalize(fireAt - vPlace), toWindow = normalize(vWindow), toCandle = normalize(vCandle.xyz);
vec3 all_ = lit.r * glowFire * reliefOf(nW, nF, toFire) + lit.g * glowWindow * reliefOf(nW, nF, toWindow) + lit.b * glowCandles * reliefOf(nW, nF, toCandle);
float beam_ = beamAt(vPlace);
if (beam_ > 0.0) all_ += beamLight * beam_ * max(dot(nW, beamFrom), 0.0) * step(0.0, dot(nF, beamFrom));
reflectedLight.indirectDiffuse = material.diffuseContribution * all_;
vec3 f0 = mix(vec3(0.04), material.diffuseColor, material.metalness);
// A whole bright sky mirrored in rough wood lies over it like milk. By day most of that is left out.
float dry = 1.0 - 0.8 * glowDeep * smoothstep(0.3, 0.6, material.roughness);
reflectedLight.directSpecular = shineOf(nW, nF, vW, toFire, lit.r, f0, material.roughness) * glowFire + shineOf(nW, nF, vW, toWindow, lit.g, f0, material.roughness) * glowWindow * dry + shineOf(nW, nF, vW, toCandle, lit.b, f0, material.roughness) * glowCandles;
#ifdef USE_ENVMAP
  // Reflections are seen from the hearth. In dark corners they must be dark as well.
  float here = saturate(dot(all_, vec3(0.3, 0.5, 0.2)) * 7.0 + 0.04);
  reflectedLight.indirectSpecular = getIBLRadiance(geometryViewDir, normal, material.roughness) * EnvironmentBRDF(normal, geometryViewDir, f0, 1.0, material.roughness) * here * dry;
#endif
#ifdef WAX
  // Wax glows from inside, near the flame.
  float deep = 0.0;
  for (int i = 0; i < 6; i++) deep += exp(-max(0.0, distance(vPlace * vec3(1.0, 0.75, 1.0), (candleAt[i] - vec3(0.0, 0.02, 0.0)) * vec3(1.0, 0.75, 1.0)) - 0.012) * 30.0);
  totalEmissiveRadiance += diffuseColor.rgb * glowCandles * deep * 0.5;
#endif`

/** The red, green and blue of one picture hold shade, roughness and metal, so three would read it three times. Once is enough. */
function oneSurfaceRead(fragment: string): string {
  return fragment
    .replace('#include <roughnessmap_fragment>', '#ifdef SURFACE_MAP\n vec4 surfaceTexel = texture2D(surfaceMap, vMapUv);\n float roughnessFactor = roughness * surfaceTexel.g;\n #else\n float roughnessFactor = roughness;\n #endif')
    .replace('#include <metalnessmap_fragment>', '#ifdef SURFACE_MAP\n float metalnessFactor = surfaceTexel.b;\n #else\n float metalnessFactor = metalness;\n #endif')
    .replace('void main() {', 'uniform sampler2D surfaceMap;\nvoid main() {')
}

/** A surface that never moves: its light comes from the bake. */
export function bakedMaterial(name: string, mapped: boolean, level: Level): THREE.Material {
  const { map, normalMap, surface } = pictures(name)
  const look = LOOKS[name] ?? {}
  const uniforms: Record<string, THREE.IUniform> = { ...glow, windNow, bakeMap: { value: art().pictures['room.light'] }, surfaceMap: { value: surface } }
  // A liquid swallows light: seen from outside it is darker than a thin layer of it.
  const common = { map, vertexColors: true, ...(name === 'liquid' ? { color: '#a8a8a8' } : {}), ...(cut(name) ? { side: THREE.DoubleSide, ...(CLEAR.includes(name) ? { transparent: true, depthWrite: false } : { alphaTest: 0.45 }) } : {}) }
  if (level === 'low') {
    const m = new THREE.MeshBasicMaterial(common)
    // Without reflections bare metal would look like clay. Darker is nearer to the truth.
    const metal = METAL_ON_LOW[name]
    if (metal) m.color.set(metal)
    m.defines = { PLAIN_BEAM: '', ...(mapped ? { LIGHT_MAP: '' } : {}), ...SWAYS[name] }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader.replace('void main() {', `${BAKED_VERTEX}\n${name in SWAYS ? SWAY : ''}\nvoid main() {\n vBake = ${mapped ? 'uv1' : '_light.rgb'};`).replace('#include <project_vertex>', PLACED)
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `${BAKED_PARS}\nvoid main() {`)
        .replace('#include <opaque_fragment>', 'vec3 lit = bakedLight(); outgoingLight = diffuseColor.rgb * (lit.r * glowFire + lit.g * glowWindow + lit.b * glowCandles + beamLight * beamAt(vPlace) * max(dot(normalize(cross(dFdx(vPlace), dFdy(vPlace))), beamFrom), 0.0));\n#include <opaque_fragment>')
    }
    m.customProgramCacheKey = () => `baked-low-${mapped}-${name in SWAYS ? name : ''}`
    if (name === 'copper') withoutHead(m)
    return m
  }
  const m = new THREE.MeshStandardMaterial({ ...common, normalMap, roughness: look.rough ?? 1, metalness: 0 })
  m.normalScale.setScalar(look.relief ?? 1)
  m.defines = { ...m.defines, ...(mapped ? { LIGHT_MAP: '' } : {}), ...(surface ? { SURFACE_MAP: '' } : {}), ...(name === 'wax' ? { WAX: '' } : {}), ...SWAYS[name] }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('void main() {', `${BAKED_VERTEX}\n${name in SWAYS ? SWAY : ''}\nvoid main() {\n vBake = ${mapped ? 'uv1' : '_light.rgb'};`).replace('#include <project_vertex>', PLACED)
    s.fragmentShader = oneSurfaceRead(s.fragmentShader)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${BAKED_PARS}\n${BAKED_LIGHT}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADE}`)
      .replace('#include <lights_fragment_begin>', BAKED_BODY)
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', '')
  }
  m.customProgramCacheKey = () => `baked-${mapped}-${surface !== null}-${name === 'wax' || name in SWAYS ? name : ''}`
  if (name === 'copper') withoutHead(m)
  return m
}
/** 1 as soon as the still has its head of glass. Then the one of copper, which is part of the room, is not drawn. */
export const glassHead = { value: 0 }
function withoutHead(m: THREE.Material): void {
  also(m, 'headless', (s) => {
    s.uniforms.glassHead = glassHead
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float glassHead;\nvoid main() {\n if (glassHead > 0.5 && vPlace.y > ${(STILL[1] + 0.585).toFixed(3)} && vPlace.y < ${(STILL[1] + 0.9).toFixed(3)} && distance(vPlace.xz, vec2(${STILL[0].toFixed(3)}, ${STILL[2].toFixed(3)})) < 0.138) discard;`)
  })
}

/**
 * The eye corrects for coloured light: green wool stays green beside a fire and at a blue window.
 * So on what a person wears only a little of the light's own colour is kept.
 * It also adapts to the dark. In shade, what comes back from the walls counts for more, and in full light for no more than it is.
 */
/** How much of the light's own colour stays on people: nearly none indoors, more outside, where fire and sky stand side by side. */
export const tinge = { value: 0.05 }
const constant = (own: string) => /* glsl */ `
  vec3 fell = reflectedLight.directDiffuse / max(${own}, vec3(0.004));
  vec3 around_ = reflectedLight.indirectDiffuse / max(${own}, vec3(0.004));
  float full = dot(fell, vec3(0.36, 0.50, 0.14));
  fell = mix(vec3(full) * vec3(1.04, 1.0, 0.84), fell, tinge);
  // In the full sun it closes a little, or green wool would be white there.
  fell /= 1.0 + max(full - 1.0, 0.0) * 0.5;
  // The picture as a whole is graded cool in the dark (Picture.tsx). Here that is taken back.
  around_ = mix(vec3(dot(around_, vec3(0.36, 0.50, 0.14))) * vec3(1.07, 1.0, 0.86), around_, tinge * 0.4);
  // In the dark they are lifted a little, so that one always finds them. Outdoors less than indoors, or they would seem to shine.
  around_ *= 1.0 + (3.4 - 3.6 * tinge) * (1.0 - smoothstep(0.0, 0.3, dot(fell + around_, vec3(0.36, 0.50, 0.14))));
  reflectedLight.directDiffuse = fell * ${own};
  reflectedLight.indirectDiffuse = around_ * ${own};`

type Shader = THREE.WebGLProgramParametersWithUniforms
/** Adds one more change to the shader of a material, after those it has already. */
export function also(m: THREE.Material, name: string, change: (s: Shader) => void): void {
  const [before, key] = [m.onBeforeCompile, m.customProgramCacheKey()]
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl)
    change(s)
  }
  m.customProgramCacheKey = () => `${key}|${name}`
}

/** 1 while he is outside: then sun and shadow come from src/world/square/sun.ts, and no longer through the window. */
export const inTheOpen = { value: 0 }

/** How strongly the sun lights what moves, next to the floor it falls on. */
const SUN_POWER = Math.PI * 0.62

/**
 * The beam of the sun or the moon on something that moves. It reads the same map as the floor, and stands in that map
 * itself. A fold of cloth is finer than that map. On the side of the wearer that is turned away from the sun, single
 * folds would still catch the light, as white threads. So clothes also ask on which side of the wearer they are.
 */
export function sunlit(m: THREE.Material, wearer?: THREE.IUniform<THREE.Vector3>): void {
  also(m, wearer ? 'sunlit-worn' : 'sunlit', (s) => {
    if (wearer) s.uniforms.wearer = wearer
    Object.assign(s.uniforms, { beamLight: glow.beamLight, beamFrom: glow.beamFrom, beamMap: glow.beamMap, beamView: glow.beamView, ...sunNow, ...haze, inTheOpen })
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vBeam;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vBeam = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vBeam;${wearer ? ' uniform vec3 wearer;' : ''} uniform float inTheOpen;\n${BEAM}\n${HAZE}\n${SUNSHINE}\nfloat arrives(vec3 at) { return inTheOpen > 0.5 ? sunAtPlace(at) : beamAt(at); }\nvoid main() {`).replace(
      '#include <lights_fragment_begin>',
      /* glsl */ `#include <lights_fragment_begin>
      {
        vec3 toSun = geometryNormal, sunAt = normalize((viewMatrix * vec4(beamFrom, 0.0)).xyz);
        float falls = beamLight.r + beamLight.b;
        ${wearer ? 'vec3 round_ = normalize(vec3(vBeam.x - wearer.x, 1e-4, vBeam.z - wearer.z)); falls *= smoothstep(0.16, 0.70, dot(round_.xz, normalize(beamFrom.xz))); toSun = normalize(toSun + (viewMatrix * vec4(round_, 0.0)).xyz * 0.7);' : ''}
        // The shadow is only looked up where there is light to lose. A little off the skin, because what throws it is a simpler shape than what is seen.
        if (falls > 0.0 && dot(toSun, sunAt) > 0.0) falls = min(falls / (beamLight.r + beamLight.b), 1.0) * arrives(vBeam + inverseTransformDirection(nonPerturbedNormal, viewMatrix) * 0.022 + beamFrom * 0.018);
        else falls = 0.0;
        if (falls > 0.0) {
          directLight.color = beamLight * falls * ${SUN_POWER.toFixed(4)};
          directLight.direction = sunAt;
          directLight.visible = true;
          vec3 shine = reflectedLight.directSpecular;
          RE_Direct(directLight, geometryPosition, toSun, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          // Wool and leather do not mirror the sun, or they would be grey in it.
          reflectedLight.directSpecular = shine + (reflectedLight.directSpecular - shine) * mix(1.0, 0.10, smoothstep(0.35, 0.8, material.roughness));
        }
      }`,
    ).replace('#include <opaque_fragment>', 'if (inTheOpen > 0.5) outgoingLight = mix(outgoingLight, mistColour, airBefore(length(vViewPosition), vBeam));\n#include <opaque_fragment>')
  })
}

/** Hair that is modelled with the light of the whole head on every strand (rounded() in art/people.py). It has no front and no back. */
const ROUNDED = new Set(['smithhair', 'womanhair'])
const ONE_SIDED = THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')

/**
 * A surface that moves: lit by the lamps of the scene, with the same pictures. `worn` is for people, and for the Ledger.
 * `shelter` says how much of the sky arrives where somebody stands: 1 in the open, less under a roof.
 */
export function movingMaterial(name: string, level: Level, more: THREE.MeshStandardMaterialParameters = {}, embers?: THREE.IUniform<number>, worn = false, wearer?: THREE.IUniform<THREE.Vector3>, shelter?: THREE.IUniform<number>): THREE.Material {
  const { map, normalMap, surface } = pictures(name)
  const look = LOOKS[name] ?? {}
  if (level === 'low') {
    const plain = new THREE.MeshLambertMaterial({ map, vertexColors: true, ...(worn && more.color ? { color: more.color } : {}), ...(more.alphaTest ? { alphaTest: more.alphaTest } : {}), ...(more.transparent ? { transparent: true, depthWrite: false } : {}), side: more.side ?? THREE.FrontSide })
    if (worn) {
      plain.onBeforeCompile = (s) => {
        s.uniforms.tinge = tinge
        if (ROUNDED.has(name)) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', ONE_SIDED)
        s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float tinge;\nvoid main() {').replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${constant('material.diffuseColor')}`)
      }
      plain.customProgramCacheKey = () => `plain-worn-${ROUNDED.has(name)}`
    }
    return plain
  }
  const m = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: look.rough ?? 1, metalness: 0, ...more })
  // On cloth and leather this weakens only what is mirrored, and never on gold. Light that comes back from the walls arrives in full.
  const mirrored = worn ? m.envMapIntensity : 1
  if (worn) m.envMapIntensity = 1
  m.normalScale.setScalar(look.relief ?? 1)
  if (surface) {
    m.defines = { ...m.defines, SURFACE_MAP: '', ...(embers && name === 'ash' ? { COAL: '' } : {}) }
    m.onBeforeCompile = (s) => {
      s.uniforms.surfaceMap = { value: surface }
      s.uniforms.tinge = tinge
      s.fragmentShader = oneSurfaceRead(s.fragmentShader)
        .replace('void main() {', 'uniform float tinge;\nvoid main() {')
        // Rough cloth does not mirror the window at its edges the way glass would.
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 *= 1.0 - 0.94 * smoothstep(0.3, 0.7, material.roughness);')
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= surfaceTexel.r; reflectedLight.indirectSpecular *= surfaceTexel.r * mix(${mirrored.toFixed(2)}, 1.0, metalnessFactor);${worn ? `reflectedLight.directSpecular *= mix(${mirrored.toFixed(2)}, 1.0, metalnessFactor);${constant('material.diffuseContribution')}` : ''}`)
      if (!embers) return
      // Glowing wood: bright in the cracks of the bark, where the picture is dark.
      s.uniforms.embers = embers
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform float embers;\nvoid main() {')
        .replace('#include <emissivemap_fragment>', 'float crack = smoothstep(0.55, 0.12, surfaceTexel.r);\n // Coals wear grey ash on top and glow at the sides and below.\n #ifdef COAL\n float flake = texture2D(map, vMapUv).r;\n crack = smoothstep(0.5, -0.6, inverseTransformDirection(normal, viewMatrix).y + (flake - 0.12) * 3.0) * (0.45 + 0.6 * smoothstep(0.22, 0.03, flake));\n #endif\n totalEmissiveRadiance += vec3(1.0, 0.19, 0.015) * crack * crack * embers * 1.1 + vec3(0.9, 0.12, 0.01) * embers * 0.012;')
    }
    m.customProgramCacheKey = () => `moving-surface-${embers ? name : ''}-${worn}-${mirrored}`
  } else if (shelter) {
    const round = ROUNDED.has(name)
    // Hair has no picture of its roughness. Without this the edge of every strand would mirror the whole blue sky.
    m.onBeforeCompile = (s) => {
      s.uniforms.tinge = tinge
      if (round) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', ONE_SIDED)
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float tinge;\nvoid main() {').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 *= 0.12;').replace('#include <aomap_fragment>', `reflectedLight.indirectSpecular = vec3(dot(reflectedLight.indirectSpecular, vec3(0.36, 0.50, 0.14))) * ${mirrored.toFixed(2)}; reflectedLight.directSpecular *= ${mirrored.toFixed(2)};${worn ? constant('material.diffuseContribution') : ''}`)
    }
    m.customProgramCacheKey = () => `moving-hair3-${worn}-${mirrored}-${round}`
  }
  // At the rim of a triangle the painted shade is carried on beyond it, and can fall below nothing. That came out as white dots along folds and hems.
  also(m, 'rim', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', THREE.ShaderChunk.color_fragment.replace(/vColor(\.rgb)?;/g, 'clamp(vColor$1, 0.02, 1.0);'))
  })
  if (shelter)
    also(m, 'sheltered', (s) => {
      s.uniforms.shelter = shelter
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float shelter;\nvoid main() {').replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        // Whoever stands under a roof has shingles above him: a bald head there does not mirror the blue sky.
        float above = clamp((1.0 - shelter) * 1.7, 0.0, 1.0) * smoothstep(-0.5, 0.6, inverseTransformDirection(geometryNormal, viewMatrix).y);
        reflectedLight.indirectDiffuse *= shelter; reflectedLight.indirectSpecular *= shelter * (1.0 - 0.92 * above);`,
      )
    })
  sunlit(m, wearer)
  return m
}

/**
 * Thick glass without a second look at the room: clear where you look straight through it,
 * dark and green toward its edge, with highlights that stay bright.
 */
/** How the glass itself looks: the old green sort, the clear one of Tobias, and his dark one, which keeps the light out. */
export type Sort = 'old' | 'clearGlass' | 'darkGlass'
const SORTS = { old: ['#c3dccd', 0.1, 0.8, 0.09], clearGlass: ['#e6f3ff', 0.05, 0.6, 0.13], darkGlass: ['#1c3f96', 0.66, 0.97, 0.22] } as const
export function glassMaterial(baked: boolean, level: Level, sort: Sort = 'old'): THREE.Material {
  const [tone, middle, rim, takes] = SORTS[sort]
  const m = new THREE.MeshStandardMaterial({ vertexColors: baked, color: baked ? '#ffffff' : tone, roughness: 0.07, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: level === 'low' ? 0.8 : 1.5 })
  m.blending = THREE.CustomBlending
  m.blendSrc = THREE.OneFactor
  m.blendDst = THREE.OneMinusSrcAlphaFactor
  m.defines = { ...m.defines, ...(baked ? { BAKED: '' } : {}), ...(level === 'low' ? { PLAIN_BEAM: '' } : {}) }
  m.onBeforeCompile = (s) => {
    if (baked) {
      Object.assign(s.uniforms, glow)
      s.vertexShader = s.vertexShader.replace('void main() {', `${BAKED_VERTEX}\nvoid main() {\n vBake = _light.rgb;`).replace('#include <project_vertex>', PLACED)
      s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${BAKED_PARS}\n${BAKED_LIGHT}`).replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SHADE}`).replace('#include <lights_fragment_begin>', BAKED_BODY).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
    }
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 1.7);
      float body = mix(${middle.toFixed(2)}, ${rim.toFixed(2)}, edge);
      gl_FragColor = vec4(totalDiffuse * ${takes.toFixed(2)} * body + totalSpecular * 1.25, body * 0.9);`,
    )
  }
  m.customProgramCacheKey = () => `glass-${baked}-${sort}`
  return m
}
