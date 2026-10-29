import { useCallback, useEffect, useState } from 'react'
import { loadDueReviews } from './storage/learnerStore'
import { BackupScreen } from './ui/BackupScreen'
import { EntryScreen } from './ui/EntryScreen'
import { ReviewScreen } from './ui/ReviewScreen'
import { SearchScreen } from './ui/SearchScreen'
import { appDb, ensureLocalLearner, localLearnerId } from './ui/appDb'

type Screen =
  | { name: 'search' }
  | { name: 'entry'; entryId: string }
  | { name: 'review' }
  | { name: 'backup' }

export const App = () => {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'search' })
  // Kept here so going back to search keeps what you typed.
  const [query, setQuery] = useState('')
  const [dueCount, setDueCount] = useState(0)

  const refreshDueCount = useCallback(async () => {
    setDueCount((await loadDueReviews(appDb, localLearnerId, new Date())).length)
  }, [])

  useEffect(() => {
    ensureLocalLearner()
      .then(() => setReady(true))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  useEffect(() => {
    if (ready) void refreshDueCount()
  }, [ready, screen, refreshDueCount])

  const tab = (name: 'search' | 'review' | 'backup', label: string) => {
    const active = screen.name === name || (name === 'search' && screen.name === 'entry')
    return (
      <button
        className={`tab${active ? ' active' : ''}`}
        aria-current={active ? 'page' : undefined}
        // TypeScript can't tell { name } matches one Screen variant when name is a union.
        onClick={() => setScreen({ name } as Screen)}
      >
        {label}
      </button>
    )
  }

  return (
    <main className="app">
      <nav className="tabs">
        {tab('search', 'Dictionary')}
        {tab('review', dueCount > 0 ? `Review (${dueCount})` : 'Review')}
        {tab('backup', 'Backup')}
      </nav>
      {error && <p className="chip warning">Could not open local storage: {error}</p>}
      {ready && screen.name === 'search' && (
        <SearchScreen
          query={query}
          onQueryChange={setQuery}
          onOpen={(entryId) => setScreen({ name: 'entry', entryId })}
        />
      )}
      {ready && screen.name === 'entry' && (
        <EntryScreen
          entryId={screen.entryId}
          onBack={() => setScreen({ name: 'search' })}
          onSaved={refreshDueCount}
        />
      )}
      {ready && screen.name === 'review' && <ReviewScreen onReviewed={refreshDueCount} />}
      {ready && screen.name === 'backup' && <BackupScreen onImported={refreshDueCount} />}
    </main>
  )
}
