/**
 * A step up. For a new level a few words appear over the room and go again by themselves, and he can walk on at once.
 * For a new rank everything holds its breath for a moment, see Director.tsx.
 */
import { useEffect } from 'react'
import { t } from '../i18n'
import { finishRising, useGame } from '../state/game'
import { rewardsBetween } from '../trade/trade'

const SECONDS = { level: 6.5, rank: 9 } as const

export function Rise() {
  const risen = useGame((s) => (s.phase === 'play' ? s.risen : null))
  useEffect(() => {
    if (!risen) return
    const timer = setTimeout(finishRising, SECONDS[risen.rank ? 'rank' : 'level'] * 1000)
    return () => clearTimeout(timer)
  }, [risen])
  if (!risen) return null
  const gifts = rewardsBetween(risen.from, risen.to)
  const { plain } = t.rise
  return (
    <div className={`rise${risen.rank ? ' is-rank' : ''}`} role="status" data-level={risen.to}>
      <p className="step">{risen.rank ? t.ranks[risen.rank] : t.rank.level(risen.to)}</p>
      {risen.rank && <p className="of">{t.rank.level(risen.to)}</p>}
      {(gifts.length > 0 ? gifts.map((g) => t.rise[g]) : [plain[risen.to % plain.length]!]).map((line) => (
        <p key={line} className="gift">
          {line}
        </p>
      ))}
      {risen.rank && (
        <button type="button" className="board main" autoFocus onClick={finishRising}>
          {t.rise.go}
        </button>
      )}
    </div>
  )
}
