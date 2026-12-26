import { useMemo } from 'react'
import * as THREE from 'three'
import { POTION_IDS } from '../../data/balance'
import { useGame } from '../../state/game'
import { glass, matte } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { DESK_TOP } from '../models/room'
import { merge } from './Bottling'
import { LedgerBook } from './LedgerBook'

const letterShape = () => {
  const k = new Kit(71)
  k.box([0.26, 0.008, 0.18], [0, 0.004, 0], C.paper, { cut: 0.002, vary: 0.02 })
  k.box([0.155, 0.004, 0.008], [-0.062, 0.01, -0.04], '#a98a5b', { rot: [0, -0.62, 0], cut: 0.001 })
  k.box([0.155, 0.004, 0.008], [0.062, 0.01, -0.04], '#a98a5b', { rot: [0, 0.62, 0], cut: 0.001 })
  k.cylinder(0.024, 0.028, 0.01, [0, 0.013, 0.005], C.wax, { sides: 9, wobble: 0.002 })
  return k.build()
}

const lathe = (profile: [number, number][]) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 14)

/** Three flasks beside the candle, with something glowing in each. */
const flasks = () => {
  const k = new Kit(72)
  const round = () => lathe([[0, 0], [0.045, 0], [0.085, 0.04], [0.09, 0.085], [0.06, 0.135], [0.026, 0.165], [0.024, 0.24], [0.034, 0.25]])
  const tall = () => lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.05, 0.16], [0.022, 0.2], [0.022, 0.27], [0.03, 0.28]])
  const at: [THREE.BufferGeometry, [number, number, number], number, string][] = [
    [round(), [-5.24, DESK_TOP, 1.64], 1.1, '#c96f12'],
    [tall(), [-5.06, DESK_TOP, 1.47], 1, '#4a8a45'],
    [round(), [-4.84, DESK_TOP, 1.42], 0.8, '#a13d2e'],
  ]
  const parts = at.map(([g, [x, y, z], s]) => g.scale(s, s, s).translate(x, y, z))
  for (const [i, [, [x, y, z], s, hue]] of at.entries()) {
    const fill = i === 1 ? [[0, 0], [0.045, 0.004], [0.047, 0.12], [0, 0.12]] : [[0, 0], [0.042, 0.004], [0.079, 0.042], [0.084, 0.082], [0, 0.084]]
    k.turned(fill as [number, number][], [x, y + 0.003, z], hue, { scale: [s, s, s], sides: 14, vary: 0.03 })
    k.cylinder(0.026 * s, 0.021 * s, 0.045, [x, y + (i === 1 ? 0.29 : 0.262) * s, z], C.straw, { sides: 7 })
  }
  return { glass: merge(parts), full: k.build() }
}

const LETTERS: [number, number, number][] = [
  [-4.62, 3.08, 0.25],
  [-4.86, 3.02, -0.2],
  [-4.68, 2.96, -0.55],
]

export function Desk() {
  const shapes = useMemo(() => ({ letter: letterShape(), ...flasks() }), [])
  const requests = useGame((s) => s.progress.requests)
  return (
    <>
      <LedgerBook />
      <mesh geometry={shapes.full} material={matte} castShadow />
      <mesh geometry={shapes.glass} material={glass} renderOrder={2} />
      {POTION_IDS.map((id, i) =>
        requests[id].fulfilled ? null : (
          <mesh key={id} geometry={shapes.letter} material={matte} position={[LETTERS[i]![0], DESK_TOP + 0.002 + i * 0.009, LETTERS[i]![1]]} rotation={[0, Math.PI / 2 + LETTERS[i]![2], 0]} castShadow receiveShadow />
        ),
      )}
    </>
  )
}
