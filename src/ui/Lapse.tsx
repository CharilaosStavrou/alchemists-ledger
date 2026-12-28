/** The hours that a brew has taken go by. The light moves on over the room, and two lines say what has happened. */
import { t } from '../i18n'
import { hourOf } from '../sim/day'
import { brewing, hurryLapse, useGame } from '../state/game'

export function Lapse() {
  const from = useGame((s) => s.lapse?.from)
  const until = useGame((s) => s.lapse?.until)
  const letters = useGame((s) => s.lapse?.letters)
  const waits = useGame((s) => s.lapse !== null && brewing(s))
  if (from === undefined || until === undefined) return null
  return (
    <div className="lapse" role="status" data-hours={until - from} onPointerDown={hurryLapse}>
      <p className="gone">{t.time.gone(until - from)}</p>
      <p>{t.time.now(hourOf(until))}</p>
      {letters && <p>{t.time.letters}</p>}
      {waits && <p>{t.time.waits}</p>}
    </div>
  )
}
