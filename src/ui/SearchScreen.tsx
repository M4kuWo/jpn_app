import { usualSpelling } from '../domain/jmdict'
import { useEffect, useState } from 'react'
import { kanjiIn } from '../domain/kanjidic'
import type { Kanji, VocabEntry } from '../domain/types'
import { appDb, localLearnerId } from './appDb'
import {
  type DictionaryState,
  ensureDictionary,
  findKanjiList,
  searchEntries,
  useDictionaryState,
} from './dictionary'
import { DictionaryCredit } from './DictionaryCredit'
import { EmptyState } from './EmptyState'

type Props = {
  query: string
  onQueryChange: (query: string) => void
  onOpen: (entryId: string) => void
  onOpenKanji: (char: string) => void
}

const searchDelayMs = 150

const headword = (entry: VocabEntry) => usualSpelling(entry)

// Up to three readings other than the headword itself: 新 → さら・あら・しん.
const readingsLine = (entry: VocabEntry) => {
  const list = entry.readings.map((r) => r.kana).filter((k) => k !== headword(entry))
  return list.slice(0, 3).join('・') + (list.length > 3 ? '…' : '')
}

// One line on what the dictionary on this device holds right now.
const StatusLine = ({ state }: { state: DictionaryState }) => {
  switch (state.state) {
    case 'checking':
      return null
    case 'missing':
      return (
        <p className="chip warning">
          The full dictionary isn't available, so this is a small placeholder set. (Developer: run{' '}
          <code>npm run dict:build</code>.)
        </p>
      )
    case 'importing': {
      const pct = Math.round((state.chunksDone / state.meta.chunks.length) * 100)
      return (
        <div className="import-status" role="status">
          <p className="muted">
            Setting up the dictionary on this device (one time): {pct}%. Common words are searchable already.
          </p>
          <div className="progress" aria-hidden="true">
            <div style={{ width: `${pct}%` }} />
          </div>
        </div>
      )
    }
    case 'error':
      return (
        <p className="chip warning">
          Dictionary setup paused ({state.message}).{' '}
          <button className="link" onClick={() => void ensureDictionary()}>Try again</button>
        </p>
      )
    case 'ready':
      return null
  }
}

export const SearchScreen = ({ query, onQueryChange, onOpen, onOpenKanji }: Props) => {
  const state = useDictionaryState()
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<VocabEntry[]>([])
  const [kanji, setKanji] = useState<Kanji[]>([])
  const [searchedFor, setSearchedFor] = useState('')

  useEffect(() => {
    void ensureDictionary()
    appDb.savedItems
      .where('learnerId')
      .equals(localLearnerId)
      .toArray()
      .then((items) => setSavedIds(new Set(items.map((i) => i.itemId))))
  }, [])

  // Search shortly after typing stops, and again whenever the dictionary on
  // the device changes (more words imported, kanji arrived, placeholder →
  // JMdict), so results never stay stale.
  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(async () => {
      const found = query.trim() ? await searchEntries(query) : []
      // Kanji typed in the query get their own cards (up to 5).
      const foundKanji = await findKanjiList(kanjiIn(query).slice(0, 5))
      if (!cancelled) {
        setResults(found)
        setKanji(foundKanji)
        setSearchedFor(query)
      }
    }, searchDelayMs)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, state])

  return (
    <section>
      <label className="search">
        <span className="visually-hidden">Search the dictionary</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="水, みず, mizu or water"
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      <StatusLine state={state} />

      {query.trim() && searchedFor === query && results.length === 0 && kanji.length === 0 && (
        <EmptyState glyph="辞" title="No matches">
          <p>Try another spelling: kanji, kana, romaji, or a single English word.</p>
        </EmptyState>
      )}

      {kanji.length > 0 && (
        <div className="kanji-tiles">
          {kanji.map((k) => (
            <button key={k.id} className="kanji-tile" onClick={() => onOpenKanji(k.character)}>
              <span className="glyph learn" lang="ja">{k.character}</span>
              <span className="meaning">Kanji · {k.meanings.slice(0, 2).join(', ')}</span>
            </button>
          ))}
        </div>
      )}

      <ul className="results">
        {results.map((entry) => (
          <li key={entry.id}>
            <button className="result" onClick={() => onOpen(entry.id)}>
              <span className="headword learn" lang="ja">{headword(entry)}</span>
              {readingsLine(entry) && <span className="reading" lang="ja">{readingsLine(entry)}</span>}
              {entry.writings.some((w) => w.common) || entry.readings.some((r) => r.common) ? (
                <span className="chip">common</span>
              ) : null}
              <span className="gloss">{entry.senses.slice(0, 3).map((s) => s.glosses.join(', ')).join('; ')}</span>
              {savedIds.has(entry.id) && <span className="chip saved">Saved</span>}
            </button>
          </li>
        ))}
      </ul>

      {!query.trim() && (
        <EmptyState glyph="辞" title="Look something up">
          <p>Search by Japanese spelling, kana, romaji or English. Save a word and it joins your reviews.</p>
        </EmptyState>
      )}
      <DictionaryCredit state={state} kanji={kanji.length > 0} />
    </section>
  )
}
