import { useMemo } from 'react'
import { useGame } from '../state/game'
import { useLoading } from './art/progress'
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
import { Lives } from './square/Lives'
import { BramLife } from './square/bram/Life'
import { Doorway } from './square/Doorway'
import { Square } from './square/Square'
import { Alembic } from './stations/Alembic'
import { Bottling } from './stations/Bottling'
import { SettlingJar } from './stations/ElsasTools'
import { Cauldron } from './stations/Cauldron'
import { Delivery } from './stations/Delivery'
import { Desk } from './stations/Desk'
import { Fireside } from './stations/Fireside'
import { Mortar } from './stations/Mortar'
import { Things } from './Things'

const dark = new THREE.MeshBasicMaterial({ vertexColors: true })

export function World() {
  const shell = useMemo(buildRoom, [])
  const { motes, picture } = DETAIL[useLevel()]
  const indoors = useGame((s) => s.place === 'workshop')
  const village = useLoading((s) => s.village)
  return (
    <>
      <color attach="background" args={['#050608']} />
      <Director />
      <Firmament />
      <Anchors />
      <QualityControl />
      <Lights />
      <Doorway />
      <BramLife />
      <Lives />
      {/* Only one of the two places is drawn. The lamps stay outside both: if one came or went, every material would have to be made anew. */}
      <group visible={indoors}>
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
        <SettlingJar />
        <Delivery />
        <Things />
        {!bare && <Fireside />}
        {!bare && <Cat />}
      </group>
      {!bare && <Moments />}
      {village && <Square shown={!indoors} />}
      <Alchemist />
      {!bare && <Sounds />}
      <GuidingStar />
      {picture && <Picture />}
    </>
  )
}
