/** Small pictures and shader pieces that several effects share. Made once, in code. */
import * as THREE from 'three'

/** Cloudy noise that repeats: four layers in one picture, for smoke, steam, foam and embers. */
export const cloudy: THREE.DataTexture = (() => {
  const n = 128
  const hash = (x: number, y: number, s: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453
    return v - Math.floor(v)
  }
  const layer = (x: number, y: number, cells: number, s: number) => {
    const [fx, fy] = [(x / n) * cells, (y / n) * cells]
    const [i, j] = [Math.floor(fx), Math.floor(fy)]
    const [u, v] = [fx - i, fy - j].map((t) => t * t * (3 - 2 * t)) as [number, number]
    const at = (a: number, b: number) => hash((i + a) % cells, (j + b) % cells, s)
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
  }
  const data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      for (let c = 0; c < 4; c++) {
        const first = c < 2 ? 4 : 8
        let sum = 0
        let total = 0
        for (let o = 0; o < 4; o++) {
          sum += layer(x, y, first * 2 ** o, c * 9 + o) / 2 ** o
          total += 1 / 2 ** o
        }
        data[(y * n + x) * 4 + c] = Math.round((sum / total) * 255)
      }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
})()

/** Turns a card toward the camera. `upright` cards stand like flames, and lean a little with the view, so that from above they are not seen edge-on. */
export const CARD = /* glsl */ `
vec4 card(vec3 at, vec2 corner, vec2 size, float turn, bool upright) {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (upright) up = normalize(vec3(0.0, 1.0, 0.0) + up * 0.75);
  vec2 c = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (corner * size);
  return projectionMatrix * viewMatrix * vec4(at + right * c.x + up * c.y, 1.0);
}`

/** A tile of round bubbles of many sizes. Red is how high each one stands, green its wall, blue a number of its own. */
export const bubbly: THREE.DataTexture = (() => {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  const hash = (i: number, s: number) => {
    const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  // Large ones first. A small one settles where it still finds room.
  const placed: [x: number, y: number, r: number, own: number][] = []
  const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b))
  for (let i = 0; i < 5200; i++) {
    const r = i < 60 ? 0.045 + hash(i, 3) * 0.03 : i < 900 ? 0.017 + hash(i, 3) * 0.016 : 0.006 + hash(i, 3) * 0.007
    const [x, y] = [hash(i, 1), hash(i, 2)]
    if (placed.every(([px, py, pr]) => Math.hypot(gap(x, px), gap(y, py)) > (r + pr) * 0.93)) placed.push([x, y, r, hash(i, 4)])
  }
  for (const [x, y, r, own] of placed) {
    const reach = Math.ceil(r * n) + 1
    const [cx, cy] = [Math.round(x * n), Math.round(y * n)]
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) {
        const d = Math.hypot(cx + dx - x * n, cy + dy - y * n) / (r * n)
        if (d > 1.06) continue
        const at = (((cy + dy + n) % n) * n + ((cx + dx + n) % n)) * 4
        const high = Math.sqrt(Math.max(0, 1 - d * d))
        data[at] = Math.max(data[at]!, Math.round(255 * high * Math.min(1, 0.45 + r * 9)))
        data[at + 1] = Math.max(data[at + 1]!, Math.round(255 * Math.max(0, 1 - Math.abs(d - 0.94) / 0.16)))
        data[at + 2] = Math.round(255 * own)
        data[at + 3] = 255
      }
  }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
})()
