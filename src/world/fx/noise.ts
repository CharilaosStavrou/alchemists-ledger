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

/** Turns a card toward the camera. `upright` cards only turn round, like flames. */
export const CARD = /* glsl */ `
vec4 card(vec3 at, vec2 corner, vec2 size, float turn, bool upright) {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = upright ? vec3(0.0, 1.0, 0.0) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 c = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (corner * size);
  return projectionMatrix * viewMatrix * vec4(at + right * c.x + up * c.y, 1.0);
}`
