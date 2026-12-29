/** Small drawings of everything he can wear, in the colours of the dyes. */
import type { ReactNode } from 'react'
import type { ClothesId, Slot } from '../data/clothes'

const [WOAD, MADDER, WELD, WALNUT, GREEN, DEEP] = ['#3c5f92', '#a63a2b', '#d3a634', '#6d4a30', '#66744a', '#2f5a45']
const [LINEN, LAMB, HIDE, DARK, KID, STRAW, BRASS] = ['#efe6cf', '#dcc9a2', '#8a5a35', '#4b382b', '#cfae83', '#dcb45c', '#e0a93c']
const line = { fill: 'none', stroke: '#4a2d18', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const thick = { ...line, strokeWidth: 2.6 }
const thin = { ...line, strokeWidth: 1.5 }

const gown = (colour: string, hem: number, sleeve: 'narrow' | 'wide' | 'rolled', more?: ReactNode): ReactNode => {
  const arm = { narrow: ['M32 22 14 60l9 4 13-26', 'M68 22l18 38-9 4-13-26'], wide: ['M32 22 8 60l18 10 10-32', 'M68 22l24 38-18 10-10-32'], rolled: ['M32 22 18 46l11 6 7-14', 'M68 22l14 24-11 6-7-14'] }[sleeve]
  const body = `M38 12c4 6 20 6 24 0l8 8-6 26 ${hem > 80 ? 14 : 9} ${hem - 46}c-18 6-38 6-56 0l${hem > 80 ? 14 : 9}-${hem - 46}-6-26z`
  return (
    <>
      <path d={`${arm.join('')}${body}`} fill={colour} opacity="0.85" />
      <path {...thick} d={`${arm.join('')}${body}`} />
      <path {...thin} d={`M36 46h28M42 54l-4 ${hem - 60}M58 54l4 ${hem - 60}M50 56v${hem - 58}`} opacity="0.7" />
      {more}
    </>
  )
}
const apron = (colour: string, bib: boolean, more?: ReactNode): ReactNode => (
  <>
    {bib && <path {...thin} d="M36 20C38 2 62 2 64 20" strokeWidth="3" />}
    <path d={bib ? 'M36 20h28l2 20 14 6-6 44H26l-6-44 14-6z' : 'M18 30h64l-4 58H22z'} fill={colour} opacity="0.85" />
    <path {...thick} d={bib ? 'M36 20h28l2 20 14 6-6 44H26l-6-44 14-6z' : 'M18 30h64l-4 58H22z'} />
    {more}
  </>
)
const glove = (colour: string, tips: boolean, more?: ReactNode): ReactNode => (
  <>
    <path d={tips ? 'M30 60C22 44 20 34 24 32s8 8 10 14L32 18c0-7 8-7 9 0l2 20 1-26c0-7 9-7 9 0l1 26 4-22c1-7 9-5 8 1l-3 26 5-10c3-6 9-3 7 3L66 60z' : 'M30 60C24 48 22 42 26 40s6 4 8 8l-1-16c0-6 8-6 9 0l1 8 1-12c0-6 9-6 9 0l1 12 3-10c1-6 9-4 8 1l-2 12 4-4c3-4 8-1 6 4l-7 17z'} fill={colour} opacity="0.85" />
    <path {...thick} d={tips ? 'M30 60C22 44 20 34 24 32s8 8 10 14L32 18c0-7 8-7 9 0l2 20 1-26c0-7 9-7 9 0l1 26 4-22c1-7 9-5 8 1l-3 26 5-10c3-6 9-3 7 3L66 60' : 'M30 60C24 48 22 42 26 40s6 4 8 8l-1-16c0-6 8-6 9 0l1 8 1-12c0-6 9-6 9 0l1 12 3-10c1-6 9-4 8 1l-2 12 4-4c3-4 8-1 6 4l-7 17'} />
    {more}
  </>
)
const cuff = (colour: string, wide: number): ReactNode => (
  <>
    <path d={`M30 60h36l${wide} 30H${30 - wide}z`} fill={colour} opacity="0.85" />
    <path {...thick} d={`M30 60h36l${wide} 30H${30 - wide}z`} />
  </>
)

const DRAWN: Record<ClothesId, ReactNode> = {
  cap: (<><path d="M16 62C14 30 34 18 54 20s34 16 32 40c-20-8-50-8-70 2z" fill={HIDE} opacity="0.85" /><path {...thick} d="M16 62C14 30 34 18 54 20s34 16 32 40c-20-8-50-8-70 2zM12 66c22-14 56-14 78-2" /></>),
  journeyman: (<><path d="M8 62c14-12 24-10 26-14 2-26 10-32 26-30s18 14 18 30c4 4 12 4 16 16-26 12-62 12-86-2z" fill={HIDE} opacity="0.85" /><path {...thick} d="M8 62c14-12 24-10 26-14 2-26 10-32 26-30s18 14 18 30c4 4 12 4 16 16-26 12-62 12-86-2zM34 50c14 6 32 6 44 0" /><path d="M72 48C76 20 90 8 96 6c-2 16-8 34-20 44z" fill={MADDER} opacity="0.8" /><path {...thin} d="M72 48C76 20 90 8 96 6c-2 16-8 34-20 44" /></>),
  coif: (<><path d="M20 70C12 34 30 14 52 14s38 18 30 54c-6-16-10-22-16-26-10 4-24 4-32 0-6 6-10 14-14 28z" fill={LINEN} /><path {...thick} d="M20 70C12 34 30 14 52 14s38 18 30 54c-6-16-10-22-16-26-10 4-24 4-32 0-6 6-10 14-14 28zM20 70l8 18M82 68l-8 20" /><path {...thin} d="M52 14c2 10 2 20 0 30" /></>),
  straw: (<><path d="M4 62c10-10 24-8 26-12 2-20 8-24 20-24s20 4 22 24c4 4 16 2 24 12-26 12-68 12-92 0z" fill={STRAW} /><path {...thick} d="M4 62c10-10 24-8 26-12 2-20 8-24 20-24s20 4 22 24c4 4 16 2 24 12-26 12-68 12-92 0z" /><path d="M30 44c12 5 30 5 41 0l1 8c-12 6-31 6-43 0z" fill={MADDER} /><path {...thin} d="M34 34c10 4 24 4 32 0M14 62c22 8 50 8 72 0" opacity="0.7" /></>),
  chaperon: (<><path d="M22 46C10 26 30 8 48 14s14 10 26 8 20 10 14 26c-2 14-10 26-16 32-2-14-2-22-6-32-16 6-32 6-44-2z" fill={MADDER} opacity="0.85" /><path {...thick} d="M22 46C10 26 30 8 48 14s14 10 26 8 20 10 14 26c-2 14-10 26-16 32-2-14-2-22-6-32" /><path d="M14 48c0-12 60-12 60 2s-60 14-60-2z" fill="#8c2f22" /><path {...thick} d="M14 48c0-12 60-12 60 2s-60 14-60-2zM28 41l2 18M44 40v20M60 41l-2 18" strokeWidth="2.2" /></>),
  acorn: (<><path d="M26 54C24 26 36 8 50 8s28 16 24 46z" fill={WOAD} opacity="0.9" /><path {...thick} d="M26 54C24 26 36 8 50 8s28 16 24 46" /><path d="M16 54c0-10 68-10 68 0v10c0 12-68 12-68 0z" fill={LAMB} /><path {...thick} d="M16 54c0-10 68-10 68 0v10c0 12-68 12-68 0z" /><path {...thin} d="M26 60l4 4M40 62l3 5M54 63l4 4M68 60l4 4" /></>),

  robe: gown(GREEN, 88, 'wide', <path {...thick} d="M36 18c8 8 20 8 28 0" strokeWidth="5" stroke="#4d5a38" />),
  master: gown(DEEP, 92, 'wide', <><path {...line} d="M38 14c-2 14 6 22 12 32 6-10 14-18 12-32" stroke={LAMB} strokeWidth="6" /><path {...line} d="M26 86c16 5 34 5 48 0" stroke={WELD} strokeWidth="2.6" strokeDasharray="2 4" /></>),
  yellow: gown(WELD, 74, 'rolled', <><path {...line} d="M18 48l11 6M82 48l-11 6" stroke={LINEN} strokeWidth="5" /><path {...thick} d="M40 74l-2 18M60 74l2 18" stroke={WALNUT} strokeWidth="7" /></>),
  red: gown(MADDER, 72, 'narrow', <><path {...line} d="M50 18v54M27 72c14 4 32 4 46 0" stroke={LAMB} strokeWidth="5" /><path {...line} d="M50 22v22" stroke={BRASS} strokeWidth="3.4" strokeDasharray="0.1 5" /><path {...thick} d="M42 76v16M58 76v16" stroke={DARK} strokeWidth="7" /></>),
  brown: gown(WALNUT, 90, 'wide', <path d="M45 16h10l-3 28 6 44H42l6-44z" fill="#e3cfa4" />),
  blue: gown(WOAD, 92, 'wide', <path {...thin} d="M34 58l-6 28M66 58l6 28M46 58l-2 30M54 58l2 30" />),

  leather: apron(HIDE, true, <path {...thin} d="M40 26h20M30 70l6 4M60 62l8 2" />),
  adept: apron('#a4602f', true, <><path {...line} d="M40 25h20l2 17 12 7-5 36H31l-5-36 12-7z" stroke={BRASS} strokeWidth="1.8" /><path {...thin} d="M32 60h14v14H32zM54 60h14v14H54z" /></>),
  linen: apron(LINEN, false, <><path {...thin} d="M34 40l-3 44M50 40v46M66 40l3 44" opacity="0.6" /><path {...thick} d="M18 30l-10 6M82 30l10 6" /></>),
  canvas: apron('#6f8ba8', true, <path {...thin} d="M32 58h16v16H32zM54 58h16v16H54zM42 26h16v9H42z" />),
  waxed: apron(DARK, true, <path {...line} d="M26 52l5 34h38l5-34" stroke="#cdb58b" strokeWidth="1.6" strokeDasharray="3 4" />),

  gloves: glove(HIDE, true, cuff(HIDE, 8)),
  adepts: glove(DEEP, true, <>{cuff(DEEP, 9)}<path {...line} d="M27 70h42M23 84h50" stroke={WELD} strokeWidth="2.4" /></>),
  mitts: glove(MADDER, false, <>{cuff(MADDER, 1)}<path {...thin} d="M36 64v24M42 64v24M48 64v24M54 64v24M60 64v24" /></>),
  fine: glove(KID, true, cuff(KID, 2)),
  thick: glove('#5b3a28', true, <>{cuff('#5b3a28', 12)}<path {...line} d="M20 88h56" stroke={LAMB} strokeWidth="7" /></>),

  cloak: (<><path d="M36 16c8 8 20 8 28 0 16 8 24 40 24 72-26 6-50 6-76 0 0-32 8-64 24-72z" fill="#5d5140" opacity="0.9" /><path {...thick} d="M36 16c8 8 20 8 28 0 16 8 24 40 24 72-26 6-50 6-76 0 0-32 8-64 24-72zM34 14c-2 14 34 14 32 0M50 26l-6 62M50 26l8 62" /><circle cx="44" cy="27" r="3" fill={BRASS} /><circle cx="56" cy="27" r="3" fill={BRASS} /></>),
}
/** An empty peg. */
const PEG = (
  <>
    <path {...thick} d="M50 20v26M50 46c-10 0-14 8-10 14M50 46c10 0 14 8 10 14" strokeWidth="4" />
    <path {...thin} d="M34 14h32v8H34z" />
  </>
)
const PARTS: Record<Slot, ReactNode> = { hat: DRAWN.cap, robe: DRAWN.robe, apron: DRAWN.leather, gloves: DRAWN.gloves, cloak: DRAWN.cloak }

export const ClothesDrawing = ({ id }: { id: ClothesId | null }) => (
  <svg className="thing" viewBox="0 0 100 100" aria-hidden="true">
    {id ? DRAWN[id] : PEG}
  </svg>
)
export const SlotDrawing = ({ slot }: { slot: Slot }) => (
  <svg className="slot" viewBox="0 0 100 100" aria-hidden="true">
    {PARTS[slot]}
  </svg>
)
