import { useEffect, useState } from 'react'
import { type DeckPack, parseDeckPack } from '../domain/deckPack'
import type { Deck } from '../domain/types'
import { addDeckPack } from '../storage/deckStore'
import { appDb, localLearnerId, newId, scheduler } from './appDb'

// Decks ready to add in one tap:
// - from the dictionary: selected from JMdict by a stated rule
//   (public/dict/starter-decks.json, built with the dictionary data);
// - made for you: decks Claude made on your request, served by the dev
//   server from personal/out/ (never part of the app itself).
// Adding one makes a normal deck of yours; its words are dictionary items,
// so a word already saved or in another deck keeps its one review history.

type Listed = { id: string; name: string; detail: string; label: string; load: () => Promise<DeckPack> }

// The dev server answers unknown paths with the app page, so only JSON counts.
const getJson = async (url: string): Promise<unknown | null> => {
  try {
    const res = await fetch(url)
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null
    return await res.json()
  } catch {
    return null
  }
}

const count = (words: number, cards: number) =>
  [words ? `${words} dictionary word${words === 1 ? '' : 's'}` : '', cards ? `${cards} card${cards === 1 ? '' : 's'}` : '']
    .filter(Boolean)
    .join(' + ')

export const ReadyDecksPanel = ({ decks, onOpenDeck }: { decks: Deck[]; onOpenDeck: (deckId: string) => void }) => {
  const [lists, setLists] = useState<{ starter: Listed[]; mine: Listed[] } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const starterRaw = await getJson('/dict/starter-decks.json')
      const starter: Listed[] = Array.isArray(starterRaw)
        ? starterRaw.map(parseDeckPack).map((p) => ({
            id: p.id,
            name: p.name,
            detail: count(p.words.length, 0),
            label: `Selected by rule: ${p.rule}`,
            load: async () => p,
          }))
        : []
      const index = await getJson('/my-decks/index.json')
      const mine: Listed[] = Array.isArray(index)
        ? (index as { id: string; name: string; file: string; words: number; cards: number }[]).map((m) => ({
            id: m.id,
            name: m.name,
            detail: count(m.words, m.cards),
            label: 'Made by Claude on your request; check against the source',
            load: async () => parseDeckPack(await getJson(`/my-decks/${m.file}`)),
          }))
        : []
      setLists({ starter, mine })
    })()
  }, [])

  const add = async (item: Listed) => {
    setBusy(item.id)
    setError(null)
    try {
      const pack = await item.load()
      const { deckId } = await addDeckPack(appDb, localLearnerId, pack, newId, scheduler, new Date())
      onOpenDeck(deckId)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  if (!lists || (lists.starter.length === 0 && lists.mine.length === 0)) return null

  const Row = ({ item }: { item: Listed }) => {
    const added = decks.find((d) => d.fromPack?.id === item.id)
    return (
      <li className="ready-deck">
        <div>
          <strong>{item.name}</strong> <span className="muted">· {item.detail}</span>
          <p className="muted small-print">{item.label}</p>
        </div>
        {added ? (
          <button className="secondary" onClick={() => onOpenDeck(added.id)}>Open</button>
        ) : (
          <button onClick={() => void add(item)} disabled={busy !== null}>
            {busy === item.id ? 'Adding…' : 'Add'}
          </button>
        )}
      </li>
    )
  }

  return (
    <section className="panel">
      <h3>Ready-made decks</h3>
      <p className="muted">
        Adding a deck makes all its cards due now; sessions take 20 at a time, so add one or two decks to start.
      </p>
      {error && <p className="chip warning">{error}</p>}
      {lists.mine.length > 0 && (
        <>
          <h4>Made for you</h4>
          <ul className="ready-decks">{lists.mine.map((i) => <Row key={i.id} item={i} />)}</ul>
        </>
      )}
      {lists.starter.length > 0 && (
        <>
          <h4>From the dictionary (JMdict)</h4>
          <ul className="ready-decks">{lists.starter.map((i) => <Row key={i.id} item={i} />)}</ul>
        </>
      )}
    </section>
  )
}
