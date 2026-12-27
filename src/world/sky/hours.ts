/** The light of every hour, and what the weather makes of it. Colours are linear, in the units of the baked light. */
import * as THREE from 'three'
import { BALANCE } from '../../data/balance'
import { hourOf, moonRun, sunRun } from '../../sim/day'
import { clamp, lerp, smooth } from '../../sim/maths'
import type { Air } from '../../sim/weather'

type Rgb = readonly [number, number, number]

interface Hour {
  at: number
  /** What the sky sends into the room. */
  room: Rgb
  /** The sky overhead and at the horizon. */
  high: Rgb
  low: Rgb
  /** Light round the sun, wherever it is. */
  glow: Rgb
  /** How far the eye opens. */
  eye: number
}

/**
 * 20.4 is the dusk that the workshop was first painted for, and its numbers are the ones from then.
 * The room must stay readable at night, so the night is a deep blue and the eye is wide open, never black.
 */
export const HOURS: readonly Hour[] = [
  { at: 0, room: [0.36, 0.6, 1.35], high: [0.004, 0.009, 0.028], low: [0.013, 0.023, 0.054], glow: [0.013, 0.023, 0.054], eye: 1.76 },
  { at: 4.4, room: [0.36, 0.6, 1.35], high: [0.004, 0.009, 0.028], low: [0.013, 0.023, 0.054], glow: [0.013, 0.023, 0.054], eye: 1.76 },
  { at: 5.4, room: [1.25, 1.35, 2.3], high: [0.045, 0.080, 0.210], low: [0.22, 0.17, 0.24], glow: [0.8, 0.24, 0.12], eye: 1.7 },
  { at: 6.4, room: [3.9, 3.1, 3.5], high: [0.13, 0.21, 0.46], low: [0.95, 0.52, 0.42], glow: [0.95, 0.52, 0.42], eye: 1.5 },
  { at: 8, room: [9.8, 8.8, 8.1], high: [0.2, 0.5, 1.3], low: [0.92, 0.92, 1.02], glow: [0.92, 0.92, 1.02], eye: 1.42 },
  { at: 11, room: [15.4, 14.2, 12.6], high: [0.16, 0.52, 1.62], low: [0.66, 1.0, 1.55], glow: [0.66, 1.0, 1.55], eye: 1.48 },
  { at: 14, room: [15.4, 14.1, 12.4], high: [0.16, 0.52, 1.62], low: [0.7, 1.0, 1.5], glow: [0.7, 1.0, 1.5], eye: 1.48 },
  { at: 16.6, room: [11.7, 9.9, 7.8], high: [0.2, 0.44, 1.05], low: [1.02, 0.8, 0.55], glow: [1.3, 0.68, 0.22], eye: 1.22 },
  { at: 18.2, room: [7.0, 4.6, 2.9], high: [0.15, 0.22, 0.46], low: [0.86, 0.34, 0.085], glow: [1.8, 0.58, 0.075], eye: 1.36 },
  { at: 19.5, room: [3.5, 2.3, 2.5], high: [0.065, 0.095, 0.27], low: [0.6, 0.175, 0.06], glow: [1.45, 0.3, 0.04], eye: 1.54 },
  { at: 20.4, room: [1.36, 1.972, 3.4], high: [0.026, 0.072, 0.235], low: [0.20, 0.22, 0.36], glow: [0.95, 0.27, 0.08], eye: 1.7 },
  { at: 21.6, room: [0.6, 0.92, 1.95], high: [0.007, 0.016, 0.055], low: [0.030, 0.046, 0.110], glow: [0.10, 0.03, 0.02], eye: 1.74 },
  { at: 22.6, room: [0.36, 0.6, 1.35], high: [0.004, 0.009, 0.028], low: [0.013, 0.023, 0.054], glow: [0.013, 0.023, 0.054], eye: 1.76 },
]

/** Everything the sky and the room need to know, as plain numbers that can be mixed. */
export interface Light {
  room: THREE.Color
  high: THREE.Color
  low: THREE.Color
  glow: THREE.Color
  /** Clouds where the light falls on them, and below. */
  bright: THREE.Color
  dull: THREE.Color
  /** Fog and rain in the distance. */
  haze: THREE.Color
  /** What falls on fields and roofs. */
  land: THREE.Color
  /** The light straight from the sun or the moon. */
  beam: THREE.Color
  /** Toward the sun, and toward the moon. */
  sun: THREE.Vector3
  moon: THREE.Vector3
  /** Where the beam comes from. */
  from: THREE.Vector3
  numbers: { eye: number; stars: number; lamps: number; cloud: number; rain: number; wind: number; mist: number; thunder: number }
}

export const emptyLight = (): Light => ({
  room: new THREE.Color(), high: new THREE.Color(), low: new THREE.Color(), glow: new THREE.Color(), bright: new THREE.Color(), dull: new THREE.Color(), haze: new THREE.Color(), land: new THREE.Color(), beam: new THREE.Color(),
  sun: new THREE.Vector3(0, 1, 0), moon: new THREE.Vector3(0, 1, 0), from: new THREE.Vector3(-1, 0.3, 0),
  numbers: { eye: 1.7, stars: 0, lamps: 0, cloud: 0, rain: 0, wind: 0, mist: 0, thunder: 0 },
})

/** Across the sky from east over south to west, a little north of west by the end: in summer the sun looks in at the big window. */
function arc(run: number, highest: number, into: THREE.Vector3): THREE.Vector3 {
  const turn = lerp(-0.12, Math.PI + 0.16, run)
  const up = Math.sin(Math.PI * clamp(run, -0.2, 1.2)) * highest
  return into.set(Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)).normalize()
}

