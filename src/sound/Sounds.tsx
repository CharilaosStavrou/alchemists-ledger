import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { dampShare } from '../sim/cauldron'
import { hourOf, strokes } from '../sim/day'
import { smooth } from '../sim/maths'
import { bubbling } from '../sim/readings'
import { useGame } from '../state/game'
import { cat } from '../world/Cat'
import { FUNNEL, MORTAR, POT, STATIONS, STILL } from '../world/layout'
import { bram, grinding, onPulse, people, player, pouring, type Pulse } from '../world/runtime'
import { onThunder } from '../world/sky/lightning'
import { light } from '../world/sky/sky'
import { wind } from '../world/sky/wind'
import { forgeAt } from '../world/square/bram/mind'
import { smith } from '../world/square/bram/smith'
import { airNow } from '../world/square/air'
import { CLOTH, GLASS, houseOf, SMITHY, TOWER, TREES, WELL } from '../world/square/plan'
import { underfoot, underRoof } from '../world/square/underfoot'
import { Chimney } from './chimney'
import { type Desk, deskNow, forget, listenFrom, load, Loop, setOutside, shot, type SoundName, whenSound } from './mixer'
import files from './files.json'

type Place = readonly [number, number, number]
const FIRE: Place = [0, 0.45, -1.5]
const DOOR: Place = [-0.6, 1.1, 2.95]
const WEST: Place = [-3.9, 1.85, 1.97]
const NORTH: Place = [2.12, 1.8, -3.1]
const FLUE: Place = [0, 2.0, -1.9]
/** The village lies beyond the big window, and is heard through it. */
const VILLAGE: Place = [-5.2, 1.9, 1.97]
const POT_AT: Place = [POT.x, 0.8, POT.z]
/** And in the square, where everything has its real place. */
const ANVIL: Place = [SMITHY.anvil.x, SMITHY.anvil.top, SMITHY.anvil.z]
const COALS: Place = [SMITHY.coals.x, SMITHY.coals.y, SMITHY.coals.z]
const HIDES: Place = [SMITHY.bellows.x, 1.1, SMITHY.bellows.z]
const TROUGH: Place = [SMITHY.trough.x, SMITHY.trough.top, SMITHY.trough.z]
const STAIR: Place = [SMITHY.stair.x, 1, SMITHY.stair.z]
const SHUTTERS: Place = [SMITHY.shutters.east.x, 1.4, (SMITHY.shutters.east.z0 + SMITHY.shutters.east.z1) / 2]
const SHAFT: Place = [WELL.x, 0.4, WELL.z]
const BELLS: Place = [(TOWER.x0 + TOWER.x1) / 2, TOWER.top, TOWER.z0]
const ELSA_DOOR: Place = [houseOf('herbalist').door.x, 1.1, houseOf('herbalist').door.z]
const INN_DOOR: Place = [houseOf('inn').door.x, 1.1, houseOf('inn').door.z]
const DOORS_EAST: Record<'tobiasDoor' | 'rowanDoor', Place> = { tobiasDoor: [houseOf('glassblower').door.x, 1.1, houseOf('glassblower').door.z], rowanDoor: [houseOf('tailor').door.x, 1.1, houseOf('tailor').door.z] }
const FURNACE: Place = [GLASS.furnace.mouth.x, GLASS.furnace.mouth.y, GLASS.furnace.mouth.z]
const LINDEN: Place = [TREES[0]!.x, 5, TREES[0]!.z]
const MEADOW: Place = [TREES[5]!.x, 2, TREES[5]!.z - 4]
const DOWN_THERE: Place = [-17, 0, 16]

/** Where the player is heard: 0 inside, 1 outside. */
let out = 0

const any = (r: number, ...names: SoundName[]): SoundName => names[Math.min(names.length - 1, Math.floor(r * names.length))]!
/** The same sound twice in a row should not be the same sound. */
const around = (v: number, by = 0.07): number => v * (1 + (Math.random() - 0.5) * 2 * by)

