import { t } from '../i18n'
import { useLoading } from '../world/art/progress'

/** Fills with the bytes that have really arrived. */
export function LoadingBar() {
  const share = useLoading((s) => s.share)
  const percent = Math.round(share * 100)
  return (
    <>
      <p className="what">{t.menu.loading}</p>
      <div className="bar" role="progressbar" aria-label={t.menu.loading} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <span style={{ transform: `scaleX(${share.toFixed(3)})` }} />
      </div>
    </>
  )
}
