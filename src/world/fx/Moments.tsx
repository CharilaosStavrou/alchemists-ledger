import { potFill } from '../stations/Cauldron'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BALANCE } from '../../data/balance'
import { brewRgb } from '../../data/look'
import { potLook, stillLook } from '../../sim/readings'
import { useGame, type GameState } from '../../state/game'
import { useSettings } from '../../state/settings'
import { FUNNEL, POT, STILL } from '../layout'
import { useLevel } from '../quality'
import { player, pulse, since } from '../runtime'
import { wind } from '../sky/wind'
import { brewColour } from '../stations/Bottling'
import { chance } from './Instances'
import { CARD, cloudy } from './noise'

/** The moments that matter: a brew comes out right, or it goes wrong, or he has learned something. All are over before anyone has to wait. */
type Kind = 'bloom' | 'poof' | 'rise'
const LASTS: Record<Kind, number> = { bloom: 3.6, poof: 3, rise: 4.4 }
/** Gold, for what he has learned. */
const GOLD = new THREE.Color(1, 0.66, 0.2)

const now = { kind: 'bloom' as Kind, at: new THREE.Vector3(), colour: new THREE.Color(), size: 1 }

function begin(kind: Kind, at: readonly [number, number, number], rgb: THREE.Color, size: number): void {
  now.kind = kind
  now.at.set(...at)
  now.colour.copy(rgb)
  now.size = size
  pulse(kind)
}

const colour = new THREE.Color()
const screen = ([r, g, b]: readonly [number, number, number]) => colour.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)

const { potReady, stillReady, spoiledFrom } = BALANCE.scoring
const spoiled = (s: GameState['brewery']['cauldron']) => 1 - (1 - s.scorched) * (1 - s.bitter)
const dirty = (s: GameState['brewery']['alembic']) => s.collected > 0.15 && s.impurity > spoiledFrom * s.collected

/** Watches the brews, and notices the step from not yet to done, or from good to spoiled. */
function watch(s: GameState, before: GameState): void {
  if (s.phase !== 'play' || before.phase !== 'play') return
  if (s.risen && s.risen !== before.risen) begin('rise', [player.x, 0.05, player.z], GOLD, s.risen.rank ? 2.7 : 2.2)
  const [pot, was] = [s.brewery.cauldron, before.brewery.cauldron]
  if (pot.charge && was.charge && pot !== was) {
    const at = [POT.x, 0.72 + potFill(pot.water) * 0.2, POT.z] as const
    if (spoiled(pot) > spoiledFrom && spoiled(was) <= spoiledFrom) begin('poof', at, screen([40, 32, 26]), 1)
    else if (pot.extracted >= potReady && was.extracted < potReady && spoiled(pot) < spoiledFrom * 0.6) begin('bloom', at, screen(brewRgb(pot.charge.ingredient, potLook(pot))), 1)
  }
  const [still, had] = [s.brewery.alembic, before.brewery.alembic]
  if (still.charge && had.charge && still !== had) {
    const at = [STILL[0] + 0.1, STILL[1] + 0.22, STILL[2] - 0.56] as const
    if (dirty(still) && !dirty(had)) begin('poof', at, screen([40, 32, 26]), 0.42)
    else if (still.collected >= stillReady && had.collected < stillReady && !dirty(still)) begin('bloom', at, screen(brewRgb('vinegar', stillLook(still))), 0.42)
  }
  // The last word is spoken over the bottle.
  if (s.result && !before.result && s.hand?.kind === 'bottle') {
    const { quality } = s.result.report
    const at = [FUNNEL[0], FUNNEL[1] + 0.3, FUNNEL[2]] as const
    if (quality >= 100) spread([FUNNEL[0] - 0.1, FUNNEL[1] + 0.24, FUNNEL[2]])
    else if (quality >= BALANCE.grades.fine) begin('bloom', at, brewColour(s.hand.brew, colour), 0.5)
    else if (quality < BALANCE.acceptFrom) begin('poof', at, screen([40, 32, 26]), 0.45)
  }
}

/*
 * The peacock's tail. The old alchemists called it so, when for a moment all colours appeared in the flask: the sign that the work
 * was good. Here it opens over a bottle that could not be better, like a fan, shimmers, and folds itself away again.
 */
