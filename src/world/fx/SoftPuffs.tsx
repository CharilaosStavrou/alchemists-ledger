import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CARD, cloudy } from './noise'

export interface Puff {
  at: THREE.Vector3
  /** Width in metres. */
  size: number
  alpha: number
}

const card = new THREE.PlaneGeometry(1, 1)

/** Steam and smoke: torn, turning wisps instead of round dots. One draw call. */
export function SoftPuffs({ count, colour, place }: { count: number; colour: string; place: (p: Puff, i: number, time: number) => boolean }) {
  const latest = useRef(place)
  latest.current = place
  const { geometry, material, puff } = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry()
    g.index = card.index
    g.setAttribute('position', card.getAttribute('position'))
    g.setAttribute('uv', card.getAttribute('uv'))
    g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('extra', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const m = new THREE.ShaderMaterial({
      uniforms: { cloudy: { value: cloudy }, tint: { value: new THREE.Color(colour) }, time: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 place, extra; uniform float time; varying vec2 vUv; varying float vAlpha, vSeed;
        ${CARD}
        void main() {
          vUv = uv; vAlpha = extra.y; vSeed = extra.z;
          float way = mod(extra.z, 2.0) < 1.0 ? 1.0 : -1.0;
          gl_Position = card(place, position.xy, vec2(extra.x), extra.z * 2.4 + time * 0.25 * way, false);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D cloudy; uniform vec3 tint; uniform float time; varying vec2 vUv; varying float vAlpha, vSeed;
        void main() {
          float far = length(vUv - 0.5) * 2.0;
          vec2 u = vUv * 0.42 + vec2(vSeed * 0.37, vSeed * 0.61);
          float n = texture2D(cloudy, u + vec2(0.0, time * 0.013)).r * 0.6 + texture2D(cloudy, u * 2.1 - vec2(time * 0.02, 0.0)).b * 0.4;
          float body = smoothstep(0.30, 0.78, n + (1.0 - far) * 0.55 - 0.32) * smoothstep(1.0, 0.35, far);
          gl_FragColor = vec4(tint, body * vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m, puff: { at: new THREE.Vector3(), size: 0, alpha: 0 } }
  }, [count, colour])

  useFrame(({ clock }) => {
    const places = geometry.getAttribute('place') as THREE.InstancedBufferAttribute
    const extra = geometry.getAttribute('extra') as THREE.InstancedBufferAttribute
    let shown = 0
    for (let i = 0; i < count; i++) {
      if (!latest.current(puff, i, clock.elapsedTime)) continue
      places.setXYZ(shown, puff.at.x, puff.at.y, puff.at.z)
      extra.setXYZ(shown, puff.size, puff.alpha, i)
      shown++
    }
    geometry.instanceCount = shown
    places.needsUpdate = extra.needsUpdate = true
    material.uniforms.time!.value = clock.elapsedTime
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />
}
