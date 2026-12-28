/** The sky as every shader sees it: sun, moon, stars, clouds, weather, and the land below. Works for any direction, indoors and out. */
import * as THREE from 'three'
import { cloudy } from '../fx/noise'
import { emptyLight, type Light } from './hours'
import { REACH } from './valley'

/** The light of this moment, as it is shown. */
export const light: Light = emptyLight()

/** One object, shared by every material that shows the sky. */
export const skyNow = {
  skyHigh: { value: light.high },
  skyLow: { value: light.low },
  skyGlow: { value: light.glow },
  cloudBright: { value: light.bright },
  cloudDull: { value: light.dull },
  skyHaze: { value: light.haze },
  landLight: { value: light.land },
  sunAt: { value: light.sun },
  moonAt: { value: light.moon },
  /** Cloud, rain, mist, stars. */
  weather: { value: new THREE.Vector4() },
  /** Lit windows, and where the clouds have drifted to. */
  lamps: { value: 0 },
  drift: { value: new THREE.Vector2() },
  skyTime: { value: 0 },
  /** Lightning: how bright, and in which direction it stands. */
  flash: { value: 0 },
  flashAt: { value: new THREE.Vector3(-1, 0.1, 0) },
  cloudy: { value: cloudy },
  /** More air before the land for whoever stands outdoors, where nothing frames it. */
  landAir: { value: 0 },
  land: { value: null as THREE.Texture | null },
  marks: { value: null as THREE.Texture | null },
}

