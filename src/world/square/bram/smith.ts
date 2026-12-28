/** What Bram and his smithy know of each other at this moment. Values that change every frame, outside React. */
import * as THREE from 'three'
import type { Mind } from './mind'

export const smith = {
  /** How far each palm is from what it holds, in metres, or null for an empty hand. The tests watch it. */
  miss: { l: null, r: null } as Record<'l' | 'r', number | null>,
  /** How far each wrist is bent, in radians. */
  bend: { l: null, r: null } as Record<'l' | 'r', number | null>,
  mind: null as Mind | null,
  /** How far the shutters are down, 0 to 1. `fresh` when nobody was there to see them move. */
  shut: 0,
  fresh: true,
  /** How far the lever is pulled, how full the bellows are, and how much air is in the coals. */
  pump: 0,
  full: 0.3,
  blown: 0.3,
  /** Where the hand takes hold of the lever. */
  handle: new THREE.Vector3(-7.85, 1.6, 13.95),
}
