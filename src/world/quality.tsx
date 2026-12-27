import { PerformanceMonitor } from '@react-three/drei'
import { create } from 'zustand'
import { useSettings } from '../state/settings'

export type Level = 'low' | 'medium' | 'high'

export interface Detail {
  /** Real pixels for each pixel of the page, at most. */
  pixels: number
  /** 0 is none, 1024 the fire only, 2048 the window too. */
  shadows: number
  motes: number
  /** Drawn through Picture.tsx: glow, filmic tones, colour. Low goes straight to the screen. */
  picture: boolean
  /** Smooth edges: samples for each pixel. */
  samples: number
  /** Contact shade. */
  shade: boolean
}

export const DETAIL: Record<Level, Detail> = {
  low: { pixels: 0.85, shadows: 0, motes: 0, picture: false, samples: 0, shade: false },
  medium: { pixels: 1.25, shadows: 1024, motes: 90, picture: true, samples: 2, shade: false },
  high: { pixels: 1.5, shadows: 2048, motes: 220, picture: true, samples: 4, shade: true },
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

/** How many real pixels to draw for each pixel of the page. */
export function pixelDensity(level: Level): number {
  const { pixels } = DETAIL[level]
  return pixels < 1 ? pixels : Math.min(window.devicePixelRatio || 1, pixels)
}

/** Lowers the detail when "Automatic" runs too slowly. */
export function QualityControl() {
  const level = useLevel()
  const auto = useSettings((s) => s.quality === 'auto')

  // A new level starts a new monitor, so the pause while shaders compile is not judged twice.
  return auto && level !== 'low' ? <PerformanceMonitor key={level} ms={400} iterations={8} threshold={0.75} bounds={() => [ENOUGH_FPS, Infinity]} onDecline={stepDown} /> : null
}
