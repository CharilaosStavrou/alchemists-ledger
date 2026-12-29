/**
 * Every surface under the open sky. Three kinds of light are baked (art/bake_village.py): how much sky a place sees, the glow of the
 * forge, and the lamps. Each gets its colour and strength here, moment by moment. The sun is not baked, its shadows move with the hour.
 * Rain darkens stone and fills the hollows, but only where the sky can be seen: under a roof it stays dry.
 */
import * as THREE from 'three'
import type { Level } from '../quality'
import { cloudy } from '../fx/noise'
import { windNow } from '../sky/wind'
import { art } from '../art/load'
import baked from './light.json'
import { GLASS } from './plan'
import { HAZE, haze, SUNSHINE, sunNow } from './sun'

/** The numbers every surface outdoors reads. One object, shared by all. */
export const openAir = {
  ...sunNow,
  ...haze,
  windNow,
  cloudy: { value: cloudy },
  bakeTop: { value: new THREE.Vector3(baked.top.forge, baked.top.sky, baked.top.lamps) },
  /** What the sky sends down, what it sends from the side, and what comes back from the ground. */
  skyTop: { value: new THREE.Color() },
  skySide: { value: new THREE.Color() },
  skyBelow: { value: new THREE.Color() },
  forgeLight: { value: new THREE.Color() },
  /** The furnace of Tobias. It shares the red of the baked light with the forge, and is told from it by where it stands. */
  furnaceLight: { value: new THREE.Color() },
  lampLight: { value: new THREE.Color() },
  /** How wet the stones are, and how full the puddles. */
  wet: { value: 0 },
  pools: { value: 0 },
  hour: { value: 12 },
  airTime: { value: 0 },
  /** How hot the coals are, 0 to 1. */
  coals: { value: 0 },
  furnace: { value: 0 },
  flashLight: { value: new THREE.Color(0, 0, 0) },
  /** The square as puddles see it. */
  mirror: { value: null as THREE.Texture | null },
}

interface Look {
  set?: string
  /** Whose weave it has, when only the colour is its own. */
  weave?: string
  rough?: number
  relief?: number
  /** The blue of its surface picture is metal, as indoors. Without it, it is height. */
  metal?: true
  moss?: number
}
const LOOKS: Record<string, Look> = {
  masonry: { relief: 1.1, moss: 0.5 },
  thatch: { relief: 1.2, moss: 0.34 },
  shingle: { relief: 1.1, moss: 0.3 },
  tile: { relief: 1, moss: 0.24 },
  stone: { relief: 1.1, moss: 0.42, metal: true },
  sandheap: { set: 'sand' },
  timber: { relief: 1.2, metal: true, moss: 0.1 },
  table: { rough: 1.5, metal: true },
  plaster: { metal: true, relief: 1 },
  iron: { metal: true },
  copper: { metal: true },
  furniture: { metal: true },
  props: { metal: true },
  props2: { metal: true },
  leather: { metal: true },
  clay: { metal: true },
  bark: { metal: true, relief: 1.4 },
  ash: { metal: true },
  linen: { metal: true },
  wax: { set: 'clay', metal: true, rough: 0.9, relief: 0.5 },
  sackcloth: { metal: true, relief: 0.4 },
  wool: { metal: true, rough: 1 },
  bleached: { metal: true, weave: 'linen', rough: 1 },
  /** Cloth on a line. It is linen that the wind gets hold of. */
  flutter: { set: 'bleached', weave: 'linen', metal: true, rough: 1 },
}
/** What has no pictures and draws itself. */
const OWN = new Set(['panes', 'water', 'coal', 'hot', 'dark', 'glass'])

