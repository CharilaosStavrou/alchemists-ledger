/**
 * What lies outside, far away: hills, fields, and a village in the valley. Painted once, in code, as a ring round the
 * whole horizon, so that it can stand behind a window now and behind the village square later.
 */
import * as THREE from 'three'
import { seeded } from '../models/random'

const [W, H] = [4096, 384]
/** Degrees above the horizon at the top and the bottom of the picture. */
export const REACH = { top: 16, bottom: -12 }

const xOf = (azimuth: number) => (azimuth / 360 + 0.5) * W
const yOf = (up: number) => ((REACH.top - up) / (REACH.top - REACH.bottom)) * H
const [PX, PY] = [W / 360, H / (REACH.top - REACH.bottom)]

type Pen = CanvasRenderingContext2D
const sheet = (): Pen => {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  return canvas.getContext('2d', { willReadFrequently: true })!
}
type Paint = readonly [number, number, number]
const rgb = (paint: Paint | number, k = 1) => `rgb(${(typeof paint === 'number' ? [paint, paint, paint] : paint).map((v) => Math.round(Math.max(0, Math.min(255, v * k)))).join(' ')})`

/** A ridge that closes on itself: height in degrees at each step round the horizon. */
function ridge(r: () => number, base: number, high: number, rough: number): (azimuth: number) => number {
  const waves = Array.from({ length: 14 }, (_, i) => ({ n: 2 + Math.round(i * 2.3 + r() * 2), a: high / (1 + i * rough), p: r() * 6.28 }))
  return (azimuth) => base + waves.reduce((sum, w) => sum + Math.sin((azimuth / 57.3) * w.n + w.p) * w.a, 0)
}

export interface Valley {
  /** Colour by daylight, and how much of the view it covers. */
  land: THREE.CanvasTexture
  /** Red: far mountains. Green: how far away the land is. Blue: lit windows. */
  marks: THREE.DataTexture
}

let made: Valley | null = null
export const valley = (): Valley => (made ??= paint())

