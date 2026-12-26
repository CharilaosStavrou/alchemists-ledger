import * as THREE from 'three'

/** Wood, stone, cloth: nearly everything. Colour comes from the vertices. */
export const matte = new THREE.MeshLambertMaterial({ vertexColors: true })

/** Metal and glazed things that should catch a highlight. */
export const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.65 })

export const glass = new THREE.MeshStandardMaterial({
  color: '#cfe3dc',
  transparent: true,
  opacity: 0.26,
  roughness: 0.08,
  metalness: 0.1,
  side: THREE.DoubleSide,
  depthWrite: false,
})

/** A soft round spot, for glows. */
function softDot(): THREE.Texture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.42)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.1)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

export const dot = softDot()

/** A tiny warm room for metal and glass to reflect. Made in code, once. */
export function warmReflections(gl: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene()
  const add = (hex: string, power: number, size: [number, number, number], at: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(...at)
    scene.add(m)
  }
  add('#4a3220', 0.55, [20, 20, 20], [0, 0, 0])
  add('#ff9a48', 9, [4, 2.4, 0.2], [0, -1, -8])
  add('#ffe2b0', 7, [0.2, 3, 3], [-8, 2, 3])
  add('#ffc67a', 5, [1.6, 0.2, 1.6], [0, 7, 1])
  const maker = new THREE.PMREMGenerator(gl)
  const texture = maker.fromScene(scene, 0.03).texture
  maker.dispose()
  return texture
}