const VERTEX = /* glsl */ `
attribute vec4 color;
#ifdef LIGHT_MAP
  attribute vec2 uv1; centroid varying vec2 vBake;
#elif defined(LOOSE)
  uniform vec3 bakeHere; varying vec3 vBake;
#else
  attribute vec4 _light; centroid varying vec3 vBake;
#endif
varying vec3 vPlace, vFacing; varying vec2 vAt; varying vec4 vTint;
uniform vec2 windNow;
void main() {
  vAt = uv; vTint = color;
  #ifdef ALONG
    vAt = position.zx;
  #endif
  vec4 p = modelMatrix * vec4(position, 1.0);
  #ifdef LEAVES
    // Grass bends at its tips. Leaves high up move with their whole twig, and each a little by itself.
    float t = windNow.y, high = smoothstep(1.6, 4.0, p.y), tip = 1.0 - fract(uv.y * 2.0), much = 0.10 + windNow.x;
    float slow = sin(t * 0.9 + p.x * 0.35 + p.z * 0.27), quick = sin(t * 3.1 + p.x * 2.3 + p.z * 1.9 + p.y * 1.7), own = sin(t * 6.3 + p.x * 9.0 + p.y * 7.0 + p.z * 8.0);
    p.xyz += vec3(1.0, 0.0, 0.35) * much * (high * (slow * 0.11 + quick * 0.035 + own * 0.018 + 0.05 * windNow.x) + (1.0 - high) * tip * (slow * 0.05 + quick * 0.035));
  #endif
  vPlace = p.xyz;
  vFacing = normalize(mat3(modelMatrix) * normal);
  #ifdef FLUTTER
    // It holds still at the line, and the further down, the more it goes with the wind. A gust lifts all of it.
    float t = windNow.y, down = clamp(-position.y / 1.5, 0.0, 1.0), much = 0.05 + windNow.x, own = p.z * 1.7;
    float slow = sin(t * 1.3 + own), quick = sin(t * 3.4 + p.z * 4.1 - position.y * 2.6);
    vPlace += vec3((0.55 + 0.45 * slow) * 0.42 + quick * 0.10 * down, (1.0 - cos(slow * 0.5 + 0.5)) * 0.10 * windNow.x, 0.05 * quick) * much * down * (0.35 + 0.65 * down);
    vFacing = normalize(vFacing + vec3(0.0, 0.0, 1.0) * cos(t * 3.4 + p.z * 4.1 - position.y * 2.6) * 0.42 * much * down);
    p.xyz = vPlace;
  #endif
  #ifdef LIGHT_MAP
    vBake = uv1;
  #elif defined(LOOSE)
    vBake = bakeHere;
  #else
    vBake = _light.rgb;
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`

const PARS = /* glsl */ `
#ifdef LIGHT_MAP
  centroid varying vec2 vBake; uniform sampler2D bakeMap;
#elif defined(LOOSE)
  varying vec3 vBake;
#else
  centroid varying vec3 vBake;
#endif
varying vec3 vPlace, vFacing; varying vec2 vAt; varying vec4 vTint;
uniform sampler2D map, normalMap, surfaceMap, cloudy, mirror;
uniform vec3 bakeTop, skyTop, skySide, skyBelow, forgeLight, furnaceLight, lampLight, flashLight;
uniform vec2 windNow;
uniform float wet, pools, hour, airTime, coals, furnace, rough, relief, moss;
${HAZE}
${SUNSHINE}
/** On the east side it is the furnace that glows, and not the forge. */
bool byFurnace() { return vPlace.x > 11.2 && vPlace.z > 4.6 && vPlace.z < 13.8; }
/** Red the forge, green the open sky, blue the lamps. */
vec3 bakedLight() {
  #ifdef LIGHT_MAP
    vec3 k = texture2D(bakeMap, vBake).rgb;
  #else
    vec3 k = clamp(vBake, 0.0, 1.0);
  #endif
  k = k * k * k * bakeTop;
  // Right beside a flame the eye would close a little. Here the light is held back instead.
  k /= 1.0 + k * vec3(0.9, 0.0, 0.42);
  return k;
}
/** What the whole sky sends to a surface that faces this way. */
vec3 skyOn(vec3 n) { return mix(skyBelow, mix(skySide, skyTop, smoothstep(-0.1, 1.0, n.y)), smoothstep(-0.75, 0.45, n.y)); }
/** The turn from a picture's own axes into the world, from how both change between neighbouring pixels. */
vec3 bent(vec3 n, vec2 uv, vec3 bump) {
  vec3 q0 = dFdx(vPlace), q1 = dFdy(vPlace); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0), t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y;
  float d = max(dot(t, t), dot(u, u)), k = d > 0.0 ? inversesqrt(d) : 0.0;
  return normalize(t * k * bump.x + u * k * bump.y + n * bump.z);
}
vec3 seen(vec3 d, float blur) { return textureLod(mirror, vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5), blur).rgb; }
/** The same, for a place away from the middle of the square: the walls round it are about eleven metres off. */
vec3 seenFrom(vec3 at, vec3 d, float blur) {
  vec3 o = at - vec3(0.4, 0.9, 9.6); float b = dot(o, d), c = dot(o, o) - 121.0;
  return seen(normalize(o + d * (sqrt(max(b * b - c, 0.0)) - b)), blur);
}
/**
 * The same on wet ground. A light there is no sharp picture of its window: every stone leans a little another way, so it is drawn
 * out toward the eye, into a long soft streak. The last number is how deep and calm the water stands: only a real puddle is a mirror,
 * and even there no window is much brighter than its streak, or its pieces between the stones would seem to float.
 */
vec3 onWetGround(vec3 at, vec3 d, float blur, float still) {
  vec3 o = at - vec3(0.4, 0.9, 9.6); float b = dot(o, d), c = dot(o, o) - 121.0; vec3 q = normalize(o + d * (sqrt(max(b * b - c, 0.0)) - b));
  vec2 uv = vec2(atan(q.z, q.x) * 0.1591549 + 0.5, asin(clamp(q.y, -1.0, 1.0)) * 0.3183099 + 0.5); vec3 streak = vec3(0.0);
  for (int i = -3; i <= 3; i++) streak += textureLod(mirror, vec2(uv.x, max(uv.y + float(i) * 0.030, 0.505)), max(blur, 3.2)).rgb * (1.0 - abs(float(i)) * 0.22);
  streak /= 4.36;
  return mix(streak, min(textureLod(mirror, uv, max(blur, 1.4 + 1.8 * min(raining * 1.6, 1.0))).rgb, streak * 2.4 + 0.01), still);
}
vec3 inAir(vec3 c, float far) {
  float k = airBefore(far, vPlace);
  // Where the ground ends, the painted land begins: the air between hides the seam.
  k = max(k, smoothstep(34.0, 52.0, length(vPlace.xz - vec2(2.0, 11.0))) * 0.92);
  return mix(c, mistColour, k);
}
float fifth(float x) { float y = x * x; return y * y * x; }
float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** Rings where drops fall into standing water: the way each bends the surface. */
vec2 rings(vec2 p) {
  vec2 bend = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 4.6 : 7.3) + float(k) * 3.7, i = floor(q), f = q - i - 0.5;
    float a = grain(i + float(k) * 17.0), beat = airTime * (1.1 + a * 0.5) + a * 9.0, n = floor(beat), t = beat - n;
    vec2 c = (vec2(grain(i + n), grain(i + n + 5.0)) - 0.5) * 0.5; vec2 d = f - c; float r = length(d);
    float wave = sin((r - t * 0.42) * 46.0) * smoothstep(0.10, 0.0, abs(r - t * 0.42)) * (1.0 - t) * step(grain(i + n + 9.0), 0.25 + raining * 0.7);
    bend += d / max(r, 0.001) * wave;
  }
  return bend;
}
#include <common>`

