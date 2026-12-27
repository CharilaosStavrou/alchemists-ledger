import { useEffect, useRef } from 'react'
import { t } from '../i18n'
import { QUALITIES, SENSITIVITY, TEXT_SIZES, VOLUMES } from '../save/save'
import { returnToTitle, setSettingsOpen, useGame } from '../state/game'
import { changeSettings, useSettings } from '../state/settings'

function Options<T extends string>({ name, note, values, words, now, pick, disabled = false }: { name: string; note?: string; values: readonly T[]; words: Record<T, string>; now: T; pick: (v: T) => void; disabled?: boolean }) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <div className="options" role="radiogroup" aria-label={name}>
        {values.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={v === now} className="option" disabled={disabled} onClick={() => pick(v)}>
            {words[v]}
          </button>
        ))}
      </div>
      {note && <p className="note">{note}</p>}
    </fieldset>
  )
}

export function SettingsSheet() {
  const open = useGame((s) => s.settingsOpen)
  return open ? <Open /> : null
}

function Open() {
  const s = useSettings()
  const playing = useGame((g) => g.phase === 'play')
  const words = t.settings
  const sheet = useRef<HTMLDivElement>(null)
  const close = () => setSettingsOpen(false)

  useEffect(() => {
    sheet.current?.focus()
    // During play the game's own Escape key handles this.
    if (playing) return
    const key = (e: KeyboardEvent) => e.code === 'Escape' && setSettingsOpen(false)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [playing])

  return (
    <div className="veil" style={{ alignItems: 'start' }} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet settings on-paper" role="dialog" aria-modal="true" aria-label={words.title} ref={sheet} tabIndex={-1} style={{ outline: 'none', marginBlock: 'auto' }}>
        <h2>{words.title}</h2>
        <div className="rows">
          <Options name={words.quality} note={words.qualityNote} values={QUALITIES} words={words.qualities} now={s.quality} pick={(quality) => changeSettings({ quality })} />
          <div>
            <label className="name" htmlFor="sensitivity">
              {words.sensitivity}
            </label>
            <input id="sensitivity" type="range" min={SENSITIVITY.min} max={SENSITIVITY.max} step={0.1} value={s.sensitivity} onChange={(e) => changeSettings({ sensitivity: Number(e.target.value) })} />
          </div>
          <Options name={words.textSize} values={TEXT_SIZES} words={words.textSizes} now={s.textSize} pick={(textSize) => changeSettings({ textSize })} />
          <Options
            name={words.reducedMotion}
            note={words.reducedMotionNote}
            values={['off', 'on'] as const}
            words={{ on: words.on, off: words.off }}
            now={s.reducedMotion ? 'on' : 'off'}
            pick={(v) => changeSettings({ reducedMotion: v === 'on' })}
          />
          <Options
            name={words.flashes}
            note={words.flashesNote}
            values={['off', 'on'] as const}
            words={{ on: words.on, off: words.off }}
            // Reduced motion has the last word on this.
            disabled={s.reducedMotion}
            now={s.flashes && !s.reducedMotion ? 'on' : 'off'}
            pick={(v) => changeSettings({ flashes: v === 'on' })}
          />
          <div>
            <Options name={words.sound} values={['on', 'off'] as const} words={{ on: words.on, off: words.off }} now={s.muted ? 'off' : 'on'} pick={(v) => changeSettings({ muted: v === 'off' })} />
            <div className={`volumes${s.muted ? ' is-muted' : ''}`}>
              {VOLUMES.map((v) => (
                <div key={v}>
                  <label htmlFor={`volume-${v}`}>{words.volumes[v]}</label>
                  <input id={`volume-${v}`} type="range" min={0} max={1} step={0.05} value={s[v]} disabled={s.muted} onChange={(e) => changeSettings({ [v]: Number(e.target.value) })} />
                </div>
              ))}
            </div>
          </div>
          <section>
            <h3>{words.controls}</h3>
            <dl>
              {words.controlList.map(([key, what]) => (
                <div key={key} style={{ display: 'contents' }}>
                  <dt>{key}</dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h3>{words.credits}</h3>
            {words.creditLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
        </div>
        <div className="choices">
          <button type="button" className="board main" onClick={close}>
            {words.close}
          </button>
          {playing && (
            <button type="button" className="board plain" onClick={returnToTitle}>
              {words.toTitle}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
