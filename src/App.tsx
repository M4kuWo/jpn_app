import { useCallback, useEffect, useState } from 'react'
import type { Deck, Learner } from './domain/types'
import { loadDueReviews } from './storage/learnerStore'
import { EntryScreen } from './ui/EntryScreen'
import { HomeScreen } from './ui/HomeScreen'
import { KanaScreen } from './ui/KanaScreen'
import { KanjiScreen } from './ui/KanjiScreen'
import { ReaderScreen } from './ui/ReaderScreen'
import { WritingScreen } from './ui/WritingScreen'
import { DrillScreen } from './ui/DrillScreen'
import { ReviewScreen } from './ui/ReviewScreen'
import { SearchScreen } from './ui/SearchScreen'
import { SettingsScreen } from './ui/SettingsScreen'
import { DeckScreen } from './ui/DeckScreen'
import { StudyScreen } from './ui/StudyScreen'
import { activateScheduler, appDb, ensureLocalLearner, localLearnerId } from './ui/appDb'
import { loadDictionaryState } from './ui/dictionary'
import { defaultLearnFont, loadLearnFont } from './ui/fonts'
import { setSoundsEnabled } from './ui/sounds'

type Screen =
  | { name: 'home' }
  | { name: 'kana'; mode?: 'chart' | 'quiz' | 'stats' }
  | { name: 'search' }
  | { name: 'reader'; textId?: string }
  | { name: 'writing'; chars?: string }
  | { name: 'drills' }
  | { name: 'entry'; entryId: string }
  | { name: 'kanji'; char: string }
  | { name: 'study' }
  | { name: 'deck'; deckId: string }
  | { name: 'review'; deck?: Deck }
  | { name: 'settings' }

// Where the learner was, kept for this browser tab. Android Chrome reloads a
// tab it put to sleep in the background; without this the app reopened on
// Home every time (found on the phone, 2026-12-06). Progress inside a quiz or
// writing session is not kept, only which screen was open.
type Place = { screen: Screen; backStack: Screen[]; query: string }
const placeKey = 'jpn-app:place'
const screenNames: Screen['name'][] = ['home', 'kana', 'search', 'reader', 'writing', 'drills', 'entry', 'kanji', 'study', 'deck', 'review', 'settings']
const isScreen = (s: unknown): s is Screen => screenNames.includes((s as Screen | undefined)?.name as Screen['name'])
let restoredPlace: Place | null | undefined
const restored = (): Place | null => {
  if (restoredPlace === undefined) {
    try {
      const raw = sessionStorage.getItem(placeKey)
      const place = raw ? (JSON.parse(raw) as Place) : null
      restoredPlace = place && isScreen(place.screen) && Array.isArray(place.backStack) && place.backStack.every(isScreen) ? place : null
    } catch {
      restoredPlace = null
    }
  }
  return restoredPlace
}
const remember = (place: Place) => {
  try {
    sessionStorage.setItem(placeKey, JSON.stringify(place))
  } catch {
    // Storage blocked or full: the app still works, it just reopens on Home.
  }
}

// Identifies what is on screen, so opening another word or deck counts as a new screen.
const screenKey = (s: Screen) =>
  [s.name, 'entryId' in s ? s.entryId : '', 'char' in s ? s.char : '', 'deckId' in s ? s.deckId : '', 'textId' in s ? s.textId ?? '' : '', 'mode' in s ? s.mode ?? '' : ''].join(':')

type TabName = 'home' | 'kana' | 'search' | 'study' | 'settings'

const tabs: { name: TabName; label: string; glyph: string }[] = [
  { name: 'home', label: 'Home', glyph: '家' },
  { name: 'kana', label: 'Kana', glyph: 'あ' },
  { name: 'search', label: 'Dictionary', glyph: '辞' },
  { name: 'study', label: 'Study', glyph: '学' },
  { name: 'settings', label: 'Settings', glyph: '設' },
]

// Theme, motion and learning font are set on <html> so CSS tokens can follow them.
const applyDisplay = (display: Learner['display']) => {
  const root = document.documentElement
  const theme = display.theme ?? 'system'
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme
  const font = display.learnFont ?? defaultLearnFont
  root.dataset.learnFont = font
  setSoundsEnabled(display.sounds !== false)
  if (display.motion === 'reduced') root.dataset.motion = 'reduced'
  else delete root.dataset.motion
  void loadLearnFont(font)
}

