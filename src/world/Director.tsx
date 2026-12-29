import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALANCE } from '../data/balance'
import { createClock } from '../sim/clock'
import { advanceBrewery, advanceLapse, advanceRest, advanceWorld, arrive, bottlesNow, canWalk, corkBottle, finishPassing, isPaused, useGame, type GameState } from '../state/game'
import { useSettings } from '../state/settings'
import { figure } from './character/Alchemist'
import { BOOK, DESK_TOP, DOOR, DOOR_REACH, EYE_HEIGHT, type Nearby, type Place, STATIONS, TABLE_REACH, TALK_REACH, COUNTER_REACH } from './layout'
import { type Area, clampCamera, clearView, isFree, movePlayer, nearestStation, WORKSHOP } from './navigation'
import { closeUp, controls, held, onScreen, people, player, pouring, since, view, type Whereabouts } from './runtime'
import { useEdge } from './square/edge'
import { smith } from './square/bram/smith'
import { edgeAt, OUTSIDE, OUTSIDE_AT_NIGHT } from './square/walk'
import { COUNTERS, houseOf, MIRROR } from './square/plan'
import { VILLAGERS } from './square/words'

const WALK_SPEED = 2.7
const REACH = 3.1
/** When he gets a new rank he turns to where there is room, and one looks him in the face. */
const HONOUR = { x: -0.15, z: 0.35, away: 1.55 } as const
const faced = (): number => Math.atan2(player.x - HONOUR.x, player.z - HONOUR.z)
const POUR_SECONDS = 1.7
/** Every further bottle of a batch adds this share of it. */
const POUR_MORE = 0.75

/** The two views of the book: closed on the table, and close over the open page. */
const TITLE = { from: new THREE.Vector3(BOOK.x + 1.04, DESK_TOP + 0.74, BOOK.z + 0.10), to: new THREE.Vector3(BOOK.x - 0.24, DESK_TOP + 0.10, BOOK.z - 0.10) }
const PAGE = { from: new THREE.Vector3(BOOK.x + 0.16, DESK_TOP + 0.62, BOOK.z), to: new THREE.Vector3(BOOK.x - 0.02, DESK_TOP, BOOK.z) }

/** Where the pot, the cloud over it and the man who caused it are in view together. */
const startled = { eye: new THREE.Vector3(1.25, 1.95, 0.62), to: new THREE.Vector3(-0.32, 1.02, -1.35) }

/** How far one sees: across a room, and across a valley. */
const FAR: Record<Place, number> = { workshop: 40, square: 180 }
const areaOf = (s: GameState): Area => (s.place !== 'square' ? WORKSHOP : smith.shut > 0.3 ? OUTSIDE_AT_NIGHT : OUTSIDE)

