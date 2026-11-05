import { useState } from 'react'
import { basicChart, type ChartRow, comboChart, dakutenChart, type Kana, kanaChar, type KanaScript } from '../domain/kana'
import { speakJapanese } from './speech'

const Section = ({
  title,
  rows,
  script,
  showRomaji,
  selectedId,
  onPick,
  combo = false,
}: {
  title: string
  rows: ChartRow[]
  script: KanaScript
  showRomaji: boolean
  selectedId: string | null
  onPick: (kana: Kana) => void
  combo?: boolean
}) => (
  <section className="kana-section">
    <h3>{title}</h3>
    <div className={`kana-grid${combo ? ' combo' : ''}`}>
      {rows.flatMap((row) =>
        row.cells.map((kana, i) =>
          kana ? (
            <button
              key={kana.id}
              className="kana-cell"
              aria-pressed={selectedId === kana.id}
              aria-label={`${kanaChar(kana, script)}, ${kana.romaji}`}
              onClick={() => onPick(kana)}
            >
              <span className="glyph learn" lang="ja">{kanaChar(kana, script)}</span>
              {showRomaji && <span className="roma">{kana.romaji}</span>}
            </button>
          ) : (
            <div key={`${row.row}-${i}`} className="kana-empty" aria-hidden="true" />
          ),
        ),
      )}
    </div>
  </section>
)

export const KanaChartScreen = () => {
  const [script, setScript] = useState<KanaScript>('hiragana')
  const [showRomaji, setShowRomaji] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Tapping a kana plays it. We always speak the hiragana form; the sound is
  // the same and TTS handles hiragana most reliably.
  const pick = (kana: Kana) => {
    setSelectedId(kana.id)
    speakJapanese(kana.hiragana)
  }

  const shared = { script, showRomaji, selectedId, onPick: pick }

  return (
    <section>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="segmented" role="group" aria-label="Script">
          <button aria-pressed={script === 'hiragana'} onClick={() => setScript('hiragana')}>
            <span lang="ja">ひらがな</span> Hiragana
          </button>
          <button aria-pressed={script === 'katakana'} onClick={() => setScript('katakana')}>
            <span lang="ja">カタカナ</span> Katakana
          </button>
        </div>
        <div className="segmented">
          <button aria-pressed={showRomaji} onClick={() => setShowRomaji((v) => !v)}>
            Romaji
          </button>
        </div>
      </div>
      <p className="muted">Tap a kana to hear it (synthetic voice).</p>

      <Section title="Basic" rows={basicChart} {...shared} />
      <Section title="Dakuten (が) and handakuten (ぱ)" rows={dakutenChart} {...shared} />
      <Section title="Combinations" rows={comboChart} combo {...shared} />
    </section>
  )
}
