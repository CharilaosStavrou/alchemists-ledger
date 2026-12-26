/** The fixed parts of the workshop: shell, hearth and furniture, merged into one mesh. */
import * as THREE from 'three'
import { OBSTACLES, ROOM } from '../layout'
import { bakeShade, Kit, type Occluder } from './kit'
import { C } from './palette'
import { seeded } from './random'

const { minX, maxX, minZ, maxZ, height: H } = ROOM
const pick = <T>(list: readonly T[], r: number): T => list[Math.floor(r * list.length) % list.length]!

export const WINDOW = { z: 2.35, y: 1.86, width: 1.5, height: 1.3 } as const
export const POT = { x: 0, y: 0.98, z: -2.92, radius: 0.4 } as const
export const HEARTH_FLOOR = 0.16

function shell(k: Kit): void {
  const r = seeded(3)
  // Floor boards, cut into short lengths so the baked shade has corners to sit on.
  const rows = 20
  const depth = (maxZ - minZ) / rows
  for (let i = 0; i < rows; i++) {
    let x = minX - r() * 1.4
    while (x < maxX) {
      const length = 1.3 + r() * 1.5
      const from = Math.max(x, minX)
      const to = Math.min(x + length, maxX)
      if (to - from > 0.05) {
        const g = new THREE.BoxGeometry(to - from - 0.012, 0.06, depth - 0.012, Math.ceil((to - from) / 0.35), 1, 1)
        k.add(g, pick(C.floor, r()), [(from + to) / 2, -0.03 + (r() - 0.5) * 0.006, minZ + depth * (i + 0.5)], { vary: 0.07 })
      }
      x += length
    }
  }
  k.add(new THREE.PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2), '#2a1a0e', [0, -0.05, 0], { vary: 0 })

  // Plaster, one slab per wall, with the window cut out of the west one.
  const slab = (w: number, h: number, at: [number, number, number], turn: number) =>
    k.add(new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / 0.4)), Math.max(1, Math.round(h / 0.4))), C.plaster, at, { rot: [0, turn, 0], vary: 0.045, wobble: 0.012 })
  slab(maxX - minX, H, [0, H / 2, minZ], 0)
  slab(maxX - minX, H, [0, H / 2, maxZ], Math.PI)
  slab(maxZ - minZ, H, [maxX, H / 2, 0], -Math.PI / 2)
  const w0 = WINDOW.z - WINDOW.width / 2
  const w1 = WINDOW.z + WINDOW.width / 2
  const y0 = WINDOW.y - WINDOW.height / 2
  const y1 = WINDOW.y + WINDOW.height / 2
  slab(w0 - minZ, H, [minX, H / 2, (minZ + w0) / 2], Math.PI / 2)
  slab(maxZ - w1, H, [minX, H / 2, (maxZ + w1) / 2], Math.PI / 2)
  slab(WINDOW.width, y0, [minX, y0 / 2, WINDOW.z], Math.PI / 2)
  slab(WINDOW.width, H - y1, [minX, (H + y1) / 2, WINDOW.z], Math.PI / 2)

  // A course of stones along the foot of every wall.
  const course = (from: number, to: number, place: (along: number) => [number, number, number], turn: number, skip?: (along: number) => boolean) => {
    for (const row of [0, 1]) {
      let a = from - r() * 0.3
      while (a < to) {
        const len = 0.28 + r() * 0.34
        const mid = Math.min(Math.max(a + len / 2, from + len / 2), to - len / 2)
        if (!skip?.(mid)) {
          const [x, , z] = place(mid)
          k.box([len - 0.02, 0.2, 0.12 + r() * 0.05], [x, 0.1 + row * 0.21, z], pick(C.stone, r()), { rot: [0, turn, 0], wobble: 0.012, vary: 0.1, cut: 0.03 })
        }
        a += len
      }
    }
  }
  course(minX, maxX, (a) => [a, 0, minZ], 0)
  course(minX, maxX, (a) => [a, 0, maxZ], 0, (a) => Math.abs(a - DOOR_X) < 0.75)
  course(minZ, maxZ, (a) => [minX, 0, a], Math.PI / 2)
  course(minZ, maxZ, (a) => [maxX, 0, a], Math.PI / 2)

  // Timber frame.
  const post = (x: number, z: number, s = 0.2) => k.box([s, H, s], [x, H / 2, z], C.timber, { wobble: 0.012, cut: 0.03, vary: 0.08 })
  for (const x of [minX + 0.05, maxX - 0.05]) for (const z of [minZ + 0.05, maxZ - 0.05]) post(x, z, 0.26)
  for (const z of [-2.35, 0.72]) {
    post(minX + 0.02, z)
    post(maxX - 0.02, z)
  }
  for (const x of [-3, 2.75]) post(x, minZ + 0.02)
  for (const x of [-3.3, 0.45, 2.55]) post(x, maxZ - 0.02)
  const rail = (y: number) => {
    k.box([maxX - minX, 0.15, 0.13], [0, y, minZ + 0.03], C.timber, { wobble: 0.008, cut: 0.025 })
    k.box([maxX - minX, 0.15, 0.13], [0, y, maxZ - 0.03], C.timber, { wobble: 0.008, cut: 0.025 })
    k.box([0.13, 0.15, maxZ - minZ], [maxX - 0.03, y, 0], C.timber, { wobble: 0.008, cut: 0.025 })
  }
  rail(2.62)
  k.box([0.13, 0.15, maxZ - minZ], [minX + 0.03, 2.62, 0], C.timber, { wobble: 0.008, cut: 0.025 })
  // Braces.
  for (const [x, dir] of [[-3, 1], [2.75, -1]] as const) k.box([0.12, 1.25, 0.1], [x + dir * 0.42, 3.05, minZ + 0.05], C.timberDark, { rot: [0, 0, dir * 0.75], cut: 0.02 })

  // Ceiling and beams.
  for (let i = 0; i < 26; i++) {
    const w = (maxX - minX) / 26
    k.add(new THREE.BoxGeometry(w - 0.012, 0.05, maxZ - minZ, 1, 1, 12), C.timber, [minX + w * (i + 0.5), H + 0.02, 0], { vary: 0.16 })
  }
  for (const z of BEAMS) k.box([maxX - minX, 0.26, 0.22], [0, BEAM_Y, z], C.timberDark, { wobble: 0.018, cut: 0.04, vary: 0.06 })
  k.box([0.24, 0.2, maxZ - minZ], [-2.75, H - 0.08, 0], C.timberDark, { wobble: 0.012, cut: 0.03 })
  k.box([0.24, 0.2, maxZ - minZ], [2.75, H - 0.08, 0], C.timberDark, { wobble: 0.012, cut: 0.03 })
}

