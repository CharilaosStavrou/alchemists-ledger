/**
 * The dark shell outside the workshop. Walls, floor and ceiling are real pieces with real gaps between them,
 * and behind every gap there has to be darkness, not the void.
 */
import type * as THREE from 'three'
import { ROOM } from '../layout'
import { Kit } from './kit'

const BLACK = '#050403'
const THICK = 0.4
/** Far enough out that the deep windows end before it. */
const AWAY = 0.55

export function buildRoom(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ, height } = ROOM
  const [w, d] = [maxX - minX + AWAY * 2, maxZ - minZ + AWAY * 2]
  const [top, low] = [height + 0.12, -0.12]
  const k = new Kit()
  k.box([w, THICK, d], [0, low - THICK / 2, 0], BLACK)
  k.box([w, THICK, d], [0, top + THICK / 2, 0], BLACK)
  for (const s of [-1, 1]) {
    k.box([w + THICK * 2, top - low + THICK * 2, THICK], [0, (top + low) / 2, s * (d / 2 + THICK / 2)], BLACK)
    k.box([THICK, top - low + THICK * 2, d], [s * (w / 2 + THICK / 2), (top + low) / 2, 0], BLACK)
  }
  return k.build()
}
