/** Plain boxes, merged into one mesh. Used for the shell round the workshop. The things in it are made in Blender, see art/. */
import * as THREE from 'three'

type V3 = readonly [number, number, number]

const colour = new THREE.Color()

export class Kit {
  private readonly positions: number[] = []
  private readonly colours: number[] = []

  /** A box with its edges cut by `cut` metres. Every face looks outward. */
  box([w, h, d]: V3, [ax, ay, az]: V3, hex: string, { cut = 0 }: { cut?: number } = {}): this {
    const half = [w / 2, h / 2, d / 2]
    const c = Math.min(cut, w * 0.3, h * 0.3, d * 0.3)
    colour.set(hex)
    const face = (corners: number[][]) => {
      // Turned the right way round by asking where its middle lies.
      const [a, b, e] = corners as [number[], number[], number[]]
      const u = b.map((v, i) => v - a[i]!)
      const v = e.map((q, i) => q - a[i]!)
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
      const mid = [0, 1, 2].map((i) => corners.reduce((s, q) => s + q[i]!, 0))
      const list = n[0]! * mid[0]! + n[1]! * mid[1]! + n[2]! * mid[2]! < 0 ? [...corners].reverse() : corners
      for (let i = 1; i < list.length - 1; i++)
        for (const q of [list[0]!, list[i]!, list[i + 1]!]) {
          this.positions.push(q[0]! + ax, q[1]! + ay, q[2]! + az)
          this.colours.push(colour.r, colour.g, colour.b)
        }
    }
    const corner = (axis: number, sx: number, sy: number, sz: number) => [sx, sy, sz].map((s, i) => s * (half[i]! - (i === axis ? 0 : c)))
    for (let axis = 0; axis < 3; axis++)
      for (const s of [-1, 1]) {
        const at = (p: number, q: number) => corner(axis, ...([0, 1, 2].map((i) => (i === axis ? s : i === (axis + 1) % 3 ? p : q)) as [number, number, number]))
        face([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)])
      }
    if (c > 0) {
      for (let along = 0; along < 3; along++)
        for (const p of [-1, 1])
          for (const q of [-1, 1]) {
            const [i, j] = [(along + 1) % 3, (along + 2) % 3]
            const sign = (end: number) => [0, 1, 2].map((k) => (k === along ? end : k === i ? p : q)) as [number, number, number]
            face([corner(i, ...sign(-1)), corner(i, ...sign(1)), corner(j, ...sign(1)), corner(j, ...sign(-1))])
          }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face([0, 1, 2].map((axis) => corner(axis, x, y, z)))
    }
    return this
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}
