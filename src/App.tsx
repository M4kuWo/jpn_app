import { useEffect, useState } from 'react'
import { EntryScreen } from './ui/EntryScreen'
import { SearchScreen } from './ui/SearchScreen'
import { ensureLocalLearner } from './ui/appDb'

type Screen = { name: 'search' } | { name: 'entry'; entryId: string }

export const App = () => {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'search' })
  // Kept here so going back to search keeps what you typed.
  const [query, setQuery] = useState('')

  useEffect(() => {
    ensureLocalLearner()
      .then(() => setReady(true))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  return (
    <main className="app">
      <h1>Japanese study</h1>
      {error && <p className="chip warning">Could not open local storage: {error}</p>}
      {ready && screen.name === 'search' && (
        <SearchScreen
          query={query}
          onQueryChange={setQuery}
          onOpen={(entryId) => setScreen({ name: 'entry', entryId })}
        />
      )}
      {ready && screen.name === 'entry' && (
        <EntryScreen entryId={screen.entryId} onBack={() => setScreen({ name: 'search' })} />
      )}
    </main>
  )
}