export const SKY = /* glsl */ `
uniform vec3 skyHigh, skyLow, skyGlow, cloudBright, cloudDull, skyHaze, landLight, sunAt, moonAt, flashAt;
uniform vec4 weather; uniform vec2 drift; uniform float lamps, skyTime, flash, landAir; uniform sampler2D cloudy, land, marks;

vec3 starsAt(vec3 d) {
  // A grid on the sky with at most one star in each cell, each a little off its middle.
  vec2 g = vec2(atan(d.z, d.x) * 36.0, asin(clamp(d.y, -1.0, 1.0)) * 40.0), i = floor(g), f = g - i;
  vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9)))) * 43758.5453);
  float far = length(f - 0.2 - h.xy * 0.6), big = h.z * h.z * h.z;
  float twinkle = 0.72 + 0.28 * sin(skyTime * (1.2 + h.x * 2.4) + h.y * 40.0);
  return mix(vec3(0.75, 0.85, 1.2), vec3(1.2, 1.0, 0.8), h.x) * smoothstep(0.062 + big * 0.06, 0.0, far) * (0.10 + 1.5 * big) * twinkle * step(0.62, h.y);
}

/** What stands in this direction, from the ground up. d has length one. */
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0), toSun = max(dot(d, sunAt), 0.0), toMoon = max(dot(d, moonAt), 0.0);
  vec3 c = mix(skyLow, skyHigh, smoothstep(0.0, 1.0, pow(max(up, 0.0), 0.44)));
  // Near the sun the horizon burns, farther away it only blushes.
  c += skyGlow * (pow(max(toSun, 0.0), 5.0) * 0.30 + pow(max(toSun, 0.0), 40.0) * 0.55) * (1.0 - up * 0.6);
  c += starsAt(d) * weather.w * smoothstep(0.0, 0.16, d.y);
  float clear = 1.0 - weather.x;
  c += skyGlow * smoothstep(0.99955, 0.99975, toSun) * 14.0 * clear;
  // The moon: a disc with its dark seas, and a pale ring of light in the air.
  vec3 side = normalize(cross(moonAt, vec3(0.0, 1.0, 0.0)));
  vec2 face = vec2(dot(d, side), dot(d, cross(side, moonAt))) / 0.030;
  float disc = smoothstep(1.0, 0.94, length(face)) * step(0.5, toMoon), seas = texture2D(cloudy, face * 0.17 + 0.37).r;
  c += (vec3(0.95, 0.97, 1.0) * disc * (0.72 + 0.95 * smoothstep(0.62, 0.36, seas)) * 1.35 + vec3(0.35, 0.48, 0.80) * (pow(max(toMoon, 0.0), 220.0) * 0.16 + pow(max(toMoon, 0.0), 24.0) * 0.035)) * weather.w;

  // Clouds lie on a flat layer above, so they crowd together toward the horizon.
  vec2 p = d.xz / (up + 0.14) * 0.085 + drift;
  float n = texture2D(cloudy, p).r * 0.56 + texture2D(cloudy, p * 2.3 + vec2(0.31, drift.x * 0.6)).g * 0.29 + texture2D(cloudy, p * 5.7 - drift).b * 0.15;
  float cover = mix(0.66, 0.24, weather.x), body = smoothstep(cover, cover + 0.17, n), thick = smoothstep(cover + 0.05, cover + 0.34, n);
  vec3 cloud = mix(cloudBright + skyGlow * pow(max(toSun, 0.0), 6.0) * 0.55, cloudDull, thick * (0.55 + 0.45 * weather.x));
  // Lightning lights the clouds from within, most where it stands.
  float near = pow(max(dot(d, flashAt), 0.0), 9.0);
  cloud += vec3(0.62, 0.72, 1.0) * flash * (0.16 + near * 1.5) * (0.6 + 0.8 * n);
  c = mix(c, cloud, body * smoothstep(-0.02, 0.10, d.y) * (0.55 + 0.45 * weather.x));

  float misty = max(weather.z, weather.y * 0.55);
  // Mountains, hills and the village, with more air in front of them the farther they are.
  vec2 at = vec2(atan(d.x, -d.z) * 0.15915494 + 0.5, (degrees(asin(clamp(d.y, -1.0, 1.0))) - ${REACH.bottom.toFixed(1)}) / ${(REACH.top - REACH.bottom).toFixed(1)});
  vec2 dx = dFdx(d.xz) * 0.16, dy = dFdy(d.xz) * 0.16;
  float blur = clamp(log2(max(length(dx), length(dy)) * 4096.0 * 1.4), 0.0, 5.0);
  vec4 m = textureLod(marks, at, blur), l = textureLod(land, at, blur);
  float below = step(at.y, 1.0);
  vec3 air = skyHaze + skyGlow * pow(max(toSun, 0.0), 5.0) * 0.22 + vec3(0.30, 0.36, 0.52) * flash * (0.2 + near);
  c = mix(c, mix(mix(landLight * vec3(0.30, 0.36, 0.48), air, 0.58), air, misty * 0.8), m.r * below * (1.0 - misty * 0.85));
  vec3 ground = l.rgb / max(l.a, 0.01) * landLight * (1.0 + flash * 1.5);
  // Below the picture the slope at one's feet goes on: grass and bushes, as they lie on the ground there.
  float under = smoothstep(0.16, 0.03, at.y), far = m.g * (1.0 - under);
  if (under > 0.0) {
    vec2 g = d.xz / max(-d.y, 0.05);
    float wide = texture2D(cloudy, g * 0.21).r, tufts = texture2D(cloudy, g * 1.7 + 0.4).g, blades = texture2D(cloudy, g * 6.1).b, bush = smoothstep(0.56, 0.66, texture2D(cloudy, g * 0.83 + 0.17).r);
    vec3 grass = mix(vec3(0.105, 0.135, 0.040), vec3(0.205, 0.205, 0.080), smoothstep(0.3, 0.7, wide)) * (0.45 + 0.65 * tufts + 0.45 * blades);
    ground = mix(ground, mix(grass, vec3(0.045, 0.066, 0.022) * (0.5 + 1.6 * blades), bush) * landLight * (1.0 + flash * 1.5), under);
  }
  ground = mix(ground, air, clamp(landAir * (1.0 - 0.6 * under) + far * (0.34 - landAir * 0.5 + misty * 1.5) + misty * (0.16 + 0.40 * smoothstep(0.0, 0.14, far)), 0.0, 0.97));
  c = mix(c, ground, clamp(l.a, 0.0, 1.0) * below);
  // A warm window here and there, and its light in the damp air.
  float lit = (m.b + textureLod(marks, at, 4.0).b * (0.8 + misty * 2.0)) * (1.0 - under);
  c += vec3(1.0, 0.52, 0.17) * lit * lamps * (2.6 - 1.4 * misty) * below;
  // Curtains of rain, far off.
  c = mix(c, air * 0.86, weather.y * 0.36 * smoothstep(0.45, 0.0, abs(d.y - 0.05)));
  return c;
}`
