/** The doors of the neighbours. They stand open as long as somebody is at home and awake, and one may look in. */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { hourOf } from '../../sim/day'
import { airOf } from '../../sim/weather'
import { useGame } from '../../state/game'
import { elsaAt } from './elsa/mind'
import { closed } from './hours'
import { martaAt } from './marta/mind'
import { houseOf } from './plan'
import { useLoose } from './Square'
import { neighbours } from './neighbours'

const LIGHT = [0.05, 0.42, 0.2] as const
/** Half as wide as each doorway, how deep the leaf hangs in it, which way it swings, how far, and which way the house looks. The leaves are made where the houses are, in art/. */
const DOORS = [
  { id: 'elsa', part: 'door_elsa', door: houseOf('herbalist').door, half: 0.6, deep: -0.05, way: 1, opens: 1.62, west: false },
  { id: 'marta', part: 'door_inn', door: houseOf('inn').door, half: 0.69, deep: 0.06, way: -1, opens: 1.7, west: false },
  { id: 'tobias', part: 'door_glass', door: houseOf('glassblower').door, half: 0.5, deep: 0.1, way: 1, opens: 1.5, west: true },
  { id: 'rowan', part: 'door_cloth', door: houseOf('tailor').door, half: 0.52, deep: 0.1, way: 1, opens: 1.56, west: true },
] as const

function Leaf({ id, part, door, half, deep, way, opens, west }: (typeof DOORS)[number]) {
  const { parts } = useLoose(part, LIGHT)
  const hinge = useRef<THREE.Group>(null!)
  const open = useRef(-1)
  useFrame((_, dt) => {
    const { world } = useGame.getState()
    const hour = hourOf(world.time)
    const awake = id === 'tobias' || id === 'rowan' ? !closed(id, hour) : (id === 'elsa' ? elsaAt : martaAt)(hour, airOf(world)) === 'open'
    const goal = awake || neighbours[id].door < 1.4 ? 1 : 0
    open.current = open.current < 0 ? goal : THREE.MathUtils.damp(open.current, goal, 2.6, Math.min(dt, 0.1))
    hinge.current.rotation.y = way * opens * open.current - (west ? Math.PI / 2 : 0)
  })
  return (
    <group ref={hinge} position={west ? [door.x + deep, 0.02, door.z - half] : [door.x - half, 0.02, door.z + deep]}>
      {parts.map((p) => (
        <mesh key={p.name} geometry={p.geometry} material={p.material} />
      ))}
    </group>
  )
}

export const FrontDoors = () => DOORS.map((d) => <Leaf key={d.id} {...d} />)
