/** When the two shops on the east side are shut. */
import { BALANCE } from '../../data/balance'

export const closed = (who: 'tobias' | 'rowan', hour: number): boolean => hour < BALANCE[who].opens || hour >= BALANCE[who].closes
