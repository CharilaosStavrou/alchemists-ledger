import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import { useSettings } from '../state/settings'

export type Level = 'low' | 'medium' | 'high'

export const DETAIL: Record<Level, { pixels: number; shadows: number; motes: number }> = {
  low: { pixels: 0.85, shadows: 0, motes: 0 },
  medium: { pixels: 1.25, shadows: 1024, motes: 40 },
  high: { pixels: 2, shadows: 2048, motes: 80 },
}

const LOWER: Record<Level, Level> = { high: 'medium', medium: 'low', low: 'low' }

/** What "Automatic" has settled on so far. It only ever steps down. */
const useAuto = create<{ level: Level }>()(() => ({ level: 'high' }))

export function useLevel(): Level {
  const chosen = useSettings((s) => s.quality)
  const auto = useAuto((s) => s.level)
  return chosen === 'auto' ? auto : chosen
}

const WINDOW_SECONDS = 2
const TOO_SLOW = 48

/** Applies the pixel density, and lowers the detail when "Automatic" runs too slowly. */
export function QualityControl() {
  const level = useLevel()
  const setDpr = useThree((s) => s.setDpr)
  const sample = useRef({ time: 0, frames: 0, slow: 0, skip: 3 })

  useEffect(() => {
    const native = window.devicePixelRatio || 1
    setDpr(DETAIL[level].pixels < 1 ? DETAIL[level].pixels : Math.min(native, DETAIL[level].pixels))
    // Give new shaders time to compile before judging again.
    sample.current = { time: 0, frames: 0, slow: 0, skip: 2 }
  }, [level, setDpr])

  useFrame((_, dt) => {
    if (useSettings.getState().quality !== 'auto' || document.hidden) return
    const s = sample.current
    s.time += dt
    s.frames++
    if (s.time < WINDOW_SECONDS) return
    const fps = s.frames / s.time
    s.time = s.frames = 0
    if (s.skip > 0) return void s.skip--
    s.slow = fps < TOO_SLOW ? s.slow + 1 : 0
    if (s.slow >= 2) useAuto.setState((a) => ({ level: LOWER[a.level] }))
  })
  return null
}
