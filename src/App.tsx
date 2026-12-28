import '@fontsource/uncial-antiqua/latin-400.css'
import './ui/style.css'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { t } from './i18n'
import { listenToKeys } from './input/keyboard'
import { useTouch } from './input/touch'
import { saveNow, useGame } from './state/game'
import { listenForStart } from './sound/mixer'
import { useSettings } from './state/settings'
import { StationBench } from './ui/Benches'
import { Hud } from './ui/Hud'
import { Ledger } from './ui/Ledger'
import { makePaper } from './ui/paper'
import { Passage } from './ui/Passage'
import { SettingsSheet } from './ui/Settings'
import { AnswerSheet, ReplySheet, ResultSheet } from './ui/Sheets'
import { Counter } from './ui/Counter'
import { Lapse } from './ui/Lapse'
import { Rise } from './ui/Rise'
import { LoadingBar } from './ui/Loading'
import { Talk } from './ui/Talk'
import { TitleScreen, Words } from './ui/Title'

const AUTOSAVE_SECONDS = 5

function hasWebgl(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null
  } catch {
    return false
  }
}

/** If the 3D part cannot be fetched or breaks, say so instead of showing an empty page. */
class Safely extends Component<{ children: ReactNode; failed: () => void }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  override componentDidCatch() {
    this.props.failed()
  }
  override render() {
    return this.state.broken ? null : this.props.children
  }
}

const Stage = lazy(() => import('./world/Stage'))

/** The dark round the edge of a candlelit room. Under the open sky there is none. */
function Rim() {
  const outside = useGame((s) => s.phase === 'play' && s.place === 'square')
  return <div className={outside ? 'dusk is-outside' : 'dusk'} />
}

export function App() {
  const [webgl] = useState(hasWebgl)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const phase = useGame((s) => s.phase)
  const settings = useSettings()
  const { touch } = useTouch()

  useEffect(() => {
    makePaper()
    // Fetched before the first number is shown, so no digit changes shape on screen.
    void document.fonts.load("20px 'Ledger Numerals'", '0')
    document.title = t.title
    document.documentElement.lang = t.language
    const stopKeys = listenToKeys()
    const stopSound = listenForStart()
    const timer = setInterval(saveNow, AUTOSAVE_SECONDS * 1000)
    const leaving = () => document.visibilityState === 'hidden' && saveNow()
    document.addEventListener('visibilitychange', leaving)
    window.addEventListener('pagehide', saveNow)
    return () => {
      stopKeys()
      stopSound()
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
    <div className={`game${touch ? ' is-touch' : ''}`} data-phase={phase}>
      {webgl && (
        <Safely failed={() => setFailed(true)}>
          <Suspense fallback={null}>
            <Stage ready={() => setReady(true)} />
          </Suspense>
        </Safely>
      )}
      <Rim />
      <Passage />
      <StationBench />
      <Talk />
      <Counter />
      <Hud />
      <Lapse />
      <TitleScreen />
      <Words />
      <Ledger />
      <ResultSheet />
      <ReplySheet />
      <AnswerSheet />
      <Rise />
      <SettingsSheet />
      <div className={`loading${ready && !failed ? ' is-done' : ''}`} aria-hidden={ready && !failed}>
        <p className="name">{t.title}</p>
        {webgl && !failed ? <LoadingBar /> : <p className="message">{webgl ? t.menu.failed : t.menu.noWebgl}</p>}
      </div>
    </div>
  )
}
