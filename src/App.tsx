import { Canvas } from '@react-three/fiber'
import '@fontsource/almendra/latin-400.css'
import '@fontsource/almendra/latin-700.css'
import '@fontsource/alegreya/latin-400.css'
import '@fontsource/alegreya/latin-400-italic.css'
import '@fontsource/alegreya/latin-700.css'
import { World } from './world/World'
import { useGame } from './state/game'
import { STATIONS } from './world/layout'
import { player, view } from './world/runtime'

if (location.search.includes('debug')) Object.assign(window, { ledger: { useGame, player, view, STATIONS } })

export function App() {
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas shadows="percentage" camera={{ fov: 40, near: 0.05, far: 40 }}>
        <World />
      </Canvas>
    </div>
  )
}
