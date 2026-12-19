import { useCallback, useEffect, useRef, useState } from 'react'
import { kanaLookalikeSource } from '../content/kanaLookalikes'
import { basicChart, type ChartRow, comboChart, dakutenChart, type Kana, kanaChar, type KanaScript } from '../domain/kana'
import {
  computeKanaStats,
  getKana,
  itemKey,
  type KanaStats,
  type QuizItem,
  recentAccuracy,
  strengthOf,
} from '../domain/kanaQuiz'
import { clearKanaAttempts, loadKanaAttempts } from '../storage/kanaQuizStore'
import { appDb, localLearnerId } from './appDb'
import { loadSetup } from './kanaQuizSetup'

// Colour and label of each tile come from the share right in the last
// answers (up to 10), shown as a percentage too, so colour is never alone:
// 80% or more green, 50-79% yellow, under 50% red. A kana answered only once
// or twice is coloured as well; its label says it's early days.
const levelOf = (s: KanaStats | undefined) => {
  if (!s || s.recent.length === 0) return { name: 'unseen', label: 'Not practised' }
  const share = s.recent.filter(Boolean).length / s.recent.length
  const early = s.recent.length < 3 ? ' (few answers yet)' : ''
  if (share >= 0.8) return { name: 'strong', label: `Strong${early}` }
  if (share >= 0.5) return { name: 'learning', label: `Learning${early}` }
  return { name: 'weak', label: `Weak${early}` }
}

const percent = (s: KanaStats) =>
  `${Math.round((s.recent.filter(Boolean).length / s.recent.length) * 100)}%`

const Grid = ({
  rows,
  script,
  stats,
  selected,
  onPick,
  combo = false,
}: {
  rows: ChartRow[]
  script: KanaScript
  stats: Map<string, KanaStats>
  selected: string | null
  onPick: (kana: Kana) => void
  combo?: boolean
}) => (
  <div className={`kana-grid${combo ? ' combo' : ''}`}>
    {rows.flatMap((row) =>
      row.cells.map((kana, i) => {
        if (!kana) return <div key={`${row.row}-${i}`} className="kana-empty" aria-hidden="true" />
        const s = stats.get(itemKey({ kanaId: kana.id, script }))
        const level = levelOf(s)
        return (
          <button
            key={kana.id}
            className={`kana-cell stat ${level.name}`}
            aria-pressed={selected === kana.id}
            aria-label={`${kanaChar(kana, script)} ${kana.romaji}: ${level.label}${s ? `, ${percent(s)} of last ${s.recent.length}` : ''}`}
            onClick={() => onPick(kana)}
          >
            <span className="glyph learn" lang="ja">{kanaChar(kana, script)}</span>
            <span className="roma">{s ? percent(s) : '–'}</span>
          </button>
        )
      }),
    )}
  </div>
)

const Detail = ({ kana, script, stats }: { kana: Kana; script: KanaScript; stats: KanaStats | undefined }) => {
  // The panel sits above the grid: bring it into view when a lower tile is tapped.
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [kana])
  return (
  <div ref={ref} className="panel detail" role="region" aria-label="Kana details">
    <h3>
      <span className="learn" lang="ja" style={{ fontSize: '2rem' }}>{kanaChar(kana, script)}</span> {kana.romaji}{' '}
      <span className="chip">{levelOf(stats).label}</span>
    </h3>
    {stats ? (
      <ul className="facts">
        <li>{stats.correct} of {stats.attempts} answers right overall</li>
        <li>Last {stats.recent.length}: {stats.recent.map((r) => (r ? '✓' : '✕')).join(' ')}</li>
        {stats.avgCorrectMs !== null && <li>Average time when right: {(stats.avgCorrectMs / 1000).toFixed(1)} s</li>}
        {stats.confusedWith.length > 0 && (
          <li>
            Mixed up with:{' '}
            {stats.confusedWith.slice(0, 4).map((c, i) => {
              const other = getKana(c.kanaId)
              return (
                <span key={c.kanaId}>
                  {i > 0 && ', '}
                  <span className="learn" lang="ja">{kanaChar(other, script)}</span> {other.romaji} ({c.count}×)
                </span>
              )
            })}
          </li>
        )}
      </ul>
    ) : (
      <p className="muted">No answers yet.</p>
    )}
  </div>
  )
}