const MOUTH = `vec3(${(GLASS.furnace.mouth.x - 0.2).toFixed(2)}, ${GLASS.furnace.mouth.y.toFixed(2)}, ${GLASS.furnace.mouth.z.toFixed(2)})`
/** The light that all of them share, once colour, normal and roughness are known. */
const LIT = /* glsl */ `
vec3 eye = cameraPosition - vPlace; float far = length(eye); eye /= far;
vec3 k = bakedLight();
#ifdef SURFACE
  k *= mix(1.0, shade, 0.7);
#endif
#ifdef LEAVES
  // Light comes through leaves from every side. White petals need no help: they get no more of it than a linen cloth, and shine neither in the shade nor at night.
  float pale = smoothstep(0.16, 0.34, albedo.b);
  k.g = max(k.g, mix(0.36, 0.08, pale)); albedo = min(albedo * mix(1.3, 1.0, pale), vec3(0.42, 0.41, 0.38));
#endif
float open = k.g;
vec3 glowLight = byFurnace() ? furnaceLight : forgeLight, toGlow = normalize((byFurnace() ? ${MOUTH} : vec3(-8.72, 1.0, 12.4)) - vPlace);
// Under a roof and in the shade of a wall the eye opens: much of what gets lost on the way in is given back.
vec3 light = skyOn(n) * (open * 0.50 + 0.50 * sqrt(max(open, 0.0)));
// A square full of sun sends light back into every shadow, and in under every roof that is open to it.
light += sunLight * vec3(1.0, 0.95, 0.86) * 0.26 * sqrt(max(open, 0.0)) * (1.0 - 0.72 * open) * (0.72 - 0.28 * n.y);
// And walls that stand in the open look at the bright ground before them.
light += sunLight * vec3(1.0, 0.94, 0.82) * 0.32 * open * max(1.0 - 1.2 * abs(n.y), 0.0);
light += k.r * glowLight * (0.55 + 0.75 * max(dot(n, toGlow), 0.0)) + k.b * lampLight + flashLight * open * (0.35 + 0.65 * max(n.y, 0.0));
float falls = dot(n, sunFrom), flat_ = dot(facing, sunFrom), sun = 0.0;
#ifdef LEAVES
  falls = 0.38 + 0.62 * abs(falls); flat_ = 1.0;
#endif
if (falls > 0.0 && flat_ > 0.0 && sunLight.r + sunLight.b > 0.001) {
  // The flatter the light falls, the further off the surface it is asked for, or walls would throw a fine pattern of shadow on themselves.
  sun = sunAtPlace(vPlace + facing * mix(0.13, 0.03, smoothstep(0.0, 0.55, flat_))) * smoothstep(0.02, 0.16, flat_); light += sunLight * falls * sun; }
vec3 c = albedo * light;
#ifndef PLAIN
  // What is wet, or made of metal, mirrors the square and the sun.
  if (gloss < 0.62 || metal > 0.05) {
    vec3 f0 = mix(vec3(0.035 + 0.05 * water), albedo, metal), r = reflect(-eye, n); r.y = abs(r.y) + 0.001;
    float nv = clamp(dot(n, eye), 0.0, 1.0), edge = mix(fifth(1.0 - nv), (1.0 - nv) * (1.0 - nv) * (1.0 - nv) * 0.9, water);
    vec3 f = f0 + (max(vec3(1.0 - gloss), f0) - f0) * edge;
    float a = gloss * gloss, inside = clamp(open * 1.3 + 0.06, 0.0, 1.0);
    c *= 1.0 - metal * 0.75;
    // Deep under a roof there is no blue sky to mirror, only its light on brown walls.
    #ifdef WET_GROUND
      vec3 seen = damp_ + water > 0.02 ? onWetGround(vPlace, r, gloss * 7.0, still) : seenFrom(vPlace, r, gloss * 7.0);
    #else
      vec3 seen = seenFrom(vPlace, r, gloss * 7.0);
    #endif
    seen = mix(dot(seen, vec3(0.3, 0.5, 0.2)) * vec3(1.10, 1.0, 0.84), seen, smoothstep(0.12, 0.55, open));
    c += seen * f * mix(1.0, 0.35, a) * inside;
    // Under the roof it is the fire and the lamp that iron and wet stone give back.
    c += (k.r * glowLight * (0.35 + 0.65 * smoothstep(-0.2, 0.9, dot(r, toGlow))) + k.b * lampLight * 0.6) * f * mix(1.0, 0.35, a);
    if (sun > 0.0) { vec3 h = normalize(sunFrom + eye); float nh = clamp(dot(n, h), 0.0, 1.0), d = nh * nh * (a * a - 1.0) + 1.0; c += sunLight * f * min(a * a / (d * d) * 0.25, 9.0) * sun * falls; }
  }
#endif
c = inAir(c, far);
gl_FragColor = vec4(c, alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>`

