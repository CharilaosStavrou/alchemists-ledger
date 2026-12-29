/**
 * Finds out which pieces of the village can be seen from where. Only loaded with ?sight in the address, by scripts/sight.mjs, which
 * keeps the answer in src/world/square/sight.json. From every place where the camera can be, it looks round in all six directions,
 * and writes down whose colour it finds. Leaves hide nothing, because one can look through them, and doors are open.
 */
import * as THREE from 'three'
import { meshesOf } from './world/art/Room'
import { art } from './world/art/load'
import { useLoading } from './world/art/progress'
import { isFree } from './world/navigation'
import { OUTSIDE } from './world/square/walk'
import { CELL, GRID, HEIGHTS } from './world/square/sight'

const SIDE = 128
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]] as const

/** Every piece as High draws it, but in the version for being seen across the square, where there is one: it covers the same. */
function pieces(): { name: string; mesh: THREE.Mesh }[] {
  const { scene } = useLoading.getState().village!
  const plain = new Map(meshesOf(scene, 'far').map((p) => [p.name, p.mesh]))
  return meshesOf(scene, 'high').filter(({ name }) => !name.startsWith('loose/')).map(({ name, mesh }) => ({ name, mesh: plain.get(name) ?? mesh }))
}

interface Place {
  at: [number, number, number]
  /** Which corner of the grid it is. */
  key: [number, number, number]
}
/** Where the camera can be: behind somebody who stands somewhere, and not inside a wall. */
function places(): Place[] {
  const out: Place[] = []
  const { camera } = OUTSIDE
  const free: [number, number][] = []
  for (let x = OUTSIDE.bounds.minX; x <= OUTSIDE.bounds.maxX; x += 0.5) for (let z = OUTSIDE.bounds.minZ; z <= OUTSIDE.bounds.maxZ; z += 0.5) if (isFree(x, z, OUTSIDE)) free.push([x, z])
  for (let i = 0; i <= GRID.nx; i++)
    for (let k = 0; k <= GRID.nz; k++) {
      const [x, z] = [GRID.x0 + i * CELL, GRID.z0 + k * CELL]
      if (!free.some(([a, b]) => Math.hypot(a - x, b - z) < 3.4)) continue
      HEIGHTS.forEach((y, h) => { if (!camera.solid.some((o) => Math.abs(x - o.x) < o.w / 2 - 0.05 && Math.abs(z - o.z) < o.d / 2 - 0.05 && y > o.y0 && y < o.y1)) out.push({ at: [x, y, z], key: [i, k, h] }) })
    }
  return out
}

let kit: { scene: THREE.Scene; target: THREE.WebGLRenderTarget; eye: THREE.PerspectiveCamera; names: string[]; at: Place[] } | null = null
function prepare(): NonNullable<typeof kit> {
  const scene = new THREE.Scene()
  const list = pieces()
  const colour = new THREE.Color()
  const leaves = art().pictures['greens.colour']!
  list.forEach(({ name, mesh }, i) => {
    const green = name.startsWith('greens')
    colour.setRGB((((i + 1) % 16) + 0.5) / 16, (((i + 1) >> 4) + 0.5) / 32, 1, THREE.LinearSRGBColorSpace)
    const material = new THREE.ShaderMaterial({
      uniforms: { colour: { value: colour.clone() }, map: { value: leaves } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 colour; uniform sampler2D map; varying vec2 v; void main() { ${green ? 'if (texture2D(map, v).a < 0.4) discard;' : ''} gl_FragColor = vec4(colour, 1.0); }`,
      side: green ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: !green,
    })
    const m = new THREE.Mesh(mesh.geometry, material)
    m.matrixAutoUpdate = false
    m.matrix.copy(mesh.matrixWorld)
    m.renderOrder = green ? 1 : 0
    const ball = mesh.userData.ball as number[] | undefined
    if (ball) mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(ball[0], ball[1], ball[2]), ball[3])
    scene.add(m)
  })
  scene.updateMatrixWorld(true)
  return { scene, target: new THREE.WebGLRenderTarget(SIDE * 6, SIDE, { generateMipmaps: false }), eye: new THREE.PerspectiveCamera(90.5, 1, 0.05, 180), names: list.map((p) => p.name), at: places() }
}

/** Looks round from some of the places, and says for each what it saw. */
function look(gl: THREE.WebGLRenderer, from: number, count: number): { of: number; names: string[]; seen: { key: [number, number, number]; pieces: number[] }[] } {
  kit ??= prepare()
  const { scene, target, eye, names, at } = kit
  const data = new Uint8Array(SIDE * 6 * SIDE * 4)
  const before = { target: gl.getRenderTarget(), clear: gl.autoClear }
  const seen = at.slice(from, from + count).map(({ at: [x, y, z], key }) => {
    gl.setRenderTarget(target)
    gl.setClearColor(0x000000, 0)
    target.scissorTest = false
    target.viewport.set(0, 0, SIDE * 6, SIDE)
    gl.clear()
    gl.autoClear = false
    WAYS.forEach(([a, b, c], i) => {
      target.viewport.set(i * SIDE, 0, SIDE, SIDE)
      gl.setRenderTarget(target)
      eye.position.set(x, y, z)
      eye.up.set(0, b ? 0 : 1, b ? 1 : 0)
      eye.lookAt(x + a, y + b, z + c)
      eye.updateMatrixWorld()
      gl.render(scene, eye)
    })
    target.viewport.set(0, 0, SIDE * 6, SIDE)
    gl.readRenderTargetPixels(target, 0, 0, SIDE * 6, SIDE, data)
    const found = new Set<number>()
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) found.add((data[i]! >> 4) + ((data[i + 1]! >> 3) << 4) - 1)
    return { key, pieces: [...found].filter((i) => i >= 0 && i < names.length) }
  })
  gl.setRenderTarget(before.target)
  gl.autoClear = before.clear
  return { of: at.length, names, seen }
}
Object.assign(window, { ledgerLook: look })
