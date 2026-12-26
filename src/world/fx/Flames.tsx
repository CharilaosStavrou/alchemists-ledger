import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { dot } from '../materials'
import { chance, Instances } from './Instances'

/** A low-poly teardrop, base at the origin, one unit tall. */
const tongue = (() => {
  const g = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.3, 0.16],
      [0.34, 0.3],
      [0.2, 0.62],
      [0, 1],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    6,
  )
  return g
})()

const fireMaterial = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.92 })
const hot = new THREE.Color('#ffe08a')
const mid = new THREE.Color('#ff9a2e')
const low = new THREE.Color('#d8421a')

/** A fire whose size follows `power()`: 0 is out, 1 is a strong fire. */
export function Fire({ at, radius, height, count, power }: { at: [number, number, number]; radius: number; height: number; count: number; power: () => number }) {
  return (
    <Instances
      count={count}
      geometry={tongue}
      material={fireMaterial}
      coloured
      place={({ at: o, colour }, i, time) => {
        const p = power()
        if (p < 0.03) return false
        const life = (time * (0.75 + chance(i, 1) * 0.6) + chance(i, 2)) % 1
        const a = chance(i, 3) * Math.PI * 2 + Math.sin(time * 1.3 + i) * 0.3
        const r = radius * Math.sqrt(chance(i, 4)) * (1 - life * 0.55) * Math.min(1, 0.45 + p * 0.55)
        const size = height * (0.35 + 0.65 * Math.min(1.5, p)) * (1 - life) ** 0.7 * (0.5 + 0.5 * chance(i, 5)) * Math.min(1, life * 7)
        o.position.set(at[0] + Math.cos(a) * r, at[1] + life * height * 0.42 * p, at[2] + Math.sin(a) * r)
        o.scale.set(size * 0.62, size, size * 0.62)
        o.rotation.set(Math.sin(time * 5 + i) * 0.14, i, Math.cos(time * 4.2 + i * 2) * 0.14)
        const heat = life + (r / radius) * 0.35
        if (heat < 0.45) colour.lerpColors(hot, mid, heat / 0.45)
        else colour.lerpColors(mid, low, Math.min(1, (heat - 0.45) / 0.6))
        return true
      }}
    />
  )
}

const candleFlame = new THREE.MeshBasicMaterial({ color: '#ffd684', toneMapped: false })

/** All candle flames of the workshop in one draw call. */
export function CandleFlames({ at }: { at: readonly (readonly [number, number, number])[] }) {
  return (
    <Instances
      count={at.length}
      geometry={tongue}
      material={candleFlame}
      place={({ at: o }, i, time) => {
        const p = at[i]!
        const flick = 1 + Math.sin(time * 9 + i * 7) * 0.07 + Math.sin(time * 23 + i * 3) * 0.05
        o.position.set(p[0], p[1], p[2])
        o.scale.set(0.045, 0.075 * flick, 0.045)
        o.rotation.set(Math.sin(time * 3.1 + i) * 0.09, i, Math.cos(time * 2.7 + i * 5) * 0.09)
        return true
      }}
    />
  )
}

/** Soft halos around lights. One draw call, and much cheaper than a bloom pass. */
export function Glows({ spots }: { spots: readonly { at: readonly [number, number, number]; size: number; colour: string; power?: () => number }[] }) {
  const points = useRef<THREE.Points>(null!)
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap((s) => [...s.at]), 3))
    g.setAttribute('size', new THREE.Float32BufferAttribute(spots.map((s) => s.size), 1))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(spots.flatMap((s) => new THREE.Color(s.colour).toArray()), 3))
    const m = new THREE.ShaderMaterial({
      uniforms: { dot: { value: dot }, scale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float size; attribute vec3 tint; uniform float scale; varying vec3 vTint;
        void main() {
          vTint = tint;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / -p.z;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D dot; varying vec3 vTint;
        void main() { gl_FragColor = vec4(vTint * texture2D(dot, gl_PointCoord).a, 1.0); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [spots])

  useFrame(({ clock, gl, camera }) => {
    const size = geometry.getAttribute('size') as THREE.BufferAttribute
    const t = clock.elapsedTime
    spots.forEach((s, i) => size.setX(i, s.size * (s.power?.() ?? 1) * (1 + Math.sin(t * 7 + i * 4) * 0.04 + Math.sin(t * 17 + i) * 0.025)))
    size.needsUpdate = true
    material.uniforms.scale!.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />
}
