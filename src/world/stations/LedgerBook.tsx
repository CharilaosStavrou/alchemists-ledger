import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { t } from '../../i18n'
import { useGame } from '../../state/game'
import { useSettings } from '../../state/settings'
import { shiny } from '../materials'
import { Kit } from '../models/kit'
import { C } from '../models/palette'
import { seeded } from '../models/random'
import { DESK_TOP } from '../models/room'

/** Size of the closed book, in metres: width, thickness, length. */
const W = 0.46
const T = 0.1
const L = 0.6
export const BOOK = { x: -4.76, z: 2.42 } as const

const GOLD = '#e8b64c'
const GOLD_DARK = '#8f5f1a'

/** Draws the tooled leather cover: once in colour, once as a mask of where the gold is. */
function paintCover(): { colour: THREE.CanvasTexture; metal: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const w = 920
  const h = 1200
  const layer = () => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    return canvas.getContext('2d')!
  }
  const paint = (c: CanvasRenderingContext2D, gold: string, edge: string | null) => {
    c.strokeStyle = gold
    c.fillStyle = gold
    c.lineCap = 'round'
    const frame = (inset: number, line: number) => {
      c.lineWidth = line
      c.strokeRect(inset, inset, w - inset * 2, h - inset * 2)
    }
    frame(58, 9)
    frame(80, 3)
    frame(128, 3)
    // A braid between the frames.
    c.lineWidth = 4
    const knot = (x: number, y: number) => {
      c.beginPath()
      c.moveTo(x, y - 15)
      c.lineTo(x + 15, y)
      c.lineTo(x, y + 15)
      c.lineTo(x - 15, y)
      c.closePath()
      c.stroke()
      c.beginPath()
      c.arc(x, y, 4, 0, 7)
      c.fill()
    }
    for (let x = 152; x <= w - 152; x += (w - 304) / 14) {
      knot(x, 104)
      knot(x, h - 104)
    }
    for (let y = 152; y <= h - 152; y += (h - 304) / 20) {
      knot(104, y)
      knot(w - 104, y)
    }
    // Title.
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    const line = (text: string, y: number, size: number) => {
      c.font = `${size}px 'Uncial Antiqua', serif`
      const room = w - 320
      const wide = c.measureText(text).width
      if (wide > room) c.font = `${(size * room) / wide}px 'Uncial Antiqua', serif`
      if (edge) {
        c.fillStyle = edge
        c.fillText(text, w / 2 + 2, y + 4)
        c.fillStyle = gold
      }
      c.fillText(text, w / 2, y)
    }
    const [a, b, d] = t.titleLines
    line(a!, 292, 104)
    line(b!, 432, 176)
    line(d!, 584, 176)
    // The emblem: a flask inside a sun, with fire below and water above.
    const [cx, cy] = [w / 2, 830]
    c.lineWidth = 6
    c.beginPath()
    c.arc(cx, cy, 150, 0, 7)
    c.stroke()
    c.lineWidth = 3
    c.beginPath()
    c.arc(cx, cy, 134, 0, 7)
    c.stroke()
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2
      const long = i % 2 ? 176 : 200
      c.lineWidth = i % 2 ? 4 : 7
      c.beginPath()
      c.moveTo(cx + Math.cos(angle) * 162, cy + Math.sin(angle) * 162)
      c.lineTo(cx + Math.cos(angle) * long, cy + Math.sin(angle) * long)
      c.stroke()
    }
    c.lineWidth = 8
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(cx - 20, cy - 92)
    c.lineTo(cx - 20, cy - 30)
    c.bezierCurveTo(cx - 92, cy + 6, cx - 82, cy + 86, cx - 30, cy + 86)
    c.lineTo(cx + 30, cy + 86)
    c.bezierCurveTo(cx + 82, cy + 86, cx + 92, cy + 6, cx + 20, cy - 30)
    c.lineTo(cx + 20, cy - 92)
    c.stroke()
    c.beginPath()
    c.moveTo(cx - 32, cy - 94)
    c.lineTo(cx + 32, cy - 94)
    c.stroke()
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(cx, cy + 4)
    c.lineTo(cx + 40, cy + 66)
    c.lineTo(cx - 40, cy + 66)
    c.closePath()
    c.stroke()
  }

  const colour = layer()
  colour.fillStyle = '#1f5450'
  colour.fillRect(0, 0, w, h)
  const r = seeded(99)
  for (let i = 0; i < 9000; i++) {
    const v = r()
    colour.fillStyle = v > 0.5 ? `rgba(120,180,165,${0.05 * r()})` : `rgba(6,20,20,${0.13 * r()})`
    colour.beginPath()
    colour.ellipse(r() * w, r() * h, 2 + r() * 9, 1 + r() * 5, r() * 3, 0, 7)
    colour.fill()
  }
  // Wear along the edges.
  const worn = colour.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.68)
  worn.addColorStop(0, 'rgba(0,0,0,0)')
  worn.addColorStop(1, 'rgba(10,22,20,0.55)')
  colour.fillStyle = worn
  colour.fillRect(0, 0, w, h)
  const shine = colour.createLinearGradient(0, 0, w, h)
  shine.addColorStop(0, '#f6d37c')
  shine.addColorStop(0.5, GOLD)
  shine.addColorStop(1, '#c98f34')
  paint(colour, shine as unknown as string, GOLD_DARK)

  const mask = (base: string, gold: string) => {
    const c = layer()
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    paint(c, gold, null)
    return new THREE.CanvasTexture(c.canvas)
  }
  const texture = new THREE.CanvasTexture(colour.canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  // three.js reads metalness from blue and roughness from green.
  return { colour: texture, metal: mask('#000000', '#0000b0'), rough: mask('#00b400', '#005a00') }
}

