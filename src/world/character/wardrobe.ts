/**
 * The alchemist is a body and three separate slots. Every mesh in person.glb is called slot/thing
 * and hangs on the same skeleton, so a new hat, outfit or pair of gloves is one more mesh in the file.
 */
import * as THREE from 'three'
import { meshesOf } from '../art/Room'
import { art } from '../art/load'
import { also, glassMaterial, movingMaterial } from '../art/surfaces'
import type { Level } from '../quality'

export type Slot = 'hat' | 'outfit' | 'gloves'
/** What is worn in each slot. An outfit is made of several meshes. */
export type Look = Record<Slot, readonly string[] | null>
export const STARTING_LOOK: Look = { hat: ['cap'], outfit: ['robe', 'hood', 'trousers', 'boots', 'straps', 'apron', 'cord', 'pouch'], gloves: ['leather'] }

/** With the hat of a Journeyman, which is made in hat.ts and hangs on the head. The cap stays at home. */
export const JOURNEYMAN: Look = { ...STARTING_LOOK, hat: [] }

/** Which pictures a mesh is painted with. */
const PAINT: Record<string, [name: string, more?: THREE.MeshStandardMaterialParameters]> = {
  'body/head': ['skin'],
  'body/hands': ['skin'],
  'body/eyes': ['eye', { roughness: 0.12, envMapIntensity: 1.6 }],
  // Hair is cut out softly, brows and lashes lie over the skin like ink.
  'body/hair': ['hair', { roughness: 0.95, envMapIntensity: 0.4, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide }],
  'body/brows': ['hair', { roughness: 1, envMapIntensity: 0.3, transparent: true, depthWrite: false, opacity: 0.9, side: THREE.DoubleSide }],
  'body/lashes': ['hair', { roughness: 1, envMapIntensity: 0.3, transparent: true, depthWrite: false, opacity: 0.85, side: THREE.DoubleSide }],
  'body/spectacles': ['copper', { color: '#d9c08a' }],
  'hat/cap': ['wool', { roughness: 1, envMapIntensity: 0.4 }],
  'gloves/leather': ['leather', { envMapIntensity: 0.55 }],
  'outfit/robe': ['robe', { color: new THREE.Color(1.2, 1.0, 0.76), envMapIntensity: 0.4 }],
  'outfit/hood': ['cloak', { color: new THREE.Color(1.8, 1.32, 0.98), envMapIntensity: 0.4 }],
  'outfit/trousers': ['wool'],
  'outfit/boots': ['leather', { roughness: 0.92, envMapIntensity: 0.6 }],
  'outfit/straps': ['leather', { envMapIntensity: 0.5 }],
  'outfit/apron': ['apron', { envMapIntensity: 0.4 }],
  'outfit/cord': ['sackcloth'],
  'outfit/pouch': ['leather', { envMapIntensity: 0.55 }],
}

/** How much of the sky arrives where he stands. Indoors that is part of the room's own light. */
export const own = { value: 1 }
/** Where he stands. */
export const middle = { value: new THREE.Vector3() }
/** His lap, in the room: where his thighs begin and end while he sits, and how far he has sat down. */
export const lap = {
  hips: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  knees: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  sits: { value: 0 },
}
/** What lies over his thighs when he sits, and how far above them, in metres. */
const OVER_THE_KNEES: Record<string, number> = { 'outfit/robe': 0, 'outfit/apron': 0.012 }

/** Cloth cannot go through a leg. Where a thigh or a knee would come through, the cloth is lifted onto it, and sags a little between the two. */
function drape(m: THREE.Material, above: number): void {
  also(m, `drape${above}`, (s) => {
    Object.assign(s.uniforms, { lapHips: lap.hips, lapKnees: lap.knees, lapSits: lap.sits })
    s.vertexShader = s.vertexShader
      .replace(
        'void main() {',
        /* glsl */ `uniform vec3 lapHips[2], lapKnees[2]; uniform float lapSits;
        /** How high the cloth has to be here, so that it lies on this thigh. */
        float overThigh(vec3 p, vec3 a, vec3 b) {
          vec2 u = b.xz - a.xz, q = p.xz - a.xz; float t = dot(q, u) / max(dot(u, u), 1e-4), k = clamp(t, 0.0, 1.0);
          float r = mix(0.115, 0.086, k), far = length(q - u * k);
          return mix(a.y, b.y, k) + sqrt(max(r * r - far * far, 0.0)) - smoothstep(r * 0.72, r * 1.5, far) * 0.30;
        }
        float lapAt(vec3 p) { float a = overThigh(p, lapHips[0], lapKnees[0]), b = overThigh(p, lapHips[1], lapKnees[1]), h = clamp(0.5 + 0.5 * (a - b) / 0.05, 0.0, 1.0); return mix(b, a, h) + 0.05 * h * (1.0 - h); }
        void main() {`,
      )
      .replace(
        '#include <skinning_vertex>',
        /* glsl */ `#include <skinning_vertex>
        if (lapSits > 0.01) {
          vec3 inRoom = (modelMatrix * vec4(transformed, 1.0)).xyz, facing = normalize(mat3(modelMatrix) * objectNormal);
          float high = lapAt(inRoom) + ${above.toFixed(4)}, lift = max(0.0, high - inRoom.y) * smoothstep(-0.35, 0.05, facing.y) * lapSits;
          // Only the skirt, not the chest above it.
          lift *= step(lift, 0.32);
          if (lift > 0.0) {
            vec3 e = vec3(0.012, 0.0, 0.0);
            vec3 up = normalize(vec3(lapAt(inRoom - e.xyy) - lapAt(inRoom + e.xyy), 0.024, lapAt(inRoom - e.yyx) - lapAt(inRoom + e.yyx)));
            inRoom.y += lift;
            transformed = (inverse(modelMatrix) * vec4(inRoom, 1.0)).xyz;
            vNormal = normalize(mix(vNormal, (viewMatrix * vec4(up, 0.0)).xyz, smoothstep(0.0, 0.02, lift)));
          }
        }`,
      )
  })
}

export function wears(name: string, look: Look): boolean {
  const [slot, thing] = name.split('/') as [Slot | 'body', string]
  if (slot !== 'body') return look[slot]?.includes(thing) ?? false
  return thing !== 'hands' || look.gloves === null
}

export function paint(name: string, level: Level): THREE.Material {
  if (name === 'body/lenses') return glassMaterial(false, level)
  const [pictures, more] = PAINT[name] ?? ['leather']
  // Arms and hands reach away from him, the rest hangs round him.
  const m = movingMaterial(pictures, level, more, undefined, true, /^outfit|hat/.test(name) ? middle : undefined, name === 'body/hair' || name === 'body/brows' || name === 'body/lashes' ? undefined : own)
  if (name in OVER_THE_KNEES) drape(m, OVER_THE_KNEES[name]!)
  return m
}

/** Every mesh of the person, with its full name. */
export const wardrobe = (level: Level) => meshesOf<THREE.SkinnedMesh>(art().person.scene, level)
