import type { Window } from '../data/balance'
import { t } from '../i18n'
import { HEAT_ZONES, heatZone, type HeatZone } from '../sim/readings'

const LOW = 10
const HIGH = 112
const TOP = 14
const BOTTOM = 204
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

/** A glass thermometer on a wooden back. The gold bracket marks what the recipe asks for. `ahead` is where the second hand of Bram points, for whoever has bought it. */
export function Thermometer({ temp, edges, words, wanted, ahead = null }: { temp: number; edges: readonly number[]; words: Record<HeatZone, string>; wanted: Window | null; ahead?: number | null }) {
  const now = heatZone(temp, edges)
  const limits = [LOW, ...edges, HIGH]
  const height = (at: number) => heightOf(at, limits)
  return (
    <div className="reading" role="meter" aria-label={t.station.thermometer.label} aria-valuemin={0} aria-valuemax={120} aria-valuenow={Math.round(temp)} aria-valuetext={words[now]}>
      <svg viewBox="0 0 54 240" aria-hidden="true">
        {edges.map((edge) => (
          <path key={edge} d={`M41 ${height(edge)}h11`} stroke="#d3b27c" strokeWidth="2" />
        ))}
        {wanted && <path d={`M17 ${height(wanted[1])}h-9v${height(wanted[0]) - height(wanted[1])}h9`} fill="none" stroke="#f0bd4e" strokeWidth="4.500" strokeLinejoin="round" strokeLinecap="round" />}
        <rect x="21" y="6" width="14" height="206" rx="7" fill="#e9e2d0" opacity="0.92" />
        <circle cx="28" cy="221" r="14" fill="#e9e2d0" />
        <circle cx="28" cy="221" r="10.500" fill="#b3261c" />
        <rect x="24.500" y={height(temp)} width="7" height={223 - height(temp)} rx="3.500" fill="#b3261c" />
        <rect x="23.500" y="12" width="2" height="190" rx="1" fill="#fff" opacity="0.7" />
        {ahead !== null && (
          <g className="ahead" data-ahead={Math.round(ahead)} transform={`translate(0 ${height(Math.max(LOW, Math.min(HIGH, ahead)))})`}>
            <path d="M20 0h16" stroke="#4a2d18" strokeWidth="2.200" />
            <path d="M34 0l14-7.500v15z" fill="#f0bd4e" stroke="#4a2d18" strokeWidth="1.800" strokeLinejoin="round" />
          </g>
        )}
      </svg>
      <ol className="zones">
        {HEAT_ZONES.map((zone, i) => (
          <li key={zone} className={zone === now ? 'is-now' : undefined} style={{ top: `${((height(limits[i]!) + height(limits[i + 1]!)) / 2 / 240) * 100}%` }}>
            {words[zone]}
          </li>
        ))}
      </ol>
    </div>
  )
}