/** Loaded first, because they answer to what the player does. The rest is fetched when it is first wanted. */
const SOON: readonly SoundName[] = ['fire', 'step-wood-1', 'step-wood-2', 'step-wood-3', 'step-wood-4', 'page-1', 'page-2', 'page-3', 'log', 'splash', 'tip', 'scoop', 'unlog', 'bellows', 'door-open', 'door-close', 'simmer', 'boil', 'grind', 'pour', 'cork', 'glass', 'chest', 'paper', 'drip-1', 'drip-2', 'drip-3', 'bloom', 'poof', 'coins', 'rise', 'peacock', 'birds', 'bell', 'anvil', 'step-stone-1', 'step-stone-2', 'step-stone-3', 'stack', 'damper', 'creak-1', 'creak-2', 'purr', 'chirrup']
/** Fetched after those, so that nothing is missing when he opens the door. */
const OUTDOORS: readonly SoundName[] = ['anvil-near', 'anvil-soft', 'step-mud-1', 'step-mud-2', 'step-mud-3', 'step-wet', 'bellows-big', 'quench', 'leaves', 'well-1', 'well-2', 'rain-stone', 'eaves', 'snip']

/** A step in the square: his own, or the heavier one of Bram. */
function stepOutside(x: number, z: number, hard: number, rate: number): void {
  const at: Place = [x, 0.05, z]
  const wet = Math.max(light.numbers.rain, useGame.getState().world.damp) * (1 - underRoof(x, z))
  if (underfoot(x, z) === 'mud') shot(any(Math.random(), 'step-mud-1', 'step-mud-2', 'step-mud-3'), { at, side: 'out', near: 2.7, gain: (0.38 + hard * 0.3) * (0.7 + wet * 0.6), rate: around(rate), ...(wet < 0.3 ? { dull: 1700 } : {}) })
  else {
    shot(any(Math.random(), 'step-stone-1', 'step-stone-2', 'step-stone-3'), { at, side: 'out', near: 2.7, gain: (0.6 + hard * 0.4) * (1 - wet * 0.25), rate: around(rate) })
    if (wet > 0.25) shot('step-wet', { at, side: 'out', near: 2.7, gain: wet * (0.35 + hard * 0.35), rate: around(rate, 0.14) })
  }
}