export const BEAMS = [-2.35, -0.8, 0.8, 2.4] as const
const BEAM_Y = 3.18
export const DOOR_X = 1.5

function windowFrame(k: Kit): void {
  const { z, y, width: w, height: h } = WINDOW
  const x = minX + 0.02
  for (const s of [-1, 1]) {
    k.box([0.22, h + 0.24, 0.13], [x, y, z + s * (w / 2 + 0.03)], C.timberDark, { cut: 0.02, wobble: 0.006 })
  }
  k.box([0.22, 0.13, w + 0.3], [x, y + h / 2 + 0.05, z], C.timberDark, { cut: 0.02, wobble: 0.006 })
  k.box([0.34, 0.09, w + 0.36], [x + 0.06, y - h / 2 - 0.03, z], C.wood, { cut: 0.02, wobble: 0.006 })
  k.box([0.07, h, 0.06], [x - 0.02, y, z], C.timber, { cut: 0.01 })
  k.box([0.07, 0.05, w], [x - 0.02, y + 0.2, z], C.timber, { cut: 0.01 })
}

function door(k: Kit): void {
  const z = maxZ - 0.07
  for (let i = 0; i < 5; i++) k.box([0.215, 2.1, 0.07], [DOOR_X - 0.44 + i * 0.22, 1.06, z], C.woodRed, { vary: 0.16, wobble: 0.004 })
  for (const s of [-1, 1]) k.box([0.15, 2.3, 0.16], [DOOR_X + s * 0.63, 1.15, z], C.timberDark, { cut: 0.025, wobble: 0.006 })
  k.box([1.42, 0.16, 0.18], [DOOR_X, 2.26, z], C.timberDark, { cut: 0.03, wobble: 0.006 })
  for (const y of [0.5, 1.65]) {
    k.box([0.86, 0.07, 0.02], [DOOR_X - 0.1, y, z - 0.045], C.iron, { cut: 0.006 })
    k.ball(0.035, [DOOR_X + 0.34, y, z - 0.05], C.iron, { detail: 0 })
  }
  k.ring(0.065, 0.013, [DOOR_X - 0.36, 1.05, z - 0.06], C.ironLight, { sides: 10 })
  k.box([1.1, 0.05, 0.42], [DOOR_X, 0.015, z - 0.42], '#6d4a30', { vary: 0.1 })
}

