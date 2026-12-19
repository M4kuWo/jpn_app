import { useCallback, useEffect, useState } from 'react'
import { defaultLayout } from '../domain/decks'
import type { Deck } from '../domain/types'
import { listDecks } from '../storage/deckStore'
import { loadDueReviews, saveDeck } from '../storage/learnerStore'
import { appDb, localLearnerId, newId, scheduler } from './appDb'
import { ImportDeckPanel } from './ImportDeckPanel'
import { ReadyDecksPanel } from './ReadyDecksPanel'
import { EmptyState } from './EmptyState'

type DeckRow = { deck: Deck; due: number }

// The Study tab: one review of everything due, and the learner's decks
// (each deck is a filter on that same queue).
export const StudyScreen = ({
  onReviewAll,
  onOpenDeck,
}: {
  onReviewAll: () => void
  onOpenDeck: (deckId: string) => void
}) => {
  const [rows, setRows] = useState<DeckRow[] | null>(null)
  const [totalDue, setTotalDue] = useState(0)
  const [name, setName] = useState('')

  const load = useCallback(async () => {
    const now = new Date()
    const due = await loadDueReviews(appDb, localLearnerId, now)
    const decks = await listDecks(appDb, localLearnerId)
    setTotalDue(due.length)
    setRows(
      decks.map((deck) => {
        const ids = new Set(deck.itemIds)
        const skills = new Set(deck.skills)
        return { deck, due: due.filter((s) => ids.has(s.itemId) && skills.has(s.skill)).length }
      }),
    )
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const createDeck = async () => {
    if (!name.trim()) return
    const deck: Deck = {
      id: `deck-${newId()}`,
      learnerId: localLearnerId,
      name: name.trim(),
      itemIds: [],
      skills: ['meaning'],
      layout: defaultLayout,
    }
    await saveDeck(appDb, deck, scheduler, new Date())
    setName('')
    onOpenDeck(deck.id)
  }

  return (
    <section>
      <div className="panel center-text">
        <h3>Review</h3>
        <p className="muted">
          {totalDue > 0
            ? `${totalDue} card${totalDue === 1 ? '' : 's'} due across everything you're learning.`
            : 'Nothing due right now.'}
        </p>
        <button className="wide" onClick={onReviewAll} disabled={totalDue === 0}>
          Review everything due
        </button>
      </div>

      <h3>Your decks</h3>
      {rows === null && <p className="muted">Loading…</p>}
      {rows?.length === 0 && (
        <EmptyState glyph="学" title="No decks yet">
          <p>
            A deck groups words from the dictionary and cards you write yourself, like names from a game. Name one
            below, or import an Anki or CSV file.
          </p>
        </EmptyState>
      )}
      <ul className="results">
        {rows?.map(({ deck, due }) => (
          <li key={deck.id}>
            <button className="result" onClick={() => onOpenDeck(deck.id)}>
              <span className="headword">{deck.name}</span>
              {due > 0 && <span className="chip">{due} due</span>}
              <span className="gloss muted">
                {deck.itemIds.length} item{deck.itemIds.length === 1 ? '' : 's'}
                {deck.goal ? ` · ${deck.goal}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          void createDeck()
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New deck name, e.g. Pokémon" />
        <button type="submit" disabled={!name.trim()}>Create deck</button>
      </form>

      <ReadyDecksPanel decks={rows?.map((r) => r.deck) ?? []} onOpenDeck={onOpenDeck} />

      <ImportDeckPanel onImported={onOpenDeck} />
    </section>
  )
}