export const App = () => {
  const [learner, setLearner] = useState<Learner | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [screen, setScreen] = useState<Screen>(() => restored()?.screen ?? { name: 'home' })
  const [backStack, setBackStack] = useState<Screen[]>(() => restored()?.backStack ?? [])
  // Kept here so going back to search keeps what you typed.
  const [query, setQuery] = useState(() => restored()?.query ?? '')
  const [dueCount, setDueCount] = useState(0)

  const refreshDueCount = useCallback(async () => {
    setDueCount((await loadDueReviews(appDb, localLearnerId, new Date())).length)
  }, [])

  useEffect(() => {
    void loadDictionaryState()
    ensureLocalLearner()
      .then(() => appDb.learners.get(localLearnerId))
      .then(async (l) => {
        if (!l) throw new Error('Learner profile missing')
        applyDisplay(l.display)
        await activateScheduler(l.scheduling, l.id)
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

  useEffect(() => {
    remember({ screen, backStack, query })
  }, [screen, backStack, query])

  const changeDisplay = async (change: Partial<Learner['display']>) => {
    if (!learner) return
    const updated = { ...learner, display: { ...learner.display, ...change } }
    applyDisplay(updated.display)
    setLearner(updated)
    await appDb.learners.put(updated)
  }

  const tabOf: Record<Screen['name'], TabName> = {
    home: 'home', kana: 'kana', search: 'search', entry: 'search', kanji: 'search', reader: 'home', writing: 'home', drills: 'home',
    study: 'study', deck: 'study', review: 'study', settings: 'settings',
  }
  // An entry or kanji opened from a deck stays under the Study tab, and
  // one opened from the reading helper under Home.
  const detail = screen.name === 'entry' || screen.name === 'kanji'
  const activeTab: TabName =
    detail && backStack.some((s) => s.name === 'deck')
      ? 'study'
      : detail && backStack.some((s) => s.name === 'reader')
        ? 'home'
        : tabOf[screen.name]

  // Words and kanji link to each other; "Back" returns along the same path.
  const openDetail = (next: Screen) => {
    setBackStack((stack) => [...stack, screen])
    setScreen(next)
  }
  const goBack = () => {
    setScreen(backStack[backStack.length - 1] ?? ({ name: activeTab } as Screen))
    setBackStack((stack) => stack.slice(0, -1))
  }
  const openEntry = (entryId: string) => openDetail({ name: 'entry', entryId })
  const openKanji = (char: string) => openDetail({ name: 'kanji', char })
  const openDeck = (deckId: string) => openDetail({ name: 'deck', deckId })

  return (
    <main className="app">
      {error && <p className="chip warning">Could not open local storage: {error}</p>}

      {/* Keyed by screen so each one fades in when opened (motion setting permitting). */}
      <div className="screen" key={screenKey(screen)}>
        {learner && screen.name === 'home' && (
          <HomeScreen
            onReview={() => openDetail({ name: 'review' })}
            onOpenDeck={openDeck}
            onOpen={(target) =>
              setScreen(
                target === 'kanaChart'
                  ? { name: 'kana', mode: 'chart' }
                  : target === 'kanaQuiz'
                    ? { name: 'kana', mode: 'quiz' }
                    : target === 'dictionary'
                      ? { name: 'search' }
                      : target === 'reader'
                        ? { name: 'reader' }
                        : target === 'writing'
                          ? { name: 'writing' }
                          : target === 'drills'
                            ? { name: 'drills' }
                            : { name: 'study' },
              )
            }
          />
        )}
        {learner && screen.name === 'kana' && <KanaScreen key={screen.mode ?? 'chart'} initialMode={screen.mode} />}
        {learner && screen.name === 'search' && (
          <SearchScreen
            query={query}
            onQueryChange={setQuery}
            onOpen={openEntry}
            onOpenKanji={openKanji}
          />
        )}
        {learner && screen.name === 'drills' && <DrillScreen />}
        {learner && screen.name === 'writing' && <WritingScreen key={screen.chars ?? ''} initial={screen.chars} />}
        {learner && screen.name === 'reader' && (
          <ReaderScreen
            textId={screen.textId}
            onOpenText={(textId) => setScreen({ name: 'reader', textId })}
            onOpenEntry={openEntry}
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
          <KanjiScreen
            key={screen.char}
            char={screen.char}
            onBack={goBack}
            onOpenEntry={openEntry}
            onWrite={(chars) => openDetail({ name: 'writing', chars })}
          />
        )}
        {learner && screen.name === 'study' && (
          <StudyScreen onReviewAll={() => openDetail({ name: 'review' })} onOpenDeck={openDeck} />
        )}
        {learner && screen.name === 'deck' && (
          <DeckScreen
            key={screen.deckId}
            deckId={screen.deckId}
            onBack={goBack}
            onStudy={(deck) => openDetail({ name: 'review', deck })}
            onOpenEntry={openEntry}
            onChanged={refreshDueCount}
          />
        )}
        {learner && screen.name === 'review' && (
          <ReviewScreen deck={screen.deck} onReviewed={refreshDueCount} onBack={goBack} />
        )}
        {learner && screen.name === 'settings' && (
          <SettingsScreen
            learner={learner}
            onDisplayChange={(change) => void changeDisplay(change)}
            onImported={async () => {
              // A restored backup brings its own profile and maybe another scheduler.
              const restored = await appDb.learners.get(localLearnerId)
              if (restored) {
                applyDisplay(restored.display)
                await activateScheduler(restored.scheduling, restored.id)
                setLearner(restored)
              }
              await refreshDueCount()
            }}
            onSchedulingChange={async (choice) => {
              if (!learner) return 0
              const changed = await activateScheduler(choice, learner.id)
              const updated = { ...learner, scheduling: choice }
              await appDb.learners.put(updated)
              setLearner(updated)
              await refreshDueCount()
              return changed
            }}
          />
        )}
      </div>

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
            <span>{t.name === 'study' && dueCount > 0 ? `Study (${dueCount})` : t.label}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}
