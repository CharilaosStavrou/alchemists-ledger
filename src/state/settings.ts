import { create } from 'zustand'
import { browserStorage, DEFAULT_SETTINGS, loadSettings, storeSettings, type Settings } from '../save/save'

const store = browserStorage()
const prefersCalm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export const useSettings = create<Settings>()(() => loadSettings(store, { ...DEFAULT_SETTINGS, reducedMotion: prefersCalm }))

export function changeSettings(change: Partial<Settings>): void {
  useSettings.setState(change)
  storeSettings(store, useSettings.getState())
}
