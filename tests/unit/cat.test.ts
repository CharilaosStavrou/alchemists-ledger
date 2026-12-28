import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { NodeIO, type Accessor } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { newGait, stance, step } from '../../src/world/cat/gait'
import { FACE_ASLEEP, fits, live, newMind, PLACES, SHELTER, SPEED, wayTo, type Mind, type Senses } from '../../src/world/cat/mind'
import { applyPose, PAWS, POSES, type Pose, type Skeleton } from '../../src/world/cat/pose'
import { STATIONS } from '../../src/world/layout'

/** Small seeded generator, so a failure can be repeated. */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const alone = (chance: () => number, more: Partial<Senses> = {}): Senses => ({ player: { x: 40, z: 40, speed: 0 }, bang: 0, late: false, chance, ...more })
const DT = 1 / 60

function watch(seconds: number, senses: (t: number, m: Mind) => Senses, each: (m: Mind, t: number) => void, m = newMind()): Mind {
  for (let t = 0; t < seconds; t += DT) {
    live(m, DT, senses(t, m))
    each(m, t)
  }
  return m
}

describe('the cat', () => {
  it('sleeps, sits, stretches, washes, and visits all its places', () => {
    const seen = new Set<string>()
    const places = new Set<string>()
    const s = alone(seeded(5))
    watch(1800, () => s, (m) => (seen.add(m.doing), places.add(m.place)))
    for (const doing of ['curl', 'loaf', 'sit', 'wash', 'stand', 'stretch', 'walk']) expect(seen, doing).toContain(doing)
    expect([...places].sort()).toEqual(Object.keys(PLACES).sort())
  })

  it('turns round before it lies down, and sleeps with its face to the room', () => {
    const s = alone(seeded(5))
    let [slept, was] = [0, 'curl']
    watch(3600, () => s, (m) => {
      if (m.doing === 'curl' && was !== 'curl') {
        const off = m.yaw + FACE_ASLEEP - PLACES[m.place as keyof typeof PLACES].yaw
        expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.08)
        expect(was).toBe('stand')
        slept++
      }
      was = m.doing
    })
    expect(slept).toBeGreaterThan(3)
  })

  it('goes round the furniture, whichever way it goes', () => {
    const names = [...Object.keys(PLACES), 'shelter'] as Parameters<typeof wayTo>[0][]
    for (const a of names) for (const b of names) {
      if (a === b) continue
      const way = wayTo(a, b)
      expect(way.length, `${a} to ${b}`).toBeGreaterThanOrEqual(2)
      for (let i = 1; i < way.length; i++) {
        const [p, q] = [way[i - 1]!, way[i]!]
        for (let k = 0; k <= 1; k += 0.02) {
          const [x, z] = [p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k]
          if (!fits(x, z)) throw new Error(`${a} to ${b} runs into something at ${x.toFixed(2)}, ${z.toFixed(2)}`)
        }
      }
    }
  })

  it('never ends up inside anything, also while turning', () => {
    const s = alone(seeded(9))
    watch(3000, () => s, (m) => {
      if (!fits(m.x, m.z, 0.04)) throw new Error(`inside something at ${m.x.toFixed(2)}, ${m.z.toFixed(2)}, on the way to ${m.goal}`)
    })
  })

  it('leaves room to work: no favourite place is where someone stands at a station', () => {
    for (const p of [...Object.values(PLACES), SHELTER]) for (const { id, stand } of Object.values(STATIONS)) expect(Math.hypot(p.x - stand.x, p.z - stand.z), id).toBeGreaterThan(0.5)
  })

  it('purrs for someone who stays near, and not for an empty room', () => {
    let purred = 0
    watch(30, (_, m) => alone(seeded(2), { player: { x: m.x + 0.8, z: m.z, speed: 0 } }), (m) => (purred += m.purrs ? DT : 0))
    expect(purred).toBeGreaterThan(15)
    const s = alone(seeded(2))
    watch(60, () => s, (m) => expect(m.purrs).toBe(false))
  })

  it('makes way for someone who walks into it', () => {
    const m = newMind()
    const start = { x: m.x, z: m.z }
    watch(7, () => alone(seeded(3), { player: { x: start.x + 0.3, z: start.z, speed: 1.5 } }), () => {}, m)
    expect(Math.hypot(m.x - start.x, m.z - start.z)).toBeGreaterThan(0.6)
  })

  it('runs for the desk at thunder, wherever it is, and comes out when it is quiet', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const calm = alone(seeded(seed))
      const m = watch(seed * 37, () => calm, () => {})
      let fast = 0
      watch(9, (t) => alone(calm.chance, { bang: t < DT ? 0.9 : 0 }), (c) => (fast = Math.max(fast, c.speed)), m)
      expect(Math.hypot(m.x - SHELTER.x, m.z - SHELTER.z), `seed ${seed}`).toBeLessThan(0.2)
      expect(fast).toBeGreaterThan(SPEED.walk * 1.5)
      expect(m.doing).toBe('crouch')
      watch(90, () => calm, () => {}, m)
      expect(m.place === 'shelter' && m.goal === null, `seed ${seed} still hides`).toBe(false)
    }
  })
})

