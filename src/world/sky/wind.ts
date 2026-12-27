/** What the wind does indoors: it comes down the chimney and under the door, in gusts. */
import * as THREE from 'three'
import { smooth } from '../../sim/maths'

const noise = (t: number, seed: number): number => {
  const at = (i: number) => {
    const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const [i, f] = [Math.floor(t), t - Math.floor(t)]
  return at(i) + (at(i + 1) - at(i)) * f * f * (3 - 2 * f)
}

export const wind = {
  /** 0 to 1: how hard it blows outside. */
  strong: 0,
  /** This moment: 0 a lull, 1 a gust. */
  gust: 0,
  /** What pushes the flames: below 0 up the chimney, above 0 back into the room. */
  push: 0,
}

/** How draughty it is right now, and a count that runs faster in the wind. For the shader of everything that hangs. */
export const windNow = { value: new THREE.Vector2() }

export function blow(dt: number, strong: number, pull: number, calm: boolean): void {
  wind.strong = strong
  const target = strong * (0.25 + 0.75 * smooth(noise(windNow.value.y * 0.19, 3), 0.3, 0.8))
  wind.gust += (target - wind.gust) * (1 - Math.exp(-1.6 * dt))
  wind.push += (pull - wind.push) * (1 - Math.exp(-2.5 * dt))
  windNow.value.x = (calm ? 0.25 : 1) * wind.gust
  windNow.value.y += dt * (0.8 + strong * 1.7)
}

/** Moves what hangs from the beams, and the cloak on its peg. Both hold still at the top. */
export const SWAY = /* glsl */ `
uniform vec2 windNow;
vec3 swayOf(vec3 p) {
  float t = windNow.y, much = 0.07 + windNow.x;
  #ifdef CLOAK
    float low = clamp((1.80 - p.y) / 0.95, 0.0, 1.0), k = low * low;
    // The folds breathe away from the wall, and never into it.
    float wave = 0.5 + 0.5 * sin(t * 1.1 + p.x * 9.0 - p.y * 3.0), flap = 0.5 + 0.5 * sin(t * 2.3 + p.x * 4.0 + p.y * 5.0);
    return vec3(sin(t * 0.8 + p.y * 2.0) * 0.050, 0.0, -(wave * 0.075 + flap * flap * 0.055)) * k * much;
  #else
    if (p.y < 2.2 || p.y > 2.68) return vec3(0.0);
    float low = 2.68 - p.y, own = p.x * 2.1 + p.z * 3.3;
    return vec3(sin(t * 1.25 + own) + 0.35 * sin(t * 2.9 + own * 1.7 + p.y * 6.0), 0.0, cos(t * 1.05 + own * 1.3) + 0.35 * cos(t * 3.3 + own)) * low * 0.21 * much;
  #endif
}`

const hash = (i: number, s: number): number => noise(i * 7.13 + 0.5, s)

/**
 * How bright one candle burns, about 1. A small flame is never still: it breathes, and now and then a draught catches it,
 * it ducks, and flutters back. `k` weakens that for whoever wants less motion.
 */
export function breath(t: number, own: number, draught: number, k: number): number {
  const s = hash(own, 5) * 40
  const slow = (noise(t * 0.9 + s, 1) - 0.5) * 0.20 + (noise(t * 2.7 + s, 2) - 0.5) * 0.13
  const caught = smooth(noise(t * 0.42 + s * 3, 7) + draught * 0.42, 0.70, 1.0)
  const flutter = Math.sin(t * 17 + s) * 0.10 + (noise(t * 9 + s, 4) - 0.62) * 0.55
  return 1 + (slow * (1 + draught) + caught * flutter * (0.75 + draught * 0.5)) * k
}
/** How far its tip leans over, in the same rhythm. */
export const lean = (t: number, own: number, draught: number, k: number): number => {
  const s = hash(own, 5) * 40
  return ((noise(t * 1.3 + s, 11) - 0.5) * (0.9 + draught * 2.2) + (noise(t * 5.1 + s, 12) - 0.5) * (0.25 + draught * 1.6)) * k
}
