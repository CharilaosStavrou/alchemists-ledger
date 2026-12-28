/** Small ink drawings, made for this game. */
import type { ReactNode } from 'react'
import type { PotionId } from '../data/balance'
import type { ThingId } from '../data/trade'
import type { GrindWord } from '../sim/mortar'

const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const BookIcon = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true" {...line} strokeWidth="2.2">
    <path d="M16 9c-3-2.600-7-3.200-11-3v18c4-.2 8 .4 11 3 3-2.600 7-3.200 11-3V6c-4-.2-8 .4-11 3zM16 9v18" />
    <path d="M9 11.500c1.500 0 2.500.2 3.500.6M9 16c1.500 0 2.500.2 3.500.6M23 11.500c-1.500 0-2.500.2-3.500.6M23 16c-1.500 0-2.500.2-3.500.6" strokeWidth="1.500" />
  </svg>
)

export const GearIcon = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true" {...line} strokeWidth="2.2">
    <circle cx="16" cy="16" r="4" />
    <path d="M16 4.500v4M16 23.500v4M4.500 16h4M23.500 16h4M7.900 7.900l2.800 2.800M21.300 21.300l2.800 2.800M24.100 7.900l-2.800 2.800M10.700 21.300l-2.800 2.800" strokeWidth="3.200" />
    <circle cx="16" cy="16" r="8" />
  </svg>
)

/** The name of a key. The typeface has no arrows, so those are drawn. */
const ARROWS: Record<string, number> = { '←': 180, '→': 0, '↑': -90, '↓': 90 }
export function Key({ name }: { name: string }) {
  const turn = ARROWS[name]
  return (
    <span className="key">
      {turn === undefined ? (
        name
      ) : (
        <svg viewBox="0 0 20 20" aria-hidden="true" {...line} strokeWidth="2.400" style={{ rotate: `${turn}deg` }}>
          <path d="M3 10h13M11 5l5 5-5 5" />
        </svg>
      )}
    </span>
  )
}

export const TurnIcon = ({ back = false }) => (
  <svg viewBox="0 0 38 22" aria-hidden="true" {...line} strokeWidth="2.4" style={back ? { scale: '-1 1' } : undefined}>
    <path d="M3 12c7-5 17-6 30-2M25 3c2 3 5 5 9 7-4 1.500-7 4-9 8" />
  </svg>
)

export const Drop = ({ full }: { full: boolean }) => (
  <svg viewBox="0 0 16 20" aria-hidden="true">
    <path d="M8 1.500C10 6 14 9 14 13a6 6 0 0 1-12 0C2 9 6 6 8 1.500z" fill={full ? '#1f5450' : 'none'} stroke={full ? '#1f5450' : '#8a6a45'} strokeWidth="1.300" />
  </svg>
)

export const Seal = () => (
  <svg className="seal" viewBox="0 0 60 60" aria-hidden="true">
    <path d="M30 3c5 0 7 4 11 5s9 1 11 5 0 8 2 12 5 6 3 11-7 5-9 9-2 9-6 11-8-1-12 0-8 4-12 2-4-7-7-10-9-3-10-8 3-8 3-12-3-8 0-12 8-3 12-5 9-8 14-8z" fill="#8a2b19" />
    <circle cx="30" cy="31" r="17" fill="#7a2415" />
    <path d="M25 20v7c-7 3-7 14 0 14h10c7 0 7-11 0-14v-7M23 20h14" {...line} stroke="#c66a4c" strokeWidth="2.600" />
  </svg>
)

const GRAINS: Record<GrindWord, [number, number, number][]> = {
  whole: [[12, 22, 7], [27, 19, 8], [41, 23, 6.500], [20, 10, 5.500], [34, 9, 5]],
  coarse: [[9, 25, 4], [18, 24, 4.500], [28, 25, 4], [38, 24, 4.500], [47, 26, 3], [14, 16, 3.500], [24, 15, 4], [34, 15, 3.500], [42, 17, 3], [29, 7, 3]],
  medium: [[8, 27, 2.400], [15, 26, 2.700], [22, 27, 2.400], [29, 26, 2.700], [36, 27, 2.400], [43, 26, 2.600], [12, 20, 2.300], [19, 19, 2.500], [26, 20, 2.300], [33, 19, 2.500], [40, 20, 2.200], [17, 13, 2.200], [24, 12, 2.400], [31, 13, 2.200], [27, 6, 2]],
  fine: Array.from({ length: 44 }, (_, i) => [7 + ((i * 7.3) % 40), 28 - Math.floor(i / 9) * 4.4, 1.25] as [number, number, number]).filter(([x, y]) => Math.abs(x - 27) < (y - 3) * 0.86),
  dust: [],
}