export const KanaStatsScreen = ({
  onPractise,
}: {
  onPractise: (items: QuizItem[], script: KanaScript) => void
}) => {
  // Open on the script last practised in the quiz.
  const [script, setScript] = useState<KanaScript>(() => (loadSetup().script === 'katakana' ? 'katakana' : 'hiragana'))
  const [stats, setStats] = useState<Map<string, KanaStats> | null>(null)
  const [total, setTotal] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const load = useCallback(async () => {
    const attempts = await loadKanaAttempts(appDb, localLearnerId)
    setTotal(attempts.length)
    setStats(computeKanaStats(attempts))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (!stats) return <p className="muted">Loading stats…</p>

  // Practised kana of this script, weakest first.
  const practised = [...stats.entries()]
    .filter(([key]) => key.startsWith(`${script}:`))
    .map(([key, s]) => ({ item: { kanaId: key.slice(script.length + 1), script }, s }))
    .sort((a, b) => recentAccuracy(a.s) - recentAccuracy(b.s))
  // Weak = not yet strong and missed at least once recently.
  const weakest = practised.filter(({ s }) => strengthOf(s) < 2 && s.recent.includes(false)).slice(0, 8)

  return (
    <section>
      <div className="segmented" role="group" aria-label="Script">
        <button aria-pressed={script === 'hiragana'} onClick={() => { setScript('hiragana'); setSelected(null) }}>
          <span lang="ja">ひらがな</span> Hiragana
        </button>
        <button aria-pressed={script === 'katakana'} onClick={() => { setScript('katakana'); setSelected(null) }}>
          <span lang="ja">カタカナ</span> Katakana
        </button>
      </div>

      <div className="panel">
        <p style={{ margin: 0 }}>
          <strong>{practised.length}</strong> {script} practised · <strong>{total}</strong> quiz answers in total
        </p>
        {weakest.length > 0 ? (
          <>
            <p className="muted">
              Weakest:{' '}
              {weakest.map(({ item }, i) => (
                <span key={item.kanaId}>
                  {i > 0 && ' '}
                  <span className="learn" lang="ja">{kanaChar(getKana(item.kanaId), script)}</span>
                </span>
              ))}
            </p>
            <button onClick={() => onPractise(weakest.map(({ item }) => item), script)}>Practise weak kana</button>
          </>
        ) : (
          <p className="muted">
            {practised.length ? 'Nothing weak right now.' : 'Take a quiz and your results show up here.'}
          </p>
        )}
      </div>

      <p className="muted">
        Percentages are from each kana's last 10 answers. Tap a kana for details.
      </p>
      <div className="legend" aria-hidden="true">
        <span className="kana-cell stat strong">Strong 80%+</span>
        <span className="kana-cell stat learning">Learning 50–79%</span>
        <span className="kana-cell stat weak">Weak under 50%</span>
      </div>

      {selected && <Detail kana={getKana(selected)} script={script} stats={stats.get(itemKey({ kanaId: selected, script }))} />}

      {[
        ['Basic', basicChart, false],
        ['Dakuten (が) and handakuten (ぱ)', dakutenChart, false],
        ['Combinations', comboChart, true],
      ].map(([title, rows, combo]) => (
        <section className="kana-section" key={title as string}>
          <h3>{title as string}</h3>
          <Grid
            rows={rows as ChartRow[]}
            script={script}
            stats={stats}
            selected={selected}
            onPick={(k) => setSelected(k.id)}
            combo={combo as boolean}
          />
        </section>
      ))}

      <div className="panel">
        <h3>Your quiz history</h3>
        <p className="muted">
          Stored only on this device and in your backups. Deleting it resets these stats; it doesn't touch saved
          words or reviews.
        </p>
        {confirmingDelete ? (
          <div className="row">
            <button
              className="danger"
              onClick={async () => {
                await clearKanaAttempts(appDb, localLearnerId)
                setConfirmingDelete(false)
                setSelected(null)
                await load()
              }}
            >
              Delete {total} answers
            </button>
            <button className="secondary" onClick={() => setConfirmingDelete(false)}>Cancel</button>
          </div>
        ) : (
          <button className="secondary" disabled={total === 0} onClick={() => setConfirmingDelete(true)}>
            Delete quiz history…
          </button>
        )}
      </div>
      <p className="muted small-print">
        Look-alike kana used in quizzes are computed from {kanaLookalikeSource.name} stroke data (
        {kanaLookalikeSource.copyright}, {kanaLookalikeSource.license}, release {kanaLookalikeSource.release}).
      </p>
    </section>
  )
}
