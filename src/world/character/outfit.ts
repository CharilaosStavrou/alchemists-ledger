/** Dresses him. What he wears comes from the game, the pieces from closet.ts, and how they lie over each other from fit.ts and covered.ts. */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { loadSave } from '../../save/save'
import { useGame, wornOn } from '../../state/game'
import { type Worn, wornNow } from '../../trade/clothes'
import type { Level } from '../quality'
import { BLOCKS, onlyForShadows } from '../sky/beam'
import { dress, fetchFor, isThere, restOf } from './closet'
import { journeymansHat } from './hat'
import { paintCloth } from './wardrobe'

const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
/** Too small to throw a shadow of their own. */
const SMALL = /studs|buttons|buckle|stitching|sewn|border|ribbon|rib$|clasp|edge|tunic|lining|tail|wool$/

const same = (a: Worn, b: Worn): boolean => a.hat === b.hat && a.robe === b.robe && a.apron === b.apron && a.gloves === b.gloves && a.cloak === b.cloak
/** What he should have on. While he reads that he has a new rank, he still wears what he wore before: the rest comes with the moment itself. */
function useLook(): Worn {
  const last = useRef<Worn | null>(null)
  return useGame((s) => {
    if (s.rising?.risen?.rank && last.current) return last.current
    const look = wornOn(s)
    return (last.current = last.current && same(last.current, look) ? last.current : look)
  })
}

/** Returns what he really has on by now. A piece that is still on its way is not put on before all of it is there. */
export function useOutfit(scene: THREE.Object3D, head: THREE.Object3D, level: Level): Worn {
  const wanted = useLook()
  const [look, setLook] = useState<Worn>(() => (isThere(wanted) ? wanted : wornNow({ made: 0 })))
  useEffect(() => {
    let on = true
    void fetchFor(wanted)
      .then(() => on && setLook(wanted))
      .catch(() => on && useGame.setState({ notice: 'clothesStuck' }))
    return () => void (on = false)
  }, [wanted])
  // Before he goes on with an older game: what he had on then.
  useEffect(() => {
    const trade = loadSave(localStorage)?.trade
    if (trade) fetchFor(wornNow(trade)).catch(() => {})
  }, [])

  useEffect(() => {
    const { skeleton } = restOf(scene)
    const made: THREE.Object3D[] = []
    const paints: THREE.Material[] = []
    for (const part of dress(look)) {
      const m = paintCloth(part.name, level)
      paints.push(m)
      const hang = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
        const mesh = new THREE.SkinnedMesh(geometry, material)
        mesh.bind(skeleton, new THREE.Matrix4())
        // The figure is usually in front, so it is drawn before the room.
        Object.assign(mesh, { name: part.name, frustumCulled: false, renderOrder: -9, userData: { worn: true } })
        scene.add(mesh)
        made.push(mesh)
        return mesh
      }
      hang(level === 'low' ? part.plain : part.fine, m)
      if (level === 'low' || SMALL.test(part.name)) continue
      // A shadow does not show who wears three thousand stitches: the simple meshes throw it, and are not seen themselves.
      const shade = hang(part.plain, unseen)
      Object.assign(shade, { castShadow: true, renderOrder: 9 })
      // Sun and moon are stopped by him as well.
      shade.layers.enable(BLOCKS)
      onlyForShadows(shade)
    }
    if (look.hat === 'journeyman') {
      const hat = journeymansHat(level)
      head.add(hat)
      made.push(hat)
      for (const piece of hat.children as THREE.Mesh[]) {
        // Otherwise it would be put away with what he came in, whenever he takes his gloves off.
        piece.userData.worn = true
        paints.push(piece.material as THREE.Material)
        // Its brim throws a shadow like everything he wears.
        if (level === 'low') continue
        piece.castShadow = true
        piece.layers.enable(BLOCKS)
      }
    }
    return () => {
      for (const o of made) o.removeFromParent()
      for (const p of paints) p.dispose()
    }
  }, [look, level, scene, head])
  return look
}