function hearth(k: Kit): void {
  const r = seeded(21)
  const stones = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, dark = 0) => {
    const rows = Math.max(1, Math.round((y1 - y0) / 0.24))
    const h = (y1 - y0) / rows
    for (let i = 0; i < rows; i++) {
      let x = x0 - (i % 2 ? 0.16 : 0)
      while (x < x1 - 0.02) {
        const len = 0.3 + r() * 0.28
        const a = Math.max(x, x0)
        let b = Math.min(x + len, x1)
        if (x1 - b < 0.13) b = x1
        if (b - a > 0.05) {
          const c = new THREE.Color(pick(C.stone, r())).lerp(new THREE.Color(C.soot), dark)
          const out = r() * 0.03
          k.box([b - a - 0.012, h - 0.012, z1 - z0 + out], [(a + b) / 2, y0 + h * (i + 0.5), (z0 + z1) / 2 + out / 2], `#${c.getHexString()}`, { wobble: 0.012, vary: 0.11, cut: 0.028 })
        }
        x += len
        if (b === x1) break
      }
    }
  }
  // Raised slab, pillars, soot-black back, mantel and chimney.
  stones(-1.5, 1.5, 0, HEARTH_FLOOR, -4.2, -2.45)
  k.box([2.98, 0.1, 1.76], [0, 0.07, -3.33], '#6b6153', { vary: 0 })
  stones(-1.5, -0.98, HEARTH_FLOOR, 1.62, -4.2, -3.12)
  stones(0.98, 1.5, HEARTH_FLOOR, 1.62, -4.2, -3.12)
  stones(-0.98, 0.98, HEARTH_FLOOR, 1.7, -4.22, -4.05, 0.72)
  k.box([3.24, 0.24, 1.26], [0, 1.72, -3.62], C.timberDark, { wobble: 0.016, cut: 0.045, vary: 0.05 })
  k.box([3.36, 0.06, 1.36], [0, 1.87, -3.6], C.timber, { wobble: 0.006, cut: 0.015 })
  stones(-1.32, 1.32, 1.9, 2.5, -4.2, -3.24)
  stones(-1.16, 1.16, 2.5, 3.0, -4.2, -3.38)
  stones(-1.02, 1.02, 3.0, H, -4.2, -3.5)

  // Trivet under the pot.
  const legs = [0.5, 2.6, 4.7]
  k.ring(0.36, 0.022, [POT.x, 0.55, POT.z], C.iron, { rot: [Math.PI / 2, 0, 0], sides: 16 })
  for (const a of legs) {
    const [cx, cz] = [Math.cos(a) * 0.36, Math.sin(a) * 0.36]
    k.tube([[POT.x + cx, 0.56, POT.z + cz], [POT.x + cx * 1.15, 0.34, POT.z + cz * 1.15], [POT.x + cx * 1.35, HEARTH_FLOOR, POT.z + cz * 1.35]], 0.018, C.iron, { segments: 3, sides: 5 })
  }
  // Ash bed.
  k.cylinder(0.34, 0.46, 0.05, [POT.x, HEARTH_FLOOR + 0.02, POT.z], '#2b2622', { sides: 11, wobble: 0.03 })

  // On the mantel.
  const y = 1.9
  jar(k, [-1.1, y, -3.3], 0.09, 0.2, C.clay)
  jar(k, [-0.86, y, -3.34], 0.07, 0.15, C.cream)
  k.turned([[0.09, 0], [0.1, 0.02], [0.03, 0.05], [0.025, 0.2], [0.07, 0.24], [0.075, 0.26]], [0.95, y, -3.24], C.brass, { sides: 10 })
  k.box([0.3, 0.05, 0.2], [0.4, y + 0.025, -3.32], C.madder, { rot: [0, 0.2, 0] })
  k.box([0.27, 0.045, 0.19], [0.41, y + 0.073, -3.32], C.mustard, { rot: [0, -0.1, 0] })

  // Fire irons on the right pillar.
  for (const [i, len] of [0.62, 0.7].entries()) {
    k.box([0.018, len, 0.018], [1.13 + i * 0.12, 0.95 - len / 2 + 0.35, -3.06], C.iron, { cut: 0.004 })
    k.ring(0.035, 0.009, [1.13 + i * 0.12, 1.33, -3.06], C.iron, { sides: 8 })
  }

  // Log pile.
  const bark = ['#6a4527', '#7a5230', '#5c3a20']
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4 - row; i++) {
      const at: [number, number, number] = [-2.3 + i * 0.21 + row * 0.105, 0.11 + row * 0.185, -3.85 + (r() - 0.5) * 0.08]
      k.cylinder(0.1, 0.105, 0.78, at, pick(bark, r()), { rot: [Math.PI / 2, 0, 0], sides: 7, wobble: 0.012, vary: 0.14 })
      k.cylinder(0.082, 0.082, 0.02, [at[0], at[1], at[2] + 0.392], '#c79a63', { rot: [Math.PI / 2, 0, 0], sides: 7 })
    }

  barrel(k, [2, 0, -3.75], 0.36, 0.86, false)
  k.cylinder(0.3, 0.3, 0.02, [2, 0.78, -3.75], '#5f8088', { sides: 14, vary: 0.03 })
}

export function barrel(k: Kit, [x, y, z]: [number, number, number], radius: number, height: number, lid = true): void {
  const staves = 12
  for (let i = 0; i < staves; i++) {
    const a = (i / staves) * Math.PI * 2
    const w = (radius * Math.PI * 2) / staves
    const g = new THREE.BoxGeometry(w * 1.02, height, 0.05, 1, 4, 1)
    const p = g.getAttribute('position')
    for (let v = 0; v < p.count; v++) p.setZ(v, p.getZ(v) + radius * (0.86 + 0.14 * Math.cos((p.getY(v) / height) * Math.PI)))
    k.add(g, C.wood, [x, y + height / 2, z], { rot: [0, a, 0], vary: 0.14 })
  }
  for (const h of [0.14, 0.86]) k.cylinder(radius * 0.965, radius * 0.965, 0.05, [x, y + height * h, z], C.iron, { sides: 14, open: true })
  if (lid) k.cylinder(radius * 0.85, radius * 0.85, 0.03, [x, y + height - 0.05, z], C.woodLight, { sides: 14 })
}

