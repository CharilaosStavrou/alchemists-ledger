import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BALANCE } from '../../data/balance'
import { airOf } from '../../sim/weather'
import { outsideNow, useGame } from '../../state/game'
import { useSettings } from '../../state/settings'
import { useLightning } from './lightning'
import { setDaylight } from '../art/light'
import { DETAIL, useLevel } from '../quality'
import { bare } from '../runtime'
import { easeLight, emptyLight, lightAt } from './hours'
import { light, skyNow } from './sky'
import { blow } from './wind'
import { drawBeam, prepareBeam } from './beam'
import { valley } from './valley'

const CLEAR = BALANCE.weather.air.clear

/**
 * Runs the light of the world. Each frame it asks the game for the hour and the weather, and sets the numbers
 * that every surface, window and lamp reads. The title and the intro keep the dusk they were painted in.
 */
export function Firmament() {
  const { gl, scene } = useThree()
  const shadows = DETAIL[useLevel()].shadows > 0
  const wanted = useMemo(emptyLight, [])
  const strike = useLightning()
  useMemo(() => prepareBeam(gl), [gl])
  useEffect(() => {
    const { land, marks } = valley()
    skyNow.land.value = land
    skyNow.marks.value = marks
    // Uploaded while the loading screen is still up, not at the first look out of the window.
    gl.initTexture(land)
    gl.initTexture(marks)
  }, [gl])

  const seen = useMemo(() => ({ first: true }), [])
  useFrame(({ clock }, frame) => {
    const dt = Math.min(frame, 0.1)
    const game = useGame.getState()
    const { phase, world } = game
    const play = phase === 'play'
    lightAt(play ? world.time : BALANCE.day.title, play ? airOf(world) : CLEAR, wanted)
    easeLight(light, wanted, seen.first ? 1 : 1 - Math.exp(-3.2 * Math.min(frame, 1)))
    seen.first = false

    const { cloud, rain, mist, stars, lamps, wind, thunder } = light.numbers
    skyNow.weather.value.set(cloud, rain, mist, stars)
    skyNow.lamps.value = lamps
    skyNow.skyTime.value = clock.elapsedTime
    skyNow.drift.value.x += dt * (0.0009 + wind * 0.0052)
    skyNow.drift.value.y += dt * (0.0003 + wind * 0.0011)
    blow(dt, wind, outsideNow(game).gust, useSettings.getState().reducedMotion)
    skyNow.flash.value = strike(dt, thunder, skyNow.flashAt.value)
    setDaylight(gl, light, skyNow.flash.value)
    if (shadows && !bare) drawBeam(gl, scene, light)
  }, -2)
  return null
}