/** Water takes the light out of stone, makes it darker and its colour deeper, and lies in the hollows. */
const SOAK = /* glsl */ `
float outside = smoothstep(0.10, 0.34, bakedLight().g), damp_ = wet * outside;
albedo *= mix(vec3(1.0), vec3(0.42, 0.44, 0.48), damp_ * soaks);`

const SURFACE = /* glsl */ `
${PARS}
void main() {
  vec3 facing = normalize(vFacing); float alpha = 1.0, metal = 0.0, shade = 1.0, gloss = rough, water = 0.0;
  vec4 texel = texture2D(map, vAt);
  #ifdef LEAVES
    alpha = clamp((texel.a - 0.42) / max(fwidth(texel.a), 0.0001) + 0.5, 0.0, 1.0);
    if (alpha < 0.05) discard;
    facing = normalize(facing * (gl_FrontFacing ? 1.0 : -1.0) + vec3(0.0, 0.8, 0.0));
  #endif
  vec3 albedo = texel.rgb * vTint.rgb, n = facing;
  #ifdef DYED
    // Weld yellow in the last sun would be white. Dyed wool swallows more light than bleached linen does.
    { float most = max(albedo.r, max(albedo.g, albedo.b)), least = min(albedo.r, min(albedo.g, albedo.b)); albedo *= mix(1.0, 0.62, smoothstep(0.25, 0.75, (most - least) / max(most, 0.02))); }
  #endif
  #ifdef SURFACE
    vec3 s = texture2D(surfaceMap, vAt).rgb; shade = s.r; gloss = clamp(s.g * rough, 0.05, 1.0);
    #ifdef METAL
      metal = s.b;
    #endif
  #endif
  #ifndef PLAIN
    #ifdef BUMPS
      vec3 bump = texture2D(normalMap, vAt).xyz * 2.0 - 1.0; bump.xy *= relief; n = bent(facing, vAt, bump);
    #endif
    // Moss sits where rain stays: on top, in the shade, and never in the same way twice.
    if (moss > 0.0 && vPlace.y > 0.06) {
      float where = texture2D(cloudy, vPlace.xz * 0.21 + vPlace.y * 0.13).r * 0.6 + texture2D(cloudy, vPlace.zy * 0.9 + vPlace.x * 0.4).g * 0.4;
      float grown = smoothstep(0.58, 0.82, where + (n.y - 0.45) * 0.36 + moss * 0.32 - 0.10) * smoothstep(0.05, 0.4, bakedLight().g);
      albedo = mix(albedo, vec3(0.095, 0.105, 0.036) * (0.6 + 0.9 * texel.g / max(texel.r + texel.b, 0.05)), grown * 0.72); gloss = mix(gloss, 1.0, grown);
    }
  #endif
  #ifdef LEAVES
    float soaks = 0.25; ${SOAK}
  #else
    float soaks = 0.75 * (1.0 - metal); ${SOAK}
  #endif
  gloss = mix(gloss, gloss * (0.42 + 0.30 * step(facing.y, 0.35)), damp_);
  ${LIT}
}`