export function jar(k: Kit, at: [number, number, number], radius: number, height: number, hex: string, lid: string | null = C.linen): void {
  const r = radius
  const h = height
  k.turned([[r * 0.7, 0], [r, h * 0.25], [r, h * 0.65], [r * 0.66, h * 0.88], [r * 0.74, h]], at, hex, { sides: 10, vary: 0.06 })
  if (lid) {
    k.cylinder(r * 0.86, r * 0.8, h * 0.12, [at[0], at[1] + h, at[2]], lid, { sides: 10, wobble: r * 0.05 })
    k.ring(r * 0.72, r * 0.06, [at[0], at[1] + h * 0.92, at[2]], C.straw, { rot: [Math.PI / 2, 0, 0], sides: 10 })
  }
}

/** A closed book, lying flat or standing. */
function book(k: Kit, at: [number, number, number], size: [number, number, number], hex: string, rot: [number, number, number] = [0, 0, 0]): void {
  k.box(size, at, hex, { rot, cut: 0.008 })
}

function table(k: Kit, x: number, z: number, w: number, d: number, top: number, hex: string = C.wood): void {
  const boards = Math.max(2, Math.round(Math.min(w, d) / 0.28))
  const alongX = w >= d
  for (let i = 0; i < boards; i++) {
    const s = (alongX ? d : w) / boards
    const o = -(alongX ? d : w) / 2 + s * (i + 0.5)
    k.box(alongX ? [w, 0.07, s - 0.008] : [s - 0.008, 0.07, d], [x + (alongX ? 0 : o), top - 0.035, z + (alongX ? o : 0)], hex, { vary: 0.12, wobble: 0.004, cut: 0.014 })
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.box([0.1, top - 0.07, 0.1], [x + sx * (w / 2 - 0.1), (top - 0.07) / 2, z + sz * (d / 2 - 0.1)], C.timber, { cut: 0.02, wobble: 0.006 })
  k.box(alongX ? [w - 0.24, 0.09, 0.05] : [0.05, 0.09, d - 0.24], [x, top - 0.12, z], C.timber)
}

function mortarBench(k: Kit): void {
  const [x, z] = [-4.1, -3.78]
  table(k, x, z, 1.9, 0.9, 0.93)
  k.box([1.62, 0.04, 0.66], [x, 0.3, z], C.wood)
  sack(k, [x - 0.45, 0.32, z], 0.22)
  sack(k, [x + 0.1, 0.32, z + 0.05], 0.19)
  jar(k, [x + 0.55, 0.32, z], 0.13, 0.3, C.clayDark)
  // Above it, a wall shelf with jars.
  k.box([1.7, 0.05, 0.26], [x + 0.05, 1.72, -4.08], C.wood, { wobble: 0.004 })
  for (const s of [-0.62, 0.72]) k.box([0.05, 0.2, 0.2], [x + s, 1.6, -4.1], C.timber)
  jar(k, [x - 0.6, 1.745, -4.06], 0.09, 0.22, C.clay)
  jar(k, [x - 0.36, 1.745, -4.06], 0.075, 0.17, C.teal)
  jar(k, [x - 0.14, 1.745, -4.06], 0.085, 0.24, C.cream)
  book(k, [x + 0.12, 1.86, -4.06], [0.05, 0.24, 0.17], C.madder)
  book(k, [x + 0.18, 1.85, -4.06], [0.045, 0.22, 0.16], C.leafDark)
  book(k, [x + 0.26, 1.855, -4.06], [0.06, 0.23, 0.17], C.mustard, [0, 0, -0.12])
  jar(k, [x + 0.62, 1.745, -4.06], 0.1, 0.2, C.clayDark)
  // On the bench: a sieve, a board with a knife, a candle dish.
  k.cylinder(0.16, 0.16, 0.09, [x - 0.62, 0.975, z - 0.12], C.woodLight, { sides: 14, open: true })
  k.cylinder(0.15, 0.15, 0.012, [x - 0.62, 0.95, z - 0.12], C.linen, { sides: 14 })
  k.box([0.36, 0.03, 0.24], [x + 0.62, 0.945, z + 0.16], C.woodLight, { rot: [0, 0.25, 0] })
  k.box([0.17, 0.008, 0.03], [x + 0.6, 0.966, z + 0.17], '#b9b4ab', { rot: [0, 0.5, 0], cut: 0.002 })
  k.box([0.1, 0.02, 0.028], [x + 0.72, 0.968, z + 0.105], C.timberDark, { rot: [0, 0.5, 0], cut: 0.005 })
}

export function sack(k: Kit, at: [number, number, number], r: number, hex: string = C.sack): void {
  k.turned([[r * 0.7, 0], [r, r * 0.35], [r * 0.95, r * 1.0], [r * 0.5, r * 1.45], [r * 0.3, r * 1.55], [r * 0.46, r * 1.8]], at, hex, { sides: 9, wobble: r * 0.07, vary: 0.05 })
  k.ring(r * 0.33, r * 0.05, [at[0], at[1] + r * 1.56, at[2]], C.straw, { rot: [Math.PI / 2, 0, 0], sides: 8 })
}

export const SHELF_Y = 1.02

function ingredientShelf(k: Kit): void {
  const x = -5.18
  const z = -0.8
  const r = seeded(9)
  for (const s of [-1, 1]) k.box([0.58, 2.34, 0.07], [x, 1.17, z + s * 1.2], C.wood, { cut: 0.015, wobble: 0.005 })
  for (const y of [0.14, 0.56, SHELF_Y, 1.62, 2.06]) k.box([0.58, 0.055, 2.36], [x, y - 0.028, z], C.woodLight, { vary: 0.08, wobble: 0.004 })
  k.box([0.62, 0.08, 2.54], [x, 2.36, z], C.timberDark, { cut: 0.02 })
  k.box([0.02, 2.2, 2.34], [x - 0.27, 1.17, z], '#5f3f24', { vary: 0.03 })
  const hues = [C.clay, C.teal, C.cream, C.clayDark, C.mustard, C.madder, C.leafGrey]
  for (const y of [1.62, 2.06]) {
    for (let a = -1.02; a < 1.05; ) {
      const rad = 0.06 + r() * 0.045
      const tall = 0.13 + r() * 0.12
      jar(k, [x + 0.05 + (r() - 0.5) * 0.12, y, z + a + rad], rad, tall, pick(hues, r()), r() > 0.25 ? C.linen : null)
      a += rad * 2 + 0.03 + r() * 0.05
    }
  }
  sack(k, [x, 0.14, z - 0.85], 0.2)
  sack(k, [x + 0.03, 0.14, z - 0.4], 0.18, C.linen)
  barrel(k, [x + 0.02, 0.14, z + 0.32], 0.17, 0.34)
  barrel(k, [x + 0.02, 0.14, z + 0.78], 0.17, 0.34)
  for (const [i, a] of [-0.92, -0.62, -0.3, 0.04, 0.36].entries()) jar(k, [x + 0.02, 0.56, z + a], 0.12, 0.26, hues[(i * 2) % 7]!)
  for (let i = 0; i < 6; i++) book(k, [x + 0.04, 0.72, z + 0.66 + i * 0.075], [0.2, 0.26 + r() * 0.07, 0.055], pick([C.madder, C.tealDark, C.mustard, C.leafDark, C.woodRed], r()), [i === 5 ? 0.18 : 0, 0, 0])
}

export const DESK_TOP = 0.82

function desk(k: Kit): void {
  const [x, z] = [-4.92, 2.35]
  table(k, x, z, 1.14, 2.08, DESK_TOP, '#7d5230')
  k.box([1.0, 0.26, 0.5], [x, 0.62, z - 0.72], C.wood, { cut: 0.02 })
  k.box([0.03, 0.2, 0.42], [x + 0.51, 0.62, z - 0.72], C.woodLight, { cut: 0.01 })
  k.ball(0.025, [x + 0.54, 0.62, z - 0.72], C.brass, { detail: 0 })
  // Books and scrolls at the back.
  book(k, [x - 0.36, DESK_TOP + 0.035, z + 0.78], [0.3, 0.07, 0.4], C.madder, [0, 0.1, 0])
  book(k, [x - 0.36, DESK_TOP + 0.1, z + 0.78], [0.27, 0.06, 0.36], C.mustard, [0, -0.12, 0])
  book(k, [x - 0.35, DESK_TOP + 0.155, z + 0.79], [0.24, 0.05, 0.32], C.leafDark, [0, 0.2, 0])
  for (const [i, a] of [0.02, 0.1, 0.17].entries()) k.cylinder(0.028, 0.028, 0.34, [x - 0.43 + i * 0.05, DESK_TOP + 0.03 + (i === 1 ? 0.045 : 0), z - 0.66 + a * 0.4], C.paper, { rot: [Math.PI / 2, 0, a], sides: 8 })
  // Inkwell and quill.
  const iz = z - 0.56
  k.turned([[0.045, 0], [0.05, 0.03], [0.022, 0.055], [0.028, 0.065]], [x + 0.3, DESK_TOP, iz], '#2c3b45', { sides: 8 })
  k.tube([[x + 0.3, DESK_TOP + 0.05, iz], [x + 0.25, DESK_TOP + 0.17, iz - 0.03], [x + 0.18, DESK_TOP + 0.27, iz - 0.05]], 0.006, C.cream, { sides: 4 })
  k.add(new THREE.ConeGeometry(0.03, 0.2, 5), C.linen, [x + 0.205, DESK_TOP + 0.215, iz - 0.045], { rot: [0.2, 0.3, 0.62], scale: [1, 1, 0.2] })
  // Stool tucked under.
  k.cylinder(0.19, 0.18, 0.05, [x + 0.28, 0.46, z + 0.35], C.woodLight, { sides: 10 })
  for (const a of [0.4, 2.5, 4.6]) k.box([0.04, 0.45, 0.04], [x + 0.28 + Math.cos(a) * 0.13, 0.22, z + 0.35 + Math.sin(a) * 0.13], C.timber, { cut: 0.01 })
}

function alembicBench(k: Kit): void {
  const [x, z] = [4.05, -3.78]
  table(k, x, z, 2, 0.9, 0.93)
  k.box([1.7, 0.04, 0.66], [x, 0.3, z], C.wood)
  for (const [i, a] of [-0.6, -0.25, 0.15].entries()) jar(k, [x + a, 0.32, z], 0.13 - i * 0.012, 0.36 - i * 0.05, [C.clay, C.clayDark, C.cream][i]!)
  // A copper pan and a coil on the wall.
  k.cylinder(0.2, 0.18, 0.05, [x + 0.68, 1.75, -4.14], C.copper, { rot: [Math.PI / 2, 0, 0], sides: 14 })
  k.cylinder(0.15, 0.16, 0.012, [x + 0.68, 1.75, -4.112], C.copperDark, { rot: [Math.PI / 2, 0, 0], sides: 14, vary: 0.16 })
  k.ring(0.195, 0.014, [x + 0.68, 1.75, -4.116], '#d98a55', { sides: 14 })
  k.box([0.035, 0.32, 0.02], [x + 0.68, 2.08, -4.14], C.copperDark)
  k.cylinder(0.14, 0.12, 0.05, [x + 0.28, 1.8, -4.14], C.copper, { rot: [Math.PI / 2, 0, 0], sides: 12 })
  k.ring(0.135, 0.012, [x + 0.28, 1.8, -4.116], '#d98a55', { sides: 12 })
  k.box([0.03, 0.26, 0.02], [x + 0.28, 2.05, -4.14], C.copperDark)
  k.box([1.3, 0.05, 0.06], [x + 0.42, 2.23, -4.14], C.timber)
  jar(k, [x - 0.82, 0.93, z - 0.2], 0.09, 0.2, C.teal)
}

function bottlingTable(k: Kit): void {
  const [x, z] = [4.98, -0.5]
  table(k, x, z, 1, 2.08, 0.93)
  k.box([0.76, 0.04, 1.8], [x, 0.3, z], C.wood)
  crate(k, [x, 0.32, z - 0.5], [0.5, 0.26, 0.56])
  crate(k, [x, 0.32, z + 0.3], [0.5, 0.22, 0.6])
  // Shelf for empty flasks. The glass itself is drawn apart.
  k.box([0.28, 0.05, 1.8], [5.33, 1.62, z], C.wood, { wobble: 0.004 })
  k.box([0.28, 0.05, 1.8], [5.33, 2.08, z], C.wood, { wobble: 0.004 })
  for (const s of [-0.82, 0.82]) k.box([0.24, 0.66, 0.05], [5.34, 1.84, z + s], C.timber)
  // Corks in a bowl, a ball of twine, wax.
  k.turned([[0.05, 0], [0.11, 0.05], [0.12, 0.08], [0.1, 0.08]], [x + 0.16, 0.93, z + 0.78], C.clay, { sides: 11 })
  for (let i = 0; i < 6; i++) k.cylinder(0.022, 0.018, 0.045, [x + 0.16 + Math.cos(i * 1.9) * 0.045, 1.0 + (i % 2) * 0.02, z + 0.78 + Math.sin(i * 1.9) * 0.045], C.straw, { sides: 6, rot: [i, 0, i * 0.7] })
  k.ball(0.055, [x - 0.12, 0.985, z + 0.82], C.straw, { detail: 1 })
  k.box([0.05, 0.03, 0.12], [x - 0.3, 0.945, z + 0.86], C.wax, { cut: 0.008 })
}

export function crate(k: Kit, [x, y, z]: [number, number, number], [w, h, d]: [number, number, number]): void {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const yy = y + h * (0.27 + i * 0.5)
      k.box([w, h * 0.42, 0.025], [x, yy, z + s * (d / 2)], C.woodLight, { vary: 0.14 })
      k.box([0.025, h * 0.42, d], [x + s * (w / 2), yy, z], C.woodLight, { vary: 0.14 })
    }
  }
  k.box([w, 0.02, d], [x, y + 0.02, z], C.wood)
}

