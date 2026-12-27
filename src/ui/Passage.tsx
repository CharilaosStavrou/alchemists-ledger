/** Darkness for the blink of an eye, on the way through the door. The 3D side sets how dark it is. */
import { useEffect, useRef } from 'react'
import { onScreen } from '../world/runtime'

export function Passage() {
  const veil = useRef<HTMLDivElement>(null)
  useEffect(() => {
    onScreen.passage = veil.current
    return () => void (onScreen.passage = null)
  }, [])
  return <div className="passage" ref={veil} />
}
