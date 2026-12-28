/** At which end of the way he stands. Apart from the game state, because it is only something to read. */
import { create } from 'zustand'
import type { Edge } from './walk'

export const useEdge = create<{ edge: Edge | null }>()(() => ({ edge: null }))