export const GrainIcon = ({ word }: { word: GrindWord }) => (
  <svg viewBox="0 0 54 34" aria-hidden="true" fill="currentColor">
    {word === 'dust' && <path d="M5 30C14 27 21 8 27 8s13 19 22 22z" opacity="0.62" />}
    {word === 'dust' && <path d="M12 12c2-2 4 1 6-1M34 7c2-2 4 1 6-1M42 15c2-2 4 1 6-1" {...line} strokeWidth="1.400" />}
    {GRAINS[word].map(([x, y, r], i) =>
      word === 'whole' || word === 'coarse' ? (
        <path key={i} d={`M${x - r} ${y + r * 0.3}l${r * 0.5}-${r * 1.1} ${r}-${r * 0.1} ${r * 0.6} ${r * 0.8}-${r * 0.5} ${r * 0.9}-${r * 1.1} ${r * 0.1}z`} />
      ) : (
        <circle key={i} cx={x} cy={y} r={r} />
      ),
    )}
  </svg>
)

/** A page-sized drawing for each recipe. */
export function RecipeDrawing({ potion }: { potion: PotionId }) {
  const thin = { ...line, strokeWidth: 1.6 }
  const thick = { ...line, strokeWidth: 2.600 }
  if (potion === 'feverDraught')
    return (
      <svg className="drawing" viewBox="0 0 260 190" aria-hidden="true">
        <path {...thick} d="M34 176c22-22 40-52 48-88 5-24 16-48 40-64" />
        <path {...thin} d="M82 88c18-8 34-22 42-44M70 118c-16-10-28-26-32-46M62 134c20 2 40-4 54-16" />
        {[
          'M122 24c22-14 44-14 62-6-18 12-40 16-62 6z', 'M124 44c24 0 42 10 52 24-22 2-40-6-52-24z', 'M116 118c22-4 40 2 52 14-20 6-40 2-52-14z',
          'M38 72c-14-14-18-30-14-46 14 10 20 28 14 46z', 'M104 60c22 6 34 20 38 36-20-2-34-16-38-36z', 'M96 30c-6-16-4-26 4-34 8 12 6 24-4 34z',
        ].map((d) => (
          <g key={d}>
            <path d={d} fill="#6d7f45" opacity="0.5" />
            <path d={d} {...thin} />
          </g>
        ))}
        <path {...thin} d="M126 25c18-4 36-6 54-6M128 46c16 4 30 12 44 20M120 119c16 2 30 6 44 12" opacity="0.6" />
        <g transform="translate(150 128)">
          <path d="M2 40 18 6l22 6-14 36zM44 46 52 8l20 4-6 38z" fill="#a9713f" opacity="0.6" />
          <path {...thick} d="M2 40 18 6l22 6-14 36zM44 46 52 8l20 4-6 38z" />
          <path {...thin} d="m12 34 10-22M18 38l12-24M52 40l6-26M59 42l5-26" opacity="0.7" />
        </g>
      </svg>
    )
  if (potion === 'fieldTonic')
    return (
      <svg className="drawing" viewBox="0 0 260 190" aria-hidden="true">
        <path d="M60 88c4 60 22 84 70 84s66-24 70-84z" fill="#8c5638" opacity="0.42" />
        <path d="M72 82c14-22 34-34 58-34s46 12 58 34z" fill="#a8a196" opacity="0.75" />
        <path {...thick} d="M60 88c4 60 22 84 70 84s66-24 70-84M52 88h156" />
        <path {...thick} d="M72 86c14-24 34-38 58-38s46 14 58 38" />
        <path {...thin} d="M76 128c34 8 74 8 108 0M90 154c26 6 54 6 80 0" opacity="0.6" />
        {[[104, 66], [128, 58], [150, 70], [118, 78], [164, 80], [90, 80]].map(([x, y]) => (
          <path key={x} d={`M${x! - 7} ${y! + 3}l4-9 9-1 5 7-4 7-9 1z`} fill="#3a2a20" />
        ))}
        <path {...thick} d="M168 60 226 12" />
        <path {...thick} d="M168 60c-8-2-16 4-18 12 10 4 18-2 18-12z" fill="#a9713f" fillOpacity="0.5" />
        <path {...thin} d="M112 36c-6-8 4-12-2-22M134 32c-6-8 4-12-2-22M156 36c-6-8 4-12-2-20" opacity="0.7" />
      </svg>
    )
  return (
    <svg className="drawing" viewBox="0 0 260 190" aria-hidden="true">
      <path d="M150 104c-16 34 4 52 32 52s48-18 32-52z" fill="#a35a28" opacity="0.5" />
      <path {...thick} d="M168 62c4 16-34 40-24 70 5 16 22 24 38 24s33-8 38-24c10-30-28-54-24-70" />
      <path d="M160 62c-8-26 4-44 22-44s30 18 22 44z" fill="#bf6f3e" opacity="0.5" />
      <path {...thick} d="M160 62c-8-26 4-44 22-44s30 18 22 44zM182 18V8" />
      <path {...thick} d="M160 34C120 26 88 52 66 98M163 46C128 42 102 62 78 104" />
      <path {...thick} d="M66 98l12 6" />
      <path d="M44 158h48c8 0 12-8 8-14L82 126H54l-18 18c-4 6 0 14 8 14z" fill="#86bfae" opacity="0.6" />
      <path {...thick} d="M60 116v12c0 6-26 14-26 26 0 10 8 14 18 14h32c10 0 18-4 18-14 0-12-26-20-26-26v-12M56 114h24" />
      <path d="M69 104c3 5 5 7 5 9a5 5 0 0 1-10 0c0-2 2-4 5-9z" fill="#4c8a78" />
      <path {...thin} d="M152 164l-8 20M212 164l8 20M150 164h64" />
      <path d="M182 160c8 8 10 14 6 22h-14c-4-8 2-12 8-22z" fill="#d9772a" opacity="0.8" />
      <path {...thin} d="M182 160c8 8 10 14 6 22M182 160c-6 10-12 14-8 22" />
      <path {...thin} d="M150 118c20 6 44 6 64 0" opacity="0.6" />
    </svg>
  )
}