/** Cobbles, and what lies between and over them: mud, grass, and sand for new ones. The higher a stone, the later it disappears. */
const GROUND = /* glsl */ `
#define WET_GROUND
${PARS}
uniform sampler2D mudMap, mudBump, mudSurface, turfMap, turfBump, sandMap, sandBump;
void main() {
  vec3 facing = normalize(vFacing); float alpha = 1.0, metal = 0.0, water = 0.0;
  vec2 dx = dFdx(vAt), dy = dFdy(vAt);
  // The relief of the stones is finer than a pixel over there, and is no longer asked for.
  float relief_ = smoothstep(17.0, 12.0, distance(cameraPosition, vPlace)); bool close_ = relief_ > 0.0;
  // The same stones never lie the same way round: large, slow changes of tone hide that the picture repeats.
  float slow = texture2D(cloudy, vPlace.xz * 0.045).r, quick = texture2D(cloudy, vPlace.xz * 0.31).g;
  vec3 s = texture2D(surfaceMap, vAt).rgb, albedo = texture2D(map, vAt).rgb * (0.74 + 0.52 * slow), bump = close_ ? textureGrad(normalMap, vAt, dx, dy).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
  float shade = s.r, gloss = s.g, high = s.b;
  float m = clamp((vTint.r * 1.5 - high * 0.8 + (quick - 0.5) * 0.5) / 0.22, 0.0, 1.0), g = clamp((vTint.g * 1.6 - high * 0.7 + (quick - 0.5) * 0.7) / 0.30, 0.0, 1.0), d = clamp((vTint.b * 1.5 - high * 0.55 + (quick - 0.5) * 0.4) / 0.22, 0.0, 1.0);
  if (m > 0.01) {
    vec2 at = vAt * 0.83; vec3 q = textureGrad(mudSurface, at, dx * 0.83, dy * 0.83).rgb;
    albedo = mix(albedo, textureGrad(mudMap, at, dx * 0.83, dy * 0.83).rgb * (0.78 + 0.5 * slow), m); if (close_) bump = mix(bump, textureGrad(mudBump, at, dx * 0.83, dy * 0.83).xyz * 2.0 - 1.0, m); shade = mix(shade, q.r, m); gloss = mix(gloss, q.g, m); high = mix(high, q.b * 0.55, m);
  }
  if (g > 0.01) {
    vec2 at = vAt * 1.31; albedo = mix(albedo, textureGrad(turfMap, at, dx * 1.31, dy * 1.31).rgb * (0.7 + 0.6 * slow), g); if (close_) bump = mix(bump, textureGrad(turfBump, at, dx * 1.31, dy * 1.31).xyz * 2.0 - 1.0, g); gloss = mix(gloss, 0.95, g); shade = mix(shade, 1.0, g * 0.6); high = mix(high, 0.7, g);
  }
  if (d > 0.01) {
    vec2 at = vAt * 1.17; albedo = mix(albedo, textureGrad(sandMap, at, dx * 1.17, dy * 1.17).rgb * (0.82 + 0.36 * slow), d); if (close_) bump = mix(bump, textureGrad(sandBump, at, dx * 1.17, dy * 1.17).xyz * 2.0 - 1.0, d); gloss = mix(gloss, 0.95, d); shade = mix(shade, 1.0, d * 0.7); high = mix(high, 0.45, d);
  }
  // A film of water rounds off what is rough.
  bump.xy *= relief * relief_ * (1.0 - 0.42 * wet * smoothstep(0.10, 0.34, bakedLight().g));
  #ifdef PLAIN
    vec3 n = facing;
  #else
    vec3 n = bent(facing, vAt, normalize(bump));
  #endif
  float soaks = 1.0 - 0.35 * g; ${SOAK}
  gloss = mix(gloss, 0.26 + 0.20 * high + 0.40 * g, damp_ * (1.0 - 0.5 * d));
  // Standing water fills the gaps first, then covers the lower stones, and the highest stay dry.
  // Over trodden mud the water closes to one smooth face. Its grain would tear every reflection into specks.
  float deep = (vTint.a * 1.55 + (slow - 0.42) * 0.55) * pools * outside - mix(high, 0.24, min(m * 1.4, 0.94)) * 0.40 - g * 0.3 - d * 0.2, pool = smoothstep(0.0, 0.06, deep), still = pool * smoothstep(0.10, 0.26, deep);
  if (pool > 0.0) {
    vec3 still_ = vec3(0.0, 1.0, 0.0);
    #ifndef PLAIN
      vec2 w = vPlace.xz, blow = (texture2D(cloudy, w * 0.9 + airTime * vec2(0.03, 0.05)).rg - 0.5) * (0.03 + 0.10 * windNow.x);
      if (raining > 0.02) blow += rings(w) * 0.34 * min(raining * 1.6, 1.0) * smoothstep(6.5, 3.0, distance(cameraPosition, vPlace));
      still_ = normalize(vec3(blow.x, 1.0, blow.y));
    #endif
    n = normalize(mix(n, still_, pool)); albedo *= mix(vec3(1.0), vec3(0.46, 0.44, 0.40), pool * smoothstep(0.0, 0.3, deep)); gloss = mix(gloss, 0.05, pool); shade = mix(shade, 1.0, pool); water = pool;
  }
  ${LIT}
}`

