/** Watches the door between the two places, so that the graphics card holds only what will be seen. */
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { useGame } from '../../state/game'
import { DOOR, type Place } from '../layout'
import { player } from '../runtime'
import { letGo, sendOne } from './cards'

/** This near to the door the other place is made ready, one picture in each frame. */
const NEAR = 2.3
/** Seconds away from the door before it is let go again. */
const PATIENCE = 6

export function Doorway() {
  const gl = useThree((s) => s.gl)
  // At the start both may be there: the workshop is always drawn once, also for a game that goes on outside.
  const now = useRef({ away: 0, clean: false })
  useFrame((_, dt) => {
    const { place, squareReady, phase, passing } = useGame.getState()
    if (phase !== 'play' || !squareReady) return
    const door = place === 'square' ? DOOR.outside : DOOR.inside
    if (passing || Math.hypot(player.x - door.x, player.z - door.z) < NEAR) {
      const other: Place = place === 'square' ? 'workshop' : 'square'
      if (!passing) sendOne(gl, other)
      now.current = { away: 0, clean: false }
      return
    }
    now.current.away += dt
    if (now.current.clean || now.current.away < PATIENCE) return
    letGo(gl, place)
    now.current.clean = true
  })
  return null
}