const tail = new THREE.Vector3()
function spread(at: readonly [number, number, number]): void {
  tail.set(...at)
  pulse('peacock')
}
const TAIL_SECONDS = 6
const TAIL = { wide: 1.2, high: 0.74 } as const
/** Low has no film curve to hold back what is bright. */
const PLAIN = 0.62

function Peacock() {
  const level = useLevel()
  const fan = useRef<THREE.Mesh>(null!)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { age: { value: 0 }, calm: { value: 0 }, gain: { value: level === 'low' ? PLAIN : 1 }, at: { value: tail } },
        vertexShader: /* glsl */ `
          uniform vec3 at; varying vec2 vAt;
          ${CARD}
          void main() {
            vAt = vec2(position.x * ${TAIL.wide.toFixed(2)}, (position.y + 0.5) * ${TAIL.high.toFixed(2)} - 0.12);
            gl_Position = card(at + vec3(0.0, ${(TAIL.high / 2 - 0.12).toFixed(3)}, 0.0), position.xy, vec2(${TAIL.wide.toFixed(2)}, ${TAIL.high.toFixed(2)}), 0.0, false);
          }`,
        fragmentShader: /* glsl */ `
          uniform float age, calm, gain; varying vec2 vAt;
          vec3 hue(float h) { return 0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67))); }
          void main() {
            float shut = 1.0 - smoothstep(0.1, 1.9, age), open = calm > 0.5 ? 1.0 : 1.0 - shut * shut, fade = smoothstep(0.0, 0.5, age) * smoothstep(${TAIL_SECONDS.toFixed(1)}, ${(TAIL_SECONDS - 1.6).toFixed(1)}, age);
            float r = length(vAt), a = atan(vAt.x, vAt.y) / max(0.06, open), t = calm > 0.5 ? 0.0 : age;
            float grown = mix(0.45, 1.0, open);
            r /= grown;
            vec3 light = vec3(0.0); float body = 0.0;
            // Three rows of feathers. Each ends in an eye, and those behind look out between those in front.
            for (int row = 0; row < 3; row++) {
              float k = float(row), far = 0.27 + k * 0.108, n = 9.0 + k * 2.0, wide = 2.9 / n;
              float cell = a / wide + (row == 1 ? 0.5 : 0.0), own = floor(cell + 0.5), off = (cell - own) * wide;
              if (abs(own * wide - (row == 1 ? 0.5 * wide : 0.0)) > 1.42) continue;
              float shimmer = 0.5 + 0.5 * sin(t * 2.6 + own * 1.7 + k * 2.1);
              vec2 p = vec2(off * r, r - far) / (0.037 + 0.006 * k);
              p.y *= p.y > 0.0 ? 0.78 : 0.62;
              float d = length(p);
              // The eye: night blue, turquoise, bronze, green, and a thin edge of gold.
              vec3 eye = mix(vec3(0.02, 0.01, 0.26), vec3(0.0, 0.42, 0.66), smoothstep(0.24, 0.42, d));
              eye = mix(eye, vec3(0.72, 0.26, 0.04), smoothstep(0.52, 0.64, d));
              eye = mix(eye, vec3(0.05, 0.46, 0.14), smoothstep(0.80, 0.90, d));
              eye = mix(eye, vec3(0.80, 0.58, 0.14), smoothstep(1.02, 1.10, d));
              // Each looks a little different from where one stands: some turn to violet, some to rose.
              eye = mix(eye, hue(0.55 + 0.25 * shimmer + own * 0.09 + k * 0.17) * 0.6, 0.22);
              float in_ = smoothstep(1.22, 1.06, d);
              // The vane below it: fine hairs that change their colour with the light.
              float vane = smoothstep(1.0, 0.0, abs(off) / (wide * 0.5)) * smoothstep(far + 0.02, far - 0.06, r) * smoothstep(0.05, 0.16, r);
              float hairs = 0.55 + 0.45 * sin(r * 240.0 - abs(off) * 420.0 + own * 3.0);
              vec3 barbs = mix(mix(vec3(0.03, 0.36, 0.20), vec3(0.03, 0.20, 0.55), smoothstep(0.12, 0.5, r)), hue(0.60 + r * 0.8 + own * 0.05 + t * 0.06) * 0.5, 0.30 + 0.25 * shimmer) * hairs;
              float quill = smoothstep(0.006, 0.0, abs(off) * r) * smoothstep(far, far - 0.03, r);
              float keep = 1.0 - body * 0.92;
              light += keep * (eye * in_ * (0.95 + 0.55 * shimmer) + barbs * vane * (1.0 - in_) * 0.8 + vec3(0.9, 0.66, 0.30) * quill * 0.35);
              body = min(1.0, body + in_ + vane * 0.42);
            }
            // Where it comes out of the bottle there is a warm light.
            light += vec3(1.0, 0.70, 0.34) * exp(-dot(vAt, vAt) * 160.0) * 0.8;
            gl_FragColor = vec4(light * fade * gain * 1.15, min(1.0, body) * fade * 0.82);
          }`,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    [level],
  )
  useFrame(() => {
    const age = since('peacock')
    fan.current.visible = age < TAIL_SECONDS
    material.uniforms.age!.value = age
    material.uniforms.calm!.value = useSettings.getState().reducedMotion ? 1 : 0
  })
  return <mesh ref={fan} geometry={card} material={material} frustumCulled={false} visible={false} renderOrder={9} />
}

