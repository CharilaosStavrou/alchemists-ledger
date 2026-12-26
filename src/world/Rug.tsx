import { useMemo } from 'react'
import * as THREE from 'three'
import { matte } from './materials'
import { Kit } from './models/kit'
import { C } from './models/palette'

const weave = () => {
  const k = new Kit(33)
  const band = (inner: number, outer: number, hex: string, y: number, sides = 28) => k.add(new THREE.RingGeometry(inner, outer, sides, 2).rotateX(-Math.PI / 2), hex, [0, y, 0], { vary: 0.07, wobble: 0.004 })
  band(1.36, 1.46, C.tealDark, 0.014)
  band(1.05, 1.36, C.madder, 0.016)
  band(0.96, 1.05, C.mustard, 0.016)
  band(0.5, 0.96, '#7e3524', 0.016)
  band(0.4, 0.5, C.cream, 0.016)
  band(0.001, 0.4, C.tealDark, 0.016)
  // Diamonds in the wide band, and a fringe.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    k.add(new THREE.CircleGeometry(0.085, 4).rotateX(-Math.PI / 2), i % 2 ? C.cream : C.mustard, [Math.cos(a) * 1.205, 0.019, Math.sin(a) * 1.205], { rot: [0, -a, 0], vary: 0.05 })
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    k.add(new THREE.CircleGeometry(0.07, 3).rotateX(-Math.PI / 2), C.teal, [Math.cos(a) * 0.73, 0.019, Math.sin(a) * 0.73], { rot: [0, -a, 0], vary: 0.05 })
  }
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2
    k.box([0.07, 0.008, 0.02], [Math.cos(a) * 1.49, 0.01, Math.sin(a) * 1.49], C.linen, { rot: [0, -a, 0], cut: 0.002, vary: 0.1 })
  }
  return k.build()
}

export function Rug() {
  const shape = useMemo(weave, [])
  return <mesh geometry={shape} material={matte} position={[0, 0.004, 0.75]} receiveShadow />
}
