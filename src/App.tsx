import { useCallback, useEffect, useState } from 'react'
import type { Learner } from './domain/types'
import { loadDueReviews } from './storage/learnerStore'
import { EntryScreen } from './ui/EntryScreen'
import { KanaScreen } from './ui/KanaScreen'
import { KanjiScreen } from './ui/KanjiScreen'
import { ReviewScreen } from './ui/ReviewScreen'
import { SearchScreen } from './ui/SearchScreen'
import { SettingsScreen } from './ui/SettingsScreen'
import { appDb, ensureLocalLearner, localLearnerId } from './ui/appDb'
import { loadDictionaryState } from './ui/dictionary'
import { defaultLearnFont, loadLearnFont } from './ui/fonts'

type Screen =
  | { name: 'kana' }
  | { name: 'search' }
  | { name: 'entry'; entryId: string }
  | { name: 'kanji'; char: string }
  | { name: 'review' }
  | { name: 'settings' }

type TabName = 'kana' | 'search' | 'review' | 'settings'

const tabs: { name: TabName; label: string; glyph: string }[] = [
  { name: 'kana', label: 'Kana', glyph: 'あ' },
  { name: 'search', label: 'Dictionary', glyph: '辞' },
  { name: 'review', label: 'Review', glyph: '復' },
  { name: 'settings', label: 'Settings', glyph: '設' },
]

// Theme and learning font are set on <html> so CSS tokens can follow them.
const applyDisplay = (display: Learner['display']) => {
  const root = document.documentElement
  const theme = display.theme ?? 'system'
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme
  const font = display.learnFont ?? defaultLearnFont
  root.dataset.learnFont = font
  void loadLearnFont(font)
}

export const App = () => {
  const [learner, setLearner] = useState<Learner | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'kana' })
  const [backStack, setBackStack] = useState<Screen[]>([])
  // Kept here so going back to search keeps what you typed.
  const [query, setQuery] = useState('')
  const [dueCount, setDueCount] = useState(0)

  const refreshDueCount = useCallback(async () => {
    setDueCount((await loadDueReviews(appDb, localLearnerId, new Date())).length)
  }, [])

  useEffect(() => {
    void loadDictionaryState()
    ensureLocalLearner()
      .then(() => appDb.learners.get(localLearnerId))
      .then((l) => {
        if (!l) throw new Error('Learner profile missing')
        applyDisplay(l.display)
        setLearner(l)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  useEffect(() => {
    if (learner) void refreshDueCount()
  }, [learner, screen, refreshDueCount])

  // Each screen starts at the top, not at the previous screen's scroll position.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  const changeDisplay = async (change: Partial<Learner['display']>) => {
    if (!learner) return
    const updated = { ...learner, display: { ...learner.display, ...change } }
    applyDisplay(updated.display)
    setLearner(updated)
    await appDb.learners.put(updated)
  }

  const activeTab: TabName = screen.name === 'entry' || screen.name === 'kanji' ? 'search' : screen.name

  // Words and kanji link to each other; "Back" returns along the same path.
  const openDetail = (next: Screen) => {
    setBackStack((stack) => [...stack, screen])
    setScreen(next)
  }
  const goBack = () => {
    setScreen(backStack[backStack.length - 1] ?? { name: 'search' })
    setBackStack((stack) => stack.slice(0, -1))
  }
  const openEntry = (entryId: string) => openDetail({ name: 'entry', entryId })
  const openKanji = (char: string) => openDetail({ name: 'kanji', char })

  return (
    <main className="app">
      {error && <p className="chip warning">Could not open local storage: {error}</p>}

      {learner && screen.name === 'kana' && <KanaScreen />}
      {learner && screen.name === 'search' && (
        <SearchScreen
          query={query}
          onQueryChange={setQuery}
          onOpen={openEntry}
          onOpenKanji={openKanji}
        />
      )}
      {learner && screen.name === 'entry' && (
        <EntryScreen
          key={screen.entryId}
          entryId={screen.entryId}
          onBack={goBack}
          onSaved={refreshDueCount}
          onOpenKanji={openKanji}
        />
      )}
      {learner && screen.name === 'kanji' && (
        <KanjiScreen key={screen.char} char={screen.char} onBack={goBack} onOpenEntry={openEntry} />
      )}
      {learner && screen.name === 'review' && <ReviewScreen onReviewed={refreshDueCount} />}
      {learner && screen.name === 'settings' && (
        <SettingsScreen
          learner={learner}
          onDisplayChange={(change) => void changeDisplay(change)}
          onImported={refreshDueCount}
        />
      )}

      <nav className="tabs" aria-label="Main">
        {tabs.map((t) => (
          <button
            key={t.name}
            className={`tab${activeTab === t.name ? ' active' : ''}`}
            aria-current={activeTab === t.name ? 'page' : undefined}
            onClick={() => {
              setBackStack([])
              setScreen({ name: t.name } as Screen)
            }}
          >
            <span className="tab-glyph learn" lang="ja" aria-hidden="true">{t.glyph}</span>
            <span>{t.name === 'review' && dueCount > 0 ? `Review (${dueCount})` : t.label}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}
