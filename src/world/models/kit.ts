/**
 * A small modelling kit. Parts are added one by one and merged into a single
 * flat-shaded mesh with vertex colours, so a whole room costs one draw call.
 */
import * as THREE from 'three'

type V3 = readonly [number, number, number]

export interface PartOptions {
  rot?: V3
  /** Random nudge of every corner, in metres. Gives a hand-made look. */
  wobble?: number
  /** Random lightness of the part, 0 to 1. */
  vary?: number
  scale?: V3
  /** Extra darkness toward the bottom of the part, 0 to 1. */
  sootBelow?: number
}

/** Seeded random numbers, so the workshop looks the same every time. */
export function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const colour = new THREE.Color()
const shade = new THREE.Color()
const matrix = new THREE.Matrix4()
const turn = new THREE.Quaternion()
const euler = new THREE.Euler()
const point = new THREE.Vector3()

/** A box with its edges cut, so they catch the light. */
function cutBox(w: number, h: number, d: number, cut: number): THREE.BufferGeometry {
  const c = Math.min(cut, w * 0.3, h * 0.3, d * 0.3)
  const [x, y, z] = [w / 2, h / 2, d / 2]
  const out: number[] = []
  const quad = (a: V3, b: V3, e: V3, f: V3) => out.push(...a, ...b, ...e, ...a, ...e, ...f)
  const tri = (a: V3, b: V3, e: V3) => out.push(...a, ...b, ...e)
  for (const s of [1, -1]) {
    const q = (a: V3, b: V3, e: V3, f: V3) => (s > 0 ? quad(a, b, e, f) : quad(f, e, b, a))
    q([s * x, -y + c, z - c], [s * x, -y + c, -z + c], [s * x, y - c, -z + c], [s * x, y - c, z - c])
    q([-x + c, s * y, z - c], [x - c, s * y, z - c], [x - c, s * y, -z + c], [-x + c, s * y, -z + c])
    q([-x + c, -y + c, s * z], [x - c, -y + c, s * z], [x - c, y - c, s * z], [-x + c, y - c, s * z])
  }
  for (const sx of [1, -1])
    for (const sy of [1, -1]) {
      const flip = sx * sy < 0
      const a: V3 = [sx * x, sy * (y - c), z - c]
      const b: V3 = [sx * x, sy * (y - c), -z + c]
      const e: V3 = [sx * (x - c), sy * y, -z + c]
      const f: V3 = [sx * (x - c), sy * y, z - c]
      if (flip) quad(f, e, b, a)
      else quad(a, b, e, f)
    }
  for (const sx of [1, -1])
    for (const sz of [1, -1]) {
      const flip = sx * sz > 0
      const a: V3 = [sx * x, -y + c, sz * (z - c)]
      const b: V3 = [sx * x, y - c, sz * (z - c)]
      const e: V3 = [sx * (x - c), y - c, sz * z]
      const f: V3 = [sx * (x - c), -y + c, sz * z]
      if (flip) quad(a, b, e, f)
      else quad(f, e, b, a)
    }
  for (const sy of [1, -1])
    for (const sz of [1, -1]) {
      const flip = sy * sz < 0
      const a: V3 = [-x + c, sy * y, sz * (z - c)]
      const b: V3 = [x - c, sy * y, sz * (z - c)]
      const e: V3 = [x - c, sy * (y - c), sz * z]
      const f: V3 = [-x + c, sy * (y - c), sz * z]
      if (flip) quad(a, b, e, f)
      else quad(f, e, b, a)
    }
  for (const sx of [1, -1])
    for (const sy of [1, -1])
      for (const sz of [1, -1]) {
        const a: V3 = [sx * x, sy * (y - c), sz * (z - c)]
        const b: V3 = [sx * (x - c), sy * y, sz * (z - c)]
        const e: V3 = [sx * (x - c), sy * (y - c), sz * z]
        if (sx * sy * sz > 0) tri(a, b, e)
        else tri(e, b, a)
      }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  return g
}

export class Kit {
  private readonly positions: number[] = []
  private readonly colours: number[] = []
  private readonly random: () => number

  constructor(seed = 1) {
    this.random = seeded(seed)
  }

  add(source: THREE.BufferGeometry, hex: string, at: V3, o: PartOptions = {}): this {
    const g = source.index ? source.toNonIndexed() : source
    const p = g.getAttribute('position')
    const { rot = [0, 0, 0], wobble = 0, vary = 0.08, scale = [1, 1, 1], sootBelow = 0 } = o
    matrix.compose(new THREE.Vector3(...at), turn.setFromEuler(euler.set(...rot)), new THREE.Vector3(...scale))
    colour.set(hex)
    const light = 1 + (this.random() - 0.5) * 2 * vary
    // The same corner must move the same way in every face that shares it.
    const nudges = new Map<string, V3>()
    let low = Infinity
    let high = -Infinity
    for (let i = 0; i < p.count; i++) {
      low = Math.min(low, p.getY(i))
      high = Math.max(high, p.getY(i))
    }
    for (let i = 0; i < p.count; i += 3) {
      const face = light * (1 + (this.random() - 0.5) * vary * 0.7)
      for (let j = i; j < i + 3; j++) {
        point.fromBufferAttribute(p, j)
        const height = high > low ? (point.y - low) / (high - low) : 1
        if (wobble) {
          const key = `${point.x.toFixed(3)},${point.y.toFixed(3)},${point.z.toFixed(3)}`
          let n = nudges.get(key)
          if (!n) {
            n = [(this.random() - 0.5) * 2 * wobble, (this.random() - 0.5) * 2 * wobble, (this.random() - 0.5) * 2 * wobble]
            nudges.set(key, n)
          }
          point.set(point.x + n[0], point.y + n[1], point.z + n[2])
        }
        point.applyMatrix4(matrix)
        this.positions.push(point.x, point.y, point.z)
        shade.copy(colour).multiplyScalar(face * (1 - sootBelow * (1 - height)))
        this.colours.push(shade.r, shade.g, shade.b)
      }
    }
    if (g !== source) g.dispose()
    source.dispose()
    return this
  }

