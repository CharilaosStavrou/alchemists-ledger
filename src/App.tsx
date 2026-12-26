import '@fontsource/almendra/latin-400.css'
import '@fontsource/almendra/latin-700.css'
import '@fontsource/alegreya/latin-400.css'
import '@fontsource/alegreya/latin-400-italic.css'
import '@fontsource/alegreya/latin-700.css'
import './ui/style.css'
import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { listenToKeys } from './input/keyboard'
import { listenToPointer } from './input/pointer'
import { useTouch } from './input/touch'
import { saveNow, useGame } from './state/game'
import { useSettings } from './state/settings'
import { StationBench } from './ui/Benches'
import { Hud } from './ui/Hud'
import { Ledger } from './ui/Ledger'
import { makePaper } from './ui/paper'
import { SettingsSheet } from './ui/Settings'
import { ReplySheet, ResultSheet } from './ui/Sheets'
import { Closing, Intro, TitleScreen } from './ui/Title'
import { World } from './world/World'

const AUTOSAVE_SECONDS = 5

function hasWebgl(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null
  } catch {
    return false
  }
}

/** Reports once the first frames are really on screen. */
function FirstFrames({ done }: { done: () => void }) {
  const seen = useRef(0)
  useFrame(() => {
    if (++seen.current === 3) done()
  })
  return null
}

export function App() {
  const [webgl] = useState(hasWebgl)
  const [ready, setReady] = useState(false)
  const game = useRef<HTMLDivElement>(null)
  const phase = useGame((s) => s.phase)
  const settings = useSettings()
  const { touch } = useTouch()

  useEffect(() => {
    makePaper()
    document.title = t.title
    document.documentElement.lang = t.language
    const stopKeys = listenToKeys()
    const timer = setInterval(saveNow, AUTOSAVE_SECONDS * 1000)
    const leaving = () => document.visibilityState === 'hidden' && saveNow()
    document.addEventListener('visibilitychange', leaving)
    window.addEventListener('pagehide', saveNow)
    return () => {
      stopKeys()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', leaving)
      window.removeEventListener('pagehide', saveNow)
    }
  }, [])

  useEffect(() => {
    const { dataset } = document.documentElement
    dataset.text = settings.textSize
    if (settings.reducedMotion) dataset.calm = ''
    else delete dataset.calm
  }, [settings.textSize, settings.reducedMotion])

  return (
    <div className={`game${touch ? ' is-touch' : ''}`} ref={game} data-phase={phase}>
      {webgl && (
        <Canvas
          shadows="percentage"
          camera={{ fov: 40, near: 0.05, far: 40 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => void listenToPointer(gl.domElement)}
        >
          <World />
          <FirstFrames done={() => setReady(true)} />
        </Canvas>
      )}
      <div className="dusk" />
      <StationBench />
      <Hud />
      <TitleScreen />
      <Intro />
      <Closing />
      <Ledger />
      <ResultSheet />
      <ReplySheet />
      <SettingsSheet />
      <div className={`loading${ready ? ' is-done' : ''}`} aria-hidden={ready}>
        <p className="name">{t.title}</p>
        {webgl ? <p className="what">{t.menu.loading}</p> : <p className="message">{t.menu.noWebgl}</p>}
      </div>
    </div>
  )
}
