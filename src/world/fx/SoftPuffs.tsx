import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { dot } from '../materials'

export interface Puff {
  at: THREE.Vector3
  /** Width in metres. */
  size: number
  alpha: number
}

/** Soft round clouds for steam. One draw call. */
export function SoftPuffs({ count, colour, place }: { count: number; colour: string; place: (p: Puff, i: number, time: number) => boolean }) {
  const latest = useRef(place)
  latest.current = place
  const { geometry, material, puff } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage))
    const m = new THREE.ShaderMaterial({
      uniforms: { dot: { value: dot }, scale: { value: 1 }, tint: { value: new THREE.Color(colour) } },
      vertexShader: /* glsl */ `
        attribute float size; attribute float alpha; uniform float scale; varying float vAlpha;
        void main() {
          vAlpha = alpha;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / -p.z;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D dot; uniform vec3 tint; varying float vAlpha;
        void main() { gl_FragColor = vec4(tint, texture2D(dot, gl_PointCoord).a * vAlpha); }`,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m, puff: { at: new THREE.Vector3(), size: 0, alpha: 0 } }
  }, [count, colour])

  useFrame(({ clock, gl, camera }) => {
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    const size = geometry.getAttribute('size') as THREE.BufferAttribute
    const alpha = geometry.getAttribute('alpha') as THREE.BufferAttribute
    let shown = 0
    for (let i = 0; i < count; i++) {
      if (!latest.current(puff, i, clock.elapsedTime)) continue
      position.setXYZ(shown, puff.at.x, puff.at.y, puff.at.z)
      size.setX(shown, puff.size)
      alpha.setX(shown, puff.alpha)
      shown++
    }
    geometry.setDrawRange(0, shown)
    position.needsUpdate = size.needsUpdate = alpha.needsUpdate = true
    material.uniforms.scale!.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />
}
