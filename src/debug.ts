/** Read access for the browser test and for measuring. Only loaded with ?debug in the address. */
import { useGame } from './state/game'
import { cat } from './world/Cat'
import { figure } from './world/character/Alchemist'
import { STATIONS } from './world/layout'
import { deskNow } from './sound/mixer'
import { strikeNow } from './world/sky/lightning'
import { SPOTS } from './world/square/bram/mind'
import { bram, closeUp, controls, held, people, player, pouring, view } from './world/runtime'
import { smith } from './world/square/bram/smith'
import { ELSA } from './world/square/elsa/mind'
import { MARTA } from './world/square/marta/mind'
import { neighbours } from './world/square/neighbours'
import { ROWAN } from './world/square/rowan/mind'
import { TOBIAS } from './world/square/tobias/mind'
import { openAir } from './world/square/outdoor'
import { airNow, readMirror } from './world/square/air'
import { art } from './world/art/load'
import { isFree } from './world/navigation'
import { OUTSIDE } from './world/square/walk'

/** Every piece that can be seen on him, by the name of its file. The hat of the Journeyman has no file, and is called by what it is. */
const wornBy = (): string[] => {
  const out: string[] = []
  art().person.scene.traverseVisible((o) => { if (o.userData.worn) out.push(o.name || 'journeyman') })
  return [...new Set(out)]
}
Object.assign(window, { ledger: { wornBy, useGame, player, view, closeUp, held, STATIONS, SPOTS, cat, strikeNow, deskNow, pouring, figure, bram, people, neighbours, controls, HERS: { elsa: ELSA.spots, marta: MARTA.spots, tobias: TOBIAS.spots, rowan: ROWAN.spots }, smith, openAir, airNow, readMirror, freeOutside: (x: number, z: number) => isFree(x, z, OUTSIDE) } })
