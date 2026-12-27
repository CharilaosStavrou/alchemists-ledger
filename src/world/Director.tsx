import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createClock } from '../sim/clock'
import { advanceBrewery, advanceRest, advanceWorld, canWalk, corkBottle, isPaused, useGame, type GameState } from '../state/game'
import { useSettings } from '../state/settings'
import { figure } from './character/Alchemist'
import { BOOK, DESK_TOP, EYE_HEIGHT, STATIONS } from './layout'
import { clampCamera, movePlayer, nearestStation } from './navigation'
import { closeUp, controls, held, onScreen, player, pouring, since, view } from './runtime'

const WALK_SPEED = 2.7
const REACH = 3.1
const POUR_SECONDS = 1.7

/** The two views of the book: closed on the table, and close over the open page. */
const TITLE = { from: new THREE.Vector3(BOOK.x + 1.04, DESK_TOP + 0.74, BOOK.z + 0.10), to: new THREE.Vector3(BOOK.x - 0.24, DESK_TOP + 0.10, BOOK.z - 0.10) }
const PAGE = { from: new THREE.Vector3(BOOK.x + 0.16, DESK_TOP + 0.62, BOOK.z), to: new THREE.Vector3(BOOK.x - 0.02, DESK_TOP, BOOK.z) }

/** Where the pot, the cloud over it and the man who caused it are in view together. */
const startled = { eye: new THREE.Vector3(1.25, 1.95, 0.62), to: new THREE.Vector3(-0.32, 1.02, -1.35) }

const turnToward = (from: number, to: number, rate: number, dt: number): number => {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + gap * (1 - Math.exp(-rate * dt))
}

/** Walking: keys and stick become a direction on the floor, relative to the camera. */
function walk(s: GameState, dt: number): void {
  if (!canWalk(s)) {
    player.speed = THREE.MathUtils.damp(player.speed, 0, 14, dt)
    if (s.station) {
      const { stand } = STATIONS[s.station]
      const pull = 1 - Math.exp(-7 * dt)
      const p = movePlayer(player, (stand.x - player.x) * pull, (stand.z - player.z) * pull)
      player.x = p.x
      player.z = p.z
      player.yaw = turnToward(player.yaw, stand.yaw, 8, dt)
      view.yaw = stand.yaw
      view.pitch = 0.24
    }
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
    const p = movePlayer(player, dx * player.speed * dt, dz * player.speed * dt)
    player.x = p.x
    player.z = p.z
    player.yaw = turnToward(player.yaw, Math.atan2(-dx, -dz), 12, dt)
    // Legs should not run while a wall holds the body.
    if (dt > 0) player.speed = Math.min(player.speed, Math.max(0.6, Math.hypot(p.x - before.x, p.z - before.z) / dt))
    // Drift behind the player when they are not steering the camera themselves.
    if (view.sinceLook > 1.4) {
      const gap = Math.sin(player.yaw - view.yaw)
      view.yaw += gap * 0.9 * effort * dt
    }
  } else player.speed = THREE.MathUtils.damp(player.speed, 0, 14, dt)

  const near = nearestStation(player.x, player.z)
  if (near !== s.near) useGame.setState({ near })
}

function pour(s: GameState, dt: number): void {
  pouring.active = s.station === 'bottling' && s.hand?.kind === 'brew' && controls.hold
  if (s.station !== 'bottling' || s.hand?.kind !== 'brew') {
    if (s.hand?.kind !== 'bottle') pouring.share = 0
    return
  }
  if (pouring.active) pouring.share = Math.min(1, pouring.share + dt / POUR_SECONDS)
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
      lift: 0,
    }),
    [],
  )
  const want = useRef({ eye: new THREE.Vector3(), to: new THREE.Vector3() }).current

  useFrame(({ camera, clock: { elapsedTime }, size }, frame) => {
    const dt = Math.min(frame, 0.1)
    const s = useGame.getState()
    walk(s, dt)
    advanceWorld(dt * held.speed)
    advanceRest(dt)
    if (!isPaused(s)) {
      pour(s, dt)
      const pestleWork = s.station === 'mortar' ? Math.max(controls.hold ? 1 : 0, controls.stir) : 0
      advanceBrewery(clock.steps(frame), pestleWork)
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
    } else {
      // Behind the shoulder, pulled in by whatever is in the way.
      const k = 1 - Math.exp(-16 * dt)
      rig.focus.x += (player.x - rig.focus.x) * k
      rig.focus.z += (player.z - rig.focus.z) * k
      if (Math.hypot(rig.focus.x - player.x, rig.focus.z - player.z) > 1) rig.focus.set(player.x, EYE_HEIGHT, player.z)
      const [cp, sp] = [Math.cos(view.pitch), Math.sin(view.pitch)]
      const dir = { x: Math.sin(view.yaw) * cp, y: sp, z: Math.cos(view.yaw) * cp }
      const free = clampCamera(rig.focus, { x: rig.focus.x + dir.x * REACH, y: rig.focus.y + dir.y * REACH, z: rig.focus.z + dir.z * REACH })
      const room = Math.hypot(free.x - rig.focus.x, free.y - rig.focus.y, free.z - rig.focus.z)
      rig.reach = Math.min(room, THREE.MathUtils.damp(rig.reach, room, 5, dt))
      const eye = clampCamera({ x: player.x, y: EYE_HEIGHT, z: player.z }, { x: rig.focus.x + dir.x * rig.reach, y: rig.focus.y + dir.y * rig.reach, z: rig.focus.z + dir.z * rig.reach })
      want.eye.set(eye.x, eye.y, eye.z)
      want.to.set(rig.focus.x, rig.focus.y - 0.08, rig.focus.z)
      fov = 54
    }

    const key = s.phase !== 'play' ? s.phase : s.closing === 'showing' ? 'closing' : `play:${s.station ?? ''}`
    if (key !== rig.key) {
      const slow = [key, rig.key].some((k) => !k.startsWith('play'))
      rig.length = rig.key === '' || calm ? 0 : slow ? 2.2 : 0.85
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
    const covered = s.station ? Math.max(0, onScreen.panel / size.height - 0.2) : 0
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