/** Glass from outside: lead, the sky in every little pane a bit differently, and behind it, in the evening, somebody's candle. */
const PANES = /* glsl */ `
${PARS}
void main() {
  vec3 facing = normalize(vFacing); vec2 at = vAt - 10.0;
  vec2 q = vec2(at.x + at.y * 0.8, at.x - at.y * 0.8) * 7.2, i = floor(q), f = abs(q - i - 0.5);
  float fine = fwidth(q.x) + fwidth(q.y), lead = smoothstep(0.455 - fine * 0.5, 0.47 + fine * 0.25, max(f.x, f.y)) * clamp(1.6 - fine * 1.2, 0.35, 1.0), own = grain(i + vTint.b * 91.0);
  vec3 eye = cameraPosition - vPlace; float far = length(eye); eye /= far;
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), facing)), n = normalize(facing + side * (own - 0.5) * 0.09 + vec3(0.0, grain(i + 7.0) - 0.5, 0.0) * 0.09), r = reflect(-eye, n);
  vec3 k = bakedLight();
  // Everybody lights a candle when it gets dark, and blows it out when it is time for bed.
  float up = 19.15 + vTint.b * 1.1 + k.g * 0.3, bed = 21.3 + vTint.g * 4.2, h = hour < 12.0 ? hour + 24.0 : hour;
  float burns = max(smoothstep(up, up + 0.25, h) * (1.0 - smoothstep(bed, bed + 0.12, h)), smoothstep(29.2 + vTint.b, 29.4 + vTint.b, h) * (1.0 - smoothstep(30.4, 31.0, h)) * 0.7);
  burns = max(burns, smoothstep(0.55, 1.0, raining) * 0.55) * step(0.02, vTint.r) * (0.45 + 0.55 * vTint.r);
  float room = texture2D(cloudy, at * 0.55 + vTint.b * 7.0).r, low = smoothstep(-0.5, 0.35, -at.y);
  vec3 c = vec3(1.0, 0.42, 0.11) * burns * (0.55 + 1.5 * room * (0.45 + 0.55 * low)) * (0.80 + 0.35 * own) * 0.8 * (1.0 + 0.05 * sin(airTime * 7.0 + vTint.b * 40.0));
  c += vec3(0.012, 0.014, 0.013) * skyOn(facing) * 3.0;
  float edge = 0.045 + 0.95 * fifth(1.0 - clamp(dot(n, eye), 0.0, 1.0));
  #ifdef PLAIN
    c += skySide * edge * 1.4;
  #else
    c += seen(normalize(vec3(r.x, abs(r.y) + 0.02, r.z)), 1.5) * edge * 1.15;
  #endif
  c *= vec3(0.94, 1.0, 0.95);
  c = mix(c, vec3(0.05, 0.05, 0.052) * (skyOn(facing) * k.g + k.b * lampLight + sunLight * 0.3) + vec3(0.02, 0.008, 0.002) * burns, lead);
  c = inAir(c, far);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const WATER = /* glsl */ `
