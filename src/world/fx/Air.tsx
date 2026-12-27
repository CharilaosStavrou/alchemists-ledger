import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { chance } from './Instances'

type V3 = readonly [number, number, number]
/** The two windows: their middle, the two edges that span them, and the way their light falls. */
const WINDOWS: readonly { at: V3; across: V3; down: V3; reach: V3 }[] = [
  { at: [2.12, 1.74, -3.05], across: [0.56, 0, 0], down: [0, -0.8, 0], reach: [-0.35, -1.35, 2.3] },
  { at: [-3.8, 1.86, 1.97], across: [0, 0, 1.08], down: [0, -0.92, 0], reach: [2.5, -1.5, -0.35] },
]

const vectors = (key: 'at' | 'across' | 'down' | 'reach') => ({ value: WINDOWS.map((w) => new THREE.Vector3(...w[key])) })

/** Fine dust, seen only where the cool light of the window passes. */
export function DustMotes({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const at: number[] = []
    const seed: number[] = []
    const which: number[] = []
    for (let i = 0; i < count; i++) {
      at.push(chance(i, 1), chance(i, 2), chance(i, 3))
      seed.push(chance(i, 4))
      which.push(i % 5 < 2 ? 0 : 1)
    }
    g.setAttribute('which', new THREE.Float32BufferAttribute(which, 1))
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1))
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, scale: { value: 1 }, from: vectors('at'), across: vectors('across'), down: vectors('down'), reach: vectors('reach') },
      vertexShader: /* glsl */ `
        attribute float seed, which; uniform float time, scale; uniform vec3 from[2], across[2], down[2], reach[2]; varying float vBright;
        void main() {
          float along = fract(position.z + time * 0.006 * (0.4 + seed));
          int w = int(which + 0.5);
          vec3 p = from[w] + reach[w] * along + (across[w] * (position.x - 0.5) + down[w] * (position.y - 0.5)) * (1.0 + along * 0.35);
          p += vec3(sin(time * 0.21 + seed * 40.0), sin(time * 0.17 + seed * 70.0) - 0.4, cos(time * 0.19 + seed * 50.0)) * 0.07;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          vBright = sin(along * 3.1416) * (0.5 + 0.5 * sin(time * (0.4 + seed) + seed * 90.0)) * smoothstep(0.5, 1.2, -view.z);
          gl_PointSize = max(1.0, (0.0012 + seed * 0.0014) * scale / -view.z);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `varying float vBright; void main() { gl_FragColor = vec4(vec3(0.55, 0.72, 1.0) * vBright * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * 0.2, 1.0); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [count])
  useFrame(({ clock, gl, camera }) => {
    material.uniforms.time!.value = clock.elapsedTime
    material.uniforms.scale!.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

/** The pale beams that the dusk throws into the room. */
export function WindowLight() {
  const { beam, material } = useMemo(() => {
    const positions: number[] = []
    const uv: number[] = []
    // Thin sheets, one behind the other: bright at the window, gone before the floor.
    const sheets = (corner: THREE.Vector3, across: THREE.Vector3, down: THREE.Vector3, reach: THREE.Vector3, n: number) => {
      const p = new THREE.Vector3()
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) / n
        const run = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const
        for (const [a, b] of run) {
          p.copy(corner).addScaledVector(across, s).addScaledVector(down, a).addScaledVector(reach, b)
          if (b) p.addScaledVector(across, (s - 0.5) * 0.3)
          positions.push(p.x, p.y, p.z)
          uv.push(a, b)
        }
      }
    }
    for (const w of WINDOWS) {
      const [at, across, down, reach] = [w.at, w.across, w.down, w.reach].map((q) => new THREE.Vector3(...q)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
      sheets(at.addScaledVector(across, -0.5).addScaledVector(down, -0.5), across, down, reach, 7)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 v; varying float near; void main() { v = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); near = smoothstep(0.3, 1.4, -p.z); gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */ `varying vec2 v; varying float near; void main() {
        // At a smoothed edge v runs a little past 1, and a power of a negative number is no number at all on most graphics cards.
        vec2 u = clamp(v, 0.0, 1.0);
        float k = smoothstep(0.0, 0.18, u.x) * smoothstep(1.0, 0.82, u.x) * pow(1.0 - u.y, 1.8) * smoothstep(0.0, 0.16, u.y) * near; gl_FragColor = vec4(vec3(0.26, 0.42, 0.78) * k * 0.030, 1.0); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    return { beam: g, material: m }
  }, [])
  return <mesh geometry={beam} material={material} frustumCulled={false} renderOrder={7} />
}
