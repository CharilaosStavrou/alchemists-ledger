import * as THREE from 'three'
import { glassMaterial } from './art/surfaces'

/** Wood, stone, cloth: nearly everything. Colour comes from the vertices. */
export const matte = new THREE.MeshLambertMaterial({ vertexColors: true, color: '#a39c96' })
// The furniture of Phase 1 has no baked light yet. This keeps its stations readable until it is replaced.
matte.onBeforeCompile = (s) => {
  // Its colours are held back as well, so it does not shout beside the new corner.
  s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))), diffuseColor.rgb, 0.5);\n totalEmissiveRadiance += diffuseColor.rgb * vec3(0.105, 0.088, 0.072);')
}

/** Metal and glazed things that should catch a highlight. */
export const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.65 })

export const glass = glassMaterial(false, 'high')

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
