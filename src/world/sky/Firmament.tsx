import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BALANCE } from '../../data/balance'
import { airOf } from '../../sim/weather'
import { outsideNow, useGame } from '../../state/game'
import { useSettings } from '../../state/settings'
import { useLightning } from './lightning'
import { roomSeen, setDaylight } from '../art/light'
import { inTheOpen, tinge } from '../art/surfaces'
import { DETAIL, useLevel } from '../quality'
import { bare, player } from '../runtime'
import { airNow, getUsedTo, hasVillage, mirrorOf, setAir } from '../square/air'
import { still } from '../square/Square'
import { drawSun, forgetSun, setSunDetail } from '../square/sun'
import { easeLight, emptyLight, lightAt } from './hours'
import { light, skyNow } from './sky'
import { blow } from './wind'
import { drawBeam, prepareBeam } from './beam'
import { valley } from './valley'

const CLEAR = BALANCE.weather.air.clear

/** Three clouds in the four seconds that a brew's hours take. */
const PASSING = (Math.PI * 2) / 1.4

/**
 * Runs the light of the world. Each frame it asks the game for the hour and the weather, and sets the numbers
 * that every surface, window and lamp reads. The title and the intro keep the dusk they were painted in.
 */
export function Firmament() {
  const { gl, scene } = useThree()
  const level = useLevel()
  const shadows = DETAIL[level].shadows > 0
  useEffect(() => setSunDetail(level === 'low' ? 1024 : 2048), [level])
  const wanted = useMemo(emptyLight, [])
  const strike = useLightning()
  useMemo(() => {
    prepareBeam(gl)
    forgetSun(gl)
  }, [gl])
  useEffect(() => {
    const { land, marks } = valley()
    skyNow.land.value = land
    skyNow.marks.value = marks
    // Uploaded while the loading screen is still up, not at the first look out of the window.
    gl.initTexture(land)
    gl.initTexture(marks)
  }, [gl])

  const seen = useMemo(() => ({ first: true, out: false }), [])
  useFrame(({ clock, camera }, frame) => {
    const dt = Math.min(frame, 0.1)
    const game = useGame.getState()
    const { phase, world } = game
    const play = phase === 'play'
    const { reducedMotion } = useSettings.getState()
    // When the hours race by after a brew, the clouds race as well, and their shadows with them.
    const rush = play && game.lapse && !reducedMotion ? Math.sin(Math.min(1, game.lapse.spent / BALANCE.day.lapseSeconds) * Math.PI) : 0
    const air = play ? airOf(world) : CLEAR
    lightAt(play ? world.time : BALANCE.day.title, rush > 0 ? { ...air, cloud: Math.min(1, air.cloud + rush * (0.42 - 0.42 * Math.cos(game.lapse!.spent * PASSING))) } : air, wanted)
    easeLight(light, wanted, seen.first ? 1 : 1 - Math.exp(-3.2 * Math.min(frame, 1)))
    seen.first = false

    const { cloud, rain, mist, stars, lamps, wind, thunder } = light.numbers
    skyNow.weather.value.set(cloud, rain, mist, stars)
    skyNow.lamps.value = lamps
    skyNow.skyTime.value = clock.elapsedTime
    skyNow.drift.value.x += dt * (0.0009 + wind * 0.0052 + rush * 0.09)
    skyNow.drift.value.y += dt * (0.0003 + wind * 0.0011 + rush * 0.02)
    blow(dt, wind, outsideNow(game).gust, reducedMotion)
    skyNow.flash.value = strike(dt, thunder, skyNow.flashAt.value)
    if (play && game.place === 'square' && hasVillage()) {
      // Under the open sky: no window lets the light in, so sun, moon and shadows are another matter.
      drawSun(gl, scene, still, light, player, shadows)
      getUsedTo(camera.position.x, camera.position.z, seen.out ? dt : 99)
      setAir(light, world, skyNow.flash.value, clock.elapsedTime, seen.out ? dt : 99, reducedMotion)
      mirrorOf(gl).redraw(light, !seen.out)
      scene.environment = mirrorOf(gl).environment()
      gl.toneMappingExposure = airNow.exposure
      seen.out = true
      inTheOpen.value = 1
      tinge.value = 0.34
      skyNow.landAir.value = 0.09
      return
    }
    if (seen.out) scene.environment = roomSeen(gl).environment
    seen.out = false
    inTheOpen.value = 0
    tinge.value = 0.05
    skyNow.landAir.value = 0
    setDaylight(gl, light, skyNow.flash.value)
    if (shadows && !bare) drawBeam(gl, scene, light)
  }, -2)
  return null
}
