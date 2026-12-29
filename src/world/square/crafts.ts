/**
 * What the hands of Tobias and Rowan do, and what they hold. The same way of saying it as in acts.ts: `f` metres ahead, `r` to the right,
 * `y` above the ground.
 */
import * as THREE from 'three'
import { smooth } from '../../sim/maths'
import { CUPPED, FLAT, type Grip, ROUND } from '../character/hands'
import { pulse } from '../runtime'
import { type Act, type Doing, FIST, facing, forward, handsOf, here, LOOSE, right, type Scene, type ThingName, UP } from './acts'
import { aim, glide } from './person'
import { CLOTH, GLASS } from './plan'
import { PEGGED } from './rowan/mind'
import { type Busy as Glass, gobOf, type TobiasMind } from './tobias/mind'

const { damp, lerp } = THREE.MathUtils
const v = Array.from({ length: 6 }, () => new THREE.Vector3())
const looks = new THREE.Vector3()
/** Between thumb and forefinger: a needle, a peg, the corner of a cloth. */
const PINCH: Grip = { finger: [0.62, 0.78, 0.42], thumb: [0.42, 0.30, 0.22] }

/** From the middle of the pipe to its lips and to its hot end. */
const [LIPS, END] = [0.62, 0.78]
/** Where the pipe leans when nobody needs it: between the marver and the lehr, its hot end on the floor. */
const LEANS = { at: new THREE.Vector3(15.82, 0.77, 10.02), way: new THREE.Vector3(-0.02, -0.955, -0.27).normalize() }
/** When the glass is knocked off, and when the pipe is out of his hands. */
const [KNOCK, LEFT] = [2.5, 3.1]
const AT_THE_PIPE: ReadonlySet<string> = new Set<Glass>(['gather', 'blow', 'roll', 'warm', 'open', 'cool'])

/** What the work asks of the back, and where the eyes go. */
export function craftOf({ m, busy, talking, sitting, t, clear }: Scene, d: Doing): Act {
  facing(m)
  const s = m.since
  const act: Act = { look: null, lean: 0, twist: 0, clip: null }
  if (sitting && (m.busy === 'wool' || m.busy === 'wind')) {
    // Both look at the thread between them.
    act.look = here(m, looks, 0.42, m.busy === 'wool' ? 0.12 : -0.10, CLOTH.seat.top + 0.42)
    act.lean = 0.05
    return act
  }
  if (!busy) return act
  switch (m.busy) {
    case 'gather':
    case 'warm':
      act.look = here(m, looks, 1.1, -0.2, GLASS.furnace.mouth.y)
      act.lean = 0.10
      break
    case 'blow':
      act.look = looks.copy(d.end)
      act.lean = 0.03
      break
    case 'open':
      act.look = looks.copy(d.end)
      act.lean = 0.06
      act.twist = 0.07 * Math.sin(s * 2.3)
      break
    case 'roll':
      act.look = looks.copy(d.end)
      act.lean = 0.46
      break
    case 'cool':
      act.look = here(m, looks, 0.62, 0, GLASS.lehr.top)
      act.lean = 0.16
      break
    case 'peek':
      act.look = looks.set(GLASS.swan.x - 0.08, GLASS.swan.y0 + 0.14, GLASS.swan.z)
      act.lean = 0.34 + 0.03 * Math.sin(t * 0.7)
      break
    case 'admire':
      act.look = looks.set(GLASS.swan.x - 0.08, GLASS.swan.y0 + 0.16, GLASS.swan.z)
      break
    case 'cut':
      act.look = here(m, looks, 0.52, cutAt(s), CLOTH.table.top)
      // Without her spectacles she lies almost on the table.
      act.lean = clear ? 0.26 : 0.56
      break
    case 'sew':
      act.look = here(m, looks, 0.22, -0.02, CLOTH.seat.top + (clear ? 0.38 : 0.56))
      act.lean = clear ? 0.05 : 0.14
      break
    case 'stitch':
      act.look = here(m, looks, 0.24, -0.02, clear ? 1.10 : 1.27)
      act.lean = clear ? 0.02 : 0.08
      break
    case 'pegs':
      act.look = here(m, looks, 0.36, 0, s > 1.6 && s < PEGGED + 0.6 ? 1.98 : 1.4)
      act.lean = -0.10 * smooth(s, 1.2, 2.6) * (1 - smooth(s, PEGGED, PEGGED + 0.8))
      break
    case 'shelve':
      act.look = here(m, looks, 0.62, 0.15 * Math.sin(s * 0.9), 1.28)
      act.lean = 0.06
      break
    case 'serve':
      if (!talking) act.lean = m.x < 14.5 ? 0.30 : 0.08
      break
  }
  return act
}