/** A silver penny, struck a little off the middle. */
export const Coin = () => (
  <svg className="coin" viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 3c5 0 9 1.500 12 5s5 8 5 12-1.500 9-5 12.500S24 37 20 37 11 36 7.500 32 3 25 3 20s1-9 4.500-12.500S15 3 20 3z" fill="#c3c0b8" stroke="#5d564c" strokeWidth="1.800" />
    <circle cx="20.500" cy="20" r="12.500" fill="#d9d6cd" stroke="#7d766a" strokeWidth="1.300" strokeDasharray="1.500 2" />
    <path d="M20.500 11v18M12 20h17M16 15.500l9 9M25 15.500l-9 9" fill="none" stroke="#6c655a" strokeWidth="1.900" strokeLinecap="round" />
  </svg>
)

/** What he has learned, as a sprig: each leaf is a tenth of the way to the next level. */
export function Sprig({ share }: { share: number }) {
  const grown = Math.round(Math.max(0, Math.min(1, share)) * 10)
  return (
    <svg className="sprig" viewBox="0 0 300 70" aria-hidden="true">
      <path d="M6 48C60 30 110 58 160 40s90-14 134-6" {...line} stroke="#4a2d18" strokeWidth="2.400" />
      {Array.from({ length: 10 }, (_, i) => {
        const x = 22 + i * 28
        const y = 45 + Math.sin(i * 1.15 + 0.4) * 5 - i * 0.7
        const up = i % 2 === 0
        return (
          <path
            key={i}
            transform={`translate(${x} ${y}) scale(1 ${up ? 1 : -1}) rotate(${-32 + (i % 3) * 6})`}
            d="M0 0C4-12 14-20 27-20 24-7 14 0 0 0z"
            fill={i < grown ? '#5d7a3c' : 'none'}
            fillOpacity="0.8"
            {...{ stroke: i < grown ? '#39501f' : '#a68a5c' }}
            strokeWidth="1.700"
            strokeLinejoin="round"
          />
        )
      })}
    </svg>
  )
}

