/** The glass on Tobias's pipe: it glows, grows when he blows, and gets long when it hangs. How large and how hot it is comes from gobOf() in tobias/mind.ts. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Doing } from './acts'
import { openAir } from './outdoor'

/** What he makes today, one after the other: sea green, honey, a blue that he is not content with, and plain. */
const TINTS = [[0.10, 0.42, 0.24], [0.72, 0.36, 0.05], [0.10, 0.24, 0.52], [0.52, 0.62, 0.50]] as const

export function Gather({ doing }: { doing: Doing }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 28, 22).rotateX(Math.PI / 2)
    const m = new THREE.ShaderMaterial({
      uniforms: { ...openAir, size: { value: 0 }, drawn: { value: 0 }, heat: { value: 0 }, turned: { value: 0 }, down: { value: new THREE.Vector3(0, -1, 0) }, tint: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `
        uniform float size, drawn, turned; uniform vec3 down; varying vec3 vFacing, vPlace; varying float vAlong;
        void main() {
          // z runs from the pipe to the tip. Round when it is small, then like a pear, then like a bottle.
          float r = 0.014 + 0.066 * size, t = position.z * 0.5 + 0.5, long_ = r * (2.0 + 2.2 * drawn);
          float neck = mix(1.0, smoothstep(-0.10, 0.55, t), 0.35 + 0.45 * drawn), belly = 1.0 - 0.22 * drawn;
          vec3 p = vec3(position.xy * r * neck * belly, t * long_ - 0.008);
          // Hot glass is never quite even, and hangs a little.
          float a = atan(position.y, position.x) + turned; p.xy *= 1.0 + 0.035 * sin(a * 2.0) * t;
          p += down * t * t * long_ * 0.10;
          vec3 n = normalize(vec3(position.xy / max(neck * belly, 0.3), position.z / (1.0 + 0.9 * drawn)));
          vec4 world = modelMatrix * vec4(p, 1.0); vPlace = world.xyz; vFacing = mat3(modelMatrix) * n; vAlong = t;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 skyTop, skySide, furnaceLight, tint; uniform float heat; varying vec3 vFacing, vPlace; varying float vAlong;
        void main() {
          vec3 eye = normalize(cameraPosition - vPlace), n = normalize(vFacing); n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
          float nv = clamp(dot(n, eye), 0.0, 1.0), edge = pow(max(1.0 - nv, 0.0), 1.5), h = clamp(heat * (0.72 + 0.34 * vAlong), 0.0, 1.0);
          vec3 r = reflect(-eye, n), sky = mix(skySide, skyTop, clamp(r.y * 0.7 + 0.4, 0.0, 1.0));
          vec3 c = tint * (skySide * 0.35 + furnaceLight * 0.02) * mix(0.35, 1.0, edge) + sky * (0.04 + 0.5 * edge) * 0.55;
          // From white over orange to a red that one sees only in the dark. The wall is thicker at the edge, so there it glows more.
          vec3 glow = mix(vec3(0.60, 0.035, 0.004), vec3(1.0, 0.34, 0.055), smoothstep(0.25, 0.75, h)); glow = mix(glow, vec3(1.0, 0.68, 0.30), smoothstep(0.8, 1.0, h));
          c += glow * h * h * (2.2 + 3.4 * h) * mix(0.72, 1.15, edge);
          gl_FragColor = vec4(c, clamp(mix(0.34, 0.80, edge) + h * h * 0.9, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  const mesh = useRef<THREE.Mesh>(null!)
  const now = useRef({ there: false, piece: 0 })
  const turn = useMemo(() => new THREE.Quaternion(), [])
  useFrame(() => {
    const { gob, end, spin, things: { pipe }, seen } = doing
    mesh.current.visible = seen.pipe && gob.size > 0.02
    if (!mesh.current.visible) return void (now.current.there = false)
    if (!now.current.there) now.current = { there: true, piece: now.current.piece + 1 }
    mesh.current.position.copy(end)
    mesh.current.quaternion.copy(pipe.turn)
    const u = material.uniforms
    u.size!.value = gob.size
    u.drawn!.value = gob.long
    u.heat!.value = gob.heat
    u.turned!.value = spin
    ;(u.down!.value as THREE.Vector3).set(0, -1, 0).applyQuaternion(turn.copy(pipe.turn).invert())
    ;(u.tint!.value as THREE.Vector3).fromArray(TINTS[now.current.piece % TINTS.length]!)
  })
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} visible={false} />
}
