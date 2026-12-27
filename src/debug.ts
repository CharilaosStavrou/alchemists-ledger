/** Read access for the browser test and for measuring. Only loaded with ?debug in the address. */
import { useGame } from './state/game'
import { cat } from './world/Cat'
import { STATIONS } from './world/layout'
import { deskNow } from './sound/mixer'
import { strikeNow } from './world/sky/lightning'
import { closeUp, held, player, view } from './world/runtime'

Object.assign(window, { ledger: { useGame, player, view, closeUp, held, STATIONS, cat, strikeNow, deskNow } })
