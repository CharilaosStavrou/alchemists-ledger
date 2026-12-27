import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { art } from '../art/load'
import { ROOM } from '../layout'
import { WINDOW } from '../models/room'
import { chance } from './Instances'

/** The small window beside the hearth, and the way its light falls. */
const NORTH = { x: 2.12, y: 1.74, z: -4.3, width: 0.56, height: 0.8, reach: [-0.35, -1.35, 2.3] } as const

/** Fine dust, seen only where the cool light of the window passes. */
export function DustMotes({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const at: number[] = []
    const seed: number[] = []
    for (let i = 0; i < count; i++) {
      at.push(chance(i, 1), chance(i, 2), chance(i, 3))
      seed.push(chance(i, 4))
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1))
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, scale: { value: 1 }, from: { value: new THREE.Vector3(NORTH.x, NORTH.y, NORTH.z) }, size: { value: new THREE.Vector2(NORTH.width, NORTH.height) }, reach: { value: new THREE.Vector3(...NORTH.reach) } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float time, scale; uniform vec3 from, reach; uniform vec2 size; varying float vBright;
        void main() {
          float along = fract(position.z + time * 0.006 * (0.4 + seed));
          vec3 p = from + reach * along + vec3((position.x - 0.5) * size.x, (position.y - 0.5) * size.y, 0.0) * (1.0 + along * 0.35);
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

/** The dusk outside, and the pale beam it throws past the hearth. */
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
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
    sheets(v(NORTH.x - NORTH.width / 2, NORTH.y + NORTH.height / 2, NORTH.z), v(NORTH.width, 0, 0), v(0, -NORTH.height, 0), v(...NORTH.reach), 7)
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
  return (
    <>
      <mesh position={[ROOM.minX - 0.12, WINDOW.y, WINDOW.z]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[WINDOW.width, WINDOW.height]} />
        <meshBasicMaterial map={art().pictures['dusk.colour']!} color="#c9d4ee" />
      </mesh>
      <mesh geometry={beam} material={material} frustumCulled={false} renderOrder={7} />
    </>
  )
}
