/** How far the download is. Apart from the loader, so the first page does not need three.js for it. */
import { create } from 'zustand'
import type { Art } from './load'

/** `share` of the download that has arrived, 0 to 1. */
export const useLoading = create<{ share: number; art: Art | null }>()(() => ({ share: 0, art: null }))
