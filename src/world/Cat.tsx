import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { art } from './art/load'
import { loose } from './art/Room'
import { useLevel, type Level } from './quality'

/** How many layers the fur has. More layers, softer fur. */
const LAYERS: Record<Level, number> = { low: 1, medium: 7, high: 12 }
/** The longest hair, in metres. */
const LONGEST = 0.027

/** Which hairs reach which height: one number for each hair, thinner toward the tip. */
const hairs = (() => {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < n; y += 2)
    for (let x = 0; x < n; x += 2) {
      const tall = 60 + next() * 195
      const own = next() * 255
      for (const [dx, dy, k] of [[0, 0, 1], [1, 0, 0.62], [0, 1, 0.62], [1, 1, 0.4]] as const) {
        const at = ((y + dy) * n + x + dx) * 4
        data[at] = tall * k
        data[at + 1] = own
        data[at + 3] = 255
      }
    }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  // Without smaller copies: averaged hairs would all be of middling length, and the coat bald.
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
})()

/** Copies the skin outward, layer by layer. Hair lies down along the body and hangs a little. */
function grown(skin: THREE.BufferGeometry, layers: number): THREE.BufferGeometry {
  const [place, normal, uv, colour] = ['position', 'normal', 'uv', 'color'].map((n) => skin.getAttribute(n)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute]
  const n = place.count
  const [at, no, tex, high] = [new Float32Array(n * layers * 3), new Float32Array(n * layers * 3), new Float32Array(n * layers * 2), new Float32Array(n * layers)]
  const [p, q, comb] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const source = skin.index!
  const index = new Uint32Array(source.count * layers)
  for (let l = 0; l < layers; l++) {
    const h = layers === 1 ? 0 : l / (layers - 1)
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(place, i)
      q.fromBufferAttribute(normal, i)
      const long = colour.getX(i) * LONGEST
      comb.set(0, -1, -0.35).projectOnPlane(q).normalize()
      p.addScaledVector(q, long * h * (1 - 0.32 * h)).addScaledVector(comb, long * h * h * 0.8)
      q.addScaledVector(comb, h * 0.35).normalize()
      const k = l * n + i
      p.toArray(at, k * 3)
      q.toArray(no, k * 3)
      tex[k * 2] = uv.getX(i)
      tex[k * 2 + 1] = uv.getY(i)
      high[k] = h
    }
    for (let i = 0; i < source.count; i++) index[l * source.count + i] = source.getX(i) + l * n
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(no, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(tex, 2))
  g.setAttribute('high', new THREE.BufferAttribute(high, 1))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

/** The workshop cat. It dozes by the fire and does nothing else. */
export function Cat({ at, turn }: { at: [number, number, number]; turn: number }) {
  const level = useLevel()
  const body = useRef<THREE.Mesh>(null!)
  const { skin, fur, material } = useMemo(() => {
    const skin = loose('cat')[0]!.geometry
    const m = level === 'low' ? new THREE.MeshLambertMaterial({ map: art().pictures['fur.colour'] }) : new THREE.MeshStandardMaterial({ map: art().pictures['fur.colour'], roughness: 0.9, envMapIntensity: 0.45 })
    if (level !== 'low') {
      m.onBeforeCompile = (s) => {
        s.uniforms.hairs = { value: hairs }
        s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float high; varying float vHigh;\nvoid main() {\n vHigh = high;')
        s.fragmentShader = s.fragmentShader
          .replace('void main() {', 'uniform sampler2D hairs; varying float vHigh;\nvoid main() {')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            vec4 hair = texture2D(hairs, vMapUv * 3.6);
            if (vHigh > 0.0 && hair.r < vHigh * 0.92 + 0.04) discard;
            // Dark at the skin, paler at the tips, and no two hairs alike.
            diffuseColor.rgb *= (0.42 + 0.78 * vHigh) * (0.82 + 0.36 * hair.g);`,
          )
          // Light runs along the tips of the fur when it comes from behind.
          .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * vHigh * 0.22 * totalDiffuse;\n#include <opaque_fragment>')
      }
      m.customProgramCacheKey = () => 'fur'
    }
    return { skin, fur: grown(skin, LAYERS[level]), material: m }
  }, [level])
  useFrame(({ clock }) => {
    const breath = Math.sin(clock.elapsedTime * 1.25)
    body.current.scale.set(1 + breath * 0.012, 1 + breath * 0.004, 1 + breath * 0.009)
  })
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <mesh ref={body} geometry={fur} material={material} receiveShadow />
      {/* The shadow needs only the skin. */}
      <mesh geometry={skin} castShadow>
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
    </group>
  )
}
