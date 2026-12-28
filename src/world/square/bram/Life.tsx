/** Bram lives his day whether anybody watches or not: the hammer one hears through the workshop window is his. */
import { useFrame } from '@react-three/fiber'
import { hourOf } from '../../../sim/day'
import { airOf } from '../../../sim/weather'
import { useGame } from '../../../state/game'
import { bram, player, pulse, type Pulse } from '../../runtime'
import { type Event, live, placeMind } from './mind'
import { smith } from './smith'

const SAID: Readonly<Record<Event['kind'], Pulse>> = { blow: 'blow', pump: 'smithPump', hiss: 'smithHiss', door: 'smithDoor' }

export function BramLife() {
  useFrame((_, frame) => {
    const { world, place, talk, ledger, settingsOpen, rest, phase } = useGame.getState()
    const air = airOf(world)
    const hour = hourOf(world.time)
    const m = (smith.mind ??= placeMind(hour, air))
    // In a menu or behind the Ledger the world holds its breath, and so does he. On the title page nobody hears him yet.
    if (ledger !== null || settingsOpen || phase !== 'play') return
    const outside = place === 'square'
    const events = live(m, Math.min(frame, 0.1), { hour, air, guest: outside ? { x: player.x, z: player.z } : null, talks: outside && talk !== null, ...(outside && !smith.fresh ? { shut: smith.shut } : {}) })
    if (!rest) for (const e of events) pulse(e.kind === 'blow' && e.hard < 0.8 ? 'blowSoft' : SAID[e.kind])
    Object.assign(bram, { x: m.x, z: m.z, yaw: m.yaw, indoors: m.indoors, sits: m.busy === 'sit' && !m.going })
  })
  return null
}
