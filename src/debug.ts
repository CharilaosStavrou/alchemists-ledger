/** Read access for the browser test and for measuring. Only loaded with ?debug in the address. */
import { useGame } from './state/game'
import { STATIONS } from './world/layout'
import { closeUp, held, player, view } from './world/runtime'

Object.assign(window, { ledger: { useGame, player, view, closeUp, held, STATIONS } })