function cupboard(k: Kit): void {
  const [x, z] = [5.22, 2.75]
  const r = seeded(5)
  for (const s of [-1, 0, 1]) k.box([0.5, 2.16, 0.06], [x, 1.08, z + s * 0.77], C.woodRed, { cut: 0.014 })
  k.box([0.02, 2.1, 1.54], [x + 0.24, 1.08, z], '#4d2d1c', { vary: 0.03 })
  for (const y of [0.1, 0.82, 1.26, 1.7]) k.box([0.5, 0.05, 1.56], [x, y, z], C.woodRed, { vary: 0.06 })
  k.box([0.58, 0.09, 1.7], [x, 2.2, z], C.timberDark, { cut: 0.02 })
  for (const s of [-1, 1]) {
    k.box([0.04, 0.62, 0.68], [x - 0.25, 0.46, z + s * 0.385], C.woodRed, { cut: 0.012 })
    k.box([0.02, 0.44, 0.48], [x - 0.27, 0.46, z + s * 0.385], '#874f31', { cut: 0.01 })
    k.ball(0.022, [x - 0.285, 0.5, z + s * 0.09], C.brass, { detail: 0 })
  }
  const spines = [C.madder, C.tealDark, C.mustard, C.leafDark, C.woodRed, C.clayDark, '#5a4a6b']
  for (const y of [0.845, 1.285, 1.725])
    for (const side of [-1, 1]) {
      let a = z + side * 0.385 - 0.33
      const end = a + 0.66
      while (a < end - 0.06) {
        if (r() < 0.13) {
          a += 0.09
          continue
        }
        const w = 0.04 + r() * 0.035
        const h = 0.24 + r() * 0.1
        book(k, [x - 0.02 + r() * 0.04, y + h / 2, a + w / 2], [0.26, h, w], pick(spines, r()))
        a += w + 0.004
      }
    }
}

