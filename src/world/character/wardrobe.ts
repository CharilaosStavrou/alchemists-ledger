/**
 * The alchemist is a body plus three separate slots. A piece of clothing says
 * which limbs it covers and how to build each part, so a new hat or coat is
 * one more entry here and nothing else changes.
 *
 * Every limb is built around its own joint, facing north (-z).
 */
import * as THREE from 'three'
import { Kit } from '../models/kit'
import { C } from '../models/palette'

export type Limb = 'torso' | 'head' | 'upperArm' | 'foreArm' | 'thigh' | 'shin'
export type Slot = 'hat' | 'outfit' | 'gloves'
type Build = Partial<Record<Limb, (k: Kit, side: number) => void>>

const SKIN = '#d9a27a'
const HAIR = '#5a3520'

const body: Build = {
  torso: (k) => k.cylinder(0.055, 0.065, 0.1, [0, 0.47, 0], SKIN, { sides: 8 }),
  head: (k) => {
    k.ball(0.165, [0, 0.15, 0], SKIN, { detail: 2, scale: [0.95, 1.06, 0.97], vary: 0.025 })
    // Hair at the back and sides.
    k.ball(0.172, [0, 0.175, 0.035], HAIR, { detail: 1, scale: [1, 1.02, 0.95], vary: 0.1 })
    for (const s of [-1, 1]) {
      k.ball(0.055, [s * 0.145, 0.1, 0.02], HAIR, { detail: 1, scale: [0.6, 1.35, 1] })
      k.ball(0.0185, [s * 0.058, 0.165, -0.147], '#2b1c14', { detail: 1, scale: [1, 1.25, 0.6], vary: 0 })
      k.box([0.052, 0.012, 0.014], [s * 0.06, 0.208, -0.146], HAIR, { rot: [0, 0, s * 0.1], cut: 0.003 })
      k.ball(0.028, [s * 0.09, 0.115, -0.125], '#d98a68', { detail: 1, scale: [1, 0.7, 0.4], vary: 0 })
      // Round brass spectacles.
      k.ring(0.038, 0.005, [s * 0.058, 0.16, -0.165], C.brass, { sides: 12 })
    }
    k.box([0.04, 0.007, 0.007], [0, 0.166, -0.168], C.brass, { cut: 0.002 })
    k.ball(0.027, [0, 0.125, -0.165], '#cf9069', { detail: 1, scale: [0.85, 1, 1] })
    k.box([0.045, 0.008, 0.01], [0, 0.068, -0.145], '#8a4b38', { cut: 0.002, vary: 0 })
  },
  thigh: (k) => k.cylinder(0.07, 0.062, 0.3, [0, -0.15, 0], '#54402f', { sides: 8 }),
  shin: (k) => {
    k.cylinder(0.06, 0.066, 0.28, [0, -0.15, 0], C.timber, { sides: 8 })
    k.ring(0.066, 0.012, [0, -0.04, 0], C.woodLight, { rot: [Math.PI / 2, 0, 0], sides: 9 })
    k.box([0.115, 0.08, 0.21], [0, -0.32, -0.035], C.timberDark, { cut: 0.03 })
  },
  foreArm: (k) => k.ball(0.041, [0, -0.25, 0], SKIN, { detail: 1 }),
}