const grey = new THREE.Color()
/** Takes colour out, and light away. */
const veil = (c: THREE.Color, colourless: number, k: number): THREE.Color => {
  const l = c.r * 0.3 + c.g * 0.5 + c.b * 0.2
  return c.lerp(grey.setRGB(l * 0.94, l, l * 1.08), colourless).multiplyScalar(k)
}

/** Works out the light for one moment. */
export function lightAt(time: number, air: Air, out: Light): Light {
  const h = hourOf(time)
  const next = HOURS.findIndex((k) => k.at > h)
  const b = HOURS[next < 0 ? 0 : next]!
  const a = HOURS[(next < 0 ? HOURS.length : next) - 1]!
  const t = smooth(h, a.at, next < 0 ? 24 : b.at)
  const mixed = (key: 'room' | 'high' | 'low' | 'glow', c: THREE.Color) => c.setRGB(lerp(a[key][0], b[key][0], t), lerp(a[key][1], b[key][1], t), lerp(a[key][2], b[key][2], t))
  mixed('room', out.room)
  mixed('high', out.high)
  mixed('low', out.low)
  mixed('glow', out.glow)

  arc(sunRun(time), 0.96, out.sun)
  arc(moonRun(time), 0.62, out.moon)
  const [sunUp, moonUp] = [smooth(out.sun.y, 0.015, 0.16), smooth(out.moon.y, 0.04, 0.25)]
  const dark = 1 - smooth(out.sun.y, -0.24, 0.02)
  const { cloud, rain, wind, mist, thunder } = air
  // Straight light has to find a gap in the clouds.
  const open = (1 - smooth(cloud, 0.3, 0.85)) * (1 - mist * 0.85)

  out.beam.setRGB(0, 0, 0)
  if (sunUp > 0) {
    const low = 1 - smooth(out.sun.y, 0.15, 0.8)
    out.beam.setRGB(38, lerp(35, 14.5, low), lerp(30, 2.6, low)).multiplyScalar(sunUp * open)
    out.from.copy(out.sun)
  } else if (dark > 0.5) {
    out.beam.setRGB(1.3, 1.95, 3.5).multiplyScalar(moonUp * open * smooth(dark, 0.5, 1))
    out.from.copy(out.moon)
  }

  const lit = out.room.r * 0.3 + out.room.g * 0.5 + out.room.b * 0.2
  out.bright.copy(out.low).lerp(out.glow, 0.35).multiplyScalar(1.15).add(grey.setRGB(0.10, 0.11, 0.12).multiplyScalar(lit * (1 - dark * 0.86)))
  out.dull.copy(out.high).lerp(out.low, 0.45).multiplyScalar(0.62)
  out.haze.copy(out.low).lerp(out.high, 0.3)

  // Clouds take the colour out of everything, and thick ones the light. Moonlight behind them is gone.
  veil(out.room, cloud * 0.62, 1 - cloud * 0.30 - rain * 0.16 - thunder * 0.14)
  veil(out.high, cloud * 0.72, 1 - cloud * 0.18 - rain * 0.25 - thunder * 0.2)
  veil(out.low, cloud * 0.72, 1 - cloud * 0.30 - rain * 0.25 - thunder * 0.2)
  veil(out.glow, cloud * 0.5, 1 - cloud * 0.86)
  veil(out.bright, cloud * 0.68, 1 - cloud * 0.34 - rain * 0.25 - thunder * 0.2)
  veil(out.dull, cloud * 0.68, 1 - cloud * 0.26 - rain * 0.25 - thunder * 0.3)
  veil(out.haze, Math.max(cloud * 0.7, mist * 0.6), 1 - cloud * 0.25 - rain * 0.2 - thunder * 0.2 + mist * 0.15)
  out.land.copy(out.room).multiplyScalar(0.115).add(grey.copy(out.beam).multiplyScalar(0.032))

  Object.assign(out.numbers, {
    // On a grey day and at night the eye opens a little more.
    eye: lerp(a.eye, b.eye, t) * (1 + cloud * 0.07 + thunder * 0.03),
    stars: smooth(dark, 0.55, 1) * (1 - smooth(cloud, 0.15, 0.8)) * (1 - mist * 0.8),
    // Late at night only a few still sit up.
    lamps: Math.max(smooth(dark, 0.12, 0.6), rain * 0.3, thunder * 0.55) * (h > 22.5 || h < BALANCE.day.parts.dawn ? 0.72 : 1),
    cloud, rain, wind, mist, thunder,
  })
  return out
}

const COLOURS = ['room', 'high', 'low', 'glow', 'bright', 'dull', 'haze', 'land', 'beam'] as const
/** Moves one light toward another, for when the hour jumps: from the title into the game, or on waking up. */
export function easeLight(now: Light, to: Light, k: number): void {
  const before = now.beam.clone()
  for (const c of COLOURS) now[c].lerp(to[c], k)
  now.sun.lerp(to.sun, k).normalize()
  now.moon.lerp(to.moon, k).normalize()
  // The beam may only turn while it is weak, or its light would sweep through the room.
  // So it first fades where it was, turns in the dark, and comes up again.
  if (k >= 1 || now.from.dot(to.from) > 0.995) now.from.copy(to.from)
  else {
    now.beam.copy(before).multiplyScalar(1 - k)
    if (Math.max(now.beam.r, now.beam.b) < 0.25) now.from.copy(to.from)
  }
  for (const key of Object.keys(to.numbers) as (keyof Light['numbers'])[]) now.numbers[key] += (to.numbers[key] - now.numbers[key]) * k
}