function corners(k: Kit): void {
  barrel(k, [-2.3, 0, 3.78], 0.36, 0.95)
  barrel(k, [-1.45, 0, 3.8], 0.32, 0.8)
  crate(k, [-1.45, 0.8, 3.8], [0.44, 0.24, 0.42])
  for (let i = 0; i < 5; i++) k.ball(0.075, [-1.55 + (i % 3) * 0.1, 0.92 + (i > 2 ? 0.07 : 0), 3.72 + (i % 2) * 0.14], i % 2 ? C.madder : C.leaf, { detail: 1 })
  sack(k, [-2.3, 0.94, 3.78], 0.2)
  // Pegs with a cloak and a broom by the door.
  k.box([1.3, 0.1, 0.05], [-0.42, 1.92, maxZ - 0.09], C.wood)
  for (const s of [-0.5, -0.1, 0.3]) k.box([0.03, 0.03, 0.12], [-0.42 + s, 1.9, maxZ - 0.15], C.timberDark, { rot: [-0.3, 0, 0] })
  k.turned([[0.23, 0], [0.21, 0.4], [0.15, 0.85], [0.05, 1.05]], [-0.52, 0.86, maxZ - 0.17], C.madder, { sides: 9, wobble: 0.02, scale: [1, 1, 0.45], vary: 0.06 })
  k.turned([[0.1, 0], [0.12, 0.2], [0.04, 0.3]], [-0.12, 1.58, maxZ - 0.16], C.sack, { sides: 8, wobble: 0.01, scale: [1, 1, 0.5] })
  k.box([0.03, 1.35, 0.03], [0.24, 0.92, maxZ - 0.13], C.woodLight, { rot: [0.08, 0, 0.06] })
  k.add(new THREE.ConeGeometry(0.12, 0.36, 8), C.straw, [0.28, 0.2, maxZ - 0.17], { rot: [0.05, 0, 0.06], wobble: 0.012 })
}

