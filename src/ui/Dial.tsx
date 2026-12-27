/** The time and the weather, as a small brass dial: sun or moon on its way over the hills, and what the sky is doing. */
import { t } from '../i18n'
import { hourOf, moonRun, partOf, sunRun, type DayPart } from '../sim/day'
import { airOf, type Weather } from '../sim/weather'
import { useGame } from '../state/game'

const SKY: Record<DayPart, readonly [string, string]> = {
  dawn: ['#7d8cb8', '#e8a98c'],
  day: ['#4f8fc4', '#bcd9e4'],
  evening: ['#5e7ba6', '#f0a24c'],
  dusk: ['#2a3a6b', '#b5665a'],
  night: ['#0c1430', '#26345f'],
}

/** On its arc: 0 at the left rim, 1 at the right. */
const place = (run: number): [number, number] => [24 - Math.cos(run * Math.PI) * 15, 31 - Math.sin(run * Math.PI) * 19]

function Marks({ weather }: { weather: Weather }) {
  const cloud = 'M13 25a4.500 4.500 0 0 1 1-8.900 6 6 0 0 1 11.400-1.500 5 5 0 0 1 7.600 4.200 3.300 3.300 0 0 1 .4 6.200z'
  const line = { fill: 'none', strokeLinecap: 'round' } as const
  switch (weather) {
    case 'cloudy':
      return <path d={cloud} fill="#e8e4da" opacity="0.95" />
    case 'mist':
      return <path d="M9 24c4-2 7 2 11 0s7 2 11 0 5 1 8 0M11 29c4-2 7 2 10 0s7 2 10 0 4 1 6 0" {...line} stroke="#efeae0" strokeWidth="2.200" />
    case 'wind':
      return <path d="M9 19h17c5 0 5-7 .5-6.500M10 24h25c5 0 4.500 7 0 6.300M12 29h11" {...line} stroke="#efeae0" strokeWidth="2.200" />
    case 'rain':
      return (
        <>
          <path d={cloud} fill="#b9bdc2" />
          <path d="M16 28l-2 5M22 28l-2 5M28 28l-2 5" {...line} stroke="#a9d2ec" strokeWidth="2.200" />
        </>
      )
    case 'storm':
      return (
        <>
          <path d={cloud} fill="#7f858f" />
          <path d="M25 23l-6 7h5l-3 7 9-9h-5l3-5z" fill="#ffd561" />
        </>
      )
    default:
      return null
  }
}

/** One short word for everything the dial shows, so that it is only drawn again when that changes. */
const reading = (s: ReturnType<typeof useGame.getState>): string => {
  const { rain, mist, cloud, wind, thunder } = airOf(s.world)
  // What it looks like now, not what is only on its way.
  const weather: Weather = thunder > 0.5 ? 'storm' : rain > 0.3 ? 'rain' : mist > 0.5 ? 'mist' : wind > 0.5 ? 'wind' : cloud > 0.45 ? 'cloudy' : 'clear'
  return `${(Math.round(hourOf(s.world.time) * 8) / 8).toFixed(3)} ${weather}`
}

export function Dial() {
  const [at, weather] = useGame(reading).split(' ') as [string, Weather]
  const hour = Number(at)
  const part = partOf(hour)
  const [high, low] = SKY[part]
  const sun = sunRun(hour)
  const [sx, sy] = place(sun)
  const [mx, my] = place(moonRun(hour))
  const words = t.clock(t.day[part], t.sky[weather])
  return (
    <div className="dial" role="img" aria-label={words} title={words}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id="dial-sky" x2="0" y2="1">
            <stop offset="0.150" stopColor={high} />
            <stop offset="0.8" stopColor={low} />
          </linearGradient>
          <clipPath id="dial-round">
            <circle cx="24" cy="24" r="20" />
          </clipPath>
        </defs>
        <g clipPath="url(#dial-round)">
          <rect width="48" height="48" fill="url(#dial-sky)" />
          {part === 'night' && <path d="M12 14h.1M19 8h.1M31 9h.1M37 17h.1M25 14h.1M9 23h.1" stroke="#dfe6ff" strokeWidth="1.700" strokeLinecap="round" />}
          <path d="M9 31a15 19 0 0 1 30 0" fill="none" stroke="#fff3d0" strokeOpacity="0.300" strokeWidth="1" strokeDasharray="1.500 2.500" />
          {sun > -0.04 && sun < 1.04 ? (
            <g>
              <circle cx={sx} cy={sy} r="7.500" fill="#ffd561" opacity="0.250" />
              <circle cx={sx} cy={sy} r="4.600" fill="#ffdc78" />
            </g>
          ) : (
            <path transform={`translate(${mx} ${my})`} d="M1.500-4.800a5 5 0 1 0 3 7.600 4.300 4.300 0 0 1-3-7.600z" fill="#f2ecd6" />
          )}
          <Marks weather={weather} />
          <path d="M2 35c6-5 11-4 16-1s11-3 17-2 8 1 11-1v17H2z" fill="#2c3a22" />
          <path d="M28 33v-4l1.500-3 1.500 3v4zM33 33v-2.500l2.500-2 2.500 2V33z" fill="#1c2417" />
        </g>
        <circle cx="24" cy="24" r="21" fill="none" stroke="#8a5f1f" strokeWidth="4.400" />
        <circle cx="24" cy="24" r="21.200" fill="none" stroke="#e8b64c" strokeWidth="2.200" />
      </svg>
    </div>
  )
}