describe('its paws', () => {
  /** Goes a way with turns, stops and a run in it, and looks at every paw at every moment. */
  function stroll(speedAt: (t: number) => number, turnAt: (t: number) => number, seconds: number) {
    let [x, z, yaw] = [0, 0, 0.4]
    const g = newGait(x, z, yaw)
    let [slid, worst, fewest] = [0, 0, 4]
    for (let t = 0; t < seconds; t += DT) {
      const before = PAWS.map((p) => ({ ...g.feet[p] }))
      const speed = speedAt(t)
      yaw += turnAt(t) * DT
      x += Math.sin(yaw) * speed * DT
      z += Math.cos(yaw) * speed * DT
      step(g, DT, x, z, yaw, speed)
      PAWS.forEach((p, i) => {
        const [was, now] = [before[i]!, g.feet[p]]
        if (was.air === null && now.air === null) slid = Math.max(slid, Math.hypot(now.x - was.x, now.z - was.z))
        const [sx, sz] = stance(p, x, z, yaw)
        worst = Math.max(worst, Math.hypot(now.x - sx, now.z - sz))
      })
      fewest = Math.min(fewest, PAWS.filter((p) => g.feet[p].air === null).length)
    }
    return { slid, worst, fewest }
  }

  it('do not slide by a hair: walking, turning, stopping', () => {
    const { slid, worst, fewest } = stroll((t) => (t % 9 < 6 ? 0.42 * Math.min(1, t % 9) : 0), (t) => Math.sin(t) * 0.8, 60)
    expect(slid).toBe(0)
    // No leg is ever asked to reach further than it is long.
    expect(worst).toBeLessThan(0.18)
    expect(fewest).toBeGreaterThanOrEqual(2)
  })

  it('do not slide when it runs either', () => {
    const { slid, worst } = stroll(() => 1.5, (t) => Math.sin(t * 2) * 1.5, 20)
    expect(slid).toBe(0)
    expect(worst).toBeLessThan(0.28)
  })

  it('stand square again soon after it stops', () => {
    const g = newGait(0, 0, 0)
    let z = 0
    for (let t = 0; t < 3.1; t += DT) step(g, DT, 0, (z += 0.4 * DT), 0, 0.4)
    for (let t = 0; t < 1.6; t += DT) step(g, DT, 0, z, 0, 0)
    for (const p of PAWS) {
      const [sx, sz] = stance(p, 0, z, 0)
      expect(Math.hypot(g.feet[p].x - sx, g.feet[p].z - sz)).toBeLessThan(0.017)
      expect(g.feet[p].air).toBeNull()
    }
  })
})

