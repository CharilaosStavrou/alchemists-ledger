import { Canvas, useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { listenToPointer } from '../input/pointer'
import { FrameRate, wantsFrameRate } from '../ui/FrameRate'
import { pixelDensity, useLevel } from './quality'
import { World } from './World'

/** Reports once the first frames are really on screen. */
function FirstFrames({ done }: { done: () => void }) {
  const seen = useRef(0)
  useFrame(() => {
    if (++seen.current === 3) done()
  })
  return null
}

/** Everything in 3D. Loaded after the first paint, because three.js is the heavy part. */
export default function Stage({ ready }: { ready: () => void }) {
  // Given to the canvas itself: set anywhere else, the next redraw of the page would undo it.
  const dpr = pixelDensity(useLevel())
  return (
    <Canvas dpr={dpr} shadows="percentage" camera={{ fov: 40, near: 0.05, far: 40 }} gl={{ antialias: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => void listenToPointer(gl.domElement)}>
      <World />
      <FirstFrames done={ready} />
      {wantsFrameRate && <FrameRate />}
    </Canvas>
  )
}
