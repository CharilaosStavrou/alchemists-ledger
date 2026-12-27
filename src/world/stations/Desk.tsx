import { useMemo } from 'react'
import { POTION_IDS } from '../../data/balance'
import { useGame } from '../../state/game'
import { loose } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { DESK_TOP } from '../layout'
import { useLevel } from '../quality'
import { LedgerBook } from './LedgerBook'

/** Letters that wait for an answer: place on the desk, and turn. Each is gone once its request is done. */
const LETTERS: [number, number, number][] = [
  [-2.92, 2.66, 0.25],
  [-3.06, 2.72, -0.2],
  [-2.96, 2.58, -0.55],
]

export function Desk() {
  const level = useLevel()
  const parts = useMemo(() => loose('letter'), [])
  const looks = useMemo(() => parts.map((p) => movingMaterial(p.name, level, p.name === 'wax' ? { roughness: 0.42 } : {})), [parts, level])
  const requests = useGame((s) => s.progress.requests)
  return (
    <>
      <LedgerBook />
      {POTION_IDS.map((id, i) =>
        requests[id].fulfilled ? null : (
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