/** The bones of the cat in the game, without its skin. */
async function skeleton(): Promise<{ body: THREE.Group; bones: Skeleton }> {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).readBinary(gunzipSync(readFileSync('public/art/cat.glb.gz')))
  const bones: Record<string, THREE.Object3D> = {}
  const body = new THREE.Group()
  const joints = doc.getRoot().listSkins()[0]!.listJoints()
  for (const j of joints) {
    const b = (bones[j.getName()] = new THREE.Bone())
    b.position.fromArray(j.getTranslation())
  }
  for (const j of joints) for (const c of j.listChildren()) if (bones[c.getName()]) bones[j.getName()]!.add(bones[c.getName()]!)
  body.add(bones.root!)
  body.updateMatrixWorld(true)
  return { body, bones: { bones, bind: Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.getWorldPosition(new THREE.Vector3())])) } }
}
describe('its sleeping shape', () => {
  it('is a low round loaf that lies on the floor, with every leg inside', async () => {
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).readBinary(gunzipSync(readFileSync('public/art/cat.glb.gz')))
    const node = doc.getRoot().listNodes().find((n) => n.getMesh())!
    const { reach } = node.getExtras() as { reach: number }
    const [lies, faces] = ['_LIES', '_FACES'].map((k) => node.getMesh()!.listPrimitives()[0]!.getAttribute(k)!) as [Accessor, Accessor]
    const box = new THREE.Box3()
    const p = new THREE.Vector3()
    let onFloor = 0
    for (let i = 0; i < lies.getCount(); i++) {
      const at = lies.getElement(i, [])
      expect(at.every(Number.isFinite)).toBe(true)
      if (at[3]! < 0.99) continue
      box.expandByPoint(p.set(at[0]!, at[1]!, at[2]!).multiplyScalar(reach))
      if (p.y < 0.006) onFloor++
      expect(Math.hypot(...faces.getElement(i, []).slice(0, 3))).toBeCloseTo(1, 1)
    }
    const size = box.getSize(new THREE.Vector3())
    expect(box.min.y).toBeGreaterThanOrEqual(0)
    expect(size.y).toBeLessThan(0.16)
    // As long as it is wide, give or take a third: a ring, not a sausage.
    expect(Math.max(size.x, size.z) / Math.min(size.x, size.z)).toBeLessThan(1.34)
    expect(onFloor).toBeGreaterThan(200)
  })
})

const TIPS = { fl: 'fingers_l', fr: 'fingers_r', hl: 'toes_l', hr: 'toes_r' } as const

describe('its legs', () => {
  it('bring every paw to where it was told to be, in every posture', async () => {
    const { body, bones } = await skeleton()
    for (const [name, pose] of Object.entries(POSES)) {
      applyPose(bones, pose, body)
      for (const p of PAWS) {
        const at = bones.bones[TIPS[p]]!.getWorldPosition(new THREE.Vector3())
        expect(at.distanceTo(new THREE.Vector3(pose[`${p}X`], pose[`${p}Y`], pose[`${p}Z`])), `${name}, ${p}`).toBeLessThan(0.012)
      }
    }
  })

  it('reach the floor at every moment of a walk', async () => {
    const { body, bones } = await skeleton()
    const g = newGait(0, 0, 0)
    let [z, worst] = [0, 0]
    for (let t = 0; t < 5; t += DT) {
      const speed = 0.42 * Math.min(1, t)
      step(g, DT, 0, (z += speed * DT), 0, speed)
      const pose: Pose = { ...POSES.walk }
      for (const p of PAWS) Object.assign(pose, { [`${p}X`]: g.feet[p].x, [`${p}Y`]: g.feet[p].y, [`${p}Z`]: g.feet[p].z - z, [`${p}L`]: pose[`${p}L`] + (g.feet[p].z - z - stance(p, 0, 0, 0)[1]) * 2.6 })
      applyPose(bones, pose, body)
      for (const p of PAWS) if (g.feet[p].air === null) worst = Math.max(worst, bones.bones[TIPS[p]]!.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(pose[`${p}X`], pose[`${p}Y`], pose[`${p}Z`])))
    }
    expect(worst).toBeLessThan(0.012)
  })
})
