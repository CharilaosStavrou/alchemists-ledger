import { useMemo } from 'react'
import { FIRST_POTIONS } from '../../data/balance'
import { useGame } from '../../state/game'
import { loose } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { DESK_TOP } from '../layout'
import { useLevel } from '../quality'
import { LedgerBook } from './LedgerBook'

/** Letters that wait for an answer: place on the desk, and turn. Each is gone once its request is done. A masterpiece is asked for on a fourth. */
const LETTERS: [number, number, number][] = [
  [-2.92, 2.66, 0.25],
  [-3.06, 2.72, -0.2],
  [-2.96, 2.58, -0.55],
  [-3.1, 2.62, 0.5],
]

export function Desk() {
  const level = useLevel()
  const parts = useMemo(() => loose('letter'), [])
  const looks = useMemo(() => parts.map((p) => movingMaterial(p.name, level, p.name === 'wax' ? { roughness: 0.42 } : {})), [parts, level])
  // First the three that everything began with, and later as many as there are open orders.
  const waiting = useGame((s) => (s.trade.day === null ? FIRST_POTIONS.map((id) => (s.progress.requests[id].fulfilled ? '-' : id)).join() : [...s.trade.open.map((o) => o.id), ...(s.trade.work ? ['work'] : [])].join()))
  return (
    <>
      <LedgerBook />
      {waiting.split(',').map((id, i) =>
        id === '' || id === '-' || !LETTERS[i] ? null : (
          <group key={id} position={[LETTERS[i]![0], DESK_TOP + 0.0045 + i * 0.009, LETTERS[i]![1]]} rotation={[0, Math.PI / 2 + LETTERS[i]![2], 0]}>
            {parts.map((p, k) => (
              <mesh key={p.name} geometry={p.geometry} material={looks[k]!} castShadow />
            ))}
          </group>
        ),
      )}
    </>
  )
}
