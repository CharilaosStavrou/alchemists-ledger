/**
 * The hat of a Journeyman, as Rowan makes them: soft brown felt, a brim that is turned up by hand and nowhere the same, a twisted cord
 * with two tassels, and a feather. It is made from a few curves in the space of the head bone: y is up, +z is where he looks, in metres.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { movingMaterial } from '../art/surfaces'
import type { Level } from '../quality'
import { middle, own } from './wardrobe'

const white = (g: THREE.BufferGeometry, paint: (x: number, y: number, z: number) => number = () => 1) => {
  const p = g.getAttribute('position')
  const c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) c.fill(paint(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

/** The head is longer than it is wide. */
const [WIDE, LONG] = [0.095, 0.113]
const wave = (a: number, n: number, turn: number): number => Math.sin(a * n + turn)

/**
 * One line down the hat, from the rim over the bend of the brim and up the crown to its top, at the angle `a`: 0 is in front, and it
 * goes round by his left. The brim is turned up all the way, but no two hands have turned it up alike: before the brow it only juts out
 * like a beak, at the sides it stands, and behind it is folded high against the crown.
 */
function line(a: number): THREE.Vector3[] {
  const [front, behind] = [Math.max(0, Math.cos(a)) ** 3, Math.max(0, -Math.cos(a)) ** 1.5]
  const out = 0.034 + front * 0.045 + behind * 0.004 + wave(a, 3, 0.9) * 0.004 + wave(a, 5, 2.1) * 0.002
  const rise = 0.044 - front * 0.036 + behind * 0.034 + wave(a, 2, 2.4) * 0.006 + wave(a, 5, 0.4) * 0.0035
  const lean = 0.012 + front * 0.012 - behind * 0.004
  const way = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
  const at = (beyond: number, y: number, slack = 0): THREE.Vector3 => new THREE.Vector3(way.x * (WIDE + beyond) * (1 - slack), y, way.z * (LONG + beyond) * (1 - slack))
  // The crown is a soft sack, a little too large, and it sinks back and to one side under its own weight.
  const crown = ([up, narrow]: readonly [number, number]): THREE.Vector3 => {
    const soft = Math.min(1, up / 0.06)
    const p = at(0, up + soft * (wave(a, 2, 1.1) * 0.004 + wave(a, 3, 4.2) * 0.003) * (1 - narrow), narrow - soft * 0.02 * (wave(a, 4, up * 30) + wave(a, 7, 1 + up * 55) * 0.6) * (1 - narrow))
    const sunk = (up / 0.15) ** 2
    // Two hollows where a hand always takes hold of it, and a fold behind, where it has given in.
    const hollow = (where: number, high: number, wide: number, tall: number) => Math.exp(-((Math.atan2(Math.sin(a - where), Math.cos(a - where)) / wide) ** 2) - ((up - high) / tall) ** 2)
    const pressed = 0.017 * hollow(0.75, 0.112, 0.5, 0.03) + 0.013 * hollow(-0.9, 0.1, 0.45, 0.032) + 0.016 * hollow(2.7, 0.085, 0.8, 0.016)
    p.addScaledVector(way, -pressed)
    return p.add(new THREE.Vector3(-0.022 * sunk, -0.02 * sunk * Math.max(0, -way.z) - pressed * 0.5, -0.05 * sunk))
  }
  return [
    at(out + lean + 0.004, rise - 0.008),
    at(out + lean + 0.0045, rise - 0.002),
    at(out + lean, rise),
    at(out + lean * 0.5, rise * 0.5 - 0.002),
    at(out * 0.72, -0.006 - front * 0.005),
    at(out * 0.3, -0.004 - front * 0.002),
    at(0.002, 0.004),
    ...([[0.02, 0], [0.045, 0.0], [0.075, 0.04], [0.103, 0.16], [0.126, 0.36], [0.14, 0.62], [0.1455, 0.84], [0.146, 1]] as const).map(crown),
  ]
}