const outfits: Record<string, Build> = {
  /** A long teal coat, a mustard apron and a madder scarf. */
  apprentice: {
    torso: (k) => {
      k.turned([[0.275, -0.34], [0.262, -0.33], [0.2, -0.02], [0.175, 0.06], [0.195, 0.22], [0.2, 0.33], [0.15, 0.42], [0.07, 0.45]], [0, 0, 0], C.teal, { sides: 12, vary: 0.05, scale: [1, 1, 0.82] })
      // Apron, following the front of the coat.
      const apron = new THREE.CylinderGeometry(0.186, 0.268, 0.36, 8, 1, true, Math.PI - 0.85, 1.7)
      k.add(apron, C.mustard, [0, -0.15, 0], { scale: [1.02, 1, 0.86], vary: 0.05 })
      const bib = new THREE.CylinderGeometry(0.2, 0.19, 0.24, 6, 1, true, Math.PI - 0.55, 1.1)
      k.add(bib, C.mustard, [0, 0.15, 0], { scale: [1.03, 1, 0.88], vary: 0.05 })
      k.turned([[0.188, -0.03], [0.205, -0.02], [0.205, 0.03], [0.188, 0.04]], [0, 0.03, 0], C.timber, { sides: 12, scale: [1.02, 1, 0.86] })
      k.box([0.06, 0.055, 0.02], [0, 0.035, -0.178], C.brass, { cut: 0.008 })
      // Pouch and two small vials on the belt.
      k.box([0.1, 0.12, 0.06], [0.19, -0.04, -0.03], C.woodRed, { cut: 0.02, rot: [0, 0.6, 0] })
      for (const [i, hue] of ['#c96f12', '#4a8a45'].entries()) {
        k.cylinder(0.016, 0.016, 0.07, [-0.165 - i * 0.025, -0.02, -0.095 + i * 0.05], hue, { sides: 7 })
        k.cylinder(0.011, 0.011, 0.02, [-0.165 - i * 0.025, 0.024, -0.095 + i * 0.05], C.straw, { sides: 6 })
      }
      k.ring(0.095, 0.042, [0, 0.42, -0.005], C.madder, { rot: [Math.PI / 2 - 0.16, 0, 0], sides: 11, wobble: 0.006 })
      k.box([0.075, 0.2, 0.035], [0.07, 0.31, -0.165], C.madder, { rot: [0.1, 0, 0.12], cut: 0.012 })
    },
    upperArm: (k) => k.turned([[0.05, -0.27], [0.064, -0.25], [0.068, -0.08], [0.078, 0], [0.05, 0.05], [0, 0.06]], [0, 0, 0], C.teal, { sides: 9 }),
    foreArm: (k) => {
      k.turned([[0.074, -0.2], [0.062, -0.18], [0.052, 0], [0.03, 0.03], [0, 0.035]], [0, 0, 0], C.teal, { sides: 9 })
      k.ring(0.066, 0.014, [0, -0.19, 0], C.cream, { rot: [Math.PI / 2, 0, 0], sides: 9 })
    },
  },
}

const hats: Record<string, Build> = {
  /** A soft madder cap that falls to one side, with a brass pin. */
  softCap: {
    head: (k) => {
      k.turned([[0.166, 0], [0.18, 0.012], [0.18, 0.05], [0.166, 0.06]], [0, 0.225, 0.012], C.madder, { sides: 13, rot: [0.1, 0, 0] })
      k.ball(0.185, [0.04, 0.3, 0.03], C.madder, { detail: 1, scale: [1.12, 0.52, 1.08], rot: [0.12, 0, -0.24], wobble: 0.006, vary: 0.08 })
      k.ball(0.075, [0.2, 0.265, 0.045], C.madder, { detail: 1, scale: [1, 0.8, 1] })
      k.cylinder(0.026, 0.026, 0.014, [-0.085, 0.262, -0.146], C.brass, { rot: [Math.PI / 2, 0, 0.4], sides: 9 })
      k.add(new THREE.ConeGeometry(0.018, 0.2, 5), C.cream, [-0.13, 0.35, -0.1], { rot: [0.25, 0, 0.42], scale: [1, 1, 0.35] })
    },
  },
}

const gloves: Record<string, Build> = {
  leather: {
    foreArm: (k, side) => {
      k.cylinder(0.05, 0.043, 0.055, [0, -0.215, 0], C.woodRed, { sides: 8 })
      k.ball(0.055, [0, -0.262, 0], C.woodRed, { detail: 1, scale: [0.85, 1.1, 1] })
      k.ball(0.021, [side * -0.04, -0.25, -0.03], C.woodRed, { detail: 0, scale: [1, 1.7, 1] })
    },
  },
}

const slots = { hat: hats, outfit: outfits, gloves }
export type Look = Record<Slot, string | null>
export const STARTING_LOOK: Look = { hat: 'softCap', outfit: 'apprentice', gloves: 'leather' }

/** One merged mesh for a limb, wearing whatever the look says. */
export function buildLimb(limb: Limb, look: Look, side = 1): THREE.BufferGeometry {
  const k = new Kit(limb.length * 13 + side)
  body[limb]?.(k, side)
  for (const slot of Object.keys(slots) as Slot[]) {
    const worn = look[slot]
    if (worn) slots[slot][worn]?.[limb]?.(k, side)
  }
  return k.build()
}
