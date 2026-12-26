import { Canvas, useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { listenToPointer } from '../input/pointer'
import { FrameRate, wantsFrameRate } from '../ui/FrameRate'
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
  return (
    <Canvas shadows="percentage" camera={{ fov: 40, near: 0.05, far: 40 }} gl={{ antialias: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => void listenToPointer(gl.domElement)}>
      <World />
      <FirstFrames done={ready} />
      {wantsFrameRate && <FrameRate />}
    </Canvas>
  )
}
