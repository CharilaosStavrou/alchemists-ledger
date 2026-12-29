/** Everybody but Bram lives here: they go through their day whether anybody watches or not, so that they are where they should be when he comes out. */
import { useFrame } from '@react-three/fiber'
import { hourOf } from '../../sim/day'
import { airOf } from '../../sim/weather'
import { useGame } from '../../state/game'
import { people, player, pulse } from '../runtime'
import { together } from '../../trade/tale'
import { moveOn, NEIGHBOURS, neighbours } from './neighbours'

const DOOR = { elsa: 'elsaDoor', marta: 'innDoor', tobias: 'tobiasDoor', rowan: 'rowanDoor' } as const

export function Lives() {
  useFrame((_, frame) => {
    const { world, trade, place, talk, ledger, settingsOpen, rest, phase } = useGame.getState()
    // In a menu or behind the Ledger the world holds its breath.
    if (ledger !== null || settingsOpen || phase !== 'play') return
    const outside = place === 'square'
    const around = { hour: hourOf(world.time), air: airOf(world), guest: outside ? { x: player.x, z: player.z } : null, together: together(trade) }
    for (const who of NEIGHBOURS) {
      const door = moveOn(who, Math.min(frame, 0.1), { ...around, talks: outside && talk?.who === who })
      if (door && outside && !rest) pulse(DOOR[who])
      const m = neighbours[who].mind!
      Object.assign(people[who], { x: m.x, z: m.z, yaw: m.yaw, indoors: m.indoors, sits: ['sit', 'sew', 'wind', 'wool'].includes(m.busy) && !m.going })
    }
  })
  return null
}