  box(size: V3, at: V3, hex: string, o: PartOptions & { cut?: number } = {}): this {
    return this.add(cutBox(...size, o.cut ?? 0.012), hex, at, o)
  }

  cylinder(top: number, bottom: number, height: number, at: V3, hex: string, o: PartOptions & { sides?: number; open?: boolean; rows?: number } = {}): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, o.sides ?? 9, o.rows ?? 1, o.open ?? false), hex, at, o)
  }

  ball(radius: number, at: V3, hex: string, o: PartOptions & { detail?: number } = {}): this {
    return this.add(new THREE.IcosahedronGeometry(radius, o.detail ?? 1), hex, at, o)
  }

  /** Turned on a lathe: pairs of [radius, height] from bottom to top. */
  turned(profile: readonly (readonly [number, number])[], at: V3, hex: string, o: PartOptions & { sides?: number } = {}): this {
    return this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), o.sides ?? 12), hex, at, o)
  }

  ring(radius: number, tube: number, at: V3, hex: string, o: PartOptions & { sides?: number; arc?: number } = {}): this {
    return this.add(new THREE.TorusGeometry(radius, tube, 5, o.sides ?? 14, o.arc ?? Math.PI * 2), hex, at, o)
  }

  /** A round bar bent through the given points. */
  tube(points: readonly V3[], radius: number, hex: string, o: PartOptions & { segments?: number; sides?: number } = {}): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    return this.add(new THREE.TubeGeometry(curve, o.segments ?? points.length * 4, radius, o.sides ?? 6), hex, [0, 0, 0], o)
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3))
    // Every triangle has its own corners, so this gives flat facets.
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

export interface Occluder {
  min: V3
  max: V3
}

const RAYS: V3[] = (() => {
  const out: V3[] = []
  const n = 14
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.39996
    out.push([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  return out
})()

/** Darkens corners and the floor under furniture, by looking around from every vertex once. */
export function bakeShade(g: THREE.BufferGeometry, blocks: readonly Occluder[], room: Occluder, reach = 0.9, strength = 0.62): void {
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  const c = g.getAttribute('color')
  const known = new Map<string, number>()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const helper = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    normal.fromBufferAttribute(n, i)
    const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)},${normal.x.toFixed(1)},${normal.y.toFixed(1)},${normal.z.toFixed(1)}`
    let light = known.get(key)
    if (light === undefined) {
      helper.set(Math.abs(normal.y) > 0.9 ? 1 : 0, Math.abs(normal.y) > 0.9 ? 0 : 1, 0)
      side.crossVectors(helper, normal).normalize()
      up.crossVectors(normal, side)
      const o: V3 = [x + normal.x * 0.02, y + normal.y * 0.02, z + normal.z * 0.02]
      let shadow = 0
      for (const [a, b, d] of RAYS) {
        const dir: V3 = [side.x * a + normal.x * b + up.x * d, side.y * a + normal.y * b + up.y * d, side.z * a + normal.z * b + up.z * d]
        let near = reach
        for (let k = 0; k < 3; k++) {
          const v = dir[k]!
          if (v < -1e-4) near = Math.min(near, Math.max(0, (room.min[k]! - o[k]!) / v))
          else if (v > 1e-4) near = Math.min(near, Math.max(0, (room.max[k]! - o[k]!) / v))
        }
        for (const box of blocks) {
          let t0 = 0
          let t1 = near
          let within = true
          for (let k = 0; k < 3 && t0 < t1; k++) {
            if (o[k]! < box.min[k]! || o[k]! > box.max[k]!) within = false
            const v = dir[k]!
            if (Math.abs(v) < 1e-5) {
              if (o[k]! < box.min[k]! || o[k]! > box.max[k]!) t0 = Infinity
              continue
            }
            const a0 = (box.min[k]! - o[k]!) / v
            const a1 = (box.max[k]! - o[k]!) / v
            t0 = Math.max(t0, Math.min(a0, a1))
            t1 = Math.min(t1, Math.max(a0, a1))
          }
          if (t0 < t1 && !within) near = Math.min(near, t0)
        }
        shadow += 1 - near / reach
      }
      light = 1 - (strength * shadow) / RAYS.length
      known.set(key, light)
    }
    c.setXYZ(i, c.getX(i) * light, c.getY(i) * light, c.getZ(i) * light)
  }
  c.needsUpdate = true
}