const card = new THREE.PlaneGeometry(1, 1)

export function Moments() {
  const level = useLevel()
  const mist = useRef<THREE.Mesh>(null!)
  const motes = useRef<THREE.Points>(null!)
  useEffect(() => useGame.subscribe(watch), [])
  const kit = useMemo(() => {
    const [puffs, points] = level === 'low' ? [22, 26] : [46, 80]
    const g = new THREE.InstancedBufferGeometry()
    g.index = card.index
    g.setAttribute('position', card.getAttribute('position'))
    g.setAttribute('uv', card.getAttribute('uv'))
    g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: puffs }, (_, i) => [i / (puffs - 1), chance(i, 1), chance(i, 2), chance(i, 3)]).flat()), 4))
    g.instanceCount = puffs
    const uniforms = { cloudy: { value: cloudy }, age: { value: 0 }, bad: { value: 0 }, size: { value: 1 }, push: { value: 0 }, at: { value: now.at }, tint: { value: now.colour }, scale: { value: 1 } }
    const clouds = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 own; uniform float age, bad, size, push; uniform vec3 at; varying vec2 vUv; varying float vAlpha, vSeed, vLit;
        ${CARD}
        void main() {
          vUv = uv; vSeed = own.y * 17.0;
          vec3 p; float wide;
          if (bad < 0.5) {
            // Two ribbons of coloured steam wind round each other on their way up.
            float s = own.x, grow = 1.0 - exp(-age * 1.5), way = mod(floor(s * 45.0 + 0.5), 2.0) * 3.14159;
            float a = way + s * 6.5 + age * 1.9, r = (0.05 + 0.15 * s) * (0.35 + 0.65 * grow);
            p = vec3(cos(a) * r, s * 0.74 * grow + age * 0.05, sin(a) * r - s * s * 0.16 * grow);
            wide = 0.10 + 0.17 * s + age * 0.030;
            vAlpha = smoothstep(s * 0.9, s * 0.9 + 0.35, age) * smoothstep(3.6, 1.5, age + s * 0.5) * 0.62;
            vLit = 1.0;
          } else {
            // A burst that is over at once, and a fat little cloud that hangs about, embarrassed.
            float out_ = 1.0 - exp(-age * 6.5), a = own.y * 6.2832, up = own.z;
            float r = (0.10 + 0.34 * sqrt(own.w)) * out_ * (1.0 - 0.45 * up);
            p = vec3(cos(a) * r, (0.05 + up * 0.46) * out_ + age * 0.13 * (0.4 + up), sin(a) * r + (push * 0.2 - 0.06) * age);
            wide = (0.17 + 0.19 * own.w) * (0.45 + 0.55 * out_) + age * 0.07;
            vAlpha = smoothstep(0.0, 0.04, age) * smoothstep(3.0, 0.8 + own.w * 0.6, age) * 0.92;
            vLit = up;
          }
          gl_Position = card(at + p * size, position.xy, vec2(wide * size), own.y * 6.28 + age * (own.z - 0.5) * 1.4, false);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D cloudy; uniform vec3 tint; uniform float age, bad; varying vec2 vUv; varying float vAlpha, vSeed, vLit;
        void main() {
          float far = length(vUv - 0.5) * 2.0;
          vec2 u = vUv * 0.40 + vec2(vSeed * 0.37, vSeed * 0.61);
          float n = texture2D(cloudy, u + vec2(0.0, age * 0.03)).r * 0.6 + texture2D(cloudy, u * 2.1 - vec2(age * 0.04, 0.0)).b * 0.4;
          float body = smoothstep(0.28, 0.72, n + (1.0 - far) * 0.6 - 0.32) * smoothstep(1.0, 0.4, far) * vAlpha;
          // Steam that glows with the brew, or soot with a little firelight in its folds.
          float top = max(tint.r, max(tint.g, tint.b));
          vec3 bright = pow(clamp(tint / max(top, 0.05), 0.0, 1.0), vec3(1.25));
          vec3 c = bad < 0.5 ? bright * (0.30 + 0.75 * n) * 0.95 : mix(vec3(0.010, 0.008, 0.007), vec3(0.040, 0.031, 0.025), n * (0.35 + 0.65 * vLit)) + vec3(1.0, 0.30, 0.05) * smoothstep(0.35, 0.0, age) * (1.0 - far) * 0.8;
          // Coloured steam mostly adds light. Soot takes it away.
          gl_FragColor = vec4(c * body * (bad < 0.5 ? 0.8 : 1.0), body * (bad < 0.5 ? 0.5 : 1.0));
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    const p = new THREE.BufferGeometry()
    p.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: points * 3 }, (_, i) => chance(i, 5)), 3))
    p.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: points }, (_, i) => chance(i, 6)), 1))
    const specks = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute float seed; uniform float age, bad, size, scale; uniform vec3 at; varying float vShown, vWarm;
        void main() {
          float a = position.x * 6.2832, t = max(0.0, age - seed * (bad < 0.5 ? 1.1 : 0.05)), life = (bad < 0.5 ? 1.1 : 0.9) * (0.6 + position.z * 0.8), k = t / life;
          float speed = bad < 0.5 ? 0.10 + position.y * 0.22 : 0.35 + position.y * 0.75;
          float r = (bad < 0.5 ? 0.20 * sqrt(position.z) : 0.08) + speed * (1.0 - exp(-t * 2.6)) / 2.6 * (bad < 0.5 ? 1.0 : 1.6);
          // Golden motes float up. Soot flies, and falls.
          float up = bad < 0.5 ? t * (0.26 + position.z * 0.34) : t * (1.1 + position.z * 0.9) - t * t * 2.4;
          vec3 p = at + vec3(cos(a + t * 0.7) * r, 0.03 + up, sin(a + t * 0.7) * r) * size;
          vShown = step(0.0001, t) * smoothstep(1.0, 0.55, k) * smoothstep(0.0, 0.08, k) * (bad < 0.5 ? 0.55 + 0.45 * sin(age * 19.0 + seed * 60.0) : 1.0);
          vWarm = position.y;
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.3, (bad < 0.5 ? 0.0085 + 0.010 * seed : 0.009 + 0.010 * seed) * mix(1.0, size, 0.5) * scale / -view.z) * step(0.001, vShown);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint; uniform float bad; varying float vShown, vWarm;
        void main() {
          float k = smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5)) * vShown;
          if (k <= 0.0) discard;
          vec3 gold = mix(vec3(1.0, 0.70, 0.28), tint / max(max(tint.r, max(tint.g, tint.b)), 0.05), 0.35 * vWarm);
          gl_FragColor = bad < 0.5 ? vec4(gold * k * 4.2, k * 0.2) : vec4(vec3(0.012, 0.010, 0.008) * k, k * 0.95);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    return { g, p, clouds, specks, uniforms }
  }, [level])

  useFrame(({ gl, camera }) => {
    const { uniforms: u } = kit
    const age = since(now.kind)
    const shown = age < LASTS[now.kind]
    mist.current.visible = motes.current.visible = shown
    if (!shown) return
    // The light round a person takes a little longer than the one over a pot.
    u.age.value = now.kind === 'rise' ? (age * LASTS.bloom) / LASTS.rise : age
    u.bad.value = now.kind === 'poof' ? 1 : 0
    u.size.value = now.size
    u.push.value = wind.push
    u.scale.value = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return (
    <>
      <mesh ref={mist} geometry={kit.g} material={kit.clouds} frustumCulled={false} renderOrder={7} />
      <points ref={motes} geometry={kit.p} material={kit.specks} frustumCulled={false} renderOrder={8} />
      <Peacock />
    </>
  )
}
