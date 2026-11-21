import { useState } from 'react'
import type { KanaScript } from '../domain/kana'
import type { QuizItem } from '../domain/kanaQuiz'
import { KanaChartScreen } from './KanaChartScreen'
import { KanaQuizScreen } from './KanaQuizScreen'
import { KanaStatsScreen } from './KanaStatsScreen'
import { loadSetup, type QuizSetup } from './kanaQuizSetup'

type Mode = 'chart' | 'quiz' | 'stats'

const modes: { mode: Mode; label: string }[] = [
  { mode: 'chart', label: 'Chart' },
  { mode: 'quiz', label: 'Quiz' },
  { mode: 'stats', label: 'Stats' },
]

// The Kana tab: chart, quizzes and per-kana stats.
export const KanaScreen = ({ initialMode = 'chart' }: { initialMode?: Mode }) => {
  const [mode, setMode] = useState<Mode>(initialMode)
  // Set when Stats starts a quiz directly ("practise weak kana").
  const [quickStart, setQuickStart] = useState<{ setup: QuizSetup; items?: QuizItem[] } | undefined>()

  const practise = (items: QuizItem[], script: KanaScript) => {
    setQuickStart({ setup: { ...loadSetup(), script, focus: 'weak' }, items })
    setMode('quiz')
  }

  return (
    <section>
      <div className="segmented mode-switch" role="tablist" aria-label="Kana">
        {modes.map(({ mode: m, label }) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            aria-pressed={mode === m}
            onClick={() => {
              setQuickStart(undefined)
              setMode(m)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'chart' && <KanaChartScreen />}
      {mode === 'quiz' && <KanaQuizScreen start={quickStart} onStats={() => setMode('stats')} />}
      {mode === 'stats' && <KanaStatsScreen onPractise={practise} />}
    </section>
  )
}
