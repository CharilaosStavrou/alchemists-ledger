import { PerformanceMonitor } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { create } from 'zustand'
import { useSettings } from '../state/settings'

export type Level = 'low' | 'medium' | 'high'

export const DETAIL: Record<Level, { pixels: number; shadows: number; motes: number }> = {
  low: { pixels: 0.85, shadows: 0, motes: 0 },
  medium: { pixels: 1.25, shadows: 1024, motes: 40 },
  high: { pixels: 2, shadows: 2048, motes: 80 },
}

/** Below this, "Automatic" lowers the detail. A fixed number, because a slow machine cannot tell its own refresh rate. */
const ENOUGH_FPS = 50

const LOWER: Record<Level, Level> = { high: 'medium', medium: 'low', low: 'low' }

/** What "Automatic" has settled on so far. It only ever steps down, so the picture does not flicker. */
const useAuto = create<{ level: Level }>()(() => ({ level: 'high' }))
const stepDown = () => useAuto.setState((a) => ({ level: LOWER[a.level] }))

export function useLevel(): Level {
  const chosen = useSettings((s) => s.quality)
  const auto = useAuto((s) => s.level)
  return chosen === 'auto' ? auto : chosen
}

/** Applies the pixel density, and lowers the detail when "Automatic" runs too slowly. */
export function QualityControl() {
  const level = useLevel()
  const auto = useSettings((s) => s.quality === 'auto')
  const setDpr = useThree((s) => s.setDpr)

  useEffect(() => {
    const { pixels } = DETAIL[level]
    setDpr(pixels < 1 ? pixels : Math.min(window.devicePixelRatio || 1, pixels))
  }, [level, setDpr])

  // A new level starts a new monitor, so the pause while shaders compile is not judged twice.
  return auto && level !== 'low' ? <PerformanceMonitor key={level} ms={400} iterations={8} threshold={0.75} bounds={() => [ENOUGH_FPS, Infinity]} onDecline={stepDown} /> : null
}