/** Where the wicks are. The flames themselves are drawn apart, because they move. */
export const CANDLES: readonly (readonly [number, number, number])[] = [
  [-5.1, DESK_TOP + 0.27, 1.86],
  [0.95, 2.33, -3.24],
  [-3.32, 1.09, -4],
  [5.2, 1.13, 0.4],
  [5.2, 2.42, 2.3],
  ...[0, 1, 2, 3, 4].map((i) => [Math.cos(i * 1.2566) * 0.5, 2.86, 0.8 + Math.sin(i * 1.2566) * 0.5] as const),
]

function candles(k: Kit): void {
  const wax = '#ecd9ad'
  const stick = (i: number, height: number, dish: boolean) => {
    const [x, y, z] = CANDLES[i]!
    k.cylinder(0.022, 0.027, height, [x, y - height / 2 - 0.005, z], wax, { sides: 8, wobble: 0.002, vary: 0.03 })
    if (dish) k.turned([[0.02, 0], [0.075, 0.004], [0.09, 0.022], [0.082, 0.024], [0.03, 0.012]], [x, y - height - 0.012, z], C.brass, { sides: 12 })
  }
  stick(0, 0.24, true)
  stick(1, 0.17, false)
  stick(2, 0.14, true)
  stick(3, 0.18, true)
  stick(4, 0.16, true)
  for (let i = 5; i < 10; i++) stick(i, 0.12, true)
  // The cartwheel lamp in the middle of the room.
  k.ring(0.5, 0.032, [0, 2.7, 0.8], C.timber, { rot: [Math.PI / 2, 0, 0], sides: 20, vary: 0.1 })
  for (const a of [0, Math.PI / 2]) k.box([1, 0.035, 0.05], [0, 2.7, 0.8], C.timber, { rot: [0, a, 0] })
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    k.tube([[Math.cos(a) * 0.5, 2.71, 0.8 + Math.sin(a) * 0.5], [Math.cos(a) * 0.24, 2.9, 0.8 + Math.sin(a) * 0.24], [0, 3.08, 0.8]], 0.007, C.iron, { segments: 3, sides: 4 })
  }
}

