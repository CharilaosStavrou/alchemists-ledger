/** How far the download is. Apart from the loader, so the first page does not need three.js for it. */
import { create } from 'zustand'
import type { Art } from './load'

/** `share` of the first download that has arrived, 0 to 1. `later` counts the bytes that came after the start. */
export const useLoading = create<{ share: number; art: Art | null; later: number }>()(() => ({ share: 0, art: null, later: 0 }))
