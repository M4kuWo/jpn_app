import { useEffect, useState } from 'react'
import { frequencyLabel, gradeLabel, oldJlptLabel } from '../domain/kanjidic'
import type { Kanji, VocabEntry } from '../domain/types'
import { ContentBadge } from './ContentBadge'
import { findKanji, findWordsWithKanji, useDictionaryState } from './dictionary'
import { DictionaryCredit } from './DictionaryCredit'
import { KanjivgCredit, StrokeOrder } from './StrokeOrder'

type Props = {
  char: string
  onBack: () => void
  onOpenEntry: (entryId: string) => void
  onWrite: (chars: string) => void
}

// Kun readings as published, with the okurigana (after ".") shown lighter:
// た.べる → た + べる.
const KunReading = ({ reading }: { reading: string }) => {
  const [stem, okurigana] = reading.split('.')
  return (
    <span className="kun" lang="ja">
      {stem}
      {okurigana !== undefined && <span className="okurigana">{okurigana}</span>}
    </span>
  )
}

export const KanjiScreen = ({ char, onBack, onOpenEntry, onWrite }: Props) => {
  const dictState = useDictionaryState()
  const [kanji, setKanji] = useState<Kanji | null | undefined>(undefined)
  const [words, setWords] = useState<VocabEntry[]>([])

  useEffect(() => {
    void findKanji(char).then((k) => setKanji(k ?? null))
    void findWordsWithKanji(char).then(setWords)
  }, [char])

  if (kanji === undefined) return <p className="muted">Loading…</p>

  return (
    <article>
      <button className="link" onClick={onBack}>← Back</button>
      {kanji === null ? (
        <p className="muted">
          No kanji details for <span lang="ja">{char}</span> on this device yet.
        </p>
      ) : (
        <>
          <header className="kanji-header">
            <p className="kanji-big learn" lang="ja">{kanji.character}</p>
            <div>
              <p className="gloss">{kanji.meanings.join(', ') || '(no English meaning listed)'}</p>
              <ContentBadge meta={kanji.meta} />
            </div>
          </header>

          <section className="panel">
            <dl className="facts-list">
              {kanji.onReadings.length > 0 && (
                <>
                  <dt>On readings</dt>
                  <dd lang="ja">{kanji.onReadings.join('、')}</dd>
                </>
              )}
              {kanji.kunReadings.length > 0 && (
                <>
                  <dt>Kun readings</dt>
                  <dd>
                    {kanji.kunReadings.map((r, i) => (
                      <span key={r}>
                        {i > 0 && '、'}
                        <KunReading reading={r} />
                      </span>
                    ))}
                    <p className="muted small-print">
                      Lighter part = okurigana, written in kana after the kanji. “-” marks a prefix or suffix.
                    </p>
                  </dd>
                </>
              )}
              {kanji.strokeCount !== undefined && (
                <>
                  <dt>Strokes</dt>
                  <dd>{kanji.strokeCount}</dd>
                </>
              )}
              {kanji.grade !== undefined && (
                <>
                  <dt>School list</dt>
                  <dd>{gradeLabel(kanji.grade)}</dd>
                </>
              )}
              {kanji.frequencyRank !== undefined && (
                <>
                  <dt>Frequency</dt>
                  <dd>{frequencyLabel(kanji.frequencyRank)}</dd>
                </>
              )}
              {kanji.oldJlptLevel !== undefined && (
                <>
                  <dt>JLPT</dt>
                  <dd>{oldJlptLabel(kanji.oldJlptLevel)}</dd>
                </>
              )}
            </dl>
            {kanji.nameReadings && (
              <details>
                <summary>Readings used in names ({kanji.nameReadings.length})</summary>
                <p lang="ja">{kanji.nameReadings.join('、')}</p>
              </details>
            )}
          </section>
        </>
      )}

      <section className="panel">
        <h3>Stroke order</h3>
        <StrokeOrder char={char} />
        <button className="wide" onClick={() => onWrite(char)}>✍ Practise writing <span lang="ja">{char}</span></button>
        <KanjivgCredit />
      </section>

      {words.length > 0 && (
        <section>
          <h3>Words with <span lang="ja">{char}</span></h3>
          <ul className="results">
            {words.map((w) => (
              <li key={w.id}>
                <button className="result" onClick={() => onOpenEntry(w.id)}>
                  <span className="headword learn" lang="ja">{w.writings[0]?.text}</span>
                  <span className="reading" lang="ja">{w.readings[0]?.kana}</span>
                  {(w.writings.some((x) => x.common) || w.readings.some((r) => r.common)) && (
                    <span className="chip">common</span>
                  )}
                  <span className="gloss">{w.senses[0]?.glosses.join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DictionaryCredit state={dictState} kanji />
    </article>
  )
}
