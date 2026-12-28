/** Read access for the browser test and for measuring. Only loaded with ?debug in the address. */
import { useGame } from './state/game'
import { cat } from './world/Cat'
import { figure } from './world/character/Alchemist'
import { STATIONS } from './world/layout'
import { deskNow } from './sound/mixer'
import { strikeNow } from './world/sky/lightning'
import { SPOTS } from './world/square/bram/mind'
import { bram, closeUp, held, player, pouring, view } from './world/runtime'
import { smith } from './world/square/bram/smith'
import { openAir } from './world/square/outdoor'
import { airNow, readMirror } from './world/square/air'

Object.assign(window, { ledger: { useGame, player, view, closeUp, held, STATIONS, SPOTS, cat, strikeNow, deskNow, pouring, figure, bram, smith, openAir, airNow, readMirror } })