/** Bundles of drying plants, tied to the beams. */
function hangingHerbs(k: Kit): void {
  const r = seeded(14)
  const bundle = (x: number, z: number, hex: string, tip: string | null, size: number) => {
    const top = BEAM_Y - 0.13
    k.box([0.01, 0.16, 0.01], [x, top - 0.08, z], C.straw, { cut: 0.002 })
    const y = top - 0.17
    k.ring(0.026 * size, 0.012, [x, y, z], C.straw, { rot: [Math.PI / 2, 0, 0], sides: 6 })
    const n = 7
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r()
      const lean = 0.16 + r() * 0.2
      const len = (0.34 + r() * 0.12) * size
      const [dx, dz] = [Math.sin(a) * lean, Math.cos(a) * lean]
      k.add(new THREE.ConeGeometry(0.045 * size, len, 4), hex, [x + (dx * len) / 2, y - len / 2, z + (dz * len) / 2], { rot: [Math.PI + dz, r() * 3, -dx], vary: 0.2, wobble: 0.006 })
      if (tip) k.ball(0.032 * size, [x + dx * len, y - len * 0.98, z + dz * len], tip, { detail: 0, vary: 0.15 })
    }
  }
  const kinds: [string, string | null][] = [[C.leaf, null], [C.leafGrey, C.lavender], [C.leafDark, null], [C.straw, C.mustard], [C.leaf, '#d9c7b0'], [C.leafDark, C.madder]]
  const at: [number, number][] = [
    [-4.5, 0], [-3.9, 0], [-3.4, 0], [-2.2, 0], [2.2, 0], [3.1, 0], [3.7, 0], [4.5, 0],
    [-4.7, 1], [-4.1, 1], [-2.3, 1], [1.9, 1], [3.2, 1], [4.2, 1],
    [-3.6, 2], [-2.0, 2], [2.4, 2], [4.4, 2],
    [-3.2, 3], [3.4, 3],
  ]
  for (const [i, [x, beam]] of at.entries()) {
    const [leaf, tip] = kinds[(i * 5 + beam) % kinds.length]!
    bundle(x, BEAMS[beam]!, leaf, tip, 0.85 + r() * 0.5)
  }
  // A string of garlic by the hearth.
  for (let i = 0; i < 7; i++) k.ball(0.05, [-1.78 + (i % 2) * 0.05, 2.45 - i * 0.075, -4.08], '#e0d2b4', { detail: 1, vary: 0.05 })
  k.box([0.012, 0.65, 0.012], [-1.755, 2.25, -4.1], C.straw, { cut: 0.003 })
}

export function buildRoom(): THREE.BufferGeometry {
  const k = new Kit(42)
  shell(k)
  windowFrame(k)
  door(k)
  hearth(k)
  mortarBench(k)
  ingredientShelf(k)
  desk(k)
  alembicBench(k)
  bottlingTable(k)
  cupboard(k)
  corners(k)
  hangingHerbs(k)
  candles(k)
  const g = k.build()
  const blocks: Occluder[] = OBSTACLES.filter((o) => !['hearth', 'ingredient shelf', 'cupboard'].includes(o.name)).map((o) => ({
    min: [o.x - o.w / 2 + 0.03, o.y0, o.z - o.d / 2 + 0.03],
    max: [o.x + o.w / 2 - 0.03, o.y1, o.z + o.d / 2 - 0.03],
  }))
  blocks.push(
    { min: [-1.5, 0, -4.25], max: [1.5, 0.16, -2.45] },
    { min: [-1.5, 0.16, -4.25], max: [-0.98, 1.6, -3.12] },
    { min: [0.98, 0.16, -4.25], max: [1.5, 1.6, -3.12] },
    { min: [-1.5, 1.6, -4.25], max: [1.5, 3.5, -3.2] },
    { min: [-5.5, 0, -2.05], max: [-4.9, 0.1, 0.45] },
    { min: [-5.5, 2.32, -2.05], max: [-4.9, 2.4, 0.45] },
    { min: [4.95, 0, 1.95], max: [5.5, 0.1, 3.55] },
  )
  for (const z of BEAMS) blocks.push({ min: [minX, BEAM_Y - 0.13, z - 0.11], max: [maxX, BEAM_Y + 0.13, z + 0.11] })
  bakeShade(g, blocks, { min: [minX, 0, minZ], max: [maxX, H, maxZ] })
  return g
}