/** Over a counter one speaks from a little farther away. But whoever is still at the furnace, or at the shelves, has to come to it first. */
const SHOPS = [houseOf('glassblower'), houseOf('tailor')]
const reachOf = ({ x, z }: { x: number; z: number }): number =>
  COUNTERS.some((c) => Math.hypot(x - c.x, z - c.z) < 0.45) ? COUNTER_REACH : SHOPS.some((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) ? 0 : TALK_REACH
/** What is within reach here. */
function nearestOf(s: GameState): Nearby | null {
  const to = (p: { x: number; z: number }) => Math.hypot(player.x - p.x, player.z - p.z)
  if (s.place === 'square') {
    // Whoever stands nearest is spoken to.
    const who = VILLAGERS.filter((id) => !people[id].indoors && to(people[id]) < reachOf(people[id])).sort((a, b) => to(people[a]) - to(people[b]))[0]
    if (who) return who
    if (Math.abs(player.x - STATIONS.table.zone.x) < TABLE_REACH && Math.abs(player.z - STATIONS.table.zone.z) < 1.1) return 'table'
    return to(DOOR.outside) < DOOR_REACH + 0.25 ? 'home' : null
  }
  return to(DOOR.inside) < DOOR_REACH ? 'door' : nearestStation(player.x, player.z)
}

/**
 * The way through the door: he steps up to it, it gets dark for a moment, and he comes out on the other side, still walking.
 * The dark lasts no longer than it takes to draw the other place twice.
 */
const PASS = { dark: 0.3, hold: 0.42, light: 0.8, end: 1.25 } as const
const passage = { time: 0, frames: 0, there: false }
function pass(s: GameState, dt: number): void {
  if (!s.passing) {
    if (passage.time > 0) Object.assign(passage, { time: 0, frames: 0, there: false })
    return
  }
  const p = passage
  // Until the other place has been drawn, time in the dark does not count.
  if (p.there) p.frames++
  if (!p.there || p.frames > 2) p.time += Math.min(dt, 0.05)
  if (!p.there && p.time >= PASS.dark) {
    p.there = true
    arrive()
  }
  const outward = s.passing === 'square'
  const way = outward ? 1 : -1
  if (!p.there) {
    const from = outward ? DOOR.inside : DOOR.outside
    const goal = outward ? from.z + 0.12 : 4.1
    const pull = 1 - Math.exp(-9 * dt)
    player.x += (DOOR.x - player.x) * pull
    player.z += (goal - player.z) * pull
    player.yaw = turnToward(player.yaw, outward ? Math.PI : 0, 12, dt)
    player.speed = THREE.MathUtils.damp(player.speed, 1.1, 9, dt)
  } else if (p.frames > 2) {
    player.speed = THREE.MathUtils.damp(player.speed, 1.6, 8, dt)
    player.z += way * player.speed * dt
    player.yaw = outward ? Math.PI : 0
    view.sinceLook = 0
  }
  if (onScreen.passage) onScreen.passage.style.opacity = String(p.there ? 1 - THREE.MathUtils.smoothstep(p.time, PASS.hold, PASS.light) : THREE.MathUtils.smoothstep(p.time, 0.02, PASS.dark))
  if (p.time >= PASS.end) finishPassing()
}

/** Where the two of them stand while they talk, and from where one sees both. Worked out once, when the talk begins. */
interface Scene {
  stand: { x: number; z: number }
  eye: THREE.Vector3
  to: THREE.Vector3
}
function sceneWith(other: Whereabouts): Scene {
  const over = COUNTERS.find((c) => Math.hypot(other.x - c.x, other.z - c.z) < 0.45)
  if (over) return { stand: { ...over.stand }, eye: new THREE.Vector3(...over.eye), to: new THREE.Vector3(...over.to) }
  const d = new THREE.Vector3(other.x - player.x, 0, other.z - player.z)
  if (d.lengthSq() < 0.01) d.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw))
  d.normalize()
  // A good step apart, as people stand who like each other but not that much. Beside something solid he looks for another angle.
  const stand = { x: player.x, z: player.z }
  for (let i = 0; i < 24; i++) {
    const turn = Math.ceil(i / 2) * 0.16 * (i % 2 ? 1 : -1)
    const way = d.clone().applyAxisAngle(UP, turn)
    const spot = { x: other.x - way.x * 1.3, z: other.z - way.z * 1.3 }
    if (!isFree(spot.x, spot.z, OUTSIDE)) continue
    Object.assign(stand, spot)
    d.copy(way)
    break
  }
  // Somebody shorter is looked at from lower down.
  const less = 1.61 - other.tall
  const middle = new THREE.Vector3((stand.x + other.x) / 2, 1.45 - less, (stand.z + other.z) / 2)
  const side = new THREE.Vector3(-d.z, 0, d.x)
  const views = [1, -1].map((s) => {
    // From a little behind the alchemist, so that it is the other whose face one sees.
    const want = middle.clone().addScaledVector(side, s * (other.sits ? 2.3 : 1.75)).addScaledVector(d, other.sits ? -1.1 : -0.85).setY((other.sits ? 1.5 : 1.62) - less)
    const at = clampCamera(middle, want, OUTSIDE)
    const eye = new THREE.Vector3(at.x, at.y, at.z)
    return { eye, room: eye.distanceTo(middle) }
  })
  const best = views[0]!.room >= views[1]!.room - 0.05 ? views[0]! : views[1]!
  return { stand, eye: best.eye, to: middle.clone().addScaledVector(d, 0.2).setY((other.sits ? 0.92 : 1.22) - less) }
}
const UP = new THREE.Vector3(0, 1, 0)
const near = new THREE.Vector3()

