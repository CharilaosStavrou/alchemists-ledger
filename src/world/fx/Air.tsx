import { useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { ROOM } from '../layout'
import { WINDOW } from '../models/room'
import { chance, Instances } from './Instances'

const speck = new THREE.OctahedronGeometry(1, 0)
const speckMaterial = new THREE.MeshBasicMaterial({ color: '#ffdf9e', transparent: true, opacity: 0.55 })

/** Dust drifting through the light of the window. */
export function DustMotes({ count }: { count: number }) {
  const camera = useThree((s) => s.camera)
  return (
    <Instances
      count={count}
      geometry={speck}
      material={speckMaterial}
      place={({ at: o }, i, time) => {
        const along = (chance(i, 1) + time * 0.008 * (0.5 + chance(i, 2))) % 1
        const x = ROOM.minX + 0.3 + along * 3.6
        const y = WINDOW.y + 0.3 - along * 1.5 + (chance(i, 3) - 0.5) * 1.1 + Math.sin(time * 0.4 + i) * 0.08
        o.position.set(x, y, WINDOW.z + (chance(i, 4) - 0.5) * 1.3 - along * 0.6 + Math.cos(time * 0.3 + i) * 0.08)
        // Specks right in front of the lens would look like hail.
        const near = THREE.MathUtils.smoothstep(o.position.distanceTo(camera.position), 0.9, 2)
        o.scale.setScalar((0.002 + chance(i, 5) * 0.004) * Math.sin(along * Math.PI) * near + 1e-5)
        o.rotation.set(0, 0, 0)
        return true
      }}
    />
  )
}

/** The evening outside, and the beam it throws into the room. */
export function WindowLight() {
  const { sky, beam, beamMaterial } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 220
    const c = canvas.getContext('2d')!
    const g = c.createLinearGradient(0, 0, 0, 220)
    g.addColorStop(0, '#8fb0b8')
    g.addColorStop(0.45, '#f0cf96')
    g.addColorStop(0.72, '#ffb768')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 220)
    c.fillStyle = '#c98f5c'
    c.beginPath()
    c.moveTo(0, 165)
    c.quadraticCurveTo(60, 120, 130, 158)
    c.quadraticCurveTo(200, 128, 256, 150)
    c.lineTo(256, 220)
    c.lineTo(0, 220)
    c.fill()
    c.fillStyle = '#7d5a41'
    c.beginPath()
    c.moveTo(0, 190)
    c.quadraticCurveTo(90, 160, 256, 186)
    c.lineTo(256, 220)
    c.lineTo(0, 220)
    c.fill()
    // Two rooftops of the village.
    for (const [x, w, h] of [[150, 34, 26], [196, 26, 20]] as const) {
      c.fillRect(x, 178 - h * 0.4, w, h)
      c.beginPath()
      c.moveTo(x - 5, 178 - h * 0.4)
      c.lineTo(x + w / 2, 178 - h * 1.2)
      c.lineTo(x + w + 5, 178 - h * 0.4)
      c.fill()
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace

    // Three thin sheets, brighter at the window and gone before the floor.
    const positions: number[] = []
    const fades: number[] = []
    const { z, y, width, height } = WINDOW
    for (const s of [-0.34, 0, 0.34]) {
      const z0 = z + s * width
      const run: [number, number, number][] = [
        [ROOM.minX + 0.05, y + height / 2, z0],
        [ROOM.minX + 0.05, y - height / 2, z0],
        [ROOM.minX + 3.5, 0.05, z0 - 0.75],
        [ROOM.minX + 4.4, 0.85, z0 - 0.95],
      ]
      const push = (i: number) => {
        positions.push(...run[i]!)
        fades.push(i < 2 ? 1 : 0)
      }
      for (const i of [0, 1, 2, 0, 2, 3]) push(i)
    }
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    b.setAttribute('fade', new THREE.Float32BufferAttribute(fades, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: `attribute float fade; varying float f; void main(){ f = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float f; void main(){ gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * 0.055 * f * f, 1.0); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    return { sky: texture, beam: b, beamMaterial: m }
  }, [])

  return (
    <>
      <mesh position={[ROOM.minX - 0.12, WINDOW.y, WINDOW.z]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[WINDOW.width, WINDOW.height]} />
        <meshBasicMaterial map={sky} toneMapped={false} />
      </mesh>
      <mesh geometry={beam} material={beamMaterial} frustumCulled={false} />
    </>
  )
}
