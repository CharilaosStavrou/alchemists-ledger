import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { chance } from './Instances'

/** Embers that ride the hot air and go out on the way up. Moved by the graphics card. */
export function Sparks({ at, count, power, rush, burst }: { at: [number, number, number]; count: number; power: () => number; rush: () => number; burst: () => number }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, (_, i) => chance(i, 1)), 3))
    g.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, i) => i / count), 1))
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, power: { value: 0 }, rush: { value: 0 }, burst: { value: 99 }, scale: { value: 1 }, from: { value: new THREE.Vector3(...at) } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float time, power, rush, scale, burst; uniform vec3 from; varying float vHeat;
        void main() {
          float life = fract(time * (0.28 + position.x * 0.35) + position.y);
          float a = position.z * 6.283 + life * (position.x - 0.5) * 5.0;
          float r = 0.10 + position.x * 0.26 + life * 0.10;
          vec3 p = from + vec3(cos(a) * r, 0.08 + life * (0.75 + position.y * 0.6), sin(a) * r * 0.7 - life * life * 0.35);
          p.x += sin(time * 5.0 + seed * 60.0) * 0.02 * life;
          float shown = step(seed, 0.22 * power + rush * 0.8) * step(0.08, power);
          vHeat = (1.0 - life) * shown;
          // A log that lands, or a push of air, throws up a handful at once: quick at first, then slowed by the air.
          float t = burst - seed * 0.16, lasts = 0.45 + position.x * 0.75;
          if (t > 0.0 && t < lasts && seed < 0.85) {
            float slow = (1.0 - exp(-t * 2.2)) / 2.2, b = position.y * 6.283;
            p = from + vec3(cos(b) * (0.13 + 0.62 * position.z * slow), 0.06 + (0.75 + 1.25 * position.x) * slow - t * t * 0.22, sin(b) * (0.13 + 0.5 * position.z * slow) + 0.10);
            p.x += sin(time * 9.0 + seed * 60.0) * 0.012;
            shown = 1.0; life = t / lasts; vHeat = 1.0 - life * life;
          }
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.2, 0.0055 * (1.0 - life * 0.6) * scale / -view.z) * shown;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: 'varying float vHeat; void main() { if (vHeat <= 0.0) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.2), vHeat) * 5.0 * vHeat * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0); }',
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [at, count])
  useFrame(({ clock, gl, camera }) => {
    const u = material.uniforms
    u.time!.value = clock.elapsedTime
    u.power!.value = power()
    u.rush!.value = rush()
    u.burst!.value = burst()
    u.scale!.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
}
