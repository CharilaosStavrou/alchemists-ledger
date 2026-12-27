/** When lightning strikes, how its light comes and goes, and when its thunder arrives. */
import { useMemo } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../state/settings'

/** Never closer together than this, and each one a single swell of light: nothing here can flicker fast. */
export const REST_SECONDS = 7
const [RISE, FALL] = [0.14, 0.75]
/** Kilometres per second. */
const SOUND = 0.343

export interface Thunder {
  /** Seconds until it is heard. */
  wait: number
  /** Kilometres away. */
  far: number
  /** Which way it stands, as the sound engine needs it. */
  x: number
  z: number
}

const waiting = new Set<(t: Thunder) => void>()
/** Whoever makes the sound listens here. */
export const onThunder = (f: (t: Thunder) => void): (() => void) => {
  waiting.add(f)
  return () => void waiting.delete(f)
}

/** Brightness of one stroke, `t` seconds after it began. Soft up, slow down, with one faint second breath. */
export function glowOf(t: number): number {
  if (t < 0) return 0
  const swell = (at: number, rise: number, fall: number) => (t < at ? 0 : t < at + rise ? THREE.MathUtils.smoothstep(t, at, at + rise) : Math.exp(-(t - at - rise) / fall))
  return Math.max(swell(0, RISE, FALL * 0.45), swell(RISE * 1.6, RISE * 1.8, FALL) * 0.62)
}

const asked = { now: false }
/** For pictures and tests: strike at once. */
export const strikeNow = (): void => void (asked.now = true)

/** Returns a function that is asked every frame, and answers how bright the sky is. */
export function useLightning(): (dt: number, thunder: number, at: THREE.Vector3) => number {
  return useMemo(() => {
    let next = 4
    let age = 99
    let strength = 0
    return (dt, thunder, at) => {
      age += dt
      if (thunder > 0.3) next -= dt
      if ((thunder > 0.3 && next <= 0) || asked.now) {
        asked.now = false
        // Distances of 0.6 to 7 km: near ones are bright, and their thunder comes soon.
        const far = 0.6 + Math.random() ** 1.3 * 6.4
        next = REST_SECONDS + Math.random() ** 1.6 * 24
        age = 0
        strength = Math.min(1, 0.32 + 0.9 / (far + 0.5)) * Math.max(0.5, thunder)
        // Mostly where the big window can see it.
        const turn = (Math.random() < 0.75 ? -90 : 0) + (Math.random() - 0.5) * 80
        at.set(Math.sin(turn / 57.3), 0.13, -Math.cos(turn / 57.3)).normalize()
        for (const f of waiting) f({ wait: far / SOUND, far, x: at.x, z: at.z })
      }
      const { flashes, reducedMotion } = useSettings.getState()
      return flashes && !reducedMotion ? glowOf(age) * strength : 0
    }
  }, [])
}
