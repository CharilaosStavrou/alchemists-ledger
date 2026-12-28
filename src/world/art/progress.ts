/** How far the download is. Apart from the loader, so the first page does not need three.js for it. */
import { create } from 'zustand'
import type { Art, Village } from './load'

/** `share` of the first download that has arrived, 0 to 1. `later` counts the bytes that came after the start.
 * `outside` is the share of the square that has arrived, and `village` is there once it can be built. */
export const useLoading = create<{ share: number; art: Art | null; later: number; outside: number; village: Village | null }>()(() => ({ share: 0, art: null, later: 0, outside: 0, village: null }))