${PARS}
void main() {
  vec3 eye = cameraPosition - vPlace; float far = length(eye); eye /= far;
  vec2 bend = (texture2D(cloudy, vPlace.xz * 1.7 + airTime * 0.03).rg - 0.5) * 0.07; vec3 k = bakedLight();
  if (raining > 0.02 && k.g > 0.2) bend += rings(vPlace.xz * 1.4) * 0.3;
  vec3 n = normalize(vec3(bend.x, 1.0, bend.y)), r = reflect(-eye, n);
  float f = 0.03 + 0.97 * fifth(1.0 - clamp(dot(n, eye), 0.0, 1.0));
  vec3 above = mix(vec3(dot(skyTop, vec3(0.3, 0.5, 0.2))), skyTop, smoothstep(0.35, 0.8, k.g));
  vec3 c = vec3(0.030, 0.034, 0.028) * vTint.rgb * (above * k.g + k.b * lampLight + k.r * forgeLight);
  #ifdef PLAIN
    c += skySide * f * (0.1 + k.g);
  #else
    vec3 seen = seenFrom(vPlace, normalize(vec3(r.x, abs(r.y), r.z)), 1.0); seen = mix(dot(seen, vec3(0.3, 0.5, 0.2)) * vec3(1.05, 1.0, 0.88), seen, smoothstep(0.35, 0.8, k.g));
    c += seen * f * clamp(k.g * k.g * 2.6 + 0.02, 0.0, 1.0); // Under a roof it mirrors the roof, and not the sky.
  #endif
  gl_FragColor = vec4(inAir(c, far), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Coals. Red of the vertex colour is how hot a piece lies, green its own rhythm. */
const COAL = /* glsl */ `
${PARS}
void main() {
  // The furnace is far hotter than a forge, and in its mouth one sees no coals, only light.
  float coals = byFurnace() ? furnace : coals;
  float own = vTint.g * 40.0, breath = 0.80 + 0.20 * sin(airTime * (1.1 + vTint.g) + own) + 0.16 * (texture2D(cloudy, vPlace.xz * 1.9 + airTime * vec2(0.05, 0.08)).r - 0.5) * 2.0;
  // A crust that has cracked: dark scales, and between them the heart of the coal.
  float crust = texture2D(cloudy, (vPlace.xz + vPlace.y * 0.7 + own) * 5.0).g * 0.62 + texture2D(cloudy, (vPlace.zy + vPlace.x * 0.6 + own) * 13.0).r * 0.48;
  vec3 n = normalize(vFacing); float heat = clamp(vTint.r * (0.25 + 1.0 * coals) * breath * mix(0.35, 1.55, smoothstep(0.34, 0.72, crust)), 0.0, 1.3), ash = smoothstep(0.2, 0.95, n.y) * (1.0 - 0.75 * coals) * (0.5 + crust * 0.8);
  if (byFurnace()) { crust = mix(crust, 0.75, smoothstep(0.55, 0.95, vTint.r)); heat = clamp(vTint.r * (0.25 + 1.0 * coals) * (0.92 + 0.08 * breath) * mix(0.35, 1.55, smoothstep(0.34, 0.72, crust)), 0.0, 1.45); ash *= 1.0 - vTint.r; }
  vec3 c = mix(vec3(0.62, 0.035, 0.004), vec3(1.0, 0.30, 0.045), smoothstep(0.15, 0.95, heat)) * heat * heat * 5.2 * (1.0 - 0.72 * ash) + vec3(0.05, 0.045, 0.04) * (skyTop * 0.4 + forgeLight * 0.05) * (0.4 + ash);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
/**
 * Blown glass in the open. Its colour lies in the points. One looks through it, the more so where it stands square to the eye, and light
 * that comes from behind it shines in its colour: the evening sun, or the furnace.
 */
const GLASSWARE = /* glsl */ `
${PARS}
void main() {
  vec3 eye = cameraPosition - vPlace; float far = length(eye); eye /= far;
  vec3 n = normalize(vFacing); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
  vec3 k = bakedLight(), tint = vTint.rgb * vTint.rgb * 0.45 + vTint.rgb * 0.55;
  float nv = clamp(dot(n, eye), 0.0, 1.0), edge = pow(max(1.0 - nv, 0.0), 1.6), open = max(k.g, 0.06);
  vec3 glowLight = byFurnace() ? furnaceLight : forgeLight, toGlow = normalize((byFurnace() ? ${MOUTH} : vec3(-8.72, 1.0, 12.4)) - vPlace);
  // What comes through: the day, the fire behind it, the lamps, and above all the sun.
  vec3 through = (skyOn(-eye) * 0.55 + skyOn(n) * 0.35) * sqrt(open) + (0.35 * k.r + 0.30 * pow(max(dot(-eye, toGlow), 0.0), 3.0) * smoothstep(0.004, 0.06, k.r)) * glowLight * 1.5 + k.b * lampLight * 0.8;
  float sun = 0.0;
  if (sunLight.r + sunLight.b > 0.001) { sun = sunAtPlace(vPlace + sunFrom * 0.05); through += sunLight * sun * (0.55 + 1.3 * pow(max(dot(-eye, sunFrom), 0.0), 2.0) + 0.35 * max(dot(n, sunFrom), 0.0)); }
  vec3 c = tint * through * mix(0.50, 1.15, edge);
  float body = mix(0.30, 0.86, edge);
  #ifdef PLAIN
    c += skySide * open * edge * 0.25;
  #else
    vec3 r = reflect(-eye, n); r.y = abs(r.y) + 0.001;
    float f = 0.045 + 0.75 * fifth(1.0 - nv);
    c += seenFrom(vPlace, r, 1.0) * f * clamp(open * 1.4 + 0.08, 0.0, 1.0) + k.r * glowLight * f * 2.2 * smoothstep(0.55, 0.98, dot(r, toGlow)) + k.b * lampLight * f * 1.6;
    if (sun > 0.0) { vec3 h = normalize(sunFrom + eye); float nh = clamp(dot(n, h), 0.0, 1.0); c += sunLight * sun * (pow(max(nh, 0.0), 420.0) * 7.0 + pow(max(nh, 0.0), 40.0) * 0.10); }
  #endif
  c = inAir(c, far);
  gl_FragColor = vec4(c, body);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const DARK = /* glsl */ `
${PARS}
void main() { gl_FragColor = vec4(inAir(vec3(0.004, 0.0035, 0.003), distance(cameraPosition, vPlace)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const HOT = /* glsl */ `
${PARS}
uniform float glows;
void main() {
  // Hottest at its far end, where it lay in the coals.
  float t = clamp(glows * smoothstep(-0.13, 0.06, vAt.x), 0.0, 1.0); vec3 k = bakedLight();
  vec3 c = vec3(0.10, 0.09, 0.085) * (skyOn(normalize(vFacing)) * k.g + k.r * forgeLight) + mix(vec3(0.55, 0.02, 0.0), vec3(1.0, 0.42, 0.07), smoothstep(0.3, 1.0, t)) * t * t * 6.0;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const texture = (name: string) => ({ value: art().pictures[name] ?? null })

/** `mapped`: its light comes from the light map. `here`: for parts that move, the light of the place where they are. */
export function outdoorMaterial(name: string, level: Level, { mapped = false, here = null as THREE.IUniform<THREE.Vector3> | null, more = {} as Record<string, THREE.IUniform> } = {}): THREE.ShaderMaterial {
  const base = name.startsWith('ground') ? 'ground' : name
  const look = LOOKS[base] ?? {}
  const set = base === 'ground' ? 'cobble' : (look.set ?? base)
  const p = art().pictures
  const own = OWN.has(base)
  const surface = own ? null : p[`${look.weave ?? set}.surface`]
  const weave = look.weave ?? set
  const bumps = own ? null : p[`${weave}.normal`]
  const leaves = base === 'greens'
  const defines: Record<string, ''> = {
    ...(level === 'low' ? { PLAIN: '' } : {}),
    ...(mapped ? { LIGHT_MAP: '' } : here ? { LOOSE: '' } : {}),
    ...(surface ? { SURFACE: '' } : {}),
    ...(bumps ? { BUMPS: '' } : {}),
    ...(look.metal ? { METAL: '' } : {}),
    ...(base === 'bleached' || base === 'flutter' ? { DYED: '' } : {}),
    ...(leaves ? { LEAVES: '' } : {}),
    ...(base === 'hot' ? { ALONG: '' } : {}),
    ...(base === 'flutter' ? { FLUTTER: '' } : {}),
  }
  const fragment = { ground: GROUND, panes: PANES, water: WATER, coal: COAL, dark: DARK, hot: HOT, glass: GLASSWARE }[base] ?? SURFACE
  return new THREE.ShaderMaterial({
    name: `outdoor-${base}`,
    defines,
    uniforms: {
      ...openAir,
      map: texture(`${set}.colour`),
      normalMap: { value: bumps ?? null },
      surfaceMap: { value: surface ?? null },
      bakeMap: texture('village.light'),
      rough: { value: look.rough ?? 1 },
      relief: { value: look.relief ?? 1 },
      moss: { value: level === 'low' ? 0 : (look.moss ?? 0) },
      ...(base === 'ground' ? { mudMap: texture('mud.colour'), mudBump: texture('mud.normal'), mudSurface: texture('mud.surface'), turfMap: texture('turf.colour'), turfBump: texture('turf.normal'), sandMap: texture('sand.colour'), sandBump: texture('sand.normal') } : {}),
      ...(here ? { bakeHere: here } : {}),
      ...more,
    },
    vertexShader: VERTEX,
    fragmentShader: fragment,
    ...(leaves ? { side: THREE.DoubleSide, alphaToCoverage: level !== 'low' } : {}),
    ...(base === 'glass' ? { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {}),
  })
}

/** Written into the same cube-root scale as the bake, for `here`. */
export const bakeOf = (forge: number, sky: number, lamps: number): THREE.Vector3 => new THREE.Vector3(Math.cbrt(forge / baked.top.forge), Math.cbrt(sky / baked.top.sky), Math.cbrt(lamps / baked.top.lamps))
