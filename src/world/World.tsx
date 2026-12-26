import { useMemo } from 'react'
import { Cat } from './Cat'
import { Alchemist } from './character/Alchemist'
import { Director } from './Director'
import { DustMotes, WindowLight } from './fx/Air'
import { CandleFlames } from './fx/Flames'
import { Lights } from './Lights'
import { Anchors, GuidingStar } from './Markers'
import { matte } from './materials'
import { Rug } from './Rug'
import { buildRoom, CANDLES } from './models/room'
import { DETAIL, QualityControl, useLevel } from './quality'
import { Alembic } from './stations/Alembic'
import { Bottling } from './stations/Bottling'
import { Cauldron } from './stations/Cauldron'
import { Delivery } from './stations/Delivery'
import { Desk } from './stations/Desk'
import { Mortar } from './stations/Mortar'
import { ShelfGoods } from './stations/Shelf'

export function World() {
  const room = useMemo(buildRoom, [])
  const { motes } = DETAIL[useLevel()]
  return (
    <>
      <color attach="background" args={['#1b110a']} />
      <Director />
      <Anchors />
      <QualityControl />
      <Lights />
      <mesh geometry={room} material={matte} castShadow receiveShadow />
      <WindowLight />
      {motes > 0 && <DustMotes count={motes} />}
      <CandleFlames at={CANDLES} />
      <Rug />
      <Desk />
      <ShelfGoods />
      <Mortar />
      <Cauldron />
      <Alembic />
      <Bottling />
      <Delivery />
      <Cat at={[-1.95, 0.012, -2.35]} />
      <Alchemist />
      <GuidingStar />
    </>
  )
}
