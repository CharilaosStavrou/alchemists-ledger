/**
 * The hat of a Journeyman, sewn by Rowan: green-black felt with a broad brim, a red band that remembers the old cap, a copper pin
 * and a feather. It is made from a few curves in the space of the head bone: y is up, +z is where he looks, in metres.
 */
import * as THREE from 'three'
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

/** From the edge of the brim, up the crown and in to its middle: how far out, and how high. */
const FELT: readonly (readonly [number, number])[] = [[0.188, 0.004], [0.192, 0.0], [0.186, -0.004], [0.152, -0.004], [0.118, 0.001], [0.105, 0.01], [0.103, 0.04], [0.1, 0.08], [0.094, 0.112], [0.076, 0.13], [0.04, 0.133], [0.0, 0.13]]
/** The head is longer than it is wide. */
const [WIDE, LONG] = [0.93, 1.1]

/** Felt remembers every hand that held it: the brim dips before and behind and rises at the sides, and the crown is pinched. */
function shaped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const r = Math.hypot(x, z)
    const a = Math.atan2(x, z)
    if (r > 0.11 && y < 0.03) {
      const out = (r - 0.11) / 0.085
      y += out * out * (0.026 * Math.sin(a) ** 2 - 0.018 * Math.cos(a) ** 2 + 0.006 * Math.sin(a * 3 + 0.7))
    }
    if (y > 0.07) {
      const up = Math.min(1, (y - 0.07) / 0.06)
      // A dent along the middle, and one from either thumb in front.
      y -= up * 0.026 * Math.exp(-((x / 0.026) ** 2)) * (0.55 + 0.45 * Math.min(1, Math.max(0, (z + 0.06) / 0.1)))
      x *= 1 - up * 0.2 * Math.max(0, z / 0.1) ** 1.5
    }
    p.setXYZ(i, x * WIDE, y, z * LONG)
  }
  g.computeVertexNormals()
  return g
}
const lathe = (points: readonly (readonly [number, number])[], sides: number, steps: number) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(steps).map((v) => v.setX(Math.max(0, v.x))), sides)

/** A feather: a quill that bends back over the brim, with a vane on both sides that is cut open here and there. */
function feather(): THREE.BufferGeometry {
  const quill = new THREE.CatmullRomCurve3([[0.098, 0.022, 0.02], [0.112, 0.07, -0.03], [0.122, 0.125, -0.095], [0.118, 0.158, -0.17], [0.104, 0.16, -0.235]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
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

let shapes: { felt: THREE.BufferGeometry; band: THREE.BufferGeometry; feather: THREE.BufferGeometry; pin: THREE.BufferGeometry } | null = null

/** The hat as one thing to hang on the head. It is made once, and painted anew for every level of detail. */
export function journeymansHat(level: Level): THREE.Group {
  shapes ??= {
    felt: white(shaped(lathe(FELT, 72, 60)), (_x, y, z) => 0.82 + 0.3 * Math.min(1, Math.max(0, y / 0.12)) - (z > 0.1 ? 0.05 : 0)),
    band: white(shaped(lathe([[0.1045, 0.011], [0.1085, 0.013], [0.1068, 0.04], [0.1025, 0.043]], 64, 12))),
    feather: feather(),
    pin: white(new THREE.TorusGeometry(0.0115, 0.0034, 8, 22).rotateY(Math.PI / 2 - 0.2).translate(0.1035, 0.028, 0.022)),
  }
  const cloth = (pictures: string, color: string) => movingMaterial(pictures, level, { color: new THREE.Color(color), roughness: 1, envMapIntensity: 0.35, side: THREE.DoubleSide }, undefined, true, middle, own)
  const copper = movingMaterial('copper', level, { color: '#e8b77e' }, undefined, true, middle, own)
  // There is no picture of a feather. Its bars are painted on its points.
  const plume = cloth('feather', '#ffffff')
  const hat = new THREE.Group()
  for (const [geometry, material] of [[shapes.felt, cloth('wool', '#33483b')], [shapes.band, cloth('wool', '#e0463c')], [shapes.feather, plume], [shapes.pin, copper]] as const) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = -9
    hat.add(mesh)
  }
  // A little back and a little to one side, as one wears a hat that one is proud of.
  hat.position.set(0.0, 0.088, 0.004)
  hat.rotation.set(-0.13, 0, -0.07)
  return hat
}