const turnToward = (from: number, to: number, rate: number, dt: number): number => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + gap * (1 - Math.exp(-rate * dt))
}

/** Walking: keys and stick become a direction on the floor, relative to the camera. */
function walk(s: GameState, dt: number, scene: Scene | null): void {
  const area = areaOf(s)
  if (s.passing) return
  if (!canWalk(s)) {
    player.speed = THREE.MathUtils.damp(player.speed, 0, 14, dt)
    if (s.station) {
      const { stand } = STATIONS[s.station]
      const pull = 1 - Math.exp(-7 * dt)
      // The bench stands in his way. He climbs over it.
      const p = s.station === 'table' ? { x: player.x + (stand.x - player.x) * pull, z: player.z + (stand.z - player.z) * pull } : movePlayer(player, (stand.x - player.x) * pull, (stand.z - player.z) * pull)
      player.x = p.x
      player.z = p.z
      player.yaw = turnToward(player.yaw, stand.yaw, 8, dt)
      view.yaw = stand.yaw
      view.pitch = 0.24
    } else if (s.talk && scene) {
      const pull = 1 - Math.exp(-6 * dt)
      const stand = s.fitting ? MIRROR.stand : scene.stand
      const p = movePlayer(player, (stand.x - player.x) * pull, (stand.z - player.z) * pull, area)
      player.x = p.x
      player.z = p.z
      player.yaw = turnToward(player.yaw, s.fitting ? MIRROR.stand.yaw : Math.atan2(player.x - people[s.talk.who].x, player.z - people[s.talk.who].z), 8, dt)
      view.yaw = player.yaw
      view.pitch = 0.16
      view.sinceLook = 0
    }
    if (s.risen?.rank) player.yaw = turnToward(player.yaw, faced(), 7, dt)
    return
  }
  view.sinceLook += dt
  const length = Math.hypot(controls.side, controls.forward)
  const effort = Math.min(1, length)
  if (length > 0.08) {
    const [sin, cos] = [Math.sin(view.yaw), Math.cos(view.yaw)]
    const dx = (-sin * controls.forward + cos * controls.side) / length
    const dz = (-cos * controls.forward - sin * controls.side) / length
    player.speed = THREE.MathUtils.damp(player.speed, WALK_SPEED * effort, 12, dt)
    const before = { x: player.x, z: player.z }
    const p = movePlayer(player, dx * player.speed * dt, dz * player.speed * dt, area)
    player.x = p.x
    player.z = p.z
    player.yaw = turnToward(player.yaw, Math.atan2(-dx, -dz), 12, dt)
    // Legs should not run while a wall holds the body.
    const got = dt > 0 ? Math.hypot(p.x - before.x, p.z - before.z) / dt : player.speed
    // Whoever leans against the end of the way is told why it ends there.
    if (s.place === 'square' && effort > 0.5 && got < WALK_SPEED * 0.75) {
      const edge = edgeAt(player.x, player.z)
      if (edge && edge !== useEdge.getState().edge) useEdge.setState({ edge })
    }
    if (dt > 0) player.speed = Math.min(player.speed, Math.max(0.6, got))
    // Drift behind the player when they are not steering the camera themselves.
    if (view.sinceLook > 1.4) {
      const gap = Math.sin(player.yaw - view.yaw)
      view.yaw += gap * 0.9 * effort * dt
    }
  } else player.speed = THREE.MathUtils.damp(player.speed, 0, 14, dt)

  const near = nearestOf(s)
  if (near !== s.near) useGame.setState({ near })
  if (useEdge.getState().edge && edgeAt(player.x, player.z) !== useEdge.getState().edge) useEdge.setState({ edge: null })
}

