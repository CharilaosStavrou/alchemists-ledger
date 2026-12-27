import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../state/game'
import { useSettings } from '../../state/settings'
import { art } from '../art/load'
import { loose } from '../art/Room'
import { movingMaterial } from '../art/surfaces'
import { BOOK, DESK_TOP } from '../layout'
import { useLevel } from '../quality'

/** Size of the closed book, in metres: width, thickness, length. Follows ledger_parts() in art/room.py. */
const [W, T, L] = [0.46, 0.1, 0.6]
const [LEAF_W, LEAF_L] = [W - 0.03, L - 0.036]
/** Thickness of all leaves together, between the two boards. */
const LEAVES = T - 0.025

/**
 * One open side of the book: a sheet that rises out of the fold in a soft curve and falls to the edge.
 * `side` 1 lies to the right, -1 to the left. One metre high, so that its scale is the thickness below it.
 */
function page(side: 1 | -1): THREE.BufferGeometry {
  const [nx, nz] = [30, 12]
  const at: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const [s, t] = [i / nx, j / nz]
      // Down into the gutter, over the swell, and nearly flat to the edge.
      const rise = 0.016 * Math.sin(Math.min(1, s / 0.36) * Math.PI) * (1 - s) - 0.019 * Math.exp(-s / 0.05) + 0.0012 * Math.sin(s * 9 + t * 5)
      at.push(side * s * LEAF_W, rise, (t - 0.5) * LEAF_L)
      uv.push(side > 0 ? 0.5 + s * 0.5 : 0.5 - s * 0.5, t)
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i
        const quad = [a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2]
        index.push(...(side > 0 ? quad : quad.reverse()))
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(at.length).fill(1), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Leaves on their way over: each bends as it turns. */
const SHEETS = 4

/** The Ledger on the desk. It opens when a game begins and while it is being read. */
export function LedgerBook() {
  const level = useLevel()
  const parts = useMemo(() => ({ board: loose('ledger_board'), under: loose('ledger_under'), spine: loose('ledger_spine'), leaves: loose('ledger_leaves') }), [])
  const shapes = useMemo(() => ({ right: page(1), left: page(-1), sheets: Array.from({ length: SHEETS }, () => page(1)) }), [])
  const looks = useMemo(() => {
    const written = art().pictures['page.colour']!
    const paper = (side: THREE.Side) => (level === 'low' ? new THREE.MeshLambertMaterial({ map: written, side }) : new THREE.MeshStandardMaterial({ map: written, roughness: 0.92, envMapIntensity: 0.5, side }))
    return { ledger: movingMaterial('ledger', level, { envMapIntensity: 0.3 }, undefined, true), leather: movingMaterial('leather', level, { envMapIntensity: 0.3 }, undefined, true), copper: movingMaterial('copper', level), paper: movingMaterial('paper', level), page: paper(THREE.FrontSide), sheet: paper(THREE.DoubleSide) } as Record<string, THREE.Material>
  }, [level])
  const root = useRef<THREE.Group>(null!)
  const hinge = useRef<THREE.Group>(null!)
  const spine = useRef<THREE.Group>(null!)
  const right = useRef<THREE.Group>(null!)
  const left = useRef<THREE.Group>(null!)
  const sheets = useRef<(THREE.Mesh | null)[]>([])
  const open = useRef(useGame.getState().phase === 'title' ? 0 : 1)
  const shown = useRef(-1)

  useFrame((_, dt) => {
    const wanted = useGame.getState().phase === 'title' ? 0 : 1
    const step = useSettings.getState().reducedMotion ? 1 : dt / 1.7
    open.current = wanted ? Math.min(1, open.current + step) : Math.max(0, open.current - step)
    const p = open.current
    if (p === shown.current) return
    shown.current = p
    const e = p * p * (3 - 2 * p)
    root.current.position.x = (-W / 2) * (1 - e)
    // The cover swings over and comes to rest on the desk, its inside up.
    hinge.current.rotation.z = e * Math.PI
    hinge.current.position.y = THREE.MathUtils.lerp(T - 0.0065, 0.0065, e)
    // Opened flat, the round of the spine turns down to the desk.
    spine.current.rotation.z = (e * Math.PI) / 2
    spine.current.position.y = T / 2 - e * (T / 2 - 0.006)
    spine.current.scale.x = 1 - e * 0.8
    const share = 0.52
    const here = LEAVES * (1 - (1 - share) * e)
    right.current.children[0]!.scale.y = here
    right.current.children[1]!.position.y = here - 0.002
    right.current.children[1]!.visible = e > 0.02
    const there = LEAVES * (1 - share) * THREE.MathUtils.smoothstep(p, 0.45, 1)
    left.current.visible = there > 0.002
    left.current.children[0]!.scale.y = Math.max(0.001, there)
    left.current.children[1]!.position.y = there - 0.002
    sheets.current.forEach((s, i) => {
      if (!s) return
      const own = THREE.MathUtils.smoothstep(p, 0.14 + i * 0.12, 0.56 + i * 0.12)
      s.visible = own > 0.001 && own < 0.999
      if (!s.visible) return
      // A sheet lags behind the hand that turns it.
      const at = s.geometry.getAttribute('position') as THREE.BufferAttribute
      const lag = Math.sin(own * Math.PI) * 0.95
      const [columns, rows] = [31, 13]
      let [x, y] = [0, 0]
      for (let k = 0; k < columns; k++) {
        const turn = own * Math.PI - lag * (k / (columns - 1)) ** 1.2 + lag * 0.35
        if (k) {
          x += (Math.cos(turn) * LEAF_W) / (columns - 1)
          y += (Math.sin(turn) * LEAF_W) / (columns - 1)
        }
        for (let j = 0; j < rows; j++) at.setXYZ(j * columns + k, x, Math.max(0, y), at.getZ(j * columns + k))
      }
      at.needsUpdate = true
      s.geometry.computeVertexNormals()
      s.position.y = 0.013 + here + 0.001 * i
    })
  })

  const pieces = (list: { name: string; geometry: THREE.BufferGeometry }[]) => list.map((q) => <mesh key={q.name} geometry={q.geometry} material={looks[q.name]!} castShadow />)
  return (
    <group position={[BOOK.x, DESK_TOP + 0.0065, BOOK.z]} rotation={[0, Math.PI / 2 + 0.045, 0]}>
      <group ref={root}>
        {pieces(parts.under)}
        <group ref={spine} position={[0, T / 2, 0]}>
          {pieces(parts.spine)}
        </group>
        <group ref={right} position={[0, 0.0065, 0]}>
          <group>{pieces(parts.leaves)}</group>
          <mesh geometry={shapes.right} material={looks.page!} />
        </group>
        <group ref={left} position={[0, 0.0065, 0]} visible={false}>
          <group rotation={[0, Math.PI, 0]}>{pieces(parts.leaves)}</group>
          <mesh geometry={shapes.left} material={looks.page!} />
        </group>
        {shapes.sheets.map((g, i) => (
          <mesh key={i} ref={(m) => void (sheets.current[i] = m)} geometry={g} material={looks.sheet!} visible={false} frustumCulled={false} />
        ))}
        <group ref={hinge}>{pieces(parts.board)}</group>
      </group>
    </group>
  )
}
