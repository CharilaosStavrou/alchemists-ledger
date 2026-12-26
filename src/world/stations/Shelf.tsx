import { useMemo } from 'react'
import * as THREE from 'three'
import { INGREDIENT_LOOK } from '../../data/look'
import { glass, matte } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { seeded } from '../models/random'
import { SHELF_Y } from '../models/room'

/** Where each ingredient stands on the shelf, from left to right as the player sees it. */
export const ON_SHELF = { willowBark: -0.08, woodAsh: -0.8, vinegar: -1.52 } as const
const X = -5.1

const goods = () => {
  const k = new Kit(31)
  const r = seeded(8)
  // A basket of willow bark.
  const bz = ON_SHELF.willowBark
  k.cylinder(0.24, 0.19, 0.2, [X, SHELF_Y + 0.1, bz], '#a57a42', { sides: 14, open: true, rows: 5, wobble: 0.004, vary: 0.2 })
  k.cylinder(0.2, 0.2, 0.02, [X, SHELF_Y + 0.13, bz], '#5f3d22', { sides: 12 })
  k.ring(0.24, 0.018, [X, SHELF_Y + 0.2, bz], C.straw, { rot: [Math.PI / 2, 0, 0], sides: 16 })
  k.ring(0.19, 0.014, [X, SHELF_Y + 0.24, bz], C.straw, { arc: Math.PI, rot: [0, Math.PI / 2, 0], sides: 10 })
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.3
    const d = Math.sqrt(r()) * 0.17
    k.box([0.05, 0.012, 0.2 + r() * 0.08], [X + Math.cos(a) * d, SHELF_Y + 0.17 + (0.17 - d) * 0.35 + r() * 0.03, bz + Math.sin(a) * d], i % 3 ? INGREDIENT_LOOK.willowBark.whole : '#a8713f', { rot: [r() * 0.5 - 0.25, r() * 3, r() * 0.8 - 0.4], vary: 0.18, cut: 0.004 })
  }
  // A crock of wood ash.
  const az = ON_SHELF.woodAsh
  k.turned([[0.15, 0], [0.2, 0.06], [0.215, 0.17], [0.19, 0.24], [0.2, 0.26], [0.175, 0.26], [0.17, 0.2]], [X, SHELF_Y, az], C.clayDark, { sides: 14, vary: 0.05 })
  k.add(new THREE.ConeGeometry(0.18, 0.09, 13, 2), INGREDIENT_LOOK.woodAsh.dust, [X, SHELF_Y + 0.255, az], { wobble: 0.01, vary: 0.08 })
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.3
    const d = r() * 0.13
    k.ball(0.018 + r() * 0.016, [X + Math.cos(a) * d, SHELF_Y + 0.29 - d * 0.42, az + Math.sin(a) * d], INGREDIENT_LOOK.woodAsh.whole, { detail: 0, vary: 0.2 })
  }
  k.box([0.03, 0.02, 0.24], [X + 0.1, SHELF_Y + 0.33, az + 0.06], C.woodLight, { rot: [-0.7, 0.4, 0] })
  // Two demijohns of vinegar in a wooden cradle.
  const vz = ON_SHELF.vinegar + 0.02
  for (const s of [-0.16, 0.17]) {
    k.turned([[0, 0.012], [0.105, 0.012], [0.128, 0.07], [0.118, 0.15], [0, 0.16]], [X, SHELF_Y, vz + s], INGREDIENT_LOOK.vinegar.whole, { sides: 13, vary: 0.04 })
    k.cylinder(0.034, 0.03, 0.06, [X, SHELF_Y + 0.355, vz + s], C.straw, { sides: 8 })
    k.ring(0.045, 0.01, [X, SHELF_Y + 0.29, vz + s], C.straw, { rot: [Math.PI / 2, 0, 0], sides: 10 })
  }
  return k.build()
}

const jugs = () => {
  const profile = [[0, 0], [0.115, 0], [0.142, 0.07], [0.13, 0.16], [0.06, 0.24], [0.042, 0.27], [0.046, 0.34]].map(([r, y]) => new THREE.Vector2(r, y))
  return new THREE.LatheGeometry(profile, 14)
}

export function ShelfGoods() {
  const shapes = useMemo(() => ({ goods: goods(), jug: jugs() }), [])
  return (
    <>
      <mesh geometry={shapes.goods} material={matte} castShadow receiveShadow />
      {[-0.16, 0.17].map((s) => (
        <mesh key={s} geometry={shapes.jug} material={glass} position={[X, SHELF_Y, ON_SHELF.vinegar + 0.02 + s]} renderOrder={2} />
      ))}
    </>
  )
}
