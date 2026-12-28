/** Which day it is, counted from the hour when the letters come. */
import { TRADE } from '../data/trade'

export const mailDay = (time: number): number => Math.floor((time - TRADE.mornings.hour) / 24)
