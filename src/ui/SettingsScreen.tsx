import { useEffect, useState } from 'react'
import type { Learner, LearnFont, MotionSetting, SchedulingChoice, ThemeSetting } from '../domain/types'
import { BackupScreen } from './BackupScreen'
import { defaultLearnFont, learnFonts, loadAllLearnFonts } from './fonts'
import { playCue } from './sounds'
import { SourcesPanel } from './SourcesPanel'

type Props = {
  learner: Learner
  onDisplayChange: (change: Partial<Learner['display']>) => void
  onImported: () => void
  onSchedulingChange: (choice: SchedulingChoice) => Promise<number>
}

const schedulingOptions: { id: SchedulingChoice; label: string; detail: string }[] = [
  {
    id: 'ladder',
    label: 'Simple steps',
    detail: 'Each right answer waits longer on a fixed ladder: 1, 3, 7, 16, 35, 75, 150 days. Easy to predict.',
  },
  {
    id: 'fsrs',
    label: 'FSRS (adaptive)',
    detail:
      'Learns from your own answers when you are about to forget each card, like Anki’s modern scheduler. Usually fewer reviews for the same memory.',
  },
]

const themes: { id: ThemeSetting; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

const motions: { id: MotionSetting; label: string }[] = [
  { id: 'system', label: 'Follow device' },
  { id: 'reduced', label: 'Reduced' },
]

export const SettingsScreen = ({ learner, onDisplayChange, onImported, onSchedulingChange }: Props) => {
  const theme = learner.display.theme ?? 'system'
  const motion = learner.display.motion ?? 'system'
  const scheduling = learner.scheduling ?? 'ladder'
  const [schedulingMessage, setSchedulingMessage] = useState<string | null>(null)
  const [switching, setSwitching] = useState(false)
  const font = learner.display.learnFont ?? defaultLearnFont

  // Load every font so each option previews in its own typeface.
  useEffect(() => {
    void loadAllLearnFonts()
  }, [])

  return (
    <section>
      <div className="panel">
        <h3>Theme</h3>
        <div className="segmented" role="group" aria-label="Theme">
          {themes.map((t) => (
            <button key={t.id} aria-pressed={theme === t.id} onClick={() => onDisplayChange({ theme: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel">
        <h3>Sounds</h3>
        <div className="segmented" role="group" aria-label="Sounds">
          {([true, false] as const).map((on) => (
            <button
              key={String(on)}
              aria-pressed={(learner.display.sounds !== false) === on}
              onClick={() => {
                onDisplayChange({ sounds: on })
                if (on) playCue('correct')
              }}
            >
              {on ? 'On' : 'Off'}
            </button>
          ))}
        </div>
        <p className="muted small-print">
          A chime for right answers, a soft low tone for wrong ones and a short fanfare when a quiz or review ends.
          Made on the device; follows your phone’s volume.
        </p>
      </div>

      <div className="panel">
        <h3>Motion</h3>
        <div className="segmented" role="group" aria-label="Motion">
          {motions.map((m) => (
            <button key={m.id} aria-pressed={motion === m.id} onClick={() => onDisplayChange({ motion: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
        <p className="muted small-print">
          Screens fade in and answers give a small nudge. “Reduced” turns this off, as does your device’s reduce-motion
          setting. Stroke order can still be stepped through by hand.
        </p>
      </div>

      <div className="panel">
        <h3>Font for the characters you learn</h3>
        <p className="muted">
          Used for kana and kanji in the chart, quizzes and reviews. Try several: real-world text
          uses many typefaces.
        </p>
        <div className="font-options" role="group" aria-label="Learning font">
          {learnFonts.map((f) => (
            <button
              key={f.id}
              className="font-option"
              aria-pressed={font === f.id}
              onClick={() => onDisplayChange({ learnFont: f.id satisfies LearnFont })}
            >
              <span>{f.label}</span>
              <span className="sample" lang="ja" style={{ fontFamily: f.family, fontWeight: f.weight }}>
                さきそりふ シツソ
              </span>
              <span className="detail">{f.detail}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="panel">
        <h3>Scheduling</h3>
        <p className="muted">When reviews come back. You can switch any time.</p>
        <div className="font-options" role="group" aria-label="Scheduling">
          {schedulingOptions.map((o) => (
            <button
              key={o.id}
              className="font-option"
              aria-pressed={scheduling === o.id}
              disabled={switching}
              onClick={async () => {
                if (o.id === scheduling) return
                setSwitching(true)
                const changed = await onSchedulingChange(o.id)
                setSwitching(false)
                setSchedulingMessage(
                  `Switched to ${o.label}. ${changed} review card${changed === 1 ? '' : 's'} rescheduled by replaying your past answers.`,
                )
              }}
            >
              <span>{o.label}</span>
              <span className="detail">{o.detail}</span>
            </button>
          ))}
        </div>
        {schedulingMessage && <p className="chip ok" role="status">{schedulingMessage}</p>}
      </div>

      <h3 style={{ marginTop: 24 }}>Backup</h3>
      <BackupScreen onImported={onImported} />

      <SourcesPanel />
    </section>
  )
}
