import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { canWalk, pointsToChain, useGame } from '../state/game'
import { nextHint } from '../state/guide'
import { CHAIN, DOOR, isStation, MORTAR, type Nearby, STATIONS } from './layout'
import { onScreen, people } from './runtime'

type Place = readonly [number, number, number]
/** What a prompt belongs to, and where it floats. */
function promptOf(near: Nearby): { look: Place; at: Place } {
  if (isStation(near)) return { look: STATIONS[near].camera.to, at: STATIONS[near].prompt }
  if (near !== 'door' && near !== 'home') {
    const { x, z, sits, tall } = people[near]
    return { look: [x, 1.1, z], at: [x, tall + (sits ? 0.01 : 0.41), z] }
  }
  return near === 'door' ? { look: [DOOR.x, 1.1, 2.95], at: [DOOR.x, 1.62, 2.84] } : { look: [DOOR.x, 1.2, 3.5], at: [DOOR.x, 1.86, 3.56] }
}

/** Keeps the floating prompt over its station, and tells the pointer where the mortar is. */
export function Anchors() {
  const point = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    const { near } = useGame.getState()
    if (near && onScreen.prompt) {
      const { look, at } = promptOf(near)
      point.set(...look).project(camera)
      const thing = point.z < 1 && Math.abs(point.x) < 0.94 && point.y > -1 && point.y < 1.1
      point.set(...at).project(camera)
      // A label belongs to a thing you can see. Facing away there is none, though E still works.
      const seen = thing && point.z < 1 && Math.abs(point.x) < 1 && point.y < 1.6
      const board = onScreen.prompt.firstElementChild as HTMLElement
      const half = board.clientWidth / 2 + 12
      const x = Math.min(size.width - half, Math.max(half, (point.x * 0.5 + 0.5) * size.width))
      const y = Math.min(size.height * 0.72, Math.max(130, (-point.y * 0.5 + 0.5) * size.height))
      onScreen.prompt.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      // Not `visibility`: the key inside the board sets its own.
      board.style.opacity = seen ? '' : '0'
      board.style.pointerEvents = seen ? '' : 'none'
    }
    point.set(MORTAR[0], MORTAR[1] + 0.12, MORTAR[2]).project(camera)
    onScreen.mortar.x = (point.x * 0.5 + 0.5) * size.width
    onScreen.mortar.y = (-point.y * 0.5 + 0.5) * size.height
  })
  return null
}

const card = new THREE.PlaneGeometry(1, 1)

/** A small golden light over the next useful station. It leaves once the player gets there. */
export function GuidingStar() {
  const mesh = useRef<THREE.Mesh>(null!)
  const shown = useRef(0)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { shown: { value: 0 }, time: { value: 0 } },
        vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 2.0; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * 0.62; gl_Position = projectionMatrix * p; }',
        fragmentShader: /* glsl */ `
          uniform float shown, time; varying vec2 vAt;
          float ray(vec2 p, float thin, float reach) { return exp(-abs(p.y) * thin / max(0.04, 1.0 - abs(p.x) / reach)) * smoothstep(reach, 0.0, abs(p.x)); }
          void main() {
            float turn = sin(time * 0.9) * 0.10, c = cos(turn), s = sin(turn);
            vec2 p = mat2(c, -s, s, c) * vAt, q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p;
            float r = length(p), breath = 0.90 + 0.10 * sin(time * 2.2);
            float light = ray(p, 34.0, 0.62 * breath) + ray(p.yx, 34.0, 0.82 * breath) + 0.45 * (ray(q, 46.0, 0.30) + ray(q.yx, 46.0, 0.30)) + exp(-r * r * 60.0) * 1.3 + exp(-r * 6.5) * 0.30 * smoothstep(1.0, 0.5, r);
            gl_FragColor = vec4(mix(vec3(1.0, 0.56, 0.14), vec3(1.0, 0.90, 0.62), clamp(light - 0.35, 0.0, 1.0)) * light * 1.7 * shown, 1.0);
          }`,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [],
  )
  useFrame(({ clock }, dt) => {
    const s = useGame.getState()
    // Something new comes before the way to the next station.
    const chain = pointsToChain(s)
    const hint = canWalk(s) && !chain && s.place === 'workshop' ? nextHint(s) : null
    const wanted = chain || (hint && hint.station !== s.near) ? 1 : 0
    shown.current = THREE.MathUtils.damp(shown.current, wanted, 8, dt)
    mesh.current.visible = shown.current > 0.02
    material.uniforms.shown!.value = shown.current
    material.uniforms.time!.value = clock.elapsedTime
    mesh.current.scale.setScalar(chain && s.station ? 0.42 : 1)
    if (chain) return void mesh.current.position.set(...CHAIN)
    if (!hint) return
    const [x, y, z] = STATIONS[hint.station].prompt
    mesh.current.position.set(x * 0.94, y + 0.3 + Math.sin(clock.elapsedTime * 2.2) * 0.04, z * 0.94)
  })
  return <mesh ref={mesh} geometry={card} material={material} visible={false} frustumCulled={false} renderOrder={8} />
}