function pour(s: GameState, dt: number): void {
  pouring.active = s.station === 'bottling' && s.hand?.kind === 'brew' && controls.hold
  if (s.station !== 'bottling' || s.hand?.kind !== 'brew') {
    if (s.hand?.kind !== 'bottle') pouring.share = 0
    return
  }
  if (pouring.active) pouring.share = Math.min(1, pouring.share + dt / (POUR_SECONDS * (1 + POUR_MORE * (bottlesNow(s) - 1))))
  if (pouring.share >= 1) {
    controls.hold = false
    pouring.active = false
    corkBottle()
  }
}

/** Runs the game each frame: walking, brewing, then the camera that watches it. */
export function Director() {
  const clock = useMemo(createClock, [])
  const rig = useMemo(
    () => ({
      key: '',
      time: 0,
      length: 0,
      from: { eye: TITLE.from.clone(), to: TITLE.to.clone() },
      eye: TITLE.from.clone(),
      to: TITLE.to.clone(),
      focus: new THREE.Vector3(player.x, EYE_HEIGHT, player.z),
      reach: REACH,
      aside: 0,
      /** Nothing to travel from: the first picture in a new place. */
      fresh: true,
      lift: 0,
    }),
    [],
  )
  const want = useRef({ eye: new THREE.Vector3(), to: new THREE.Vector3() }).current
  const talk = useRef<Scene | null>(null)
  /** Seconds since he woke up outside, or was put back at his desk. */
  const wake = useRef(9)

  useFrame(({ camera, clock: { elapsedTime }, size }, frame) => {
    const dt = Math.min(frame, 0.1)
    pass(useGame.getState(), dt)
    const s = useGame.getState()
    // A game that goes on outside opens in the dark, and it gets light when the square is there.
    if (!s.passing && wake.current < 1) {
      if (s.phase !== 'play' || s.place !== 'square' || s.squareReady) wake.current += Math.min(dt, 0.05) / 0.7
      if (onScreen.passage) onScreen.passage.style.opacity = String(1 - THREE.MathUtils.smoothstep(wake.current, 0.25, 1))
    }
    talk.current = s.talk ? (talk.current ?? sceneWith(people[s.talk.who])) : null
    walk(s, dt, talk.current)
    advanceWorld(dt * held.speed)
    advanceRest(dt)
    advanceLapse(dt)
    if (!isPaused(s)) {
      pour(s, dt)
      const [work, stirs, tilts] = [Math.max(controls.hold ? 1 : 0, controls.stir), s.station === 'cauldron' && controls.hold, s.station === 'bottling' && s.hand?.kind !== 'brew' && controls.hold]
      advanceBrewery(clock.steps(frame), { ...(s.station === 'mortar' ? { pestle: work } : {}), ...(stirs ? { stick: 1 } : {}), ...(tilts ? { tilts } : {}) })
    }
    controls.stir = THREE.MathUtils.damp(controls.stir, 0, 6, dt)

    const calm = useSettings.getState().reducedMotion
    const lens = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    let fov = 50

    if (s.phase === 'title') {
      const sway = calm ? 0 : 1
      want.eye.copy(TITLE.from)
      want.to.copy(TITLE.to)
      if (aspect < 1) {
        want.eye.set(BOOK.x + 1.02, DESK_TOP + 1.12, BOOK.z)
        want.to.set(BOOK.x - 0.1, DESK_TOP - 0.1, BOOK.z)
      }
      want.eye.x += Math.sin(elapsedTime * 0.23) * 0.03 * sway
      want.eye.z += Math.sin(elapsedTime * 0.17) * 0.05 * sway
      fov = 40
    } else if (s.phase === 'intro') {
      want.eye.copy(PAGE.from)
      want.to.copy(PAGE.to)
      fov = 46
    } else if (s.closing === 'showing') {
      // The closing looks back over the whole room, drifting a little.
      const drift = calm ? 0 : Math.sin(elapsedTime * 0.11) * 0.35
      want.eye.set(2.35 + drift * 0.4, 1.95, 1.75 - Math.abs(drift) * 0.3)
      want.to.set(-1.3 + drift, 1.05, -1.5)
      fov = 58
    } else if (s.lapse) {
      // Back from the bench, to where the big window and the floor before it are in view, and the light can be seen to move.
      if (calm) {
        want.eye.copy(rig.eye)
        want.to.copy(rig.to)
      } else {
        const drift = THREE.MathUtils.smoothstep(s.lapse.spent, 0, BALANCE.day.lapseSeconds) * 0.34
        want.eye.set(1.62 - drift, 1.9, -0.92 + drift * 0.4)
        want.to.set(-2.5, 0.78, 1.95)
      }
      fov = calm ? 46 : 58
    } else if (s.risen?.rank) {
      const yaw = faced()
      const [dx, dz] = [-Math.sin(yaw), -Math.cos(yaw)]
      const slow = calm ? 0 : Math.sin(elapsedTime * 0.4) * 0.12
      const want_ = { x: player.x + dx * HONOUR.away - dz * (0.42 + slow), y: 1.62, z: player.z + dz * HONOUR.away + dx * (0.42 + slow) }
      const at = clampCamera({ x: player.x, y: 1.6, z: player.z }, want_)
      want.eye.set(at.x, at.y, at.z)
      want.to.set(player.x, 1.24, player.z)
      fov = 44
    } else if (s.station) {
      const { camera: usual, tall } = STATIONS[s.station]
      const { from, to } = (aspect < 0.8 && tall) || usual
      want.eye.set(...from)
      want.to.set(...to)
      fov = 46
      // When a brew goes off with a bang, step back for a moment: his face is half the fun.
      if (s.station === 'cauldron' && !calm) {
        const bang = since('poof')
        const back = THREE.MathUtils.smoothstep(bang, 0.03, 0.4) * (1 - THREE.MathUtils.smoothstep(bang, 2.1, 3.2))
        want.eye.lerp(startled.eye, back)
        want.to.lerp(startled.to, back)
      }
    } else if (talk.current && s.fitting) {
      // A hat is looked at from nearer than a robe.
      const from = s.fitting.slot === 'hat' ? MIRROR.head : MIRROR.all
      want.eye.fromArray(from.eye)
      want.to.fromArray(from.to)
      fov = from.fov
    } else if (talk.current) {
      want.eye.copy(talk.current.eye)
      want.to.copy(talk.current.to)
      // An upright phone has no room for two. It looks at the one who speaks, above the paper with his words.
      const other = people[s.talk!.who]
      if (aspect < 0.8) want.to.lerp(near.set(other.x, talk.current.to.y - 0.16, other.z), 0.72)
      fov = other.sits ? 40 : 34
    } else {
      // Behind the shoulder, pulled in by whatever is in the way.
      const area = areaOf(s)
      const k = 1 - Math.exp(-16 * dt)
      rig.focus.x += (player.x - rig.focus.x) * k
      rig.focus.z += (player.z - rig.focus.z) * k
      if (Math.hypot(rig.focus.x - player.x, rig.focus.z - player.z) > 1) rig.focus.set(player.x, EYE_HEIGHT, player.z)
      // A wall stops the camera at once. For a post before the lens it comes closer quickly, but it does not jump.
      const spot = clearView(rig.focus, view.yaw, view.pitch, REACH, area)
      const quick = rig.fresh ? 1e3 : 1
      rig.aside = THREE.MathUtils.damp(rig.aside, spot.aside, 7 * quick, dt)
      rig.reach = Math.min(spot.wall, THREE.MathUtils.damp(rig.reach, spot.reach, (spot.reach < rig.reach ? 14 : 5) * quick, dt))
      rig.fresh = false
      const [cp, sp] = [Math.cos(view.pitch), Math.sin(view.pitch)]
      const dir = { x: Math.sin(view.yaw + rig.aside) * cp, y: sp, z: Math.cos(view.yaw + rig.aside) * cp }
      const eye = clampCamera({ x: player.x, y: EYE_HEIGHT, z: player.z }, { x: rig.focus.x + dir.x * rig.reach, y: rig.focus.y + dir.y * rig.reach, z: rig.focus.z + dir.z * rig.reach }, area)
      want.eye.set(eye.x, eye.y, eye.z)
      want.to.set(rig.focus.x, rig.focus.y - 0.08, rig.focus.z)
      fov = 54
    }

    const key = s.phase !== 'play' ? s.phase : s.closing === 'showing' ? 'closing' : s.lapse ? 'play:workshop:lapse' : s.risen?.rank ? 'play:workshop:risen' : `play:${s.place}:${s.talk ? (s.fitting ? (s.fitting.slot === 'hat' ? 'hat' : 'fitting') : 'talk') : (s.station ?? '')}`
    // Between inside and outside the picture changes in the dark, so nothing has to travel.
    const outside = (k: string) => k.startsWith('play:square')
    const jumped = rig.key !== '' && outside(key) !== outside(rig.key)
    if (jumped) {
      rig.fresh = true
      rig.focus.set(player.x, EYE_HEIGHT, player.z)
      lens.far = FAR[s.place]
      lens.fov = 0
      if (!s.passing) wake.current = 0
    }
    if (key !== rig.key) {
      const slow = [key, rig.key].some((k) => !k.startsWith('play'))
      rig.length = rig.key === '' || calm || jumped ? 0 : slow ? 2.2 : s.talk ? 1.1 : 0.85
      rig.key = key
      rig.time = 0
      rig.from.eye.copy(rig.eye)
      rig.from.to.copy(rig.to)
    }
    rig.time += dt
    const p = rig.length > 0 ? Math.min(1, rig.time / rig.length) : 1
    const e = p * p * p * (p * (p * 6 - 15) + 10)
    rig.eye.lerpVectors(rig.from.eye, want.eye, e)
    rig.to.lerpVectors(rig.from.to, want.to, e)
    lens.position.copy(rig.eye)
    lens.lookAt(rig.to)
    if (closeUp.at) {
      lens.position.set(...closeUp.at.eye)
      lens.lookAt(...closeUp.at.to)
      lens.fov = closeUp.at.fov
      lens.updateProjectionMatrix()
      figure.shown = true
      return
    }

    // On a tall screen, widen the lens so the sides are not cut off.
    const widest = s.station === 'shelf' ? 2.5 : 1.75
    // The close-ups were framed with a fifth of the screen under the tool panel. A taller panel lifts and shrinks the view.
    const covered = s.station || s.talk?.counter ? Math.max(0, onScreen.panel / size.height - 0.2) : 0
    const level = (Math.tan((fov * Math.PI) / 360) * (aspect < 1.25 ? Math.min(widest, 1.25 / aspect) : 1)) / (1 - covered * 0.55)
    const target = (Math.atan(level) * 360) / Math.PI
    const next = rig.length === 0 || lens.fov === 0 ? target : THREE.MathUtils.damp(lens.fov, target, 6, dt)
    // On a low screen the hint takes a real share of the top, so lift less.
    const up = Math.max(0, covered - Math.max(0, 84 / size.height - 0.12)) / 2
    const lift = calm ? up : THREE.MathUtils.damp(rig.lift, up, 6, dt)
    if (Math.abs(next - lens.fov) > 0.01 || Math.abs(lift - rig.lift) > 1e-5) {
      lens.fov = next
      rig.lift = lift
      if (lift > 0.0005) lens.setViewOffset(size.width, size.height, 0, lift * size.height, size.width, size.height)
      else lens.clearViewOffset()
      lens.updateProjectionMatrix()
    }

    const head = Math.hypot(lens.position.x - player.x, lens.position.y - 1.25, lens.position.z - player.z)
    figure.shown = head > (s.station ? 0.55 : 0.85)
  })
  return null
}