/** A quill in its inkpot, for a page without letters. */
export const Quill = () => (
  <svg className="drawing" viewBox="0 0 260 190" aria-hidden="true">
    <path d="M92 118c-8 22-10 40 4 50h52c14-10 12-28 4-50z" fill="#3b4a57" opacity="0.55" />
    <path {...line} strokeWidth="2.600" d="M92 118c-8 22-10 40 4 50h52c14-10 12-28 4-50M86 118h72M98 108h48M98 108l-6 10M146 108l6 10" />
    <path d="M128 110C132 70 158 30 206 12c2 34-22 66-58 78z" fill="#efe2bf" />
    <path {...line} strokeWidth="2.200" d="M122 128C128 78 154 32 206 12c2 34-22 66-60 80M130 104C146 68 168 40 200 18" />
    <path {...line} strokeWidth="1.500" opacity="0.7" d="M150 74l18 4M160 60l18 2M172 46l14 1M144 84l12 5" />
    <path {...line} strokeWidth="1.500" opacity="0.6" d="M44 172c20-6 34-2 44 2M170 174c16-4 34-4 50 0" />
  </svg>
)

/** What lies on the counter of Bram. */
export function ThingDrawing({ thing }: { thing: ThingId }) {
  const thick = { ...line, stroke: '#4a2d18', strokeWidth: 2.600 }
  const thin = { ...line, stroke: '#4a2d18', strokeWidth: 1.500 }
  const [iron, copper, wood, stone] = ['#6d6a66', '#bf6f3e', '#a9713f', '#a8a196']
  const drawings: Record<ThingId, ReactNode> = {
    mortar: (
      <>
        <path d="M16 38c1 22 10 32 34 32s33-10 34-32z" fill={stone} opacity="0.75" />
        <path d="M17 44h66l-2 9H19z" fill={iron} />
        <path {...thick} d="M12 38h76M16 38c1 22 10 32 34 32s33-10 34-32M38 70l-6 12h36l-6-12M17 45h66M19 54h62" />
        <path d="M52 40 70 8c3-5 11-1 9 5L62 42z" fill={stone} />
        <path {...thick} d="M52 38 70 8c3-5 11-1 9 5L64 38" />
        <path {...thin} d="M26 49.500h.1M50 49.500h.1M74 49.500h.1" strokeWidth="4" />
      </>
    ),
    rack: (
      <>
        {[[24, 58], [42, 58], [60, 58], [33, 43], [51, 43]].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r="8.500" fill={wood} opacity="0.8" />
            <circle {...thin} cx={x} cy={y} r="8.500" strokeWidth="2.200" />
            <circle {...thin} cx={x} cy={y} r="4" opacity="0.7" />
          </g>
        ))}
        <path {...thick} stroke={iron} strokeWidth="4" d="M8 14v58h70V30M8 72l-2 10M78 72l2 10" />
        <path {...thin} d="M90 70c-6-8 4-12-2-20s4-12-1-20" opacity="0.6" />
      </>
    ),
    marks: (
      <>
        <rect x="30" y="6" width="40" height="80" rx="5" fill={wood} opacity="0.7" />
        <rect {...thick} x="30" y="6" width="40" height="80" rx="5" />
        <path d="M47 16h6v50h-6z" fill="#e9e2d0" />
        <circle cx="50" cy="71" r="7.500" fill="#b3261c" />
        <path d="M50 70V42" stroke="#b3261c" strokeWidth="4" />
        <path {...thin} d="M47 66V18a3 3 0 0 1 6 0v48" strokeWidth="2" />
        <path {...thin} d="M36 20h6M36 30h6M36 40h6M36 50h6M36 60h6" />
        <path d="M56 28l18-7v14z" fill="#e0a93c" stroke="#4a2d18" strokeWidth="2" strokeLinejoin="round" />
      </>
    ),
    bellows: (
      <>
        <path d="M12 60C8 34 28 16 52 26l24 18-20 26C40 84 16 80 12 60z" fill={wood} opacity="0.75" />
        <path {...thick} d="M12 60C8 34 28 16 52 26l24 18-20 26C40 84 16 80 12 60z" />
        <path {...thin} d="M20 62c-2-20 12-32 30-26M28 66c0-14 10-22 26-20M36 70c2-10 10-14 24-12" />
        <path {...thick} stroke={iron} strokeWidth="6" d="M68 50l20 14" />
        <path {...thick} d="M14 34 4 24M22 78l-6 10" strokeWidth="5" stroke={wood} />
        <circle cx="34" cy="52" r="4" fill="#e0a93c" stroke="#4a2d18" strokeWidth="1.500" />
      </>
    ),
    coil: (
      <>
        <path {...line} stroke={copper} strokeWidth="6" d="M14 10h22c30 0 46 4 46 10S20 24 20 32s62 4 62 12-62 4-62 12 62 4 62 12-40 6-46 6v12" />
        <path {...thin} d="M14 7h22c30 0 49 5 49 13M20 29c4-5 60-4 64-2M20 41c-6-8 60-5 64 0M20 53c-6-8 60-5 64 0M20 65c-6-8 60-5 64 0" opacity="0.75" />
        <path d="M36 88c2 3 3 4 3 6a3 3 0 0 1-6 0c0-2 1-3 3-6z" fill="#4c8a78" />
      </>
    ),
    cauldron: (
      <>
        <path d="M14 32c-8 26 6 46 36 46s44-20 36-46z" fill={iron} opacity="0.8" />
        <path {...thick} d="M10 26h80M14 32c-8 26 6 46 36 46s44-20 36-46M12 26l2 6h72l2-6M26 74l-6 14M74 74l6 14" strokeWidth="3.400" />
        <path {...thick} d="M12 34c-9 2-9 14 0 14M88 34c9 2 9 14 0 14" />
        <path {...thin} d="M12 46h76M14 58h72" strokeWidth="2.600" />
        <path {...thin} d="M24 40h.1M40 40h.1M60 40h.1M76 40h.1" strokeWidth="4" />
        <path {...thin} d="M36 18c-5-6 3-8-1-14M52 18c-5-6 3-8-1-14M68 18c-5-6 3-8-1-14" opacity="0.6" />
      </>
    ),
  }
  return (
    <svg className="thing" viewBox="0 0 100 100" aria-hidden="true">
      {drawings[thing]}
    </svg>
  )
}

