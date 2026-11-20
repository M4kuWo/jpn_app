import { useEffect } from 'react'
import type { Learner, LearnFont, ThemeSetting } from '../domain/types'
import { BackupScreen } from './BackupScreen'
import { defaultLearnFont, learnFonts, loadAllLearnFonts } from './fonts'
import { SourcesPanel } from './SourcesPanel'

type Props = {
  learner: Learner
  onDisplayChange: (change: Partial<Learner['display']>) => void
  onImported: () => void
}

const themes: { id: ThemeSetting; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

export const SettingsScreen = ({ learner, onDisplayChange, onImported }: Props) => {
  const theme = learner.display.theme ?? 'system'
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

      <h3 style={{ marginTop: 24 }}>Backup</h3>
      <BackupScreen onImported={onImported} />

      <SourcesPanel />
    </section>
  )
}
