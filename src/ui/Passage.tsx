/** Darkness for the blink of an eye, on the way through the door. The 3D side sets how dark it is. */
import { useEffect, useRef } from 'react'
import { t } from '../i18n'
import { useGame } from '../state/game'
import { onScreen } from '../world/runtime'
import { useLoading } from '../world/art/progress'

export function Passage() {
  const veil = useRef<HTMLDivElement>(null)
  // Only for a game that goes on outside: the square may still be on its way here.
  const waits = useGame((s) => s.phase === 'play' && s.place === 'square' && !s.squareReady)
  const share = useLoading((s) => s.outside)
  useEffect(() => {
    onScreen.passage = veil.current
    return () => void (onScreen.passage = null)
  }, [])
  return (
    <div className="passage" ref={veil}>
      {waits && (
        <div className="loading is-inner">
          <p className="what">{t.menu.loadingSquare}</p>
          <div className="bar" role="progressbar" aria-label={t.menu.loadingSquare} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
            <span style={{ transform: `scaleX(${share.toFixed(3)})` }} />
          </div>
        </div>
      )}
    </div>
  )
}