/** An eye from the peacock's tail. It is stamped on the label of a bottle that could not be better. */
export const Plume = () => (
  <svg className="plume" viewBox="0 0 42 52" aria-hidden="true">
    <path d="M21 51C20 40 20 34 21 28" {...line} stroke="#7a5a22" strokeWidth="1.800" />
    <path d="M21 2c11 3 17 12 14 21-2 7-8 11-14 12-6-1-12-5-14-12C4 14 10 5 21 2z" fill="#3f7a3c" />
    <path d="M21 6c8 3 12 9 10 16-2 5-6 8-10 9-4-1-8-4-10-9-2-7 2-13 10-16z" fill="#c9772a" />
    <path d="M21 10c6 2 8 7 7 11s-4 6-7 7c-3-1-6-3-7-7s1-9 7-11z" fill="#1f8a92" />
    <path d="M21 15c3 1 4 3 4 6 0 2-2 4-4 4s-4-2-4-4c0-3 1-5 4-6z" fill="#1c2060" />
  </svg>
)

/** One, two or three small bottles, side by side. */
export function BottlesIcon({ count }: { count: number }) {
  return (
    <svg className="bottles" viewBox={`0 0 ${count * 20 + 4} 32`} height="32" width={count * 20 + 4} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(${i * 20 + 12} 0)`}>
          <path d="M-3 7v7c-7 4-7 15 0 15h6c7 0 7-11 0-15V7z" fill="currentColor" opacity="0.32" />
          <path d="M-3 7v7c-7 4-7 15 0 15h6c7 0 7-11 0-15V7M-4.500 7h9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M-2.200 2.500h4.400V7h-4.400z" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}
