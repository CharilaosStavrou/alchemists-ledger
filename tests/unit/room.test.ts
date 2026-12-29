import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TAUGHT } from '../../src/data/balance'
import { newBrewery } from '../../src/sim/brewery'
import { parseSave, SAVE_VERSION } from '../../src/save/save'
import { newProgress } from '../../src/state/progress'
import { DOOR, DOOR_REACH, HANGING, ROOM, SPAWN, STATIONS } from '../../src/world/layout'
import { clampCamera, isFree, nearestStation, settle } from '../../src/world/navigation'
import files from '../../src/world/art/files.json'

const savedAt = (x: number, z: number) => parseSave(JSON.stringify({ version: SAVE_VERSION, progress: newProgress(), hand: null, brewery: newBrewery(), player: { x, z, yaw: 0.4 } }))!.player

describe('the smaller room', () => {
  it('finds a free spot for whoever saved in the larger one', () => {
    // The seven places where one stood at a station in the first workshop, and its corners.
    for (const [x, z] of [[-3.96, 2.35], [-4.35, -0.8], [-4.1, -2.9], [0, -2.05], [4.1, -2.9], [4.05, -0.5], [3.2, 3.05], [5.1, 3.9], [-5.1, 3.9]] as const) {
      const p = savedAt(x, z)
      expect(isFree(p.x, p.z), `${x}, ${z}`).toBe(true)
    }
  })

  it('opens real saves from the first release, with everything in them', () => {
    // Played on the live site of Phase 1. The first one stands where the new room has a wall.
    for (const name of ['shelf', 'cauldron']) {
      const text = readFileSync(join(import.meta.dirname, `../saves/phase1-${name}.json`), 'utf8')
      const [before, now] = [JSON.parse(text), parseSave(text)!]
      expect(isFree(now.player.x, now.player.z), name).toBe(true)
      expect(now.hand).toEqual(before.hand)
      expect(now.brewery.cauldron).toEqual(before.brewery.cauldron)
      expect(now.progress.requests).toEqual(before.progress.requests)
      // What he has never brewed is not in an old save, and nobody has to know about it.
      expect(now.progress.notes).toMatchObject(before.progress.notes)
      for (const id of TAUGHT) expect(now.progress.notes[id]).toEqual({ best: 0, brewed: 0 })
    }
  })

  it('keeps a spot that is still free, and sends nonsense to the start', () => {
    expect(savedAt(1, 1)).toEqual({ x: 1, z: 1, yaw: 0.4 })
    expect(savedAt(60, 0)).toEqual(SPAWN)
  })

  it('starts the player where no station is offered yet', () => {
    expect(nearestStation(SPAWN.x, SPAWN.z)).toBeNull()
  })

  it('pushes out of furniture, never through a wall', () => {
    const p = settle(-2.9, 2)
    expect(p && p.x > ROOM.minX && isFree(p.x, p.z)).toBe(true)
  })

  it('does not put the camera into what hangs on the walls', () => {
    for (let x = -3; x <= 3; x += 0.25)
      for (let z = -1; z <= 2.6; z += 0.25) {
        if (!isFree(x, z)) continue
        for (let a = 0; a < 6.28; a += 0.2) {
          const c = clampCamera({ x, y: 1.4, z }, { x: x + Math.sin(a) * 3, y: 2.15, z: z + Math.cos(a) * 3 })
          for (const o of HANGING) {
            const inside = c.y > o.y0 && c.y < o.y1 && Math.abs(c.x - o.x) < o.w / 2 && Math.abs(c.z - o.z) < o.d / 2
            if (inside) throw new Error(`camera inside ${o.name} from ${x}, ${z}`)
          }
        }
      }
  })
})

describe('the art', () => {
  it('needs less than 25 MB before the game can start', () => {
    const first = Object.values(files.first).reduce((a, b) => a + b, 0)
    expect(first).toBeLessThan(23.5e6)
    expect(Object.keys(files.later).length).toBeGreaterThan(0)
  })

  it('never raises a possibly negative number to a power', () => {
    // On most graphics cards the answer is "not a number", and the glow spreads it into a white patch.
    const known = ['y', '1.0 - y', '1.0 - u.y', 'c', 'n']
    const walk = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(folder, f.name)) : [join(folder, f.name)]))
    for (const file of walk('src/world')) {
      const text = readFileSync(file, 'utf8')
      for (const { index } of text.matchAll(/(?<!\w|\.)pow\(/g)) {
        let depth = 0
        let end = index + 4
        for (; end < text.length; end++) {
          if (text[end] === '(') depth++
          if (text[end] === ')') depth--
          if (text[end] === ',' && depth === 0) break
        }
        const base = text.slice(index + 4, end).trim()
        const safe = known.includes(base) || /max\(|clamp\(|saturate\(/.test(base)
        expect(safe, `${file}: pow(${base}, …)`).toBe(true)
      }
    }
  })
})

describe('the pegs beside the door', () => {
  it('are never mistaken for the letter box, nor for the door', () => {
    const { pegs, delivery } = STATIONS
    for (const [me, other] of [[pegs, delivery], [delivery, pegs]] as const) {
      expect(nearestStation(me.stand.x, me.stand.z)).toBe(me.id)
      // Also when he comes to rest a hand's breadth beside it.
      for (let a = 0; a < 6.3; a += 0.5) expect(nearestStation(me.zone.x + Math.cos(a) * 0.3, me.zone.z + Math.sin(a) * 0.3), other.id).toBe(me.id)
    }
    expect(Math.hypot(pegs.zone.x - DOOR.inside.x, pegs.zone.z - DOOR.inside.z)).toBeGreaterThan(DOOR_REACH + 0.1)
  })
})