/** The felt in one piece, from line to line round the head. */
function felt(): THREE.BufferGeometry {
  const [round, down] = [60, 38]
  const at: number[] = []
  const shade: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let i = 0; i <= round; i++) {
    const a = (i / round) * Math.PI * 2
    const points = new THREE.CatmullRomCurve3(line(a), false, 'centripetal').getPoints(down)
    points.forEach((p, k) => {
      at.push(p.x, p.y, p.z)
      uv.push((i / round) * 3, (k / down) * 1.5)
      // Darker where the brim meets the crown, because little light gets there, and rubbed pale along the rim.
      const fold = Math.exp(-(((k / down - 0.4) / 0.07) ** 2))
      const worn = Math.exp(-(((k / down - 0.1) / 0.035) ** 2))
      shade.push(...[1, 1, 1].map((c) => c * (0.95 - 0.5 * fold + 0.35 * worn + wave(a, 4, k * 0.31) * 0.05)))
      if (i < round && k < down) {
        const n = i * (down + 1) + k
        index.push(n, n + 1, n + down + 1, n + 1, n + down + 2, n + down + 1)
      }
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // The seam behind is sewn shut: both ends of the cloth share one direction there.
  const n = g.getAttribute('normal')
  const [first, last] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let k = 0; k <= down; k++) {
    const end = round * (down + 1) + k
    first.fromBufferAttribute(n, k).add(last.fromBufferAttribute(n, end)).normalize()
    n.setXYZ(k, first.x, first.y, first.z)
    n.setXYZ(end, first.x, first.y, first.z)
  }
  return g
}

/** Where the cord is knotted, and the feather is stuck behind it: at his left temple. */
const KNOT = 1.12

/** A cord of two twisted strands round the crown, a knot, and two ends that hang over the brim. */
function cord(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const round = (t: number) => {
    const a = KNOT + t * Math.PI * 2
    const [front, behind] = [Math.max(0, Math.cos(a)), Math.max(0, -Math.cos(a))]
    return new THREE.Vector3(Math.sin(a) * (WIDE + 0.004), 0.03 + front * -0.006 + behind * 0.03 + wave(a, 3, 1.3) * 0.0025, Math.cos(a) * (LONG + 0.004))
  }
  const strands = (path: (t: number) => THREE.Vector3, turns: number, steps: number, thick: number, closed: boolean) => {
    for (const s of [0, Math.PI]) {
      const points = Array.from({ length: steps }, (_, i) => {
        const t = i / (closed ? steps : steps - 1)
        const p = path(t)
        const way = path(Math.min(1, t + 0.002)).sub(path(Math.max(0, t - 0.002))).normalize()
        const side = new THREE.Vector3(0, 1, 0).addScaledVector(way, -way.y).normalize()
        const other = way.clone().cross(side)
        const turn = t * turns * Math.PI * 2 + s
        return p.addScaledVector(side, Math.cos(turn) * thick * 0.8).addScaledVector(other, Math.sin(turn) * thick * 0.8)
      })
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), Math.round(steps * 1.3), thick, 5, closed))
    }
  }
  strands(round, 34, 190, 0.0033, true)
  const knot = round(0)
  parts.push(new THREE.IcosahedronGeometry(0.0095, 2).scale(1, 0.85, 0.8).translate(knot.x + 0.002, knot.y, knot.z))
  for (const [along, long] of [[-0.012, 0.062], [0.014, 0.046]] as const) {
    const rim = new THREE.Vector3(knot.x + 0.05, knot.y + 0.021, knot.z + 0.018 + along)
    const end = new THREE.Vector3(rim.x + 0.012, rim.y - long, rim.z + along * 0.35)
    const fall = new THREE.CatmullRomCurve3([knot, knot.clone().lerp(rim, 0.5).setY(knot.y + 0.012), rim, end.clone().lerp(rim, 0.45).add(new THREE.Vector3(0.005, 0, 0)), end])
    strands((t) => fall.getPoint(t), 7, 40, 0.0026, false)
    // The tassel: a bound head, and threads that spread below it.
    parts.push(new THREE.SphereGeometry(0.0062, 10, 8).translate(end.x, end.y - 0.002, end.z), new THREE.CylinderGeometry(0.0048, 0.0088, 0.024, 10, 1, true).translate(end.x, end.y - 0.017, end.z))
  }
  return white(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!, (x, y, z) => 0.86 + 0.14 * Math.sin((x + y * 3 + z) * 900))
}

/** A feather: a quill that bends back over the brim, with a vane on both sides that is cut open here and there. */
function feather(): THREE.BufferGeometry {
  const quill = new THREE.CatmullRomCurve3([[0.09, 0.024, 0.052], [0.107, 0.07, 0.03], [0.119, 0.125, -0.015], [0.121, 0.18, -0.085], [0.108, 0.215, -0.17], [0.088, 0.222, -0.24]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const steps = 40
  const at: number[] = []
  const shade: number[] = []
  const index: number[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = quill.getPoint(t)
    const way = quill.getTangent(t)
    const across = new THREE.Vector3(0.25, 1, 0.2).cross(way).normalize().cross(way).negate().normalize()
    const wide = t < 0.1 ? 0.001 : 0.026 * Math.sin(Math.min(1, (t - 0.08) / 0.95) * Math.PI) ** 0.6 * (i % 7 === 3 ? 0.78 : 1)
    for (const s of [-1, 0, 1]) {
      const q = p.clone().addScaledVector(across, s * wide * (s > 0 ? 0.75 : 1)).addScaledVector(way, s === 0 ? 0 : 0.012)
      at.push(q.x, q.y + (s === 0 ? 0.002 : 0), q.z)
      // Barred like the tail of a pheasant, and pale along the quill.
      const bar = 0.55 + 0.45 * Math.cos(t * 40)
      shade.push(...(s === 0 ? [0.62, 0.5, 0.34] : [0.1 + bar * 0.36, 0.05 + bar * 0.2, 0.025 + bar * 0.08]))
    }
    if (i < steps) for (const k of [0, 1]) index.push(i * 3 + k, i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

let shapes: { felt: THREE.BufferGeometry; cord: THREE.BufferGeometry; feather: THREE.BufferGeometry } | null = null

/** The hat as one thing to hang on the head. It is made once, and painted anew for every level of detail. */
export function journeymansHat(level: Level): THREE.Group {
  shapes ??= { felt: felt(), cord: cord(), feather: feather() }
  const cloth = (pictures: string, color: string) => movingMaterial(pictures, level, { color: new THREE.Color(color), roughness: 1, envMapIntensity: 0.35, side: THREE.DoubleSide }, undefined, true, middle, own)
  // There is no picture of a feather. Its bars are painted on its points.
  const plume = cloth('feather', '#ffffff')
  const hat = new THREE.Group()
  for (const [geometry, material] of [[shapes.felt, cloth('wool', '#8a6a48')], [shapes.cord, cloth('feather', '#a8762c')], [shapes.feather, plume]] as const) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = -9
    hat.add(mesh)
  }
  // Pulled down behind, and a little to one side.
  hat.position.set(0.0, 0.086, 0.004)
  hat.rotation.set(-0.1, 0, -0.06)
  return hat
}
