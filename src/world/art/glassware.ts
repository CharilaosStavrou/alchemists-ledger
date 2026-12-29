/** Vessels and liquids that move or change. The ones that only stand there are part of the room. */
import * as THREE from 'three'
import type { Level } from '../quality'
import { glassMaterial, type Sort } from './surfaces'

/** Turned round an axis through a soft curve. Follows smooth_profile() and lathe() in art/kit.py. */
export function turned(points: readonly (readonly [number, number])[], sides = 40, steps = 30): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y))).getPoints(steps).map((p) => p.setX(Math.max(0, p.x))), sides)
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
  return g
}

/** What a liquid looks like in a glass: glossy, a little see-through at the rim, never flat. */
export function liquidMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.08, envMapIntensity: 0.9 })
  m.onBeforeCompile = (s) => {
    // Light goes in and comes out again: a glow from within, stronger where the body is thin.
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float thin_ = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 1.5);\n totalEmissiveRadiance += diffuseColor.rgb * (0.035 + 0.16 * thin_);')
  }
  m.customProgramCacheKey = () => 'liquid'
  return m
}

const glasses = new Map<string, THREE.Material>()
/** One glass of each sort for all vessels that move. */
export function movingGlass(level: Level, sort: Sort = 'old'): THREE.Material {
  const key = `${level}-${sort}`
  let m = glasses.get(key)
  if (!m) glasses.set(key, (m = glassMaterial(false, level, sort)))
  return m
}
