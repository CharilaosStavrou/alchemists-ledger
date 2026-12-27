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
import { grinding, onPulse, player, pouring, type Pulse } from '../world/runtime'
import { onThunder } from '../world/sky/lightning'
import { light } from '../world/sky/sky'
import { wind } from '../world/sky/wind'
import { Chimney } from './chimney'
import { type Desk, deskNow, forget, listenFrom, load, Loop, shot, type SoundName, whenSound } from './mixer'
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

const any = (r: number, ...names: SoundName[]): SoundName => names[Math.min(names.length - 1, Math.floor(r * names.length))]!
/** The same sound twice in a row should not be the same sound. */
const around = (v: number, by = 0.07): number => v * (1 + (Math.random() - 0.5) * 2 * by)

/** Loaded first, because they answer to what the player does. The rest is fetched when it is first wanted. */
const SOON: readonly SoundName[] = ['fire', 'step-wood-1', 'step-wood-2', 'step-wood-3', 'step-wood-4', 'page-1', 'page-2', 'page-3', 'log', 'splash', 'tip', 'scoop', 'unlog', 'bellows', 'door-open', 'door-close', 'simmer', 'boil', 'grind', 'pour', 'cork', 'glass', 'chest', 'paper', 'drip-1', 'drip-2', 'drip-3', 'bloom', 'poof', 'birds', 'bell', 'anvil', 'step-stone-1', 'step-stone-2', 'step-stone-3', 'stack', 'damper', 'creak-1', 'creak-2', 'purr', 'chirrup']

/** What each thing the player does sounds like. */
function answer(what: Pulse): void {
  const { station } = useGame.getState()
  const here: Place = station ? STATIONS[station].camera.to : [player.x, 1, player.z]
  switch (what) {
    case 'step': {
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
    case 'pump':
      return void shot('bellows', { at: [0.9, 0.3, -1.4], gain: 0.7, rate: around(1) })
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
      fire: new Loop('fire', { at: FIRE, near: 1.7 }),
      hiss: new Loop('hiss', { at: FIRE, near: 1.5 }),
      sing: new Loop('hiss', { at: POT_AT, near: 1.3, dull: 3200 }),
      simmer: new Loop('simmer', { at: POT_AT, near: 1.4 }),
      boil: new Loop('boil', { at: POT_AT, near: 1.6 }),
      still: new Loop('simmer', { at: [STILL[0], STILL[1] + 0.35, STILL[2]], near: 0.9 }),
      trickle: new Loop('pour', { at: [STILL[0], STILL[1] + 0.1, STILL[2] - 0.5], near: 0.9 }),
      pour: new Loop('pour', { at: FUNNEL, near: 1.4 }),
      grind: new Loop('grind', { at: MORTAR, near: 1.4 }),
      purr: new Loop('purr', { at: [0, 0.15, 0], near: 0.8 }),
      glassWest: new Loop('rain-glass', { bus: 'weather', at: WEST, near: 2.2 }),
      glassNorth: new Loop('rain-glass', { bus: 'weather', at: NORTH, near: 1.5 }),
      roof: new Loop('rain-roof', { bus: 'weather' }),
      wind: new Loop('wind', { bus: 'weather' }),
      birds: new Loop('birds', { at: VILLAGE, near: 3 }),
      crickets: new Loop('crickets', { at: VILLAGE, near: 3 }),
      voices: new Loop('voices', { at: VILLAGE, near: 3 }),
    }),
    [],
  )
  const life = useMemo(() => ({ chimney: null as Chimney | null, lute: new Lute(), time: null as number | null, forge: 9, looks: false, greeted: -60, forward: new THREE.Vector3() }), [])

  useEffect(() => {
    let gone = false
    const stop = whenSound((d) => {
      void (async () => {
        for (const name of SOON) if (!gone) await load(name, d.ctx)
      })()
    })
    const quiet = onPulse(answer)
    const thunder = onThunder(({ wait, far, x, z }) => {
      const loud = Math.min(1, 1.5 / (far + 0.6))
      // Near thunder cracks. Far thunder has lost everything but its rumble on the way.
      shot(far < 2.4 ? 'thunder-near' : 'thunder-far', { bus: 'weather', at: [x * 3, 3, z * 3], near: 6, gain: far < 2.4 ? 0.55 + loud * 0.45 : 0.35 + loud * 0.65, rate: around(far < 2.4 ? 1 : 0.86, 0.06), dull: 6200 / (0.7 + far), delay: wait })
    })
    const pages = useGame.subscribe((s, before) => {
      if (s.ledger !== before.ledger) shot(any(Math.random(), 'page-1', 'page-2', 'page-3'), { gain: s.ledger ? 0.6 : 0.4, rate: around(s.ledger ? 1 : 0.85) })
      if (s.phase === 'intro' && before.phase !== 'intro') shot('page-1', { gain: 0.6 })
      if (s.reply && !before.reply) shot('paper', { gain: 0.7, delay: 0.2 })
      // He comes in at the beginning, and later whoever has carried the bottle away pulls the door shut.
      if (s.phase === 'play' && before.phase === 'intro') {
        shot('door-open', { at: DOOR, gain: 0.6 })
        shot('door-close', { at: DOOR, gain: 0.7, delay: 1.5 })
      }
      if (!s.reply && before.reply && s.phase === 'play') shot('door-close', { at: DOOR, gain: 0.5, delay: 0.4 })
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
    const { brewery, world, phase, rest, station } = useGame.getState()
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
    loops.glassWest.set(d, rain * 0.9 * far, dt)
    loops.glassNorth.set(d, rain * 0.6 * far, dt)
    loops.roof.set(d, rain ** 1.3 * 0.75 * far, dt)
    loops.wind.set(d, blows ** 1.4 * (0.45 + wind.gust * 0.6) * far, dt)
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
    loops.birds.set(d, heard * outdoors * (between(5.4, 19.4) * 0.5 + between(4.9, 7.6) * 0.45), dt)
    loops.crickets.set(d, heard * outdoors * Math.max(smooth(hour, 20.2, 21.8), 1 - smooth(hour, 3.6, 5)) * 0.85, dt)
    loops.voices.set(d, heard * outdoors * between(8, 19) * 0.85, dt)
    life.forge -= dt
    if (life.forge < 0) {
      life.forge = 11 + Math.random() * 22
      // Bram strikes, turns the iron, and strikes again.
      if (heard && !rest && hour > 7.6 && hour < 18.4) for (let i = 0, n = 3 + Math.floor(Math.random() * 5); i < n; i++) shot('anvil', { at: VILLAGE, near: 3, gain: (i % 2 ? 0.18 : 0.30) * (1 - blows * 0.5), rate: i % 2 ? 1.06 : 1, delay: i * 0.58 + Math.random() * 0.05 })
    }
    const n = life.time === null || rest || !heard ? 0 : strokes(life.time, world.time)
    life.time = world.time
    for (let i = 0; i < n; i++) shot('bell', { at: VILLAGE, near: 3, gain: 0.6 * (1 - blows * 0.4), delay: i * 2.1 + Math.floor(i / 3) * 2 })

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
