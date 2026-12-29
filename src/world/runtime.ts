/**
 * Values that change every frame. They live outside React so that moving
 * around the room never re-renders the interface.
 */
import { SPAWN } from './layout'

export const player = {
  x: SPAWN.x,
  z: SPAWN.z,
  yaw: SPAWN.yaw,
  /** Metres per second right now. */
  speed: 0,
}

export const view = {
  yaw: SPAWN.yaw,
  pitch: 0.24,
  /** Seconds since the player last turned the camera. */
  sinceLook: 99,
}

/** Set only from ?debug, to look closely at one thing for a picture. */
export const closeUp: { at: { eye: [number, number, number]; to: [number, number, number]; fov: number } | null } = { at: null }

/** What the player is asking for right now, from keys, mouse or touch. */
export const controls = {
  forward: 0,
  side: 0,
  /** Pestle effort: a held button, or the speed of dragging around the bowl. */
  hold: false,
  stir: 0,
}

/** How hard the pestle works right now, 0 to 1. */
export const grinding = { now: 0 }

/** Direction of the pestle, so the drag and the animation agree. */
export const pestle = { angle: 0 }

export type Pulse = 'lid' | 'pinch' | 'innDoor' | 'elsaDoor' | 'elsaStep' | 'martaStep' | 'tobiasStep' | 'rowanStep' | 'tobiasDoor' | 'rowanDoor' | 'clink' | 'puff' | 'snip' | 'blow' | 'blowSoft' | 'smithPump' | 'smithHiss' | 'smithDoor' | 'smithStep' | 'pump' | 'splash' | 'cool' | 'log' | 'unlog' | 'stack' | 'damper' | 'tip' | 'ladle' | 'cork' | 'post' | 'scoop' | 'reach' | 'bloom' | 'poof' | 'peacock' | 'rise' | 'coins' | 'step' | 'drip'
const pulses = new Map<Pulse, number>()

const listeners = new Set<(what: Pulse) => void>()
/** For whoever wants to know at once. The sounds do. */
export const onPulse = (f: (what: Pulse) => void): (() => void) => {
  listeners.add(f)
  return () => void listeners.delete(f)
}

/** Marks that something just happened, so the 3D world can react to it. */
export function pulse(what: Pulse): void {
  pulses.set(what, performance.now())
  for (const f of listeners) f(what)
}
/** Seconds since it last happened. */
export const since = (what: Pulse): number => (performance.now() - (pulses.get(what) ?? -1e9)) / 1000

export function placePlayer(spot: { x: number; z: number; yaw: number }): void {
  player.x = spot.x
  player.z = spot.z
  player.yaw = spot.yaw
  player.speed = 0
  view.yaw = spot.yaw
  view.pitch = 0.24
}

/** How full the bottle is while pouring, 0 to 1. */
export const pouring = { share: 0, active: false }

/** Where the people outside are, for whoever wants to talk to them, look at them or hear them. `tall` is the height of their eyes. */
export interface Whereabouts {
  x: number
  z: number
  yaw: number
  indoors: boolean
  sits: boolean
  tall: number
}
export const people: Record<'bram' | 'elsa' | 'marta' | 'tobias' | 'rowan', Whereabouts> = {
  bram: { x: 0, z: 0, yaw: 0, indoors: true, sits: false, tall: 1.61 },
  elsa: { x: 0, z: 0, yaw: 0, indoors: true, sits: false, tall: 1.57 },
  marta: { x: 0, z: 0, yaw: 0, indoors: true, sits: false, tall: 1.53 },
  tobias: { x: 0, z: 0, yaw: 0, indoors: true, sits: false, tall: 1.72 },
  rowan: { x: 0, z: 0, yaw: 0, indoors: true, sits: false, tall: 1.58 },
}
export const { bram } = people

/** Where things in the room appear on the page, in CSS pixels. Updated every frame. */
export const onScreen = {
  mortar: { x: 0, y: 0 },
  /** Height of the tool panel at the bottom, 0 when there is none. */
  panel: 0,
  /** The floating prompt, moved directly so React does not have to. */
  prompt: null as HTMLElement | null,
  /** The dark between inside and outside. */
  passage: null as HTMLElement | null,
}

/** `?bare` leaves out what came with time and weather, to measure what it costs. */
export const bare = typeof location !== 'undefined' && new URLSearchParams(location.search).has('bare')

/** How fast the clock runs. Only the addresses for testing change it: 0 holds one moment still. */
export const held = { speed: 1 }
