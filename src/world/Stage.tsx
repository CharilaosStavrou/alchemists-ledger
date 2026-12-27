import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { listenToPointer } from '../input/pointer'
import { stayInside } from '../state/game'
import { FrameRate, wantsFrameRate } from '../ui/FrameRate'
import { loadVillage, refine, startLoading } from './art/load'
import { useLoading } from './art/progress'
import { pixelDensity, useLevel } from './quality'
import { World } from './World'

/**
 * Reports once the first frames are really on screen. Before that, still behind the loading screen, the whole room
 * is drawn once, also what is hidden or behind the camera: so nothing stutters when it is first seen in the game.
 */
function FirstFrames({ done }: { done: () => void }) {
  const seen = useRef(0)
  const held = useRef<{ thing: THREE.Object3D; visible: boolean; culled: boolean }[]>([])
  useFrame(({ gl, scene, camera }) => {
    seen.current++
    if (seen.current === 1) {
      gl.compile(scene, camera)
      scene.traverse((thing) => {
        held.current.push({ thing, visible: thing.visible, culled: thing.frustumCulled })
        // A lamp that joins later would change every material, so the lamps stay as they are.
        if (!(thing as THREE.Light).isLight) thing.visible = true
        thing.frustumCulled = false
      })
    } else if (seen.current === 2) {
      for (const { thing, visible, culled } of held.current) Object.assign(thing, { visible, frustumCulled: culled })
      held.current = []
    }
    if (seen.current === 4) done()
  })
  return null
}

/** Waits for the models and pictures, then builds the room. */
function Loaded({ ready }: { ready: () => void }) {
  const gl = useThree((s) => s.gl)
  const art = useLoading((s) => s.art)
  const [failure, setFailure] = useState<Error | null>(null)
  const [running, setRunning] = useState(false)
  const plain = useLevel() === 'low'
  useEffect(() => void startLoading(gl).catch(setFailure), [gl])
  // The square comes first, because he may want to go out. If the connection fails, it is asked for again a little later.
  const outside = useLoading((s) => s.village !== null)
  useEffect(() => {
    if (!running || outside) return
    let timer = 0
    const ask = () =>
      void loadVillage(gl).catch(() => {
        stayInside()
        timer = window.setTimeout(ask, 6000)
      })
    timer = window.setTimeout(ask, 400)
    return () => clearTimeout(timer)
  }, [running, outside, gl])
  // Low does without the finer pictures. Whoever turns it up later gets them then.
  useEffect(() => {
    if (!outside || plain) return
    const soon = setTimeout(() => void refine(gl), 1500)
    return () => clearTimeout(soon)
  }, [outside, plain, gl])
  // Thrown here, so that the page can say so.
  if (failure) throw failure
  if (!art) return null
  return (
    <>
      <World />
      <FirstFrames
        done={() => {
          ready()
          setRunning(true)
        }}
      />
      {wantsFrameRate && <FrameRate />}
    </>
  )
}

/** Everything in 3D. Loaded after the first paint, because three.js is the heavy part. */
export default function Stage({ ready }: { ready: () => void }) {
  // Given to the canvas itself: set anywhere else, the next redraw of the page would undo it.
  const dpr = pixelDensity(useLevel())
  // No smoothing by the screen itself: Medium and High smooth their edges in Picture.tsx, and Low needs the speed.
  return (
    <Canvas dpr={dpr} shadows="percentage" camera={{ fov: 40, near: 0.05, far: 40 }} gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.AgXToneMapping }} onCreated={({ gl }) => void listenToPointer(gl.domElement)}>
      <Loaded ready={ready} />
    </Canvas>
  )
}
