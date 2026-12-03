import { useEffect, useState } from 'react'
import { deckFilter } from '../domain/decks'
import { computeStats, type Stats } from '../domain/stats'
import type { Deck } from '../domain/types'
import { listDecks } from '../storage/deckStore'
import { appDb, localLearnerId } from './appDb'
import { EmptyState } from './EmptyState'
import { StatsPanel } from './StatsPanel'

export type ToolTarget = 'kanaChart' | 'kanaQuiz' | 'dictionary' | 'reader' | 'writing' | 'drills' | 'study'

const tools: { target: ToolTarget; glyph: string; label: string; detail: string }[] = [
  { target: 'kanaChart', glyph: 'あ', label: 'Kana chart', detail: 'tap to hear each kana' },
  { target: 'kanaQuiz', glyph: 'ア', label: 'Kana quiz', detail: 'look-alikes, typing, listening' },
  { target: 'dictionary', glyph: '辞', label: 'Dictionary', detail: 'words and kanji' },
  { target: 'reader', glyph: '読', label: 'Reading helper', detail: 'paste text, tap words' },
  { target: 'writing', glyph: '書', label: 'Writing', detail: 'stroke order, pen practice' },
  { target: 'drills', glyph: '練', label: 'Drills', detail: 'conjugation, numbers, counters' },
  { target: 'study', glyph: '学', label: 'Decks', detail: 'your cards and imports' },
]

// The first screen: what's due, every tool one tap away (use them in any
// order), deck shortcuts and overall progress.
export const HomeScreen = ({
  onReview,
  onOpen,
  onOpenDeck,
}: {
  onReview: () => void
  onOpen: (target: ToolTarget) => void
  onOpenDeck: (deckId: string) => void
}) => {
  const [stats, setStats] = useState<Stats | null>(null)
  const [decks, setDecks] = useState<{ deck: Deck; due: number }[]>([])

  useEffect(() => {
    void (async () => {
      const now = new Date()
      const [states, logs, all] = await Promise.all([
        appDb.reviewStates.where('learnerId').equals(localLearnerId).toArray(),
        appDb.reviewLogs.where('learnerId').equals(localLearnerId).toArray(),
        listDecks(appDb, localLearnerId),
      ])
      setStats(computeStats(states, logs, now))
      setDecks(
        all
          .map((deck) => ({ deck, due: computeStats(states, [], now, deckFilter(deck)).dueNow }))
          .sort((a, b) => b.due - a.due)
          .slice(0, 3),
      )
    })()
  }, [])

  // Nothing saved and nothing ever reviewed: show a welcome instead of zeros.
  const fresh = stats !== null && stats.cards.new + stats.cards.learning + stats.cards.mature === 0 && stats.reviewedToday === 0

  return (
    <section>
      {fresh ? (
        <div className="panel">
          <EmptyState
            glyph="始"
            title="Welcome"
            actions={[
              { label: 'Start with kana', onClick: () => onOpen('kanaChart') },
              { label: 'Search the dictionary', onClick: () => onOpen('dictionary'), secondary: true },
            ]}
          >
            <p>
              Nothing to review yet. Save words from the dictionary or make a deck, and they come back here when
              they’re due. Every tool below works on its own, in any order.
            </p>
          </EmptyState>
        </div>
      ) : (
        <div className="panel center-text">
          <h2 className="small">Today</h2>
          {stats && (
            <p className="muted">
              {stats.dueNow > 0 ? `${stats.dueNow} review${stats.dueNow === 1 ? '' : 's'} due.` : 'Nothing due right now.'}{' '}
              {stats.reviewedToday > 0 && `${stats.reviewedToday} answered today.`}
            </p>
          )}
          <button className="wide" onClick={onReview} disabled={!stats || stats.dueNow === 0}>
            Review now
          </button>
        </div>
      )}

      <div className="tool-grid">
        {tools.map((t) => (
          <button key={t.target} className="tool-tile" onClick={() => onOpen(t.target)}>
            <span className="glyph learn" lang="ja" aria-hidden="true">{t.glyph}</span>
            <span className="tool-label">{t.label}</span>
            <span className="tool-detail">{t.detail}</span>
          </button>
        ))}
      </div>

      {decks.length > 0 && (
        <section>
          <h3>Your decks</h3>
          <ul className="results">
            {decks.map(({ deck, due }) => (
              <li key={deck.id}>
                <button className="result" onClick={() => onOpenDeck(deck.id)}>
                  <span className="headword">{deck.name}</span>
                  {due > 0 && <span className="chip">{due} due</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stats && !fresh && <StatsPanel stats={stats} title="Your progress" />}
    </section>
  )
}