/** Where on the table the shears are: from right to left, and then once more. */
const cutAt = (s: number): number => lerp(0.26, 0.02, (s * 0.115) % 1)

/** How often the thread is drawn through, and how far along that is. */
const STITCH = 1 / 2.1

export function craftHands(d: Doing, scene: Scene): void {
  const { m, busy, talking, sitting, t, dt, clear } = scene
  facing(m)
  const s = m.since
  const { out, hold, rest, spot, fingers, palm, along } = handsOf(scene)
  const seen: Partial<Record<ThingName, boolean>> = {}
  const act = busy ? m.busy : sitting ? (m.busy === 'wool' || m.busy === 'wind' ? m.busy : 'lap') : ''
  const { pipe, seam, needle, shears, wet, bolt, skein, ball } = d.things
  const glass = d.who === 'tobias'

  // ---- his pipe: in his hands from the furnace to the lehr, on the way between them, and like a staff when somebody has called him away from it
  if (glass) {
    const mind = m as TobiasMind
    if (AT_THE_PIPE.has(m.busy)) d.carries = !(m.busy === 'cool' && !m.going && s > LEFT) && !(m.busy === 'gather' && m.going)
    else if (m.busy !== 'serve') d.carries = false
    const now = gobOf(mind)
    d.gob.there = now.there && d.carries
    d.gob.size = d.first ? now.size : damp(d.gob.size, d.gob.there ? now.size : 0, d.gob.there ? 6 : 14, dt)
    d.gob.heat = d.first || !d.gob.there ? now.heat : damp(d.gob.heat, now.heat, 3, dt)
    d.gob.long = d.first || !d.gob.there ? now.long : damp(d.gob.long, now.long, 4, dt)
  }
  const staff = glass && d.carries && m.busy === 'serve'
  const walks = glass && d.carries && m.going && !staff

  const wants = { l: 0, r: 0 }
  const both = ['gather', 'blow', 'roll', 'warm', 'open', 'peek', 'cut', 'sew', 'stitch', 'pegs', 'shelve', 'wool', 'wind', 'lap']
  if (both.includes(act) || walks) wants.l = wants.r = 1
  if (act === 'cool') wants.l = wants.r = 1 - smooth(s, LEFT, LEFT + 0.4)
  if (act === 'pegs') wants.l = wants.r = 1 - smooth(s, PEGGED + 0.5, PEGGED + 1.1) * (1 - smooth(s, PEGGED + 1.2, PEGGED + 1.6))
  if (act === 'serve') wants.l = wants.r = 1
  if (act === 'admire') wants.r = smooth(Math.sin(t * 0.37), 0.35, 0.75)
  if (act === 'admire') wants.l = 1
  if (staff) wants.l = 1
  // On the way to the line with the wet cloth, and to the shelf with a bolt.
  const brings = d.who === 'rowan' && m.going && !talking && (m.busy === 'pegs' || m.busy === 'shelve')
  if (brings) wants.l = wants.r = 1
  for (const side of ['l', 'r'] as const) d.held[side] = d.first ? wants[side] : damp(d.held[side], wants[side], 8, dt)
  const { l, r } = d.held

  if (glass) {
    seen.pipe = true
    let soon = 9
    const { goal, face } = pipe
    if (staff) {
      here(m, goal, 0.27, -0.33, 0.80)
      along.copy(UP).multiplyScalar(-1).addScaledVector(forward, 0.03)
    } else if (act === 'gather' || act === 'warm') {
      // Into the mouth, and turned there all the time. Then out again, slowly, or it would drip.
      const deep = smooth(s, 0.3, 1.6) * (1 - smooth(s, act === 'gather' ? 6.6 : 4.3, act === 'gather' ? 7.5 : 5))
      here(m, v[0]!, lerp(0.90, 1.22, deep), -0.19, GLASS.furnace.mouth.y - 0.015 * deep + 0.004 * Math.sin(t * 3))
      along.copy(v[0]!).sub(here(m, v[1]!, -0.10, 0.31, 1.03)).normalize()
      goal.copy(v[0]!).addScaledVector(along, -END)
    } else if (act === 'blow') {
      // From his lips down to the glass. He holds his breath, turns it, and blows again.
      along.copy(forward).multiplyScalar(Math.cos(0.80)).addScaledVector(UP, -Math.sin(0.80)).addScaledVector(right, 0.05 * Math.sin(s * 1.3)).normalize()
      goal.copy(d.lips).addScaledVector(along, LIPS + 0.004)
      soon = 16
    } else if (act === 'open') {
      // Hanging free it grows long. So he swings it, like the clapper of a bell.
      const a = 0.30 * Math.sin(s * 2.3)
      here(m, v[0]!, 0.30, 0.02, 1.58)
      along.copy(UP).multiplyScalar(-Math.cos(a) * 0.93).addScaledVector(forward, 0.37).addScaledVector(right, Math.sin(a)).normalize()
      goal.copy(v[0]!).addScaledVector(along, LIPS)
    } else if (act === 'roll') {
      const way = Math.sin(s * 2.5)
      here(m, v[0]!, 0.45 + 0.07 * way, -0.15, GLASS.marver.top + 0.055)
      along.copy(right).multiplyScalar(-1).addScaledVector(UP, -0.05).normalize()
      goal.copy(v[0]!).addScaledVector(along, -END)
    } else if (act === 'cool' && s <= LEFT) {
      if (s > KNOCK && s - dt <= KNOCK) pulse('clink')
      // One short knock with the pipe, and the glass lies in the ash.
      const knock = Math.max(0, 1 - Math.abs(s - KNOCK) / 0.13)
      const down = smooth(s, 0.2, 1.4)
      here(m, v[0]!, 0.60, -0.05, lerp(1.24, GLASS.lehr.top + 0.10, down) - 0.02 * knock + 0.10 * smooth(s, KNOCK + 0.05, LEFT))
      along.copy(forward).multiplyScalar(0.42).addScaledVector(right, -0.72).addScaledVector(UP, -0.36).normalize()
      goal.copy(v[0]!).addScaledVector(along, -END)
    } else if (walks) {
      here(m, goal, 0.40, 0.10, 1.02)
      along.copy(forward).multiplyScalar(0.86).addScaledVector(right, -0.42).addScaledVector(UP, -0.20).normalize()
    } else {
      goal.copy(LEANS.at)
      along.copy(LEANS.way)
    }
    aim(face, along, Math.abs(along.y) > 0.9 ? forward : UP)
    // Nobody throws a pipe across the workshop.
    glide(pipe, soon, dt, d.first || (!d.carries && pipe.at.distanceTo(goal) > 1.3))
    d.end.set(0, 0, END).applyQuaternion(pipe.turn).add(pipe.at)
    d.spin += dt * (act === 'roll' ? 2.5 * 2.6 * Math.cos(s * 2.5) : d.gob.there ? 2.4 : 0)
    const bar = v[2]!.set(0, 0, 1).applyQuaternion(pipe.turn)
    const on = (z: number) => spot.copy(pipe.at).addScaledVector(bar, z)
    if (staff) {
      out('l', 0.7, 0.2)
      hold('l', on(-0.36), v[3]!.copy(bar).multiplyScalar(-1), 0.012, l, FIST)
    } else if (act === 'gather' || act === 'warm' || walks || act === 'cool') {
      out('l', 0.8)
      hold('l', on(0.03), bar, 0.012, l, FIST)
      out('r', 0.7, 0.5)
      hold('r', on(-0.33), v[3]!.copy(bar), 0.016, r, FIST)
    } else if (act === 'blow') {
      out('l', 0.7)
      hold('l', on(-0.24), bar, 0.014, l, ROUND)
      out('r', 0.6)
      hold('r', on(-0.44), v[3]!.copy(bar).multiplyScalar(-1), 0.012, r, ROUND)
    } else if (act === 'open') {
      out('l', 0.6)
      hold('l', on(-0.24), v[3]!.copy(bar).multiplyScalar(-1), 0.016, l, FIST)
      out('r', 0.5)
      hold('r', on(-0.44), v[3]!.copy(bar).multiplyScalar(-1), 0.012, r, FIST)
    } else if (act === 'roll') {
      out('l', 0.6, 0.2)
      hold('l', on(0.45), bar, 0.012, l, FIST)
      out('r', 0.6, 0.2)
      hold('r', on(0.18), bar, 0.012, r, FIST)
    }
  }

  if (act === 'peek') {
    for (const side of ['l', 'r'] as const) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.5, 0.3)
      here(m, spot, 0.42, k * 0.24, GLASS.swan.y0 + 0.012)
      fingers.copy(forward).addScaledVector(right, -k * 0.35).addScaledVector(UP, -0.12).normalize()
      palm.set(0, -1, 0)
      rest(side, d.held[side], FLAT)
    }
  } else if (act === 'admire') {
    out('l', 0.1, 0.6)
    here(m, spot, 0.05, -0.165, 1.08)
    fingers.copy(forward).multiplyScalar(0.7).addScaledVector(UP, -0.55).addScaledVector(right, 0.35).normalize()
    palm.copy(right)
    rest('l', l)
    // Through his hair, which does not help.
    out('r', 0.1, 0.4)
    here(m, spot, 0.015, 0.115, 1.835 + 0.012 * Math.sin(t * 5))
    fingers.copy(right).multiplyScalar(-0.75).addScaledVector(UP, 0.45).addScaledVector(forward, -0.40).normalize()
    palm.copy(right).multiplyScalar(-0.5).addScaledVector(UP, -0.8)
    rest('r', r, CUPPED)
  } else if (act === 'serve' && glass) {
    for (const side of staff ? (['r'] as const) : (['l', 'r'] as const)) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.5, 0.3)
      // His fingers drum on the board.
      here(m, spot, 0.46, k * 0.21, GLASS.counter.top + 0.030)
      fingers.copy(forward).addScaledVector(right, -k * 0.30).addScaledVector(UP, -0.10 + 0.05 * Math.sin(t * 9)).normalize()
      palm.set(0, -1, 0)
      rest(side, d.held[side], FLAT)
    }
  } else if (act === 'wool') {
    // He holds it wide, and lets it run from left to right, as he was told.
    const way = Math.sin(t * 1.7)
    seen.skein = true
    here(m, skein.goal, 0.33, 0.02 + 0.015 * way, CLOTH.seat.top + 0.44 + 0.012 * Math.sin(t * 3.4))
    aim(skein.face, along.copy(right).addScaledVector(UP, 0.10 * way), UP)
    glide(skein, 14, dt, d.first)
    for (const side of ['l', 'r'] as const) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.8)
      spot.set(0, 0, k * 0.150).applyQuaternion(skein.turn).add(skein.at)
      fingers.copy(UP).multiplyScalar(0.42).addScaledVector(forward, 0.90).addScaledVector(right, k * 0.06).normalize()
      palm.copy(right).multiplyScalar(-k).addScaledVector(forward, 0.15)
      rest(side, d.held[side], LOOSE)
    }
  } else if (act === 'cut') {
    const beat = (s * 1.35) % 1
    const open = beat < 0.62 ? smooth(beat, 0.1, 0.55) : 1 - smooth(beat, 0.62, 0.80)
    if (d.open > 0.5 && open <= 0.5) pulse('snip')
    d.open = open
    const { top } = CLOTH.table
    seen.shears = true
    here(m, shears.goal, 0.44, cutAt(s) + 0.10, top + 0.052)
    aim(shears.face, along.copy(forward).multiplyScalar(0.62).addScaledVector(right, -0.78).addScaledVector(UP, -0.13), UP)
    glide(shears, 11, dt, d.first)
    // The whole fist lies round the bow, and presses.
    along.set(0, 0, 1).applyQuaternion(shears.turn)
    out('r', 0.4)
    hold('r', spot.copy(shears.at).addScaledVector(along, -0.02), along, 0.018 + 0.008 * open, r, ROUND)
    out('l', 0.4)
    here(m, spot, 0.52, cutAt(s) - 0.24, top + 0.030)
    fingers.copy(forward).addScaledVector(right, 0.45).addScaledVector(UP, -0.12).normalize()
    palm.set(0, -1, 0)
    rest('l', l, FLAT)
  } else if (act === 'sew' || act === 'stitch') {
    const seat = act === 'sew'
    // A hand's breadth before her eyes. Since she has spectacles, in her lap, like everybody else.
    const y = seat ? CLOTH.seat.top + (clear ? 0.38 : 0.555) : clear ? 1.08 : 1.245
    const f = seat ? (clear ? 0.27 : 0.215) : clear ? 0.28 : 0.22
    const k = (s * STITCH) % 1
    const pull = smooth(k, 0.22, 0.52) * (1 - smooth(k, 0.66, 0.95))
    seen.seam = seen.needle = true
    here(m, seam.goal, f, -0.03, y)
    aim(seam.face, along.copy(forward).multiplyScalar(-1).addScaledVector(right, 0.35), UP)
    glide(seam, 9, dt, d.first)
    out('l', 0.9)
    spot.copy(seam.at).addScaledVector(right, -0.075).addScaledVector(UP, -0.030)
    fingers.copy(right).multiplyScalar(0.72).addScaledVector(forward, 0.35).addScaledVector(UP, 0.42).normalize()
    palm.copy(forward).multiplyScalar(-0.72).addScaledVector(right, 0.42).addScaledVector(UP, 0.30)
    rest('l', l, PINCH)
    here(m, needle.goal, f - 0.015 + 0.05 * pull, lerp(0.045, 0.225, pull), y + lerp(-0.005, 0.075, pull))
    aim(needle.face, along.copy(right).multiplyScalar(-1).addScaledVector(UP, lerp(-0.3, 0.7, pull)).addScaledVector(forward, 0.15), UP)
    glide(needle, 16, dt, d.first)
    out('r', 0.8)
    // Her fingertips are a finger's length ahead of her palm.
    fingers.copy(right).multiplyScalar(lerp(-0.80, -0.38, pull)).addScaledVector(UP, lerp(0.30, 0.58, pull)).addScaledVector(forward, lerp(0.30, 0.60, pull)).normalize()
    spot.copy(needle.at).addScaledVector(fingers, -0.068).addScaledVector(right, 0.012)
    palm.copy(UP).multiplyScalar(-0.45).addScaledVector(right, -0.45).addScaledVector(forward, -0.5)
    rest('r', r, PINCH)
  } else if (act === 'pegs' || (brings && m.busy === 'pegs')) {
    const at = m.going ? 0 : s
    const up = m.going ? 0 : smooth(at, 1.0, 3.0)
    const done = smooth(at, PEGGED, PEGGED + 0.5)
    seen.wet = at < PEGGED
    // On her step, and there on her toes, or she would not get there.
    d.step = m.going ? 0 : smooth(at, 0.2, 0.8) * (1 - smooth(at, 9.2, 9.8))
    d.tip = up * (1 - done)
    const shakes = m.going ? 0 : 0.03 * Math.sin(at * 14) * (1 - smooth(at, 0.5, 1.0))
    here(m, wet.goal, lerp(0.34, 0.30, up), 0, lerp(1.18, 2.005, up) + shakes)
    aim(wet.face, along.copy(forward), UP)
    glide(wet, m.going ? 20 : 10, dt, d.first)
    for (const side of ['l', 'r'] as const) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.5, 0.1)
      // Then one corner after the other, with a peg.
      const press = side === 'r' ? smooth(at, 4.0, 4.4) * (1 - smooth(at, 5.0, 5.4)) : smooth(at, 5.8, 6.2) * (1 - smooth(at, 6.8, 7.2))
      spot.copy(wet.at).addScaledVector(right, k * lerp(0.27, 0.24, up)).addScaledVector(forward, lerp(0, -0.035, up)).addScaledVector(UP, lerp(-0.02, -0.085 + 0.02 * press, up) - 0.62 * done)
      fingers.copy(UP).multiplyScalar(lerp(0.12, 0.92, up)).addScaledVector(forward, lerp(0.95, 0.40, up)).addScaledVector(right, -k * lerp(0.22, 0.10, up)).normalize()
      palm.copy(right).multiplyScalar(-k * lerp(0.7, 0.35, up)).addScaledVector(forward, lerp(0.1, 0.9, up)).addScaledVector(UP, lerp(-0.6, 0, up))
      rest(side, d.held[side], PINCH)
    }
  } else if (act === 'shelve' || (brings && m.busy === 'shelve')) {
    const at = m.going ? 0 : s
    const there = m.going ? 0 : smooth(at, 0.4, 1.5)
    const inside = m.going ? 0 : smooth(at, 1.5, 2.2)
    const free = m.going ? 0 : smooth(at, 2.3, 2.9)
    seen.bolt = at < 2.3
    here(m, bolt.goal, lerp(0.30, 0.50, there) + 0.10 * inside, 0, lerp(1.04, 1.27, there))
    aim(bolt.face, along.copy(forward), UP)
    glide(bolt, m.going ? 20 : 10, dt, d.first)
    for (const side of ['l', 'r'] as const) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.8)
      // It lies on her palms. Afterwards she puts the others straight, one by one.
      const strokes = free * 0.07 * Math.sin(at * 2.2 + k)
      here(m, spot, lerp(lerp(0.29, 0.47, there), 0.44, free), k * lerp(0.17, 0.13, free) + strokes, lerp(lerp(0.965, 1.195, there), 1.22, free))
      fingers.copy(forward).multiplyScalar(0.92).addScaledVector(right, -k * lerp(0.35, 0.05, free)).addScaledVector(UP, lerp(0.06, 0.18, free)).normalize()
      palm.copy(UP).multiplyScalar(lerp(1, -0.6, free)).addScaledVector(forward, 0.4 * free)
      rest(side, d.held[side], CUPPED)
    }
  } else if (act === 'serve') {
    const { top } = CLOTH.table
    out('l', 0.4, 0.2)
    here(m, spot, 0.42, -0.17, top + 0.030)
    fingers.copy(forward).addScaledVector(right, 0.35).addScaledVector(UP, -0.12).normalize()
    palm.set(0, -1, 0)
    rest('l', l, FLAT)
    // Two fingers on the tape: she has measured him already.
    out('r', 0.9, 0.2)
    here(m, spot, 0.19, 0.075, 1.09)
    fingers.copy(right).multiplyScalar(-0.66).addScaledVector(UP, 0.46).addScaledVector(forward, 0.42).normalize()
    palm.copy(forward).multiplyScalar(-1).addScaledVector(right, -0.4)
    rest('r', r, PINCH)
  } else if (act === 'wind') {
    // Round and round the ball goes the thread.
    const a = t * 5.2
    seen.ball = true
    here(m, ball.goal, 0.27, -0.02, CLOTH.seat.top + 0.36)
    aim(ball.face, along.copy(forward).addScaledVector(right, 0.3 * Math.sin(t * 0.9)), UP)
    glide(ball, 12, dt, d.first)
    out('l', 0.9)
    spot.copy(ball.at).addScaledVector(right, -0.040).addScaledVector(UP, -0.030)
    fingers.copy(right).multiplyScalar(0.62).addScaledVector(forward, 0.62).addScaledVector(UP, 0.10).normalize()
    palm.copy(UP).addScaledVector(right, 0.55)
    rest('l', l, CUPPED)
    out('r', 0.9)
    spot.copy(ball.at).addScaledVector(right, 0.080 + 0.018 * Math.cos(a)).addScaledVector(UP, 0.045 + 0.035 * Math.sin(a)).addScaledVector(forward, -0.012 + 0.030 * Math.cos(a))
    fingers.copy(right).multiplyScalar(-0.62).addScaledVector(forward, 0.62).addScaledVector(UP, 0.12).normalize()
    palm.copy(right).multiplyScalar(-0.55).addScaledVector(UP, -0.75)
    rest('r', r, PINCH)
  } else if (act === 'lap') {
    // Somebody speaks to her: the work sinks into her lap.
    seen.seam = true
    here(m, seam.goal, 0.24, -0.02, CLOTH.seat.top + 0.26)
    aim(seam.face, along.copy(forward).multiplyScalar(-1).addScaledVector(UP, 1.1), v[0]!.copy(forward).multiplyScalar(-1))
    glide(seam, 7, dt, d.first)
    for (const side of ['l', 'r'] as const) {
      const k = side === 'r' ? 1 : -1
      out(side, 0.8)
      here(m, spot, 0.23, k * 0.075, CLOTH.seat.top + 0.20)
      fingers.copy(forward).multiplyScalar(0.8).addScaledVector(right, -k * 0.6).addScaledVector(UP, -0.2).normalize()
      palm.set(0, -1, 0)
      rest(side, d.held[side], CUPPED)
    }
  }
  if (act !== 'pegs') d.tip = d.step = 0
  d.first = false
  for (const k of Object.keys(d.seen) as ThingName[]) d.seen[k] = seen[k] ?? false
}
