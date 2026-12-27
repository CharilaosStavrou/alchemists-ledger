import { useMemo } from 'react'
import * as THREE from 'three'
import { Room } from './art/Room'
import { Cat } from './Cat'
import { Alchemist } from './character/Alchemist'
import { Director } from './Director'
import { DustMotes, WindowLight } from './fx/Air'
import { CandleFlames } from './fx/Flames'
import { Moments } from './fx/Moments'
import { Lights } from './Lights'
import { Sounds } from '../sound/Sounds'
import { Anchors, GuidingStar } from './Markers'
import { buildRoom } from './models/room'
import { Picture } from './Picture'
import { DETAIL, QualityControl, useLevel } from './quality'
import { bare } from './runtime'
import { Firmament } from './sky/Firmament'
import { Alembic } from './stations/Alembic'
import { Bottling } from './stations/Bottling'
import { Cauldron } from './stations/Cauldron'
import { Delivery } from './stations/Delivery'
import { Desk } from './stations/Desk'
import { Fireside } from './stations/Fireside'
import { Mortar } from './stations/Mortar'

const dark = new THREE.MeshBasicMaterial({ vertexColors: true })

export function World() {
  const shell = useMemo(buildRoom, [])
  const { motes, picture } = DETAIL[useLevel()]
  return (
    <>
      <color attach="background" args={['#050608']} />
      <Director />
      <Firmament />
      <Anchors />
      <QualityControl />
      <Lights />
      <Room />
      <mesh geometry={shell} material={dark} />
      <WindowLight />
      {motes > 0 && <DustMotes count={motes} />}
      <CandleFlames />
      <Desk />
      <Mortar />
      <Cauldron />
      <Alembic />
      <Bottling />
      <Delivery />
      {!bare && <Fireside />}
      {!bare && <Cat />}
      <Alchemist />
      {!bare && <Moments />}
      {!bare && <Sounds />}
      <GuidingStar />
      {picture && <Picture />}
    </>
  )
}
