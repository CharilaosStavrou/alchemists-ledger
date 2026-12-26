import type { Window } from '../data/balance'
import { t } from '../i18n'
import { HEAT_ZONES, heatZone, type HeatZone } from '../sim/readings'

const LOW = 10
const HIGH = 112
const TOP = 26
const BOTTOM = 236
/** Share of the glass given to each zone, from cold to fierce, so every word has room. */
const SHARES = [0.17, 0.21, 0.24, 0.22, 0.16]

/** Straight within a zone, stretched between zones. */
function heightOf(temp: number, limits: readonly number[]): number {
  let share = 0
  SHARES.forEach((size, i) => {
    const [from, to] = [limits[i]!, limits[i + 1]!]
    share += size * Math.min(1, Math.max(0, (temp - from) / (to - from)))
  })
  return BOTTOM - share * (BOTTOM - TOP)
}

/** A glass thermometer on a wooden back. The gold bracket marks what the recipe asks for. */
export function Thermometer({ temp, edges, words, wanted }: { temp: number; edges: readonly number[]; words: Record<HeatZone, string>; wanted: Window | null }) {
  const now = heatZone(temp, edges)
  const limits = [LOW, ...edges, HIGH]
  const height = (at: number) => heightOf(at, limits)
  return (
    <div className="reading" role="meter" aria-label={t.station.thermometer.label} aria-valuemin={0} aria-valuemax={120} aria-valuenow={Math.round(temp)} aria-valuetext={words[now]}>
      <svg viewBox="0 0 150 280">
        <path d="M8 8c40-5 92-4 134 0 4 80 3 180-1 264-44 4-92 4-132 0C4 190 4 90 8 8z" fill="#4b2f1b" />
        <path d="M13 13c38-4 84-3 124 0 3 78 3 176-1 254-40 3-84 3-122 0C9 188 9 92 13 13z" fill="#6b4527" />
        <path d="M20 40c30 3 70-2 110 1M18 120c40-4 70 3 114 0M19 210c36 3 74-3 112 1" stroke="#5a3820" strokeWidth="2" fill="none" />
        {HEAT_ZONES.map((zone, i) => {
          const y = (height(limits[i]!) + height(limits[i + 1]!)) / 2
          return (
            <text key={zone} x="58" y={y + 5} fontFamily="Alegreya, serif" fontSize={zone === now ? 19.500 : 16.500} fontWeight={zone === now ? 700 : 400} fill={zone === now ? '#ffe9b8' : '#d3b27c'}>
              {words[zone]}
            </text>
          )
        })}
        {edges.map((edge) => (
          <path key={edge} d={`M42 ${height(edge)}h11`} stroke="#d3b27c" strokeWidth="1.800" />
        ))}
        {wanted && <path d={`M22 ${height(wanted[1])}h-8v${height(wanted[0]) - height(wanted[1])}h8`} fill="none" stroke="#f0bd4e" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />}
        <rect x="25" y="18" width="13" height="228" rx="6.500" fill="#e9e2d0" opacity="0.92" />
        <circle cx="31.500" cy="250" r="12.500" fill="#e9e2d0" />
        <circle cx="31.500" cy="250" r="9.500" fill="#b3261c" />
        <rect x="28.500" y={height(temp)} width="6" height={252 - height(temp)} rx="3" fill="#b3261c" />
        <rect x="27.500" y="24" width="2" height="210" rx="1" fill="#fff" opacity="0.7" />
      </svg>
    </div>
  )
}