/** Faded writing for the open pages. */
function paintPage(seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 460
  canvas.height = 600
  const c = canvas.getContext('2d')!
  const r = seeded(seed)
  c.fillStyle = '#ead7aa'
  c.fillRect(0, 0, 460, 600)
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(150,105,50,${0.04 * r()})`
    c.beginPath()
    c.ellipse(r() * 460, r() * 600, r() * 60, r() * 40, r() * 3, 0, 7)
    c.fill()
  }
  const edge = c.createLinearGradient(seed % 2 ? 460 : 0, 0, seed % 2 ? 380 : 80, 0)
  edge.addColorStop(0, 'rgba(70,40,15,0.5)')
  edge.addColorStop(1, 'rgba(70,40,15,0)')
  c.fillStyle = edge
  c.fillRect(0, 0, 460, 600)
  c.strokeStyle = 'rgba(70,42,22,0.55)'
  c.lineWidth = 2
  for (let y = 120; y < 540; y += 24) {
    let x = 60
    while (x < 390) {
      const word = 14 + r() * 42
      c.beginPath()
      c.moveTo(x, y)
      for (let q = 0; q < word; q += 5) c.lineTo(x + q, y + (r() - 0.5) * 7)
      c.stroke()
      x += word + 9
    }
  }
  c.fillStyle = 'rgba(140,47,27,0.75)'
  c.fillRect(60, 62, 150 + r() * 80, 20)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const fittings = () => {
  const k = new Kit(61)
  for (const x of [0.03, W - 0.03]) for (const z of [-L / 2 + 0.03, L / 2 - 0.03]) {
    k.box([0.075, 0.014, 0.075], [x, 0.004, z], C.brass, { rot: [0, 0, 0], cut: 0.006 })
    k.ball(0.012, [x, 0.014, z], C.brass, { detail: 1 })
  }
  for (const z of [-0.13, 0.13]) k.box([0.075, 0.012, 0.045], [W - 0.03, 0.005, z], C.brass, { cut: 0.004 })
  return k.build()
}

const paper = new THREE.MeshLambertMaterial({ color: C.cream })
const leather = new THREE.MeshLambertMaterial({ color: C.tealDark })

/** The Ledger on the desk. It opens when a game begins and while it is being read. */
export function LedgerBook() {
  const [cover, setCover] = useState<ReturnType<typeof paintCover> | null>(null)
  const pages = useMemo(() => [paintPage(3), paintPage(4)] as const, [])
  const metal = useMemo(fittings, [])
  const root = useRef<THREE.Group>(null!)
  const hinge = useRef<THREE.Group>(null!)
  const right = useRef<THREE.Mesh>(null!)
  const left = useRef<THREE.Mesh>(null!)
  const sheets = useRef<(THREE.Group | null)[]>([])
  const open = useRef(useGame.getState().phase === 'title' ? 0 : 1)

  useEffect(() => {
    // The gold letters need their typeface before they can be painted.
    void document.fonts.load("100px 'Uncial Antiqua'").finally(() => setCover(paintCover()))
  }, [])

  useFrame((_, dt) => {
    const wanted = useGame.getState().phase === 'title' ? 0 : 1
    const step = useSettings.getState().reducedMotion ? 1 : dt / 1.5
    open.current = wanted ? Math.min(1, open.current + step) : Math.max(0, open.current - step)
    const p = open.current
    const e = p * p * (3 - 2 * p)
    root.current.position.x = -W / 2 * (1 - e)
    hinge.current.rotation.z = e * Math.PI
    hinge.current.position.y = THREE.MathUtils.lerp(T - 0.006, 0.006, e)
    const leaf = T - 0.026
    right.current.scale.y = 1 - 0.45 * e
    right.current.position.y = 0.012 + (leaf * right.current.scale.y) / 2
    left.current.visible = e > 0.5
    left.current.scale.y = Math.max(0.01, 0.45 * Math.max(0, e - 0.5) * 2)
    left.current.position.y = 0.012 + (leaf * left.current.scale.y) / 2
    sheets.current.forEach((s, i) => {
      if (!s) return
      const own = THREE.MathUtils.smoothstep(p, 0.16 + i * 0.13, 0.62 + i * 0.13)
      s.rotation.z = own * (Math.PI - 0.02)
      s.position.y = 0.014 + leaf * THREE.MathUtils.lerp(1, 0.5, e) + 0.001 * i
      s.visible = own > 0.001 && own < 0.999
    })
  })

  const leaf = T - 0.026
  return (
    <group position={[BOOK.x, DESK_TOP + 0.001, BOOK.z]} rotation={[0, Math.PI / 2 + 0.045, 0]}>
      <group ref={root}>
        <mesh material={leather} position={[W / 2, 0.006, 0]} castShadow receiveShadow>
          <boxGeometry args={[W, 0.012, L]} />
        </mesh>
        <mesh material={leather} position={[-0.004, T / 2 - 0.02, 0]}>
          <boxGeometry args={[0.014, 0.06, L - 0.01]} />
        </mesh>
        <mesh ref={right} material={[paper, paper, page(pages[0]), paper, paper, paper]} position={[W / 2 - 0.012, 0.012 + leaf / 2, 0]} receiveShadow>
          <boxGeometry args={[W - 0.03, leaf, L - 0.035]} />
        </mesh>
        <mesh ref={left} material={[paper, paper, page(pages[1]), paper, paper, paper]} position={[-W / 2 + 0.012, 0.03, 0]} visible={false} receiveShadow>
          <boxGeometry args={[W - 0.03, leaf, L - 0.035]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} ref={(g) => void (sheets.current[i] = g)} visible={false}>
            <mesh position={[W / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[W - 0.03, L - 0.035]} />
              <meshLambertMaterial color="#e6d2a4" side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
        <group ref={hinge}>
          <mesh material={leather} position={[W / 2, 0, 0]} castShadow>
            <boxGeometry args={[W, 0.012, L]} />
          </mesh>
          {cover && (
            <mesh position={[W / 2, 0.0065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[W, L]} />
              <meshStandardMaterial map={cover.colour} metalnessMap={cover.metal} roughnessMap={cover.rough} metalness={1} roughness={1} />
            </mesh>
          )}
          <mesh geometry={metal} material={shiny} position={[0, 0.006, 0]} castShadow />
        </group>
        <mesh position={[W * 0.62, 0.05, L / 2 + 0.03]} rotation={[0.9, 0, 0]}>
          <planeGeometry args={[0.028, 0.12]} />
          <meshLambertMaterial color={C.wax} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

const made = new Map<THREE.Texture, THREE.Material>()
function page(texture: THREE.Texture): THREE.Material {
  let m = made.get(texture)
  if (!m) made.set(texture, (m = new THREE.MeshLambertMaterial({ map: texture })))
  return m
}
