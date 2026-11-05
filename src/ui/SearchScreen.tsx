import { useEffect, useState } from 'react'
import { placeholderDictionary } from '../content/placeholderDictionary'
import { searchDictionary } from '../domain/dictionarySearch'
import { appDb, localLearnerId } from './appDb'

type Props = {
  query: string
  onQueryChange: (query: string) => void
  onOpen: (entryId: string) => void
}

export const SearchScreen = ({ query, onQueryChange, onOpen }: Props) => {
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    appDb.savedItems
      .where('learnerId')
      .equals(localLearnerId)
      .toArray()
      .then((items) => setSavedIds(new Set(items.map((i) => i.itemId))))
  }, [])

  const results = searchDictionary(placeholderDictionary, query)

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

      {query.trim() && results.length === 0 && <p className="muted">No matches.</p>}

      <ul className="results">
        {results.map((entry) => (
          <li key={entry.id}>
            <button className="result" onClick={() => onOpen(entry.id)}>
              <span className="headword learn" lang="ja">{entry.writings[0]?.text}</span>
              {entry.readings[0]?.kana !== entry.writings[0]?.text && (
                <span className="reading" lang="ja">{entry.readings[0]?.kana}</span>
              )}
              <span className="gloss">{entry.senses[0]?.glosses.join(', ')}</span>
              {savedIds.has(entry.id) && <span className="chip saved">Saved</span>}
            </button>
          </li>
        ))}
      </ul>

      {!query.trim() && (
        <p className="muted">
          Search by Japanese spelling, kana, romaji or English. The dictionary is a tiny
          placeholder set for development.
        </p>
      )}
    </section>
  )
}
