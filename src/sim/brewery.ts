import { emptyAlembic, stepAlembic } from './alembic'
import { emptyCauldron, stepCauldron } from './cauldron'
import { grind } from './mortar'
import type { AlembicState, CauldronState, Portion } from './types'

/** Everything that is brewing in the workshop. Plain data, so it can be saved as it is. */
export interface Brewery {
  mortar: Portion | null
  cauldron: CauldronState
  alembic: AlembicState
}

export const newBrewery = (): Brewery => ({ mortar: null, cauldron: emptyCauldron(), alembic: emptyAlembic() })

/** One fixed step for all stations. `pestle` is how hard the pestle works, 0 to 1. */
export const stepBrewery = (b: Brewery, pestle: number, dt: number): Brewery => ({
  mortar: b.mortar && grind(b.mortar, pestle, dt),
  cauldron: stepCauldron(b.cauldron, dt),
  alembic: stepAlembic(b.alembic, dt),
})