/** What each thing the player does sounds like. */
function answer(what: Pulse): void {
  const { station } = useGame.getState()
  const here: Place = station ? STATIONS[station].camera.to : [player.x, 1, player.z]
  switch (what) {
    case 'step': {
      if (useGame.getState().place === 'square') return stepOutside(player.x, player.z, smooth(player.speed, 0.4, 2.6), 1)
      const stone = Math.abs(player.x - DOOR[0]) < 0.75 && player.z > 2.35
      const rug = Math.abs(player.x) < 1.1 && Math.abs(player.z - 0.74) < 0.75
      const at: Place = [player.x, 0.05, player.z]
      const hard = smooth(player.speed, 0.4, 2.6)
      if (stone) shot(any(Math.random(), 'step-stone-1', 'step-stone-2', 'step-stone-3'), { at, gain: 0.65 + hard * 0.4, rate: around(1) })
      else shot(any(Math.random(), 'step-wood-1', 'step-wood-2', 'step-wood-3', 'step-wood-4'), { at, gain: (0.46 + hard * 0.40) * (rug ? 0.45 : 1), rate: around(rug ? 0.9 : 1), ...(rug ? { dull: 900 } : {}) })
      // Old boards complain now and then.
      if (!stone && Math.random() < 0.035) shot(any(Math.random(), 'creak-1', 'creak-2'), { at, gain: 0.34, rate: around(1, 0.12) })
      return
    }
    // Bram. Across the fields and through a window it is the old sound of his anvil. Beside him one hears the edge of it, too.
    case 'blow':
    case 'blowSoft': {
      const hard = what === 'blow'
      const [name, near]: [SoundName, number] = hard ? ['anvil-near', 0.75] : ['anvil-soft', 0.8]
      if (out > 0.5) shot(name, { at: ANVIL, side: 'out', near: 3, gain: near, rate: around(1, 0.012) })
      else shot('anvil', { at: VILLAGE, near: 3, gain: (hard ? 0.3 : 0.18) * (1 - light.numbers.wind * 0.5), rate: around(hard ? 1 : 1.06, 0.012) })
      return
    }
    case 'smithPump':
      return void shot('bellows-big', { at: HIDES, side: 'out', near: 2.4, gain: 0.75, rate: around(1, 0.04) })
    case 'smithHiss':
      return void shot('quench', { at: TROUGH, side: 'out', near: 2.6, gain: 0.8, rate: around(1, 0.05) })
    case 'smithDoor':
      shot('door-open', { at: STAIR, side: 'out', gain: 0.5, rate: 1.12 })
      return void shot('door-close', { at: STAIR, side: 'out', gain: 0.6, rate: 1.1, delay: 1.25 })
    case 'smithStep':
      return stepOutside(bram.x, bram.z, 0.55, 0.86)
    case 'elsaStep':
      return stepOutside(people.elsa.x, people.elsa.z, 0.2, 1.22)
    case 'martaStep':
      return stepOutside(people.marta.x, people.marta.z, 0.4, 1.02)
    case 'tobiasStep':
      return stepOutside(people.tobias.x, people.tobias.z, 0.45, 1.06)
    case 'rowanStep':
      return stepOutside(people.rowan.x, people.rowan.z, 0.22, 1.2)
    case 'tobiasDoor':
    case 'rowanDoor':
      return void shot('door-open', { at: DOORS_EAST[what], side: 'out', gain: 0.4, rate: around(1.08) })
    // Glass that is knocked off the pipe, his breath in it, and her shears.
    case 'clink':
      return void shot('glass', { at: [GLASS.lehr.x, GLASS.lehr.top, GLASS.lehr.z], side: 'out', near: 1.6, gain: 0.55, rate: around(1.25) })
    case 'puff':
      return void shot('bellows', { at: [people.tobias.x, 1.5, people.tobias.z], side: 'out', near: 1.1, gain: 0.2, rate: around(1.5), dull: 1500 })
    case 'snip':
      return void shot('snip', { at: [CLOTH.table.x, CLOTH.table.top, people.rowan.z], side: 'out', near: 1.4, gain: 0.42, rate: around(1, 0.09) })
    case 'elsaDoor':
    case 'innDoor': {
      const [at, rate]: [Place, number] = what === 'innDoor' ? [INN_DOOR, 0.92] : [ELSA_DOOR, 1.14]
      return void shot('door-open', { at, side: 'out', gain: 0.4, rate: around(rate) })
    }
    case 'lid':
      shot('unlog', { at: POT_AT, gain: 0.5, rate: around(1.5) })
      return void shot('stack', { at: POT_AT, gain: 0.35, rate: around(1.4), delay: 0.05 })
    case 'pinch':
      return void shot('scoop', { at: POT_AT, gain: 0.34, rate: around(1.5, 0.12) })
    case 'pump':
      return void shot('bellows', { at: [0.9, 0.3, -1.4], gain: 0.7, rate: around(1) })
    case 'cool':
      // Cold water on hot copper: a small splash, and the hiss of what becomes steam at once.
      shot('quench', { at: here, gain: 0.28, rate: around(1.5) })
      return void shot('splash', { at: here, gain: 0.5, rate: around(1.35) })
    case 'splash':
      return void shot('splash', { at: here, gain: 0.7, rate: around(1) })
    case 'ladle':
      return void shot('splash', { at: here, gain: 0.38, rate: around(1.25) })
    case 'log':
      return void shot('log', { at: FIRE, gain: 0.8, rate: around(0.92) })
    case 'unlog':
      return void shot('unlog', { at: FIRE, gain: 0.7, rate: around(0.95) })
    case 'stack':
      for (let i = 0; i < 3; i++) shot('stack', { at: [-1.1, 0.2, -1.3], gain: 0.55, rate: around(0.95, 0.1), delay: i * 0.21 })
      return
    case 'damper':
      return void shot('damper', { at: FLUE, gain: 0.7, rate: 0.8 })
    case 'tip':
      return void shot('tip', { at: here, gain: 0.8, rate: around(0.9) })
    case 'scoop':
      return void shot('scoop', { at: here, gain: 0.6, rate: around(1) })
    case 'cork':
      shot('cork', { at: FUNNEL, gain: 0.8 })
      return void shot('glass', { at: FUNNEL, gain: 0.4, delay: 0.12, rate: around(1.1) })
    case 'post':
      shot('glass', { at: here, gain: 0.45, rate: around(0.95) })
      return void shot('chest', { at: here, gain: 0.8, delay: 0.75, rate: 0.85 })
    case 'drip':
      return void shot(any(Math.random(), 'drip-1', 'drip-2', 'drip-3'), { at: [STILL[0], STILL[1] + 0.1, STILL[2] - 0.5], gain: 0.7, rate: around(1, 0.05), near: 1.1 })
    case 'bloom':
      return void shot('bloom', { at: here, gain: 0.8, near: 2.5 })
    case 'peacock':
      return void shot('peacock', { at: here, gain: 0.85, near: 2.5 })
    case 'rise':
      return void shot('rise', { at: here, gain: 0.75, near: 2.5 })
    case 'coins':
      return void shot('coins', { gain: 0.7, rate: around(1, 0.05) })
    case 'poof':
      return void shot('poof', { at: here, gain: 0.9, near: 2.5, rate: around(1) })
  }
}