function paint(): Valley {
  const r = seeded(41)
  const between = (a: number, b: number) => a + (b - a) * r()
  const [land, far, away, lights] = [sheet(), sheet(), sheet(), sheet()]
  const both = (draw: (c: Pen) => void, colour: string, distance: number) => {
    land.fillStyle = colour
    draw(land)
    away.fillStyle = rgb(255, distance)
    draw(away)
  }
  const strip = (line: (a: number) => number, step = 2) => (c: Pen) => {
    c.beginPath()
    c.moveTo(0, H)
    for (let x = 0; x <= W; x += step) c.lineTo(x, yOf(line((x / W - 0.5) * 360)))
    c.lineTo(W, H)
    c.fill()
  }

  // Mountains, a day's ride away.
  far.fillStyle = '#fff'
  strip(ridge(r, 3.4, 1.5, 0.55))(far)

  // Wooded hills, each nearer one darker and greener.
  for (const [base, high, distance, colour] of [[1.5, 0.95, 0.78, [96, 112, 92]], [0.2, 0.8, 0.6, [84, 104, 70]], [-1.1, 0.5, 0.42, [92, 112, 62]]] as const) {
    const line = ridge(r, base, high, 0.5)
    const tops = ridge(r, 0, 0.05, 0.02)
    both(strip((a) => line(a) + Math.abs(Math.sin(a * 9.7)) * 0.10 + Math.abs(tops(a * 7)) * 0.7), rgb(colour), distance)
    // Clumps of trees give the slopes a grain: each with a dark foot and a crown in the light. What lies higher is painted first.
    const slope = ridge(r, 0, 1, 0.3)
    const clumps = Array.from({ length: 2600 }, () => [between(-180, 180), between(-0.02, 1.5), between(0.05, 0.15)] as const).sort((a, b) => a[1] - b[1])
    for (const [a, down, size] of clumps) {
      const [x, y] = [xOf(a), yOf(line(a) - down)]
      // Where the hill turns away from the light, the wood is darker.
      const k = between(0.84, 1.12) * (1 + 0.16 * Math.tanh(slope(a * 1.7 + down * 6)))
      both((c) => { c.beginPath(); c.ellipse(x, y, size * PX * 1.6, size * PY, 0, 0, 7); c.fill() }, rgb(colour, k * 0.70), distance)
      land.fillStyle = rgb(colour, k * 1.08)
      land.beginPath()
      land.ellipse(x - size * PX * 0.25, y - size * PY * 0.34, size * PX * 1.15, size * PY * 0.62, 0, 0, 7)
      land.fill()
    }
  }

  // The valley floor: strips of field, ploughed, sown and left alone, narrower the farther they are.
  const floor = ridge(r, -2.1, 0.12, 0.6)
  both(strip(floor), rgb([118, 122, 66]), 0.3)
  const crops = [[132, 126, 64], [104, 118, 58], [150, 134, 84], [116, 98, 66], [96, 112, 60], [138, 140, 78]] as const
  for (let i = 0; i < 420; i++) {
    const depth = r() ** 1.6
    const up = -2.3 - depth * 9
    const a = between(-180, 180)
    const [wide, tall, slant] = [between(2, 5) * (0.7 + depth * 2.4), between(0.10, 0.18) * (1 + depth * 7), between(-1, 1) * (1 + depth * 2)]
    both((c) => {
      c.beginPath()
      c.moveTo(xOf(a), yOf(up)); c.lineTo(xOf(a + wide), yOf(up + 0.03)); c.lineTo(xOf(a + wide + slant), yOf(up - tall)); c.lineTo(xOf(a + slant), yOf(up - tall - 0.03))
      c.fill()
    }, rgb(crops[Math.floor(r() * crops.length)]!, between(0.82, 1.08)), 0.32 - depth * 0.3)
    // Furrows in some of them, and a hedge along the far side of most.
    if (r() < 0.5) {
      land.lineWidth = Math.max(0.5, 0.012 * PY * (1 + depth * 5))
      land.strokeStyle = `rgb(60 52 28 / ${0.10 + depth * 0.14})`
      land.beginPath()
      for (let n = 1, rows = Math.round(wide * 2.2); n < rows; n++) {
        land.moveTo(xOf(a + (wide * n) / rows), yOf(up + 0.02))
        land.lineTo(xOf(a + (wide * n) / rows + slant), yOf(up - tall))
      }
      land.stroke()
    }
    for (let n = 0, bushes = r() < 0.75 ? Math.round(wide * 5) : 0; n < bushes; n++) {
      const [x, s] = [xOf(a + (wide * (n + r())) / bushes), between(0.05, 0.10) * PY * (1 + depth * 3.2)]
      const y = yOf(up + 0.02)
      both((c) => { c.beginPath(); c.ellipse(x, y - s * 0.4, s * 1.3, s, 0, 0, 7); c.fill() }, rgb([58, 72, 36], between(0.8, 1.1)), 0.30 - depth * 0.28)
      land.fillStyle = rgb([98, 112, 56], between(0.85, 1.1))
      land.beginPath()
      land.ellipse(x - s * 0.2, y - s * 0.8, s * 0.85, s * 0.5, 0, 0, 7)
      land.fill()
    }
  }

  const tree = (a: number, up: number, size: number, distance: number, pine = false) => {
    const [x, y, s] = [xOf(a), yOf(up), size * PY]
    both((c) => c.fillRect(x - s * 0.04, y - s * 0.4, s * 0.08, s * 0.42), rgb([70, 54, 38]), distance)
    const leaf: Paint = pine ? [52, 72, 48] : [84, 100, 50]
    for (let i = 0; i < (pine ? 5 : 26); i++) {
      if (pine) both((c) => { c.beginPath(); c.moveTo(x, y - s * (0.45 + i * 0.13)); c.lineTo(x - s * (0.26 - i * 0.045), y - s * (0.12 + i * 0.14)); c.lineTo(x + s * (0.26 - i * 0.045), y - s * (0.12 + i * 0.14)); c.fill() }, rgb(leaf, 0.8 + i * 0.07), distance)
      else {
        // From below upward, and lighter the higher: so the crown is round.
        const high = i / 25
        const [bx, by, size] = [x + between(-0.30, 0.30) * s * (1 - high * 0.45), y - s * (0.38 + high * 0.52 + between(-0.04, 0.04)), s * between(0.09, 0.17)]
        both((c) => { c.beginPath(); c.arc(bx, by, size, 0, 7); c.fill() }, rgb(leaf, 0.56 + high * 0.72 + between(-0.08, 0.08)), distance)
      }
    }
  }

  const window_ = (x: number, y: number, w: number, h: number, strong: number) => {
    lights.fillStyle = rgb(255, strong)
    lights.fillRect(x - w / 2, y - h / 2, w, h)
    land.fillStyle = rgb([48, 40, 34])
    land.fillRect(x - w / 2, y - h / 2, w, h)
  }

  /** A house seen from the side, or its gable end: plaster between dark timber, under a steep roof. */
  const house = (a: number, up: number, size: number, distance: number, lit: number) => {
    const [x, y, s] = [xOf(a), yOf(up), size * PY]
    const [w, h, roof] = [s * between(1.05, 1.6), s * between(0.44, 0.56), s * between(0.55, 0.8)]
    const gable = r() < 0.4
    const wall = between(0.84, 1.04)
    both((c) => c.fillRect(x - w / 2, y - h, w, h), rgb([188, 170, 136], wall), distance)
    land.fillStyle = rgb([88, 66, 46])
    for (let i = 0; i <= 4; i++) land.fillRect(x - w / 2 + (w * i) / 4 - s * 0.018, y - h, s * 0.036, h)
    land.fillRect(x - w / 2, y - h * 0.52, w, s * 0.03)
    const straw: Paint = r() < 0.6 ? [128, 104, 68] : [122, 76, 56]
    const over = s * 0.09
    both((c) => {
      c.beginPath()
      c.moveTo(x - w / 2 - over, y - h + over)
      if (gable) c.lineTo(x, y - h - roof)
      else { c.lineTo(x - w / 2 + s * 0.12, y - h - roof * 0.8); c.lineTo(x + w / 2 - s * 0.12, y - h - roof * 0.8) }
      c.lineTo(x + w / 2 + over, y - h + over)
      c.fill()
    }, rgb(straw, between(0.8, 1.08)), distance)
    // The eaves throw a shadow on the wall, and the ridge catches the light.
    land.fillStyle = 'rgb(30 24 20 / 0.34)'
    land.fillRect(x - w / 2, y - h + over * 0.4, w, h * 0.16)
    if (!gable) {
      land.fillStyle = 'rgb(255 240 210 / 0.16)'
      land.fillRect(x - w / 2 + s * 0.10, y - h - roof * 0.8, w - s * 0.2, roof * 0.16)
    }
    both((c) => c.fillRect(x + w * between(-0.3, 0.3), y - h - roof * 1.12, s * 0.11, roof * 0.6), rgb([126, 116, 104]), distance)
    for (let i = 0; i < 2; i++) window_(x + (i - 0.5) * w * 0.46, y - h * 0.62, s * 0.13, s * 0.15, r() < lit ? between(0.65, 1) : 0)
  }

  const church = (a: number, up: number, size: number, distance: number) => {
    const [x, y, s] = [xOf(a), yOf(up), size * PY]
    both((c) => c.fillRect(x - s * 0.1, y - s * 0.52, s * 0.98, s * 0.52), rgb([156, 150, 138]), distance)
    both((c) => { c.beginPath(); c.moveTo(x - s * 0.12, y - s * 0.5); c.lineTo(x + s * 0.05, y - s * 0.94); c.lineTo(x + s * 0.80, y - s * 0.94); c.lineTo(x + s * 0.93, y - s * 0.5); c.fill() }, rgb([104, 92, 82]), distance)
    both((c) => c.fillRect(x - s * 0.36, y - s * 1.15, s * 0.36, s * 1.15), rgb([166, 160, 146]), distance)
    both((c) => { c.beginPath(); c.moveTo(x - s * 0.41, y - s * 1.13); c.lineTo(x - s * 0.18, y - s * 1.92); c.lineTo(x + s * 0.05, y - s * 1.13); c.fill() }, rgb([92, 84, 80]), distance)
    window_(x - s * 0.18, y - s * 0.98, s * 0.10, s * 0.15, 0)
    for (let i = 0; i < 4; i++) window_(x + s * (0.12 + i * 0.2), y - s * 0.28, s * 0.075, s * 0.24, 0.45)
  }

  // The village lies to the west, below the big window, with its church in the middle. A few farms lie to the north and all round.
  for (let i = 0; i < 90; i++) tree(between(-180, 180), between(-3.1, -2.3), between(0.7, 1.4), 0.26, r() < 0.4)
  for (let i = 0; i < 22; i++) house(-90 + between(-26, 26), between(-3.5, -2.9), between(1.1, 1.5), 0.24, 0.42)
  church(-97, -3.45, 2.1, 0.22)
  for (let i = 0; i < 17; i++) house(-90 + between(-30, 30), between(-4.6, -3.7), between(1.6, 2.1), 0.17, 0.5)
  for (let i = 0; i < 46; i++) tree(-90 + between(-60, 60), between(-5.2, -3.6), between(1.3, 2.3), 0.14, r() < 0.25)
  for (const a of [-14, 3, 17, 52, 118, 160, -160]) { house(a, -3.6, 1.7, 0.2, 0.9); house(a + 1.7, -3.8, 1.35, 0.2, 0.3); tree(a - 1.6, -3.7, 2.1, 0.18); tree(a + 3.4, -3.9, 1.8, 0.18) }
  for (let i = 0; i < 80; i++) tree(between(-180, 180), between(-8.5, -5.2), between(2.2, 3.7), 0.06, r() < 0.3)
  // The road down to the village.
  land.strokeStyle = rgb([158, 138, 104])
  land.lineCap = 'round'
  for (const [w, k] of [[0.62, 0.92], [0.40, 1.05]] as const) {
    land.beginPath()
    land.moveTo(xOf(-84), H + 6)
    land.bezierCurveTo(xOf(-70), yOf(-8.5), xOf(-104), yOf(-6.4), xOf(-93), yOf(-4.2))
    land.strokeStyle = rgb([158, 138, 104], k)
    land.lineWidth = w * PY
    land.stroke()
  }

  // Nothing out there is one even colour. Fine grain, and larger patches that lie flat on the ground, the flatter the farther.
  const picture = land.getImageData(0, 0, W, H)
  const grain = (x: number, y: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const patch = (x: number, y: number, n: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number]
    const at = (p: number, q: number) => grain((((i + p) % n) + n) % n, j + q)
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      if (!picture.data[i + 3]) continue
      const k = 1 + (patch(x / 16, y / 5, W / 16) - 0.5) * 0.20 + (patch(x / 64, y / 14, W / 64) - 0.5) * 0.22 + (grain(x, y) - 0.5) * 0.10
      for (let c = 0; c < 3; c++) picture.data[i + c] = picture.data[i + c]! * k
    }
  land.putImageData(picture, 0, 0)

  const read = (c: Pen) => c.getImageData(0, 0, W, H).data
  const [m, d, l] = [read(far), read(away), read(lights)]
  const marks = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [from, to] = [(y * W + x) * 4, ((H - 1 - y) * W + x) * 4]
      marks[to] = m[from + 3]!
      marks[to + 1] = d[from]!
      marks[to + 2] = l[from + 3]! > 0 ? l[from]! : 0
      marks[to + 3] = 255
    }
  const dress = <T extends THREE.Texture>(t: T): T => {
    t.wrapS = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.needsUpdate = true
    return t
  }
  const colour = dress(new THREE.CanvasTexture(land.canvas))
  colour.colorSpace = THREE.SRGBColorSpace
  return { land: colour, marks: dress(new THREE.DataTexture(marks, W, H)) }
}