const PIECES: readonly SoundName[] = ['lute-ledger', 'lute-greensleeves', 'lute-rain']

/** A lutenist somewhere in the village: one piece, then a long silence. */
class Lute {
  private wait = 7
  private playing: SoundName | null = null
  private turn = 0

  update(d: Desk, dt: number, storm: number): void {
    if (this.playing || (this.wait -= dt) > 0 || storm > 0.5) return
    const name = PIECES[this.turn++ % PIECES.length]!
    this.playing = name
    void load(name, d.ctx).then((buffer) => {
      const source = buffer && shot(name, { bus: 'music', gain: 0.58 }, d)
      const done = () => {
        source?.disconnect()
        forget(name)
        this.playing = null
        this.wait = 100 + Math.random() * 110
      }
      if (source) source.onended = done
      else done()
    })
  }
}

/** Everything that can be heard. It listens from where the camera is, and never plays a note of its own accord before the first click. */
export function Sounds() {
  const loops = useMemo(
    () => ({
      fire: new Loop('fire', { side: 'in', at: FIRE, near: 1.7 }),
      hiss: new Loop('hiss', { side: 'in', at: FIRE, near: 1.5 }),
      sing: new Loop('hiss', { side: 'in', at: POT_AT, near: 1.3, dull: 3200 }),
      simmer: new Loop('simmer', { side: 'in', at: POT_AT, near: 1.4 }),
      boil: new Loop('boil', { side: 'in', at: POT_AT, near: 1.6 }),
      still: new Loop('simmer', { side: 'in', at: [STILL[0], STILL[1] + 0.35, STILL[2]], near: 0.9 }),
      trickle: new Loop('pour', { side: 'in', at: [STILL[0], STILL[1] + 0.1, STILL[2] - 0.5], near: 0.9 }),
      pour: new Loop('pour', { side: 'in', at: FUNNEL, near: 1.4 }),
      grind: new Loop('grind', { side: 'in', at: MORTAR, near: 1.4 }),
      purr: new Loop('purr', { side: 'in', at: [0, 0.15, 0], near: 0.8 }),
      glassWest: new Loop('rain-glass', { side: 'in', bus: 'weather', at: WEST, near: 2.2 }),
      glassNorth: new Loop('rain-glass', { side: 'in', bus: 'weather', at: NORTH, near: 1.5 }),
      roof: new Loop('rain-roof', { bus: 'weather' }),
      wind: new Loop('wind', { bus: 'weather' }),
      birds: new Loop('birds', { at: VILLAGE, near: 3 }),
      crickets: new Loop('crickets', { at: VILLAGE, near: 3 }),
      voices: new Loop('voices', { at: VILLAGE, near: 3 }),
      // The square.
      forge: new Loop('fire', { at: COALS, side: 'out', near: 1.7, dull: 2600 }),
      furnace: new Loop('fire', { at: FURNACE, side: 'out', near: 1.5, dull: 1500 }),
      stones: new Loop('rain-stone', { bus: 'weather', side: 'out' }),
      eavesHome: new Loop('eaves', { bus: 'weather', side: 'out', at: [-1.2, 0.1, 4.5], near: 1.5 }),
      eavesSmithy: new Loop('eaves', { bus: 'weather', side: 'out', at: [-2.7, 0.1, 12.4], near: 1.5 }),
      linden: new Loop('leaves', { bus: 'weather', side: 'out', at: LINDEN, near: 6 }),
      birdsWest: new Loop('birds', { side: 'out', at: [TREES[5]!.x, 5, TREES[5]!.z], near: 5 }),
    }),
    [],
  )
  const life = useMemo(() => ({ chimney: null as Chimney | null, lute: new Lute(), time: null as number | null, drop: 3, creak: 6, shut: null as number | null, looks: false, greeted: -60, forward: new THREE.Vector3() }), [])

  useEffect(() => {
    let gone = false
    const stop = whenSound((d) => {
      void (async () => {
        for (const name of [...SOON, ...OUTDOORS]) if (!gone) await load(name, d.ctx)
      })()
    })
    const quiet = onPulse(answer)
    const thunder = onThunder(({ wait, far, x, z }) => {
      const loud = Math.min(1, 1.5 / (far + 0.6))
      // Near thunder cracks. Far thunder has lost everything but its rumble on the way.
      shot(far < 2.4 ? 'thunder-near' : 'thunder-far', { bus: 'weather', at: [x * 3, 3, z * 3], near: 6, gain: far < 2.4 ? 0.55 + loud * 0.45 : 0.35 + loud * 0.65, rate: around(far < 2.4 ? 1 : 0.86, 0.06), dull: (6200 * (1 + out * 1.4)) / (0.7 + far), delay: wait })
    })
    const pages = useGame.subscribe((s, before) => {
      if (s.ledger !== before.ledger) shot(any(Math.random(), 'page-1', 'page-2', 'page-3'), { gain: s.ledger ? 0.6 : 0.4, rate: around(s.ledger ? 1 : 0.85) })
      if (s.phase === 'intro' && before.phase !== 'intro') shot('page-1', { gain: 0.6 })
      if ((s.reply && !before.reply) || (s.answer && !before.answer)) shot('paper', { gain: 0.7, delay: 0.2 })
      // Silver that comes with a letter is heard when it is put away.
      if (s.trade.coins > before.trade.coins && s.phase === 'play' && before.phase === 'play') shot('coins', { gain: 0.6, delay: 0.75, rate: around(0.96, 0.04) })
      // New letters are pushed under the door.
      if (s.trade.unread && !before.trade.unread && s.phase === 'play' && before.phase === 'play') shot('paper', { at: DOOR, gain: 0.6, delay: 0.3 })
      // He comes in at the beginning, and later whoever has carried the bottle away pulls the door shut.
      if (s.phase === 'play' && before.phase === 'intro') {
        shot('door-open', { at: DOOR, gain: 0.6 })
        shot('door-close', { at: DOOR, gain: 0.7, delay: 1.5 })
      }
      if (((!s.reply && before.reply && !before.reply.inPerson) || (!s.answer && before.answer && !before.answer.inPerson)) && s.phase === 'play') shot('door-close', { at: DOOR, gain: 0.5, delay: 0.4 })
      // Out and in again. The latch falls when he is through.
      if (s.passing && !before.passing) shot('door-open', { at: DOOR, gain: 0.6, rate: around(1, 0.04) })
      if (!s.passing && before.passing && s.phase === 'play') shot('door-close', { at: DOOR, gain: 0.6, rate: around(1, 0.04) })
      if (s.talk !== before.talk && s.talk) shot(before.talk ? any(Math.random(), 'page-1', 'page-2', 'page-3') : 'paper', { gain: before.talk ? 0.28 : 0.5, rate: around(1.1) })
    })
    return () => {
      gone = true
      for (const f of [stop, quiet, thunder, pages]) f()
      for (const l of Object.values(loops)) l.stop()
    }
  }, [loops])

  useFrame(({ camera }, frame) => {
    const d = deskNow()
    if (!d) return
    const dt = Math.min(frame, 0.2)
    camera.getWorldDirection(life.forward)
    listenFrom(d, camera.position, life.forward)
    const { brewery, world, phase, rest, station, place, passing } = useGame.getState()
    // While the door stands open one hears a little of both.
    const beyond = place === 'square' ? 1 : 0
    const ears = passing && passing !== place ? 0.4 + beyond * 0.2 : beyond
    out = life.time === null || Math.abs(ears - out) < 0.002 ? ears : out + (ears - out) * (1 - Math.exp(-7 * dt))
    setOutside(d, out)
    /** From how it is inside to how it is outside. */
    const both = (inside: number, outside: number) => inside + (outside - inside) * out
    const between3 = (inside: Place, outside: Place): Place => [both(inside[0], outside[0]), both(inside[1], outside[1]), both(inside[2], outside[2])]
    const { cauldron: pot, alembic: still } = brewery
    const { rain, thunder, wind: blows } = light.numbers

    // The hearth, and what stands on it.
    loops.fire.set(d, 0.42 + Math.min(1.3, pot.fire) * 0.62, dt, { rate: 0.96 + wind.gust * 0.08 })
    loops.hiss.set(d, dampShare(pot) * Math.min(1, pot.fire * 1.4) * 0.8, dt)
    const full = pot.water > 0 || pot.charge !== null
    const b = full ? bubbling(pot.temp) : 0
    // First it sings, then single bubbles, then it rolls. That is how one hears that it is time to take a log away.
    loops.sing.set(d, full ? smooth(pot.temp, 58, 84) * (1 - smooth(b, 0.7, 1)) * 0.34 : 0, dt)
    loops.simmer.set(d, smooth(b, 0.06, 0.55) * (1 - smooth(b, 0.72, 1) * 0.7) * 0.9, dt, { rate: 0.85 + b * 0.35 })
    loops.boil.set(d, smooth(b, 0.62, 1) * 1.3, dt, { rate: 0.9 + b * 0.14 })
    loops.still.set(d, still.charge ? bubbling(still.temp) * 0.34 : 0, dt, { rate: 1.35 })
    loops.trickle.set(d, still.charge && still.collected < 1 && still.vapour > 1.6 ? 0.30 : 0, dt, { rate: 1.3 })
    // A bottle that fills sounds higher and higher.
    loops.pour.set(d, pouring.active ? 0.95 : 0, dt, { rate: 0.95 + pouring.share * 0.4, dull: 1100 + pouring.share * 4200 })
    // Coarse pieces crack, fine powder only whispers.
    loops.grind.set(d, grinding.now * 0.85, dt, { rate: 0.82 + grinding.now * 0.22, dull: 6500 - (brewery.mortar?.fineness ?? 0) * 4300 })

    // The weather. Whoever bends over a pot listens to the pot, so it steps back a little.
    const far = station ? 0.62 : 1
    const roofed = underRoof(player.x, player.z)
    loops.glassWest.set(d, rain * 0.9 * far, dt)
    loops.glassNorth.set(d, rain * 0.6 * far, dt)
    loops.roof.set(d, both(rain ** 1.3 * 0.75 * far, rain ** 1.3 * 0.5 * roofed), dt)
    loops.wind.set(d, both(blows ** 1.4 * (0.45 + wind.gust * 0.6) * far, blows ** 1.2 * (0.35 + wind.gust * 0.65)), dt)
    const hushed = out > 0.01 ? 1 : 0
    loops.stones.set(d, hushed * rain ** 0.9 * (1 - roofed * 0.45), dt)
    // A roof goes on dripping for a while after the rain.
    const runs = Math.max(rain, world.damp * 0.4)
    loops.eavesHome.set(d, hushed * runs * 0.9, dt, { rate: 0.85 + runs * 0.2 })
    loops.eavesSmithy.set(d, hushed * runs * 0.9, dt, { rate: 0.8 + runs * 0.2 })
    loops.linden.set(d, hushed * (0.10 + blows * 0.95) * (0.55 + wind.gust * 0.75), dt)
    life.chimney ??= new Chimney(d, FLUE)
    life.chimney.set(wind.gust)
    if (thunder > 0.02) {
      void load('thunder-near', d.ctx)
      void load('thunder-far', d.ctx)
    }

    // The village, by the time of day. Bad weather sends everybody indoors.
    const hour = hourOf(world.time)
    const outdoors = (1 - rain) * (1 - blows * 0.6)
    const between = (from: number, to: number, soft = 0.8) => smooth(hour, from - soft, from + soft) * (1 - smooth(hour, to - soft, to + soft))
    const heard = phase === 'title' ? 0 : 1
    const sings = heard * outdoors * (between(5.4, 19.4) * 0.5 + between(4.9, 7.6) * 0.45)
    loops.birds.set(d, sings * both(1, 4.4), dt, { at: between3(VILLAGE, LINDEN) })
    loops.birdsWest.set(d, hushed * sings * 2, dt, { rate: 0.93 })
    loops.crickets.set(d, heard * outdoors * Math.max(smooth(hour, 20.2, 21.8), 1 - smooth(hour, 3.6, 5)) * both(0.85, 3.6), dt, { at: between3(VILLAGE, MEADOW) })
    loops.voices.set(d, heard * outdoors * between(8, 19) * both(0.85, 3.6), dt, { at: between3(VILLAGE, DOWN_THERE) })
    // His fire: a low murmur, and a roar as long as the bellows blow.
    loops.forge.set(d, hushed * forgeAt(hour) * (0.85 + smith.blown * 1.1), dt, { rate: 0.74 + smith.blown * 0.14, dull: 1500 + smith.blown * 2600 })
    loops.furnace.set(d, hushed * airNow.furnace * 0.7, dt, { rate: 0.6 })
    if (out > 0.5) {
      // Far down in the well a drop falls. In the wind its rope and the signs over the doors complain.
      if ((life.drop -= dt) < 0) {
        life.drop = 2.5 + Math.random() * 6
        shot(any(Math.random(), 'well-1', 'well-2'), { at: SHAFT, side: 'out', near: 1.3, gain: 0.6, rate: around(1, 0.06) })
      }
      if ((life.creak -= dt * (0.15 + wind.gust * 1.6)) < 0) {
        life.creak = 5 + Math.random() * 9
        shot(any(Math.random(), 'creak-1', 'creak-2'), { at: Math.random() < 0.5 ? SHAFT : [DOOR[0], 2.6, DOOR[2] + 1], side: 'out', gain: 0.2 + wind.gust * 0.25, rate: around(1.7, 0.15) })
      }
      // The shutters come down with a groan and close with a bang.
      const shut = smith.shut
      if (life.shut !== null && Math.abs(shut - life.shut) < 0.2) {
        if (shut !== life.shut && (life.shut === 0 || life.shut === 1)) shot('creak-2', { at: SHUTTERS, side: 'out', gain: 0.8, rate: 0.55, near: 1.8 })
        if (shut === 1 && life.shut < 1) shot('door-close', { at: SHUTTERS, side: 'out', gain: 0.95, rate: 0.72, near: 2 })
        if (shut === 0 && life.shut > 0) shot('log', { at: SHUTTERS, side: 'out', gain: 0.7, rate: 0.7, near: 2 })
      }
      life.shut = shut
    } else life.shut = null
    const n = life.time === null || rest || !heard ? 0 : strokes(life.time, world.time)
    life.time = world.time
    for (let i = 0; i < n; i++) shot('bell', { ...(out > 0.5 ? { at: BELLS, near: 15, gain: 0.8 * (1 - blows * 0.4) } : { at: VILLAGE, near: 3, gain: 0.6 * (1 - blows * 0.4) }), delay: i * 2.1 + Math.floor(i / 3) * 2 })

    // The cat.
    loops.purr.set(d, cat.purrs ? 0.95 : 0, dt, { at: [cat.x, cat.y, cat.z] })
    const looks = cat.mind?.looks ?? false
    life.greeted += dt
    if (looks && !life.looks && life.greeted > 45 && phase === 'play') {
      life.greeted = 0
      if (Math.random() < 0.7) shot(any(Math.random(), 'chirrup', 'chirrup', 'mew'), { at: [cat.x, 0.25, cat.z], gain: 0.5, near: 1.2, rate: around(1.08) })
    }
    life.looks = looks

    if (phase === 'play') life.lute.update(d, dt, thunder)
  })
  return null
}

/** What the sounds weigh, for the ?fps display. */
export const SOUND_BYTES = Object.values(files).reduce((n, f) => n + f.bytes, 0)
